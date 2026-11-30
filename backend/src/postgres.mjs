import pg from "pg";
export function createStore({ connectionString, ssl, max = 4 } = {}) {
  // Server configuration only. Never construct a connection from request input.
  if (typeof connectionString !== "string")
    throw TypeError("Explicit isolated database URL required");
  const u = new URL(connectionString),
    local = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (
    !["postgres:", "postgresql:"].includes(u.protocol) ||
    !u.username ||
    !u.password ||
    u.pathname.length < 2 ||
    u.search ||
    u.hash ||
    (!local && ssl?.rejectUnauthorized !== true)
  )
    throw TypeError("Explicit database credentials/TLS required");
  const pool = new pg.Pool({
    host: u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)),
    ssl: local ? false : ssl,
    options: "-c search_path=rally_auth,pg_catalog",
    application_name: "rally_one_backend",
    max,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
  });
  // Idle network errors must not crash the BFF or log connection credentials.
  pool.on("error", () => {});
  return Object.freeze({
    async transaction(org, work) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const c = await pool.connect();
        try {
          await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
          await c.query("SET LOCAL statement_timeout='3000ms'");
          await c.query("SET LOCAL lock_timeout='1000ms'");
          await c.query("SELECT set_config('rally.organization_id',$1,true)", [
            org,
          ]);
          const value = await work(c);
          await c.query("COMMIT");
          return value;
        } catch (e) {
          await c.query("ROLLBACK").catch(() => {});
          if (e.code === "40001" && attempt < 2) continue;
          throw e;
        } finally {
          c.release();
        }
      }
    },
    async close() {
      await pool.end();
    },
  });
}
export async function budget(c, org, key, now, limit) {
  const bucketWindow = Math.floor(now / 60000);
  await c.query(
    "DELETE FROM rally_auth.budgets WHERE org_id=$1 AND bucket_window<$2",
    [org, bucketWindow - 1],
  );
  const r = await c.query(
    "INSERT INTO rally_auth.budgets VALUES($1,$2,$3,1) ON CONFLICT(org_id,key,bucket_window) DO UPDATE SET used=rally_auth.budgets.used+1 WHERE rally_auth.budgets.used<$4 RETURNING used",
    [org, key, bucketWindow, limit],
  );
  return r.rowCount === 1;
}
export async function mapping(c, org, issuer, subject, providerOrg) {
  return (
    (
      await c.query(
        "SELECT * FROM rally_auth.grants WHERE org_id=$1 AND issuer=$2 AND subject=$3 AND provider_org=$4 AND active AND adult AND consent AND scope='groups:read'",
        [org, issuer, subject, providerOrg],
      )
    ).rows[0] || null
  );
}
export async function pruneExpired(store, org, now, idleMs = 1800000) {
  return store.transaction(org, async (c) => {
    await c.query(
      "DELETE FROM rally_auth.sessions WHERE org_id=$1 AND (expires<=$2 OR last_seen<=$3)",
      [org, now, now - idleMs],
    );
    await c.query(
      "DELETE FROM rally_auth.credentials cr WHERE org_id=$1 AND NOT EXISTS (SELECT FROM rally_auth.sessions s WHERE s.org_id=cr.org_id AND s.credential_id=cr.credential_id)",
      [org],
    );
    for (const table of ["bindings", "pending", "redemptions"])
      await c.query(
        "DELETE FROM rally_auth." + table + " WHERE org_id=$1 AND expires<=$2",
        [org, now],
      );
    await c.query(
      "DELETE FROM rally_auth.budgets WHERE org_id=$1 AND bucket_window<$2",
      [org, Math.floor(now / 60000) - 1],
    );
  });
}

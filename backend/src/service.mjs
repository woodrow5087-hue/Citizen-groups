import { createRequire } from "node:module";
import {
  token,
  hash,
  opaque,
  identifier,
  equal,
  requireThat,
  Rejected,
  boundedBody,
} from "./primitives.mjs";
import { OidcRejected } from "./oidc.mjs";
import { mapping, budget } from "./postgres.mjs";
const { createIdentityBoundary } = createRequire(import.meta.url)(
  "../../pilot/e7a-identity-boundary.cjs",
);
const { createMemberContract } = createRequire(import.meta.url)(
  "../../pilot/s7-readonly-member-contract.cjs",
);
const freeze = Object.freeze;
export function createService({
  store,
  vault,
  organizations,
  origin,
  readMember,
  now = Date.now,
  idleMs = 1800000,
  absoluteMs = 28800000,
  readDeadlineMs = 5000,
}) {
  requireThat(
    store &&
      typeof store.transaction === "function" &&
      vault &&
      typeof vault.seal === "function" &&
      typeof vault.open === "function" &&
      Array.isArray(organizations) &&
      typeof readMember === "function",
    500,
  );
  requireThat(
    new URL(origin).origin === origin && origin.startsWith("https:"),
    500,
  );
  requireThat(
    Number.isSafeInteger(idleMs) &&
      idleMs > 0 &&
      Number.isSafeInteger(absoluteMs) &&
      absoluteMs >= idleMs &&
      absoluteMs <= 28800000,
    500,
  );
  requireThat(
    Number.isSafeInteger(readDeadlineMs) &&
      readDeadlineMs > 0 &&
      readDeadlineMs <= 5000,
    500,
  );
  const exchanges = new Map(),
    reads = new Map(),
    sessionReads = new Map();
  const orgs = new Map(),
    ids = new Set();
  for (const o of organizations) {
    requireThat(
      identifier(o.id) &&
        identifier(o.slug) &&
        /^[1-9]\d*$/.test(o.providerOrg) &&
        Number.isSafeInteger(Number(o.providerOrg)) &&
        !orgs.has(o.slug) &&
        !ids.has(o.id) &&
        o.oidc.redirectUri ===
          origin + "/api/organizations/" + o.slug + "/auth/callback",
      500,
    );
    orgs.set(o.slug, freeze({ ...o }));
    ids.add(o.id);
  }
  const time = () => {
    const n = now();
    requireThat(
      Number.isSafeInteger(n) &&
        n >= 0 &&
        n < Number.MAX_SAFE_INTEGER - 28800000,
      503,
    );
    return n;
  };
  const cookieName = (o, kind) => "__Host-rally-" + kind + "-" + o.slug;
  function cookies(request) {
    const out = new Map();
    for (const item of (request.headers.get("cookie") || "").split(";")) {
      const i = item.indexOf("=");
      if (i < 0) continue;
      const name = item.slice(0, i).trim(),
        value = item.slice(i + 1).trim();
      requireThat(!out.has(name), 400);
      out.set(name, value);
    }
    return out;
  }
  function cookie(o, kind, value, age) {
    return (
      cookieName(o, kind) +
      "=" +
      value +
      "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" +
      Math.max(0, Math.floor(age / 1000))
    );
  }
  const csrf = async (c, o, binding, value, n) => {
    requireThat(opaque(binding) && opaque(value));
    const r = (
      await c.query(
        "SELECT csrf_hash FROM rally_auth.bindings WHERE org_id=$1 AND digest=$2 AND expires>$3",
        [o.id, hash(binding), n],
      )
    ).rows[0];
    requireThat(r && equal(r.csrf_hash, hash(value)));
  };
  async function authorized(c, o, session, n, { touch = false } = {}) {
    requireThat(opaque(session), 401);
    const r = (
      await c.query(
        "SELECT s.*,g.issuer,g.subject,g.provider_org,g.person_id,g.group_id,g.version,g.role,g.scope,g.active,g.adult,g.consent FROM rally_auth.sessions s JOIN rally_auth.grants g USING(org_id,grant_id) WHERE s.org_id=$1 AND s.digest=$2 FOR UPDATE OF s,g",
        [o.id, hash(session)],
      )
    ).rows[0];
    if (
      !r ||
      !r.active ||
      !r.adult ||
      !r.consent ||
      r.scope !== "groups:read" ||
      r.version !== r.grant_version ||
      Number(r.created) > n ||
      Number(r.last_seen) > n ||
      n >= Number(r.expires) ||
      n - Number(r.last_seen) >= idleMs ||
      r.issuer !== o.oidc.issuer ||
      r.provider_org !== o.providerOrg
    ) {
      await removeSession(c, o, session);
      return null;
    }
    if (touch)
      await c.query(
        "UPDATE rally_auth.sessions SET last_seen=$3 WHERE org_id=$1 AND digest=$2",
        [o.id, hash(session), n],
      );
    return r;
  }
  async function removeSession(c, o, session) {
    if (!opaque(session)) return;
    const r = await c.query(
      "DELETE FROM rally_auth.sessions WHERE org_id=$1 AND digest=$2 RETURNING credential_id",
      [o.id, hash(session)],
    );
    for (const row of r.rows)
      await c.query(
        "DELETE FROM rally_auth.credentials WHERE org_id=$1 AND credential_id=$2",
        [o.id, row.credential_id],
      );
  }
  async function perform(request, clientKey) {
    requireThat(opaque(clientKey), 503);
    const url = new URL(request.url);
    requireThat(url.origin === origin, 400);
    const m =
      /^\/api\/organizations\/([A-Za-z0-9_-]+)\/(auth\/(context|login|callback)|session|rotate|logout|withdraw|member)$/.exec(
        url.pathname,
      );
    requireThat(m && orgs.has(m[1]), 404);
    const o = orgs.get(m[1]),
      action = m[2],
      values = cookies(request),
      binding = values.get(cookieName(o, "binding")),
      session = values.get(cookieName(o, "session")),
      n = time();
    requireThat(
      (request.headers.get("content-length") || "0").match(/^\d+$/) &&
        Number(request.headers.get("content-length") || 0) <= 2048,
      413,
    );
    const post = ["auth/login", "rotate", "logout", "withdraw"].includes(
      action,
    );
    requireThat(request.method === (post ? "POST" : "GET"), 405);
    requireThat(!url.hash && (!url.search || action === "auth/callback"), 400);
    if (
      request.headers.get("sec-fetch-site") === "cross-site" &&
      action !== "auth/callback"
    )
      throw new Rejected();
    if (post) {
      requireThat(request.headers.get("origin") === origin);
      requireThat(
        /^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
          request.headers.get("content-type") || "",
        ),
        415,
      );
      const text = await boundedBody(request.body, 2048);
      requireThat(Buffer.byteLength(text) <= 2048, 413);
      requireThat(text === "{}", 400);
    }
    const headers = [];
    if (action === "auth/context") {
      const b = opaque(binding) ? binding : token(),
        anti = token();
      await store.transaction(o.id, async (c) => {
        requireThat(await budget(c, o.id, "context", n, 120), 429);
        requireThat(await budget(c, o.id, "client:" + clientKey, n, 20), 429);
        await c.query(
          "DELETE FROM rally_auth.bindings WHERE org_id=$1 AND expires<=$2",
          [o.id, n],
        );
        await c.query(
          "INSERT INTO rally_auth.bindings(org_id,digest,csrf_hash,expires) VALUES($1,$2,$3,$4) ON CONFLICT(org_id,digest) DO UPDATE SET csrf_hash=$3,expires=$4",
          [o.id, hash(b), hash(anti), n + 600000],
        );
      });
      headers.push(cookie(o, "binding", b, 600000));
      return { body: { state: "ready", csrfToken: anti }, cookies: headers };
    }
    if (action === "auth/login") {
      const state = token(),
        nonce = token(),
        verifier = token(),
        stateHash = hash(state);
      await store.transaction(o.id, async (c) => {
        await csrf(c, o, binding, request.headers.get("x-csrf-token"), n);
        requireThat(await budget(c, o.id, "login", n, 60), 429);
        requireThat(
          await budget(c, o.id, "binding:" + hash(binding), n, 10),
          429,
        );
        await c.query(
          "DELETE FROM rally_auth.pending WHERE org_id=$1 AND (expires<=$2 OR binding_hash=$3)",
          [o.id, n, hash(binding)],
        );
        await c.query(
          "UPDATE rally_auth.bindings SET generation=$3 WHERE org_id=$1 AND digest=$2",
          [o.id, hash(binding), stateHash],
        );
      });
      const envelope = await vault.seal(o.id, "oauth", stateHash, {
        nonce,
        verifier,
        startedAt: n,
        redirectUri: o.oidc.redirectUri,
      });
      await store.transaction(o.id, async (c) => {
        await csrf(c, o, binding, request.headers.get("x-csrf-token"), time());
        const b = (
          await c.query(
            "SELECT generation FROM rally_auth.bindings WHERE org_id=$1 AND digest=$2 FOR UPDATE",
            [o.id, hash(binding)],
          )
        ).rows[0];
        requireThat(b?.generation === stateHash);
        await c.query("INSERT INTO rally_auth.pending VALUES($1,$2,$3,$4,$5)", [
          o.id,
          stateHash,
          hash(binding),
          envelope,
          n + 300000,
        ]);
      });
      return {
        body: {
          authorizationUrl: await o.oidc.begin({ state, nonce, verifier }),
        },
      };
    }
    if (action === "auth/callback") {
      requireThat(
        url.searchParams.getAll("state").length === 1 &&
          url.searchParams.getAll("code").length === 1,
        400,
      );
      requireThat(
        [...url.searchParams.keys()].every((k) =>
          ["state", "code", "iss"].includes(k),
        ) && url.searchParams.getAll("iss").length <= 1,
        400,
      );
      const state = url.searchParams.get("state"),
        code = url.searchParams.get("code");
      requireThat(
        opaque(state) &&
          opaque(binding) &&
          typeof code === "string" &&
          code.length > 0 &&
          code.length <= 512,
        400,
      );
      const stateHash = hash(state);
      const row = await store.transaction(o.id, async (c) => {
        requireThat(await budget(c, o.id, "callback", n, 120), 429);
        return (
          await c.query(
            "DELETE FROM rally_auth.pending WHERE org_id=$1 AND state_hash=$2 AND binding_hash=$3 AND expires>$4 RETURNING *",
            [o.id, stateHash, hash(binding), n],
          )
        ).rows[0];
      });
      requireThat(row);
      requireThat(
        !url.searchParams.has("iss") ||
          url.searchParams.get("iss") === o.oidc.issuer,
      );
      const tx = await vault.open(o.id, "oauth", stateHash, row.envelope);
      requireThat(
        tx.redirectUri === o.oidc.redirectUri && time() - tx.startedAt < 300000,
      );
      let approved, received;
      const boundary = createIdentityBoundary({
        issuer: o.oidc.issuer,
        clientId: o.oidc.clientId,
        redirectUri: o.oidc.redirectUri,
        organizationId: o.providerOrg,
        now,
        verifyCodeWithOidcLibrary: async (_input, signal) => {
          if ((exchanges.get(o.id) || 0) >= 2) throw Error("Exchange capacity");
          exchanges.set(o.id, (exchanges.get(o.id) || 0) + 1);
          try {
            try {
              received = await o.oidc.exchange({
                url: url.href,
                state,
                nonce: tx.nonce,
                verifier: tx.verifier,
                signal,
              });
            } catch (e) {
              if (e instanceof OidcRejected)
                return { kind: "invalid-id-token", claims: {} };
              throw e;
            }
            if (
              String(received.claims.organization_id) !== o.providerOrg ||
              !Number.isSafeInteger(received.claims.organization_id)
            )
              return { kind: "invalid-id-token", claims: {} };
            approved = await store.transaction(o.id, (c) =>
              mapping(
                c,
                o.id,
                o.oidc.issuer,
                received.claims.sub,
                o.providerOrg,
              ),
            );
            return { kind: "validated-id-token", claims: received.claims };
          } finally {
            exchanges.set(o.id, exchanges.get(o.id) - 1);
          }
        },
        lookupApprovedMapping: () =>
          approved
            ? {
                issuer: approved.issuer,
                subject: approved.subject,
                organizationId: approved.provider_org,
                personId: approved.person_id,
                groupId: approved.group_id,
                version: approved.version,
                active: approved.active,
                adult: approved.adult,
                consent: approved.consent,
                scopes: [approved.scope],
              }
            : null,
      });
      const eligibility = await boundary.verifyTransaction({
        code,
        codeVerifier: tx.verifier,
        nonce: tx.nonce,
        redirectUri: tx.redirectUri,
        startedAt: tx.startedAt,
      });
      if (eligibility.state === "unavailable") throw new Rejected(503);
      requireThat(eligibility.state === "eligible");
      requireThat(
        received.tokens.token_type?.toLowerCase() === "bearer" &&
          typeof received.tokens.access_token === "string" &&
          received.tokens.access_token.length <= 8192 &&
          Number.isSafeInteger(received.tokens.expires_in) &&
          received.tokens.expires_in > 0 &&
          (!received.tokens.refresh_token ||
            (typeof received.tokens.refresh_token === "string" &&
              received.tokens.refresh_token.length <= 8192)),
      );
      const issued = time(),
        expires = Math.min(
          issued + absoluteMs,
          eligibility.credentialExpiresAt,
          issued + received.tokens.expires_in * 1000,
        ),
        next = token(),
        credentialId = token();
      requireThat(expires > issued);
      const encrypted = await vault.seal(o.id, "credential", credentialId, {
        issuer: o.oidc.issuer,
        clientId: o.oidc.clientId,
        ...received.tokens,
      });
      await store.transaction(o.id, async (c) => {
        const b = (
          await c.query(
            "SELECT generation FROM rally_auth.bindings WHERE org_id=$1 AND digest=$2 AND expires>$3 FOR UPDATE",
            [o.id, hash(binding), issued],
          )
        ).rows[0];
        requireThat(b && b.generation === stateHash);
        const g = await mapping(
          c,
          o.id,
          eligibility.identity.issuer,
          eligibility.identity.subject,
          o.providerOrg,
        );
        requireThat(
          g &&
            g.version === eligibility.grant.version &&
            g.person_id === eligibility.grant.personId &&
            g.group_id === eligibility.grant.groupId,
        );
        await c.query("INSERT INTO rally_auth.redemptions VALUES($1,$2,$3)", [
          o.id,
          stateHash,
          issued + 300000,
        ]);
        await removeSession(c, o, session);
        await c.query(
          "INSERT INTO rally_auth.credentials VALUES($1,$2,$3,$4,$5)",
          [o.id, credentialId, g.grant_id, encrypted, expires],
        );
        await c.query(
          "INSERT INTO rally_auth.sessions VALUES($1,$2,$3,$4,$5,$6,$6,$7)",
          [
            o.id,
            hash(next),
            g.grant_id,
            g.version,
            credentialId,
            issued,
            expires,
          ],
        );
        await c.query(
          "UPDATE rally_auth.bindings SET generation='' WHERE org_id=$1 AND digest=$2",
          [o.id, hash(binding)],
        );
      });
      return {
        status: 303,
        location: origin + "/api/organizations/" + o.slug + "/session",
        cookies: [cookie(o, "session", next, expires - issued)],
      };
    }
    if (action === "session") {
      const r = await store.transaction(o.id, (c) =>
        authorized(c, o, session, n),
      );
      requireThat(r, 401);
      return {
        body: { state: "authenticated", organization: o.slug, role: r.role },
      };
    }
    if (post) {
      const result = await store.transaction(o.id, async (c) => {
        await csrf(c, o, binding, request.headers.get("x-csrf-token"), n);
        if (action === "logout") {
          await removeSession(c, o, session);
          await c.query(
            "UPDATE rally_auth.bindings SET generation='' WHERE org_id=$1 AND digest=$2",
            [o.id, hash(binding)],
          );
          await c.query(
            "DELETE FROM rally_auth.pending WHERE org_id=$1 AND binding_hash=$2",
            [o.id, hash(binding)],
          );
          return {
            body: { state: "signed-out" },
            cookies: [cookie(o, "session", "", 0)],
          };
        }
        const r = await authorized(c, o, session, n);
        if (!r) return { status: 401, body: { state: "restricted" } };
        if (action === "rotate") {
          const next = token();
          await c.query(
            "DELETE FROM rally_auth.sessions WHERE org_id=$1 AND digest=$2",
            [o.id, hash(session)],
          );
          await c.query(
            "INSERT INTO rally_auth.sessions VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
            [
              o.id,
              hash(next),
              r.grant_id,
              r.grant_version,
              r.credential_id,
              r.created,
              n,
              r.expires,
            ],
          );
          return {
            body: { state: "rotated" },
            cookies: [cookie(o, "session", next, Number(r.expires) - n)],
          };
        }
        await c.query(
          "UPDATE rally_auth.grants SET consent=false,version=version||'-revoked' WHERE org_id=$1 AND grant_id=$2",
          [o.id, r.grant_id],
        );
        await c.query(
          "DELETE FROM rally_auth.sessions WHERE org_id=$1 AND grant_id=$2",
          [o.id, r.grant_id],
        );
        await c.query(
          "DELETE FROM rally_auth.credentials WHERE org_id=$1 AND grant_id=$2",
          [o.id, r.grant_id],
        );
        return {
          body: { state: "withdrawn" },
          cookies: [cookie(o, "session", "", 0)],
        };
      });
      return result;
    }
    if (action === "member") {
      const auth = await store.transaction(o.id, async (c) => {
        requireThat(await budget(c, o.id, "member", n, 120), 429);
        return authorized(c, o, session, n, { touch: true });
      });
      requireThat(auth, 401);
      const envelope = await store.transaction(
        o.id,
        async (c) =>
          (
            await c.query(
              "SELECT envelope FROM rally_auth.credentials WHERE org_id=$1 AND credential_id=$2 AND grant_id=$3 AND expires>$4",
              [o.id, auth.credential_id, auth.grant_id, n],
            )
          ).rows[0]?.envelope,
      );
      requireThat(envelope, 401);
      const credentials = await vault.open(
        o.id,
        "credential",
        auth.credential_id,
        envelope,
      );
      requireThat(
        credentials.issuer === o.oidc.issuer &&
          credentials.clientId === o.oidc.clientId,
        401,
      );
      const contract = createMemberContract({
        organizationId: o.id,
        sourceLabel: "Synthetic staging provider",
        now: () => new Date(time()),
        readForVerifiedSession: async () => {
          const key = o.id + ":" + hash(session);
          requireThat(
            (reads.get(o.id) || 0) < 8 && (sessionReads.get(key) || 0) < 2,
            503,
          );
          reads.set(o.id, (reads.get(o.id) || 0) + 1);
          sessionReads.set(key, (sessionReads.get(key) || 0) + 1);
          const abort = new AbortController();
          let timer;
          const work = Promise.resolve().then(() =>
            readMember(
              freeze({
                organizationId: o.id,
                personId: auth.person_id,
                groupId: auth.group_id,
                subject: auth.subject,
                role: auth.role,
              }),
              credentials,
              abort.signal,
            ),
          );
          work.then(
            () => {
              reads.set(o.id, reads.get(o.id) - 1);
              const left = sessionReads.get(key) - 1;
              if (left) sessionReads.set(key, left);
              else sessionReads.delete(key);
            },
            () => {
              reads.set(o.id, reads.get(o.id) - 1);
              const left = sessionReads.get(key) - 1;
              if (left) sessionReads.set(key, left);
              else sessionReads.delete(key);
            },
          );
          try {
            return await Promise.race([
              work,
              new Promise((_, reject) => {
                timer = setTimeout(() => {
                  abort.abort();
                  reject(Error("Provider deadline"));
                }, readDeadlineMs);
              }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        },
      });
      const view = await contract.viewForVerifiedSession({
        authenticated: true,
        serverVerified: true,
        subject: auth.subject,
        organizationId: o.id,
        scopes: ["groups:read"],
        expiresAt: Number(auth.expires),
      });
      const stillAuthorized = await store.transaction(o.id, (c) =>
        authorized(c, o, session, time()),
      );
      requireThat(stillAuthorized, 401);
      return { body: view };
    }
    throw new Rejected(404);
  }
  return Object.freeze({
    async handle(request, { clientKey } = {}) {
      const headers = new Headers({
        "Cache-Control": "no-store, private",
        Pragma: "no-cache",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        Vary: "Cookie",
      });
      try {
        const r = await perform(request, clientKey);
        for (const c of r.cookies || []) headers.append("Set-Cookie", c);
        if (r.location) headers.set("Location", r.location);
        return new Response(r.body ? JSON.stringify(r.body) : null, {
          status: r.status || 200,
          headers,
        });
      } catch (e) {
        const status = e instanceof Rejected ? e.status : 503;
        return new Response(
          JSON.stringify({
            state: status === 503 ? "unavailable" : "restricted",
          }),
          { status, headers },
        );
      }
    },
  });
}

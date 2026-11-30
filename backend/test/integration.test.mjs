import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { hash, token } from "../src/primitives.mjs";
import { pruneExpired } from "../src/postgres.mjs";
import { assertStagingActivation } from "../src/deployment.mjs";
const run = (name, work) =>
  test(name, { timeout: 15000 }, async () => {
    const f = await fixture();
    try {
      await work(f);
    } finally {
      await f.close();
    }
  });
run(
  "TLS OIDC/PKCE/JWKS login, secure cookies, encrypted credentials and minimized view",
  async (f) => {
    const b = await f.browser(),
      r = await b.login();
    assert.equal(r.status, 303);
    assert.equal(
      r.headers.get("location"),
      f.origin + "/api/organizations/church-a/session",
    );
    assert.match(
      r.headers.getSetCookie().join(";"),
      /Secure; HttpOnly; SameSite=Lax/,
    );
    assert.doesNotMatch(r.headers.getSetCookie().join(";"), /Domain=/);
    const raw = b.jar.get("__Host-rally-session-church-a");
    assert.match(raw, /^[A-Za-z0-9_-]{43}$/);
    assert.deepEqual(await (await b.request("session")).json(), {
      state: "authenticated",
      organization: "church-a",
      role: "member",
    });
    const view = await b.request("member"),
      data = await view.json();
    assert.equal(data.state, "ready");
    assert.equal(data.group.name, "Synthetic org-a");
    assert.deepEqual(Object.keys(data), [
      "state",
      "source",
      "checkedAt",
      "group",
      "nextGathering",
    ]);
    assert.equal(view.headers.get("cache-control"), "no-store, private");
    assert.equal(view.headers.get("access-control-allow-origin"), null);
    const db = await f.admin.query(
      "SELECT s.*,c.envelope FROM rally_auth.sessions s JOIN rally_auth.credentials c USING(org_id,credential_id)",
    );
    assert.equal(db.rows.length, 1);
    assert.equal(db.rows[0].digest, hash(raw));
    assert.ok(!JSON.stringify(db.rows).includes(raw));
    assert.ok(!JSON.stringify(db.rows).includes("synthetic-provider-access"));
    assert.ok(f.requests.includes("/token") && f.requests.includes("/jwks"));
  },
);
run(
  "organization isolation and forced RLS with same issuer/subject in two churches",
  async (f) => {
    const a = await f.browser(),
      b = await f.browser("church-b");
    assert.equal((await a.login()).status, 303);
    assert.equal((await b.login()).status, 303);
    b.jar.set(
      "__Host-rally-session-church-b",
      a.jar.get("__Host-rally-session-church-a"),
    );
    const count = f.reads;
    assert.equal((await b.request("member")).status, 401);
    assert.equal(f.reads, count);
    assert.equal(
      await f.store.transaction(
        "org-a",
        async (c) =>
          (
            await c.query(
              "SELECT * FROM rally_auth.grants WHERE org_id='org-b'",
            )
          ).rowCount,
      ),
      0,
    );
    await assert.rejects(
      f.store.transaction("org-a", (c) =>
        c.query(
          "INSERT INTO rally_auth.bindings(org_id,digest,csrf_hash,expires) VALUES('org-b','x','x',999)",
        ),
      ),
      /row-level security/,
    );
    const role = await f.store.transaction("org-a", (c) =>
      c.query(
        "SELECT rolbypassrls,rolsuper FROM pg_roles WHERE rolname=current_user",
      ),
    );
    assert.equal(role.rows[0].rolbypassrls, false);
    assert.equal(role.rows[0].rolsuper, false);
  },
);
run(
  "application database role cannot administer approved identities or permissions",
  async (f) => {
    const b = await f.browser();
    assert.equal((await b.login()).status, 303);
    for (const sql of [
      "UPDATE rally_auth.grants SET role='leader' WHERE org_id='org-a'",
      "UPDATE rally_auth.grants SET subject='other-person' WHERE org_id='org-a'",
      "UPDATE rally_auth.grants SET group_id='other-group' WHERE org_id='org-a'",
      "UPDATE rally_auth.grants SET active=false WHERE org_id='org-a'",
      "UPDATE rally_auth.grants SET version='forged-version' WHERE org_id='org-a'",
      "INSERT INTO rally_auth.grants SELECT org_id,'forged-grant',issuer,'forged-subject',provider_org,person_id,group_id,version,role,scope,active,adult,consent FROM rally_auth.grants WHERE org_id='org-a'",
      "DELETE FROM rally_auth.grants WHERE org_id='org-a'",
    ]) {
      await assert.rejects(
        f.store.transaction("org-a", (c) => c.query(sql)),
        {
          code: "42501",
        },
      );
    }
    assert.equal((await (await b.request("session")).json()).role, "member");
    const before = (
      await f.admin.query(
        "SELECT version FROM rally_auth.grants WHERE org_id='org-a'",
      )
    ).rows[0].version;
    assert.equal((await b.post("withdraw")).status, 200);
    const after = (
      await f.admin.query(
        "SELECT consent,version FROM rally_auth.grants WHERE org_id='org-a'",
      )
    ).rows[0];
    assert.equal(after.consent, false);
    assert.notEqual(after.version, before);
    assert.equal((await b.request("session")).status, 401);
  },
);
run(
  "state browser-binding, exact issuer callback, replay and concurrent consumption",
  async (f) => {
    const a = await f.browser(),
      url = await a.start(),
      other = await f.browser();
    await other.context();
    assert.equal((await other.callback(url)).status, 403);
    const both = await Promise.all([a.callback(url), a.callback(url)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [303, 403]);
    assert.equal((await a.callback(url)).status, 403);
    const evil = new URL(await a.start());
    evil.searchParams.set("iss", "https://attacker.invalid");
    assert.equal((await a.callback(evil)).status, 403);
    assert.equal(
      (
        await a.request(
          "auth/callback?state=" + token() + "&code=x&state=" + token(),
        )
      ).status,
      400,
    );
  },
);
for (const [name, claims, badSignature] of [
  ["organization", { organization_id: 999 }],
  ["nonce", { nonce: token() }],
  ["audience", { aud: "other-client" }],
  ["issuer", { iss: "https://other.invalid" }],
  ["expiry", { iat: 1, exp: 2 }],
  ["signature", {}, true],
])
  run("library/boundary rejects incorrect " + name, async (f) => {
    const b = await f.browser();
    f.setBehavior({ claims, badSignature });
    const r = await b.login();
    assert.equal(r.status, 403);
    assert.equal(
      (await f.admin.query("SELECT FROM rally_auth.sessions")).rowCount,
      0,
    );
    assert.equal(f.reads, 0);
    assert.deepEqual(await r.json(), { state: "restricted" });
  });
run(
  "unmapped subject/consent and spoofed claims do not grant membership",
  async (f) => {
    const b = await f.browser();
    f.setBehavior({
      claims: {
        sub: "unmapped",
        email: "approved@example.invalid",
        roles: ["admin"],
      },
    });
    assert.equal((await b.login()).status, 403);
    await f.admin.query(
      "UPDATE rally_auth.grants SET consent=false WHERE org_id='org-a'",
    );
    assert.equal((await b.login()).status, 403);
    assert.equal(f.reads, 0);
  },
);
run(
  "new login and logout prevent old pending/in-flight login issuance",
  async (f) => {
    const b = await f.browser();
    let release, entered;
    const waiting = new Promise((r) => (entered = r)),
      blocked = new Promise((r) => (release = r));
    f.setBehavior({
      pause: async () => {
        entered();
        await blocked;
      },
    });
    const first = await b.start(),
      inflight = b.callback(first);
    await waiting;
    const next = await b.start();
    release();
    assert.equal((await inflight).status, 403);
    assert.equal((await b.callback(next)).status, 303);
    const pending = await b.start();
    assert.equal((await b.post("logout")).status, 200);
    assert.equal((await b.callback(pending)).status, 403);
    assert.equal((await b.request("member")).status, 401);
  },
);
run(
  "durable reconstruction and atomic concurrent session rotation",
  async (f) => {
    const b = await f.browser();
    await b.login();
    const old = b.jar.get("__Host-rally-session-church-a");
    f.replaceService();
    assert.equal((await b.request("session")).status, 200);
    f.useBothInstances();
    const responses = await Promise.all([b.post("rotate"), b.post("rotate")]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401]);
    const pair = responses
        .find((r) => r.status === 200)
        .headers.getSetCookie()[0]
        .split(";")[0],
      next = pair.slice(pair.indexOf("=") + 1);
    b.jar.set("__Host-rally-session-church-a", next);
    assert.equal((await b.request("session")).status, 200);
    b.jar.set("__Host-rally-session-church-a", old);
    assert.equal((await b.request("session")).status, 401);
  },
);
run(
  "revocation during protected read is checked again before response",
  async (f) => {
    const b = await f.browser();
    await b.login();
    let release, entered;
    const blocked = new Promise((r) => (release = r)),
      waiting = new Promise((r) => (entered = r));
    f.setReadHook(async () => {
      entered();
      await blocked;
    });
    const response = b.request("member");
    await waiting;
    await f.admin.query(
      "UPDATE rally_auth.grants SET consent=false,version='v2' WHERE org_id='org-a'",
    );
    release();
    assert.equal((await response).status, 401);
    assert.equal((await b.request("member")).status, 401);
  },
);
run(
  "withdrawal, credential/session/pending expiry and bounded cleanup",
  async (f) => {
    const b = await f.browser();
    await b.login();
    assert.equal((await b.post("withdraw")).status, 200);
    assert.equal(
      (
        await f.admin.query(
          "SELECT FROM rally_auth.credentials WHERE org_id='org-a'",
        )
      ).rowCount,
      0,
    );
    assert.equal((await b.request("member")).status, 401);
    const other = await f.browser("church-b");
    await other.login();
    const pending = await other.start();
    f.advance(600001);
    assert.equal((await other.callback(pending)).status, 403);
    assert.equal((await other.request("session")).status, 401);
    await pruneExpired(f.store, "org-b", f.clock);
    assert.equal(
      (
        await f.admin.query(
          "SELECT FROM rally_auth.sessions WHERE org_id='org-b'",
        )
      ).rowCount,
      0,
    );
  },
);
run(
  "organization/purpose/record credential substitution cannot decrypt or leak",
  async (f) => {
    const a = await f.browser(),
      b = await f.browser("church-b");
    await a.login();
    await b.login();
    const rows = (
      await f.admin.query(
        "SELECT * FROM rally_auth.credentials ORDER BY org_id",
      )
    ).rows;
    await f.admin.query(
      "UPDATE rally_auth.credentials SET envelope=$1 WHERE org_id=$2",
      [rows[1].envelope, "org-a"],
    );
    const r = await a.request("member");
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), { state: "unavailable" });
    assert.equal(f.reads, 0);
    const e = await f.vault.seal("org-a", "oauth", "one", {
      secret: "synthetic",
    });
    for (const [org, purpose, id] of [
      ["org-b", "oauth", "one"],
      ["org-a", "credential", "one"],
      ["org-a", "oauth", "two"],
    ])
      await assert.rejects(f.vault.open(org, purpose, id, e));
  },
);
run(
  "failed SQL commit rolls back credential creation and redemption",
  async (f) => {
    const b = await f.browser();
    await f.admin.query(
      "CREATE FUNCTION rally_auth.fixture_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$; CREATE TRIGGER fixture_failure BEFORE INSERT ON rally_auth.sessions FOR EACH ROW EXECUTE FUNCTION rally_auth.fixture_failure()",
    );
    assert.equal((await b.login()).status, 503);
    assert.equal(
      (await f.admin.query("SELECT FROM rally_auth.credentials")).rowCount,
      0,
    );
    assert.equal(
      (await f.admin.query("SELECT FROM rally_auth.redemptions")).rowCount,
      0,
    );
  },
);
run(
  "CSRF/origin/method/body boundaries reject before provider exchange",
  async (f) => {
    const b = await f.browser();
    await b.context();
    for (const opts of [
      { headers: { origin: "https://attacker.invalid" } },
      { headers: { "x-csrf-token": token() } },
      { headers: { "content-type": "text/plain" } },
      { body: JSON.stringify({ organizationId: "org-b", role: "leader" }) },
    ])
      assert.ok((await b.post("auth/login", opts)).status >= 400);
    assert.equal((await b.request("auth/login")).status, 405);
    assert.equal(
      (
        await b.request("auth/context", {
          headers: { "sec-fetch-site": "cross-site" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await b.post("auth/login", { body: "x".repeat(3000) })).status,
      413,
    );
    assert.equal(f.requests.filter((p) => p === "/token").length, 0);
  },
);
test("activation rejects unverified inheritance, production, live data or wrong context/origin", () => {
  assert.throws(() => assertStagingActivation({}));
  const good = {
    origin: "https://rally-one-staging.netlify.app",
    context: "branch-deploy",
    businessEnvironment: "staging",
    siteId: "11111111-1111-4111-8111-111111111111",
    approvedStagingSiteId: "11111111-1111-4111-8111-111111111111",
    branch: "rally-one/develop",
    actualCommit: "a".repeat(40),
    syntheticOnly: true,
    sharedInheritanceVerified: true,
    durableStoreApproved: true,
    keyCustodyApproved: true,
    deploymentAuthorization: "reviewed-synthetic-only",
    approvedCommit: "a".repeat(40),
  };
  assert.ok(assertStagingActivation(good));
  assert.ok(assertStagingActivation({ ...good, context: "production" }));
  for (const patch of [
    { sharedInheritanceVerified: false },
    { production: true },
    { liveData: true },
    { origin: "https://production.invalid" },
    { context: "deploy-preview" },
    { actualCommit: "b".repeat(40) },
    { siteId: "22222222-2222-4222-8222-222222222222" },
    { branch: "main" },
  ])
    assert.throws(() => assertStagingActivation({ ...good, ...patch }));
});
run(
  "registry edits invalidate sessions automatically without a manual version bump",
  async (f) => {
    const b = await f.browser();
    await b.login();
    await f.admin.query(
      "UPDATE rally_auth.grants SET group_id='new-approved-group' WHERE org_id='org-a'",
    );
    const reads = f.reads;
    assert.equal((await b.request("member")).status, 401);
    assert.equal(f.reads, reads);
  },
);
run(
  "mapped token role claims cannot elevate the server-approved role",
  async (f) => {
    const b = await f.browser();
    f.setBehavior({ claims: { roles: ["owner", "admin"], role: "leader" } });
    assert.equal((await b.login()).status, 303);
    assert.equal((await (await b.request("session")).json()).role, "member");
  },
);
run(
  "provider outage is unavailable, and a stalled member read is bounded without cached private data",
  async (f) => {
    const b = await f.browser();
    f.setBehavior({ outage: true });
    assert.equal((await b.login()).status, 503);
    assert.equal((await b.login()).status, 303);
    let release;
    const blocked = new Promise((r) => (release = r));
    f.setReadHook(() => blocked);
    const start = Date.now(),
      r = await b.request("member");
    assert.equal((await r.json()).state, "unavailable");
    assert.ok(Date.now() - start < 2000);
    assert.equal(r.headers.get("cache-control"), "no-store, private");
    release();
  },
);
run(
  "mock provider enforces PKCE and exact redirect during real library code exchange",
  async (f) => {
    const b = await f.browser();
    for (const patch of [
      { code_verifier: token() },
      { redirect_uri: f.origin + "/wrong-callback" },
    ]) {
      const callback = await b.start();
      const code = new URL(callback).searchParams.get("code"),
        row = (
          await f.admin.query(
            "SELECT * FROM rally_auth.pending WHERE org_id='org-a'",
          )
        ).rows[0],
        tx = await f.vault.open("org-a", "oauth", row.state_hash, row.envelope);
      const r = await f.fetch(f.issuer + "/token", {
        method: "POST",
        headers: {
          authorization:
            "Basic " +
            Buffer.from("fixture-a:synthetic-fixture-a").toString("base64"),
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          code_verifier: tx.verifier,
          redirect_uri: f.origin + "/api/organizations/church-a/auth/callback",
          ...patch,
        }),
      });
      assert.equal(r.status, 400);
      assert.equal((await b.callback(callback)).status, 403);
    }
    assert.equal(
      (await f.admin.query("SELECT FROM rally_auth.sessions")).rowCount,
      0,
    );
  },
);
run(
  "backward clock and idle expiry deny sessions; passive inspection never extends idle",
  async (f) => {
    const b = await f.browser();
    await b.login();
    f.advance(-1);
    assert.equal((await b.request("session")).status, 401);
    f.advance(2);
    assert.equal((await b.request("session")).status, 401);
    await b.login();
    await f.admin.query(
      "UPDATE rally_auth.sessions SET created=$1,last_seen=$2,expires=$3 WHERE org_id='org-a'",
      [f.clock - 1800000, f.clock - 1799999, f.clock + 100000],
    );
    assert.equal((await b.request("session")).status, 200);
    f.advance(2);
    assert.equal((await b.request("session")).status, 401);
  },
);
test("key resolver deadline retains physical capacity until uncooperative work settles", async () => {
  const { createVault } = await import("../src/primitives.mjs");
  let calls = 0,
    release;
  const waiting = new Promise((r) => (release = r));
  const vault = createVault(
    async () => {
      calls++;
      await waiting;
      return { id: "key1", bytes: Buffer.alloc(32, 1) };
    },
    { deadlineMs: 20, maxConcurrent: 1 },
  );
  await assert.rejects(vault.seal("org-a", "oauth", "x", {}), /deadline/);
  await assert.rejects(vault.seal("org-a", "oauth", "y", {}), /capacity/);
  assert.equal(calls, 1);
  release();
});
test("database configuration cannot silently inherit credentials or disable remote TLS", async () => {
  const { createStore } = await import("../src/postgres.mjs");
  assert.throws(() => createStore({}), /Explicit isolated/);
  assert.throws(
    () =>
      createStore({
        connectionString: "postgresql://u:p@db.example.invalid/data",
      }),
    /TLS/,
  );
  assert.throws(
    () =>
      createStore({
        connectionString: "postgresql://u:p@localhost/data?sslmode=disable",
      }),
    /TLS/,
  );
});
run(
  "OIDC cancellation propagates to TLS exchange without aborting another browser flow",
  async (f) => {
    const { ProviderUnavailable } = await import("../src/oidc.mjs");
    let release, entered;
    const paused = new Promise((r) => (release = r)),
      waiting = new Promise((r) => (entered = r));
    f.setBehavior({
      pause: async () => {
        entered();
        await paused;
      },
    });
    const a = await f.browser(),
      first = await a.start(),
      state = new URL(first).searchParams.get("state");
    const row = (
        await f.admin.query(
          "SELECT * FROM rally_auth.pending WHERE state_hash=$1",
          [hash(state)],
        )
      ).rows[0],
      tx = await f.vault.open("org-a", "oauth", row.state_hash, row.envelope),
      controller = new AbortController();
    const work = f.organizations[0].oidc.exchange({
      url: first,
      state,
      nonce: tx.nonce,
      verifier: tx.verifier,
      signal: controller.signal,
    });
    await waiting;
    const b = await f.browser(),
      second = await b.start(),
      otherState = new URL(second).searchParams.get("state"),
      otherRow = (
        await f.admin.query(
          "SELECT * FROM rally_auth.pending WHERE state_hash=$1",
          [hash(otherState)],
        )
      ).rows[0],
      otherTx = await f.vault.open(
        "org-a",
        "oauth",
        otherRow.state_hash,
        otherRow.envelope,
      );
    assert.equal(
      (
        await f.organizations[0].oidc.exchange({
          url: second,
          state: otherState,
          nonce: otherTx.nonce,
          verifier: otherTx.verifier,
        })
      ).claims.sub,
      "synthetic-sam",
    );
    const at = Date.now();
    controller.abort();
    try {
      await assert.rejects(work, ProviderUnavailable);
      assert.ok(Date.now() - at < 1000);
    } finally {
      release();
    }
  },
);
test("Netlify seam rechecks trusted site/branch/commit and actual request origin per request", async () => {
  const { createNetlifyHandler } = await import("../src/deployment.mjs");
  let calls = 0;
  const id = "11111111-1111-4111-8111-111111111111",
    commit = "a".repeat(40),
    manifest = {
      origin: "https://rally-one-staging.netlify.app",
      businessEnvironment: "staging",
      siteId: id,
      approvedStagingSiteId: id,
      context: "production",
      branch: "rally-one/develop",
      actualCommit: commit,
      approvedCommit: commit,
      syntheticOnly: true,
      sharedInheritanceVerified: true,
      durableStoreApproved: true,
      keyCustodyApproved: true,
      deploymentAuthorization: "reviewed-synthetic-deployment",
    };
  const handler = createNetlifyHandler({
    app: {
      handle: () => {
        calls++;
        return new Response("synthetic");
      },
    },
    manifest,
    clientKeyForContext: () => token(),
    deploymentForContext: (c) => c,
  });
  const good = {
    siteId: id,
    branch: "rally-one/develop",
    context: "production",
    commit,
  };
  assert.equal(
    (
      await handler(
        new Request(manifest.origin + "/api/organizations/a/session"),
        good,
      )
    ).status,
    200,
  );
  for (const patch of [
    { siteId: "other" },
    { branch: "main" },
    { commit: "b".repeat(40) },
  ])
    assert.equal(
      (
        await handler(
          new Request(manifest.origin + "/api/organizations/a/session"),
          { ...good, ...patch },
        )
      ).status,
      503,
    );
  assert.equal(
    (
      await handler(
        new Request("https://production.invalid/api/organizations/a/session"),
        good,
      )
    ).status,
    503,
  );
  assert.equal(calls, 1);
});

import https from "node:https";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import pg from "pg";
import { Agent, fetch } from "undici";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { createStore } from "../src/postgres.mjs";
import { createVault, hash, token } from "../src/primitives.mjs";
import { createOidcAdapter } from "../src/oidc.mjs";
import { createService } from "../src/service.mjs";
import { createNodeHandler } from "../src/node-http.mjs";
const listen = (s) =>
  new Promise((r) => s.listen(0, () => r(s.address().port)));
export async function fixture() {
  if (!process.env.RALLY_TEST_PG_URL)
    throw Error(
      "Synthetic PostgreSQL test URL required; never point at a shared/live database",
    );
  const testUrl = new URL(process.env.RALLY_TEST_PG_URL);
  if (
    !["127.0.0.1", "localhost"].includes(testUrl.hostname) ||
    testUrl.pathname !== "/rally_auth_test" ||
    testUrl.username !== "rally_test"
  )
    throw Error(
      "Only disposable loopback rally_auth_test database is permitted",
    );
  const directory = await mkdtemp(join(tmpdir(), "rally-auth-test-"));
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      join(directory, "key.pem"),
      "-out",
      join(directory, "cert.pem"),
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ],
    { stdio: "ignore" },
  );
  const cert = await readFile(join(directory, "cert.pem")),
    key = await readFile(join(directory, "key.pem")),
    dispatcher = new Agent({ connect: { ca: cert } });
  const admin = new pg.Pool({
    connectionString: process.env.RALLY_TEST_PG_URL,
  });
  // This database is explicitly disposable and synthetic. The migration itself
  // contains no drop/reset and is never run by an application startup path.
  await admin.query("DROP SCHEMA IF EXISTS rally_auth CASCADE");
  await admin.query(
    await readFile(new URL("../sql/001-auth.sql", import.meta.url), "utf8"),
  );
  await admin.query(
    "DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='rally_synthetic_app') THEN CREATE ROLE rally_synthetic_app LOGIN PASSWORD 'synthetic-test-only' NOSUPERUSER NOBYPASSRLS IN ROLE rally_backend; END IF; END $$",
  );
  const appUrl = new URL(process.env.RALLY_TEST_PG_URL);
  appUrl.username = "rally_synthetic_app";
  appUrl.password = "synthetic-test-only";
  const store = createStore({ connectionString: appUrl.href }),
    secondStore = createStore({ connectionString: appUrl.href });
  const signing = await generateKeyPair("RS256"),
    other = await generateKeyPair("RS256"),
    jwk = {
      ...(await exportJWK(signing.publicKey)),
      kid: "fixture-key",
      use: "sig",
      alg: "RS256",
    };
  const codes = new Map(),
    requests = [];
  let behavior = {},
    origin,
    issuer,
    readHook = null,
    clock = Date.now(),
    lastTokenChecks;
  const provider = https.createServer({ cert, key }, async (req, res) => {
    const url = new URL(req.url, issuer);
    requests.push(url.pathname);
    if (url.pathname === "/jwks") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    if (url.pathname === "/authorize") {
      const code = token(),
        b = { ...behavior };
      behavior = {};
      const p = url.searchParams;
      codes.set(code, {
        nonce: p.get("nonce"),
        challenge: p.get("code_challenge"),
        client: p.get("client_id"),
        redirect: p.get("redirect_uri"),
        behavior: b,
      });
      res.writeHead(302, {
        Location:
          p.get("redirect_uri") +
          "?code=" +
          code +
          "&state=" +
          p.get("state") +
          "&iss=" +
          encodeURIComponent(issuer),
      });
      res.end();
      return;
    }
    if (url.pathname === "/token") {
      let body = "";
      for await (const c of req) body += c;
      const p = new URLSearchParams(body),
        code = p.get("code"),
        saved = codes.get(code);
      codes.delete(code);
      const decoded = Buffer.from(
        (req.headers.authorization || "").split(" ")[1] || "",
        "base64",
      )
        .toString()
        .split(":");
      const user = decodeURIComponent((decoded[0] || "").replace(/\+/g, " ")),
        secret = decodeURIComponent((decoded[1] || "").replace(/\+/g, " "));
      lastTokenChecks = {
        code: !!saved,
        basic:
          !!saved &&
          user === saved.client &&
          secret === "synthetic-" + saved.client,
        redirect: !!saved && p.get("redirect_uri") === saved.redirect,
        pkce:
          !!saved &&
          createHash("sha256")
            .update(p.get("code_verifier") || "")
            .digest("base64url") === saved.challenge,
      };
      if (!Object.values(lastTokenChecks).every(Boolean)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end('{"error":"invalid_grant"}');
        return;
      }

      const b = saved.behavior;
      if (b.pause) await b.pause();
      if (b.outage) {
        res.writeHead(503);
        res.end();
        return;
      }
      const claims = {
        sub: "synthetic-sam",
        iss: issuer,
        aud: saved.client,
        iat: Math.floor(clock / 1000),
        exp: Math.floor(clock / 1000) + 600,
        nonce: saved.nonce,
        organization_id: saved.client === "fixture-a" ? 101 : 202,
        ...b.claims,
      };
      const jwt = await new SignJWT(claims)
        .setProtectedHeader({ alg: "RS256", kid: "fixture-key" })
        .sign(b.badSignature ? other.privateKey : signing.privateKey);
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          id_token: jwt,
          access_token: "synthetic-provider-access-" + saved.client,
          refresh_token: "synthetic-provider-refresh-" + saved.client,
          token_type: "Bearer",
          expires_in: 900,
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  const providerPort = await listen(provider);
  issuer = "https://localhost:" + providerPort;
  const keys = new Map();
  const vault = createVault(async (org, purpose, kid) => {
    const name = org + ":" + purpose;
    if (!keys.has(name)) keys.set(name, { id: "key1", bytes: randomBytes(32) });
    const k = keys.get(name);
    if (kid && kid !== k.id) throw Error("Unknown key");
    return k;
  });
  let app;
  const server = https.createServer({ cert, key }, (req, res) => app(req, res));
  const port = await listen(server);
  origin = "https://127.0.0.1:" + port;
  const organizations = ["a", "b"].map((n, i) => ({
    id: "org-" + n,
    slug: "church-" + n,
    providerOrg: String(i === 0 ? 101 : 202),
    oidc: createOidcAdapter({
      metadata: {
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        jwks_uri: issuer + "/jwks",
        response_types_supported: ["code"],
        id_token_signing_alg_values_supported: ["RS256"],
      },
      clientId: "fixture-" + n,
      clientSecret: "synthetic-fixture-" + n,
      redirectUri: origin + "/api/organizations/church-" + n + "/auth/callback",
      fetch: (u, o) => fetch(u, { ...o, dispatcher }),
    }),
  }));
  for (const o of organizations) {
    await admin.query("INSERT INTO rally_auth.organizations VALUES($1,$2)", [
      o.id,
      o.slug,
    ]);
    await admin.query(
      "INSERT INTO rally_auth.grants VALUES($1,$2,$3,$4,$5,$6,$7,'v1',$8,'groups:read',true,true,true)",
      [
        o.id,
        "grant-" + o.slug,
        issuer,
        "synthetic-sam",
        o.providerOrg,
        "person-" + o.slug,
        "group-" + o.slug,
        o.slug === "church-a" ? "member" : "leader",
      ],
    );
  }
  let reads = 0;
  const readMember = async (auth, credentials) => {
    reads++;
    if (readHook) await readHook(auth);
    return {
      state: "ready",
      organizationId: auth.organizationId,
      subject: auth.subject,
      membership: {
        organizationId: auth.organizationId,
        subject: auth.subject,
        active: true,
        role: auth.role,
      },
      group: { name: "Synthetic " + auth.organizationId },
      nextGathering: null,
      checkedAt: new Date(clock).toISOString(),
      private: "never projected",
      providerToken: credentials.access_token,
    };
  };
  const config = {
    store,
    vault,
    organizations,
    origin,
    now: () => clock,
    readMember,
    readDeadlineMs: 100,
  };
  let service = createService(config);
  app = createNodeHandler(service, { origin, rateKey: randomBytes(32) });
  async function browser(org = "church-a") {
    const jar = new Map();
    let csrf;
    const request = async (path, options = {}) => {
      const headers = {
        cookie: [...jar].map(([k, v]) => k + "=" + v).join("; "),
        ...options.headers,
      };
      const response = await fetch(
        origin + "/api/organizations/" + org + "/" + path,
        { redirect: "manual", ...options, headers, dispatcher },
      );
      for (const c of response.headers.getSetCookie()) {
        const pair = c.split(";")[0],
          i = pair.indexOf("=");
        jar.set(pair.slice(0, i), pair.slice(i + 1));
      }
      return response;
    };
    const context = async () => {
      const r = await request("auth/context");
      const d = await r.json();
      csrf = d.csrfToken;
      return r;
    };
    const post = (path, options = {}) =>
      request(path, {
        method: "POST",
        body: "{}",
        ...options,
        headers: {
          origin,
          "content-type": "application/json",
          "x-csrf-token": csrf,
          ...options.headers,
        },
      });
    const start = async () => {
      await context();
      const r = await post("auth/login");
      const d = await r.json();
      if (!d.authorizationUrl)
        throw Error("Synthetic login failed: " + r.status);
      const provider = await fetch(d.authorizationUrl, {
        dispatcher,
        redirect: "manual",
      });
      return provider.headers.get("location");
    };
    const callback = (url) => request("auth/callback" + new URL(url).search);
    const login = async () => callback(await start());
    return {
      jar,
      request,
      context,
      post,
      start,
      callback,
      login,
      get csrf() {
        return csrf;
      },
    };
  }
  return {
    origin,
    issuer,
    cert,
    dispatcher,
    store,
    secondStore,
    admin,
    vault,
    organizations,
    requests,
    browser,
    fetch: (u, o) => fetch(u, { ...o, dispatcher }),
    setBehavior: (b) => {
      behavior = b;
    },
    setReadHook: (f) => {
      readHook = f;
    },
    get reads() {
      return reads;
    },
    get lastTokenChecks() {
      return lastTokenChecks;
    },
    get clock() {
      return clock;
    },
    advance: (ms) => {
      clock += ms;
    },
    replaceService: () => {
      service = createService({ ...config, store: secondStore });
      app = createNodeHandler(service, { origin, rateKey: randomBytes(32) });
    },
    useBothInstances: () => {
      const rateKey = randomBytes(32);
      const handlers = [store, secondStore].map((database) =>
        createNodeHandler(createService({ ...config, store: database }), {
          origin,
          rateKey,
        }),
      );
      let count = 0;
      app = (request, response) => handlers[count++ % 2](request, response);
    },
    async close() {
      server.closeAllConnections();
      provider.closeAllConnections();
      await store.close();
      await secondStore.close();
      await admin.end();
      await dispatcher.close();
      await Promise.all([
        new Promise((r) => server.close(r)),
        new Promise((r) => provider.close(r)),
      ]);
      await rm(directory, { recursive: true, force: true });
    },
  };
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { Agent, fetch as tlsFetch } from "undici";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import {
  createOperatorReader,
  PROFILE,
  ORIGIN,
  CALLBACK,
} from "../operator/pco-reader.mjs";
import {
  validateApproval,
  privateFile,
  startOperator,
} from "../operator/preflight.mjs";
const rel = (type, id) => ({ data: { type, id } });
const claims = () => ({
  iss: ORIGIN,
  aud: "test-client",
  sub: "oidc-sub-is-not-person",
  organization_id: 550330,
  exp: Math.floor(Date.now() / 1000) + 3600,
});
function data() {
  return {
    "/groups/v2": {
      data: {
        type: "Organization",
        id: "550330",
        attributes: { time_zone: "America/Denver" },
      },
    },
    "/groups/v2/me": {
      data: {
        type: "Person",
        id: "71234001",
        attributes: {
          permissions: "member",
          email_addresses: ["do-not-return"],
        },
      },
    },
    "/groups/v2/groups/3297653/my_membership": {
      data: {
        type: "Membership",
        id: "888",
        attributes: { role: "member" },
        relationships: {
          person: rel("Person", "71234001"),
          group: rel("Group", "3297653"),
        },
      },
    },
    "/groups/v2/groups/3297653": {
      data: {
        type: "Group",
        id: "3297653",
        attributes: { name: "Wednesday Crew", archived_at: null },
      },
    },
    "/groups/v2/events/58587646": {
      data: {
        type: "Event",
        id: "58587646",
        attributes: {
          name: "Wednesday Crew Gathering",
          starts_at: PROFILE.startsAt,
          ends_at: PROFILE.endsAt,
          canceled: false,
          canceled_at: null,
          rsvps_enabled: true,
        },
        relationships: { group: rel("Group", "3297653") },
      },
    },
    "/groups/v2/events/58587646/rsvps?per_page=25&offset=0": {
      data: [
        {
          type: "RSVP",
          id: "777",
          attributes: { response: "not_sent" },
          relationships: {
            person: rel("Person", "71234001"),
            event: rel("Event", "58587646"),
            group: rel("Group", "3297653"),
          },
        },
      ],
      links: { next: null },
    },
  };
}
function setup(mutate = () => {}) {
  const bodies = data();
  mutate(bodies);
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, options });
    const body = bodies[new URL(url).pathname + new URL(url).search];
    assert.ok(body, "No arbitrary URL");
    return body instanceof Response
      ? body
      : new Response(JSON.stringify(body), {
          headers: { "content-type": "application/json" },
        });
  };
  return {
    bodies,
    requests,
    fetch,
    reader: createOperatorReader({ fetch, clientId: "test-client" }),
  };
}
test("operator GET proof preserves canonical ID distinction, date/role/RSVP and no secret fields", async () => {
  const f = setup(),
    r = await f.reader({ claims: claims(), accessToken: "synthetic-access" });
  assert.equal(r.state, "verified_read");
  assert.equal(r.canonicalPersonId, "71234001");
  assert.notEqual(r.verifiedSubject, r.canonicalPersonId);
  assert.equal(r.rsvp.response, "not_sent");
  assert.equal(f.requests.length, 7);
  assert.equal(r.event.timeZone, "America/Denver");
  assert.equal(r.sessionIssued, false);
  assert.doesNotMatch(
    JSON.stringify(r),
    /synthetic-access|do-not-return|email_addresses/,
  );
  for (const { url, options } of f.requests) {
    assert.equal(options.method, "GET");
    assert.equal(new URL(url).origin, ORIGIN);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["X-PCO-API-Version"], "2026-11-10");
    assert.match(options.headers["User-Agent"], /RallyOne/);
    assert.ok(!url.includes("synthetic-access"));
  }
});
for (const [label, mutate] of [
  ["wrong org", (d) => (d["/groups/v2"].data.id = "1")],
  [
    "noncanonical AC person identifier",
    (d) => (d["/groups/v2/me"].data.id = "AC206307507"),
  ],
  [
    "elevated actor",
    (d) => (d["/groups/v2/me"].data.attributes.permissions = "administrator"),
  ],
  [
    "wrong member person",
    (d) =>
      (d["/groups/v2/groups/3297653/my_membership"].data.relationships.person =
        rel("Person", "999")),
  ],
  [
    "wrong event group",
    (d) =>
      (d["/groups/v2/events/58587646"].data.relationships.group = rel(
        "Group",
        "999",
      )),
  ],
  [
    "wrong UTC date",
    (d) =>
      (d["/groups/v2/events/58587646"].data.attributes.starts_at =
        "2026-12-02T18:30:00Z"),
  ],
  [
    "canceled event",
    (d) => (d["/groups/v2/events/58587646"].data.attributes.canceled = true),
  ],
  [
    "another roster member",
    (d) =>
      d["/groups/v2/events/58587646/rsvps?per_page=25&offset=0"].data.push({
        type: "RSVP",
        id: "123",
      }),
  ],
  [
    "incomplete roster",
    (d) =>
      (d["/groups/v2/events/58587646/rsvps?per_page=25&offset=0"].links.next =
        "https://attacker.invalid"),
  ],
  [
    "wrong RSVP person",
    (d) =>
      (d[
        "/groups/v2/events/58587646/rsvps?per_page=25&offset=0"
      ].data[0].relationships.person = rel("Person", "999")),
  ],
])
  test("operator rejects " + label, async () => {
    const f = setup(mutate);
    assert.equal(
      (await f.reader({ claims: claims(), accessToken: "synthetic" })).state,
      "unavailable_or_restricted",
    );
  });
test("wrong verified claim denies before transport; no subject/person assumption", async () => {
  const f = setup();
  assert.equal(
    (
      await f.reader({
        claims: { ...claims(), organization_id: 1 },
        accessToken: "synthetic",
      })
    ).state,
    "unavailable_or_restricted",
  );
  assert.equal(f.requests.length, 0);
});
test("RSVP forbidden or absent stays explicit; does not invent not_sent", async () => {
  for (const code of [403, 404, 0]) {
    const f = setup((d) => {
      d["/groups/v2/events/58587646/rsvps?per_page=25&offset=0"] = code
        ? new Response("", { status: code })
        : { data: [], links: {} };
    });
    const r = await f.reader({ claims: claims(), accessToken: "synthetic" });
    assert.equal(r.state, "verified_read");
    assert.equal(r.rsvp.state, code ? "not_exposed" : "not_returned");
    assert.equal(r.rsvp.response, undefined);
    assert.equal(f.requests.length, 7);
  }
});
test("membership revoked at final recheck denies all output", async () => {
  const f = setup();
  let n = 0;
  const reader = createOperatorReader({
    clientId: "test-client",
    fetch: async (u, o) => {
      if (u.endsWith("/my_membership") && ++n === 2)
        return Response.json({ data: null });
      return f.fetch(u, o);
    },
  });
  assert.equal(
    (await reader({ claims: claims(), accessToken: "synthetic" })).state,
    "unavailable_or_restricted",
  );
});
test("read deadline aborts transport and prevents additional calls", async () => {
  let seen, release;
  const reader = createOperatorReader({
    clientId: "test-client",
    deadlineMs: 20,
    fetch: async (u, o) => {
      seen = o.signal;
      return new Promise((r) => {
        release = r;
      });
    },
  });
  const r = await reader({ claims: claims(), accessToken: "synthetic" });
  assert.equal(r.state, "unavailable_or_restricted");
  assert.equal(seen.aborted, true);
  release(Response.json(data()["/groups/v2"]));
});
test("private files and approval are explicit; rejected config starts no service", async () => {
  assert.throws(() => validateApproval({}));
  const dir = await mkdtemp(join(tmpdir(), "rally-operator-files-"));
  try {
    const p = join(dir, "config");
    await writeFile(p, "{}", { mode: 0o600 });
    assert.equal(await privateFile(p), "{}");
    await chmod(p, 0o644);
    await assert.rejects(privateFile(p));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("real loopback HTTPS callback reuses signed OIDC/JWKS, browser binding, one-shot and private proof", async () => {
  const dir = await mkdtemp(join(tmpdir(), "rally-operator-tls-"));
  let running, agent;
  try {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-keyout",
        join(dir, "key"),
        "-out",
        join(dir, "cert"),
        "-days",
        "1",
        "-subj",
        "/CN=127.0.0.1",
        "-addext",
        "subjectAltName=IP:127.0.0.1",
      ],
      { stdio: "ignore" },
    );
    const certificate = await readFile(join(dir, "cert")),
      key = await readFile(join(dir, "key"));
    agent = new Agent({ connect: { ca: certificate } });
    const pair = await generateKeyPair("RS256"),
      jwk = {
        ...(await exportJWK(pair.publicKey)),
        kid: "test-key",
        alg: "RS256",
        use: "sig",
      };
    let nonce, result, localUrl;
    const f = setup();
    let exchanges = 0;
    const metadata = {
      issuer: ORIGIN,
      authorization_endpoint: ORIGIN + "/oauth/authorize",
      token_endpoint: ORIGIN + "/oauth/token",
      jwks_uri: ORIGIN + "/oauth/discovery/keys",
      userinfo_endpoint: ORIGIN + "/oauth/userinfo",
      revocation_endpoint: ORIGIN + "/oauth/revoke",
      scopes_supported: ["openid", "groups"],
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      response_modes_supported: ["query"],
      code_challenge_methods_supported: ["S256"],
      id_token_signing_alg_values_supported: ["RS256"],
      token_endpoint_auth_methods_supported: ["client_secret_basic"],
      claims_supported: ["iss", "sub", "aud", "exp", "iat", "organization_id"],
    };
    const config = {
      credentialUseApproved: true,
      authenticatedReadApproved: true,
      organizationId: "550330",
      callback: CALLBACK,
      authorizationReference: "synthetic-test-only",
      clientId: "test-client",
      clientSecretFile: "unused",
      tlsCertificateFile: "unused",
      tlsPrivateKeyFile: "unused",
    };
    const fetch = async (u, o) => {
      if (String(u).endsWith("/oauth/discovery/keys"))
        return Response.json({ keys: [jwk] });
      if (String(u).endsWith("/oauth/token")) {
        exchanges++;
        assert.equal(o.method, "POST");
        assert.match(o.headers["User-Agent"], /RallyOne/);
        const params = new URLSearchParams(o.body);
        assert.equal(params.get("redirect_uri"), CALLBACK);
        assert.ok(params.get("code_verifier"));
        const id_token = await new SignJWT({ organization_id: 550330, nonce })
          .setProtectedHeader({ alg: "RS256", kid: "test-key" })
          .setIssuer(ORIGIN)
          .setAudience("test-client")
          .setSubject("different-oidc-id")
          .setIssuedAt()
          .setExpirationTime("1h")
          .sign(pair.privateKey);
        return Response.json({
          id_token,
          access_token: "synthetic-access",
          token_type: "Bearer",
          expires_in: 3600,
        });
      }
      return f.fetch(String(u), o);
    };
    running = await startOperator({
      config,
      secret: "synthetic-only",
      certificate,
      key,
      metadata,
      fetch,
      onAuthorizationUrl: (u) => {
        localUrl = u;
      },
      onResult: (r) => {
        result = r;
      },
    });
    const start = await tlsFetch(localUrl, {
      dispatcher: agent,
      redirect: "manual",
    });
    const auth = new URL(start.headers.get("location"));
    assert.equal(auth.searchParams.get("prompt"), "select_account");
    nonce = auth.searchParams.get("nonce");
    const state = auth.searchParams.get("state");
    const cookie = start.headers.getSetCookie()[0].split(";")[0];
    assert.match(
      start.headers.getSetCookie()[0],
      /Secure; HttpOnly; SameSite=Lax/,
    );
    const cb = CALLBACK + "?code=synthetic-code&state=" + state;
    assert.equal((await tlsFetch(cb, { dispatcher: agent })).status, 403);
    assert.equal(exchanges, 0);
    const done = await tlsFetch(cb, {
      dispatcher: agent,
      redirect: "manual",
      headers: { cookie },
    });
    assert.equal(done.status, 303);
    assert.equal(
      done.headers.get("location"),
      "https://127.0.0.1:8743/complete",
    );
    assert.equal(
      (
        await tlsFetch(cb, {
          dispatcher: agent,
          redirect: "manual",
          headers: { cookie },
        })
      ).status,
      403,
    );
    const final = await tlsFetch(done.headers.get("location"), {
      dispatcher: agent,
    });
    assert.equal(final.status, 200);
    assert.equal(result.state, "verified_read");
    assert.equal(result.sessionIssued, false);
    assert.equal(exchanges, 1);
    assert.equal(f.requests.length, 7);
    assert.doesNotMatch(
      await final.text(),
      /different-oidc-id|synthetic-access|71234001/,
    );
  } finally {
    running?.close();
    await agent?.close();
    await rm(dir, { recursive: true, force: true });
  }
});

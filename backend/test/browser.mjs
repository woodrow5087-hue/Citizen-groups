import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fixture } from "./fixture.mjs";
const { chromium } = createRequire(
  new URL("../../package.json", import.meta.url),
)("playwright");
const f = await fixture(),
  browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true }),
    p = await ctx.newPage();
  const endpoint = f.origin + "/api/organizations/church-a/";
  const response = await ctx.request.get(endpoint + "auth/context"),
    data = await response.json();
  assert.equal(data.state, "ready");
  const login = await ctx.request.post(endpoint + "auth/login", {
    data: {},
    headers: { origin: f.origin, "x-csrf-token": data.csrfToken },
  });
  assert.equal(login.status(), 200);
  const { authorizationUrl } = await login.json();
  // Actual cross-site localhost issuer -> 127.0.0.1 BFF top-level TLS callback.
  await p.goto(authorizationUrl);
  assert.equal(
    new URL(p.url()).pathname,
    "/api/organizations/church-a/session",
  );
  assert.equal(
    JSON.parse(await p.locator("body").innerText()).state,
    "authenticated",
  );
  const cookies = await ctx.cookies(f.origin);
  for (const c of cookies) {
    assert.equal(c.secure, true);
    assert.equal(c.httpOnly, true);
    assert.equal(c.sameSite, "Lax");
    assert.equal(c.path, "/");
  }
  assert.equal(await p.evaluate(() => document.cookie), "");
  assert.deepEqual(
    await p.evaluate(() => [localStorage.length, sessionStorage.length]),
    [0, 0],
  );
  const member = await ctx.request.get(endpoint + "member");
  assert.equal((await member.json()).state, "ready");
  await p.reload();
  assert.equal(
    JSON.parse(await p.locator("body").innerText()).state,
    "authenticated",
  );
  const csrf = (await (await ctx.request.get(endpoint + "auth/context")).json())
    .csrfToken;
  const logout = await ctx.request.post(endpoint + "logout", {
    data: {},
    headers: { origin: f.origin, "x-csrf-token": csrf },
  });
  assert.equal(logout.status(), 200);
  assert.equal((await ctx.request.get(endpoint + "member")).status(), 401);
  await ctx.close();
  console.log(
    "HTTPS browser OAuth: cross-site callback, Secure/HttpOnly/Lax host cookies, no web storage, reload, minimized member read and logout PASS",
  );
} finally {
  await browser.close();
  await f.close();
}

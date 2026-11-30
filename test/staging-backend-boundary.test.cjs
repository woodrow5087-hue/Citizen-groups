"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
test("staging backend remains server-only and cannot auto-enable through static or Netlify publication", () => {
  const root = path.resolve(__dirname, "..");
  for (const file of [
    "foundation2/index.html",
    "foundation2/app.js",
    "scripts/build.cjs",
    "netlify.toml",
  ])
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, file), "utf8"),
      /backend\/src|staging-backend|rally_auth|openid-client/,
    );
  assert.equal(fs.existsSync(path.join(root, "netlify/functions")), false);
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "backend/package.json"), "utf8"))
      .private,
    true,
  );
  for (const file of fs.readdirSync(path.join(root, "backend/src")))
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, "backend/src", file), "utf8"),
      /process\.env/,
      "No implicit inherited runtime environment configuration",
    );
});

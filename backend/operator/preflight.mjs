// Nothing starts on import. Real execution requires an explicit local approval file.
import https from "node:https";
import { lstat, open } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createOidcAdapter } from "../src/oidc.mjs";
import { token, equal, boundedBody } from "../src/primitives.mjs";
import { checkDiscovery } from "../../pilot/e7c-provider-profile.cjs";
import { createOperatorReader, ORIGIN, CALLBACK } from "./pco-reader.mjs";
export async function privateFile(path, max = 65536) {
  const st = await lstat(path);
  if (
    !st.isFile() ||
    st.isSymbolicLink() ||
    (st.mode & 0o077) !== 0 ||
    st.uid !== process.getuid() ||
    st.size > max
  )
    throw Error("Private owner-only regular file required");
  const handle = await open(path, "r");
  try {
    const after = await handle.stat();
    if (after.ino !== st.ino || after.dev !== st.dev)
      throw Error("File changed");
    return await handle.readFile("utf8");
  } finally {
    await handle.close();
  }
}
export function validateApproval(c) {
  if (
    c?.credentialUseApproved !== true ||
    c?.authenticatedReadApproved !== true ||
    c?.organizationId !== "550330" ||
    c?.callback !== CALLBACK ||
    typeof c?.authorizationReference !== "string" ||
    c.authorizationReference.length < 8 ||
    ![
      "clientId",
      "clientSecretFile",
      "tlsCertificateFile",
      "tlsPrivateKeyFile",
    ].every((k) => typeof c[k] === "string" && c[k].length > 0)
  )
    throw Error("Explicit operator approval required");
  return c;
}
export async function startOperator({
  config,
  secret,
  certificate,
  key,
  metadata,
  fetch = globalThis.fetch,
  onAuthorizationUrl,
  onResult,
}) {
  validateApproval(config);
  if (
    checkDiscovery(metadata).length ||
    !secret ||
    typeof onAuthorizationUrl !== "function" ||
    typeof onResult !== "function"
  )
    throw Error("Verified public metadata and private custody required");
  const transport = (url, options) =>
    fetch(url, {
      ...options,
      headers: {
        ...Object.fromEntries(new Headers(options?.headers)),
        "User-Agent": "RallyOneStaging (https://rally-one-staging.netlify.app)",
      },
    });
  const adapter = createOidcAdapter({
    metadata,
    clientId: config.clientId,
    clientSecret: secret,
    redirectUri: CALLBACK,
    fetch: transport,
  });
  const reader = createOperatorReader({
    fetch: transport,
    clientId: config.clientId,
    personId: config.personId ?? null,
  });
  const state = token(),
    nonce = token(),
    verifier = token(),
    binding = token(),
    startPath = "/start/" + token();
  const authorization = new URL(
    await adapter.begin({ state, nonce, verifier }),
  );
  authorization.searchParams.set("prompt", "select_account");
  const authorize = authorization.href;
  let used = false,
    started = false,
    working = false,
    completed = false,
    successful = false;
  let completionTimer;
  const abort = new AbortController();
  const server = https.createServer(
    { cert: certificate, key },
    async (req, res) => {
      const headers = {
        "Cache-Control": "no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
      };
      const reply = (status, text, extra = {}) => {
        res.writeHead(status, { ...headers, ...extra });
        res.end(text);
      };
      try {
        if (req.headers.host !== "127.0.0.1:8743" || req.method !== "GET")
          return reply(400, "Rejected");
        const url = new URL(req.url, "https://127.0.0.1:8743");
        if (url.pathname === "/complete" && !url.search && completed) {
          reply(
            successful ? 200 : 503,
            "Operator read finished. Review only the private terminal result. No Rally session was issued.",
          );
          close();
          return;
        }
        if (url.pathname === startPath && !url.search && !started && !used) {
          started = true;
          return reply(303, "Continue in Planning Center", {
            Location: authorize,
            "Set-Cookie":
              "__Host-rally-preflight=" +
              binding +
              "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=300",
          });
        }
        const cookies = (req.headers.cookie || "")
          .split(";")
          .map((x) => x.trim())
          .filter((x) => x.startsWith("__Host-rally-preflight="));
        if (
          url.pathname !== "/oauth/callback" ||
          used ||
          !started ||
          cookies.length !== 1 ||
          !equal(cookies[0].slice("__Host-rally-preflight=".length), binding) ||
          url.searchParams.getAll("state").length !== 1 ||
          !equal(url.searchParams.get("state"), state)
        )
          return reply(403, "Rejected");
        used = true;
        working = true;
        const received = await adapter.exchange({
          url: url.href,
          state,
          nonce,
          verifier,
          signal: abort.signal,
        });
        const result = await reader({
          claims: received.claims,
          accessToken: received.tokens.access_token,
          signal: abort.signal,
        });
        await onResult(result);
        successful = result.state === "verified_read";
        reply(303, "Read finished", {
          Location: "https://127.0.0.1:8743/complete",
          "Set-Cookie":
            "__Host-rally-preflight=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0",
        });
      } catch {
        reply(303, "Read unavailable", {
          Location: "https://127.0.0.1:8743/complete",
        });
      } finally {
        if (working) {
          working = false;
          completed = true;
          completionTimer = setTimeout(() => close(), 10000);
        }
      }
    },
  );
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  const timer = setTimeout(() => close(), 300000);
  function close() {
    clearTimeout(timer);
    clearTimeout(completionTimer);
    abort.abort();
    server.close();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 100).unref();
  }
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(8743, "127.0.0.1", resolve);
    });
  } catch (e) {
    close();
    throw e;
  }
  onAuthorizationUrl("https://127.0.0.1:8743" + startPath);
  return { close };
}
async function main() {
  if (process.argv.length !== 4 || process.argv[2] !== "--approved-config")
    throw Error(
      "Use --approved-config with an owner-only approved file; credentials are not authorized by implementation.",
    );
  const config = validateApproval(
    JSON.parse(await privateFile(process.argv[3])),
  );
  const secret = (await privateFile(config.clientSecretFile, 8192)).trim();
  const cert = await privateFile(config.tlsCertificateFile),
    key = await privateFile(config.tlsPrivateKeyFile);
  const r = await fetch(ORIGIN + "/.well-known/openid-configuration", {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      Accept: "application/json",
      "User-Agent": "RallyOneStaging (https://rally-one-staging.netlify.app)",
    },
  });
  if (r.status !== 200 || !r.headers.get("content-type")?.includes("json"))
    throw Error("Public metadata unavailable");
  const metadata = JSON.parse(await boundedBody(r.body, 65536));
  await startOperator({
    config,
    secret,
    certificate: cert,
    key,
    metadata,
    onAuthorizationUrl: (url) =>
      process.stdout.write(
        "Open privately in this machine’s browser: " + url + "\n",
      ),
    onResult: (result) => process.stdout.write(JSON.stringify(result) + "\n"),
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    process.stderr.write(
      "Operator preflight unavailable. Verify approval, private files, TLS and configuration. No raw error/credentials logged.\n",
    );
    process.exitCode = 1;
  });

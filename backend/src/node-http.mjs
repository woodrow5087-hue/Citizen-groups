import { Readable } from "node:stream";
import { createHmac } from "node:crypto";
export function createNodeHandler(app, { origin, rateKey }) {
  if (!Buffer.isBuffer(rateKey) || rateKey.length !== 32)
    throw TypeError("Rate-limit key required");
  return async (req, res) => {
    try {
      if (req.headers.host !== new URL(origin).host) {
        res.writeHead(400, { "Cache-Control": "no-store" });
        res.end();
        return;
      }
      const request = new Request(new URL(req.url, origin), {
        method: req.method,
        headers: req.headers,
        ...(!["GET", "HEAD"].includes(req.method)
          ? { body: Readable.toWeb(req), duplex: "half" }
          : {}),
      });
      const clientKey = createHmac("sha256", rateKey)
        .update(req.socket.remoteAddress || "unknown")
        .digest("base64url");
      const response = await app.handle(request, { clientKey });
      res.statusCode = response.status;
      for (const [k, v] of response.headers)
        if (k !== "set-cookie") res.setHeader(k, v);
      const cookies = response.headers.getSetCookie();
      if (cookies.length) res.setHeader("Set-Cookie", cookies);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      res.writeHead(503, {
        "Cache-Control": "no-store",
        "Content-Type": "application/json",
      });
      res.end('{"state":"unavailable"}');
    }
  };
}

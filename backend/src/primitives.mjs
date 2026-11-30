import {
  randomBytes,
  createHash,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
export const token = () => randomBytes(32).toString("base64url");
export const hash = (v) => createHash("sha256").update(v).digest("base64url");
export const opaque = (v) =>
  typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
export const identifier = (v) =>
  typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v);
export const equal = (a, b) =>
  opaque(a) && opaque(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export class Rejected extends Error {
  constructor(status = 403) {
    super("Request rejected");
    this.status = status;
  }
}
export function requireThat(condition, status = 403) {
  if (!condition) throw new Rejected(status);
}
export function createVault(
  resolveKey,
  { deadlineMs = 5000, maxConcurrent = 2 } = {},
) {
  if (
    typeof resolveKey !== "function" ||
    !Number.isSafeInteger(deadlineMs) ||
    deadlineMs < 1 ||
    deadlineMs > 5000 ||
    !Number.isSafeInteger(maxConcurrent) ||
    maxConcurrent < 1 ||
    maxConcurrent > 8
  )
    throw TypeError("Server key resolver required");
  const active = new Map();
  const aad = (org, purpose, id) =>
    Buffer.from(JSON.stringify([org, purpose, id]));
  async function key(org, purpose, kid) {
    const scope = JSON.stringify([org, purpose]);
    if ((active.get(scope) || 0) >= maxConcurrent)
      throw Error("Key capacity unavailable");
    active.set(scope, (active.get(scope) || 0) + 1);
    const abort = new AbortController();
    const work = Promise.resolve().then(() =>
      resolveKey(org, purpose, kid, abort.signal),
    );
    const release = () => {
      const remaining = active.get(scope) - 1;
      if (remaining) active.set(scope, remaining);
      else active.delete(scope);
    };
    work.then(release, release);
    let timer, k;
    try {
      k = await Promise.race([
        work,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            abort.abort();
            reject(Error("Key resolution deadline"));
          }, deadlineMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    if (
      !k ||
      !identifier(k.id) ||
      !Buffer.isBuffer(k.bytes) ||
      k.bytes.length !== 32 ||
      (kid && k.id !== kid)
    )
      throw Error("Key unavailable");
    return k;
  }
  return Object.freeze({
    async seal(org, purpose, id, value) {
      const k = await key(org, purpose),
        iv = randomBytes(12),
        c = createCipheriv("aes-256-gcm", k.bytes, iv);
      c.setAAD(aad(org, purpose, id));
      const bytes = Buffer.concat([
        c.update(JSON.stringify(value), "utf8"),
        c.final(),
      ]);
      return {
        v: 1,
        kid: k.id,
        iv: iv.toString("base64url"),
        tag: c.getAuthTag().toString("base64url"),
        data: bytes.toString("base64url"),
      };
    },
    async open(org, purpose, id, e) {
      if (
        !e ||
        e.v !== 1 ||
        !identifier(e.kid) ||
        typeof e.data !== "string" ||
        e.data.length > 32768
      )
        throw Error("Invalid envelope");
      const k = await key(org, purpose, e.kid),
        d = createDecipheriv(
          "aes-256-gcm",
          k.bytes,
          Buffer.from(e.iv, "base64url"),
        );
      d.setAAD(aad(org, purpose, id));
      d.setAuthTag(Buffer.from(e.tag, "base64url"));
      return JSON.parse(
        Buffer.concat([
          d.update(Buffer.from(e.data, "base64url")),
          d.final(),
        ]).toString("utf8"),
      );
    },
  });
}
export async function boundedBody(stream, maximum) {
  if (!stream) return "";
  const reader = stream.getReader(),
    chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximum) {
        await reader.cancel();
        throw new Rejected(413);
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    reader.releaseLock();
  }
}

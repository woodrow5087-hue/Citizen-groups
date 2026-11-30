# E7B — Secure session lifecycle contract

Status: provisional isolated successor to E7A. E7A unit tests, Foundation and VersePlay passed; full regression was still running when this branch was prepared. No promotion until both exact heads pass all gates.

The new server-only lifecycle consumes the trusted internal E7A eligibility result and a server-owned login transaction identifier. It does not verify a token, create a cookie, expose an endpoint or alter the existing synthetic lab. Upstream state/nonce/PKCE and one-use transaction consumption remain required; the session store's atomic login claim is defense in depth, not a replacement for upstream consumption.

## Store port

`store.transact(work)` must execute a synchronous transaction callback with these operations: get(digest), insert(record) with uniqueness, update(record), remove(digest), removeIdentity(exact issuer/subject/organization), claimLogin(digest,expiresAt,now) with atomic uniqueness and expiry. Commit before returning callback result; rollback every mutation on error. Require serializable shared transactions across processes, bounded transaction deadlines, capacity/rate limits, expired row and claim cleanup, secure storage and access controls. Only a test copy-on-write adapter exists; no durable/database implementation or deployment proof. In case of ambiguous commit, never return a successful token without confirmed commit; recovery/cleanup policy pending. Store receives hashed opaque identifiers, not raw bearer token, login ID or provider tokens. Identity and grant references are still sensitive and require approved retention and protection.

## Lifecycle

- Issue at most one session per trusted consumed login ID, recheck exact active adult consent mapping before issuing.
- 256-bit random opaque identifier; SHA-256 digest persisted. Default 30-minute idle, 8-hour absolute maximum, capped by verified credential expiry. Candidate values pending approval.
- Inspect checks expiry, rollback clock and current mapped grant/version. Passive inspection does not extend idle; only explicit authorized activity may touch.
- Rotate atomically removes old digest and inserts new digest without extending absolute deadline. Concurrent use has one winner.
- Logout removes the current token's session idempotently. A stale rotated cookie cannot revoke the new token; the future BFF must handle response ordering and account-wide logout where appropriate.
- Withdraw/change authorization in the authoritative registry before invalidating identity sessions. Registry must be consistent across instances; the current injected synchronous mapping snapshot is a contract, not a real registry. Pending login cancellation, atomic registry/session coordination, and account-wide revocation generations are future integration requirements.
- Revalidate immediately before returning authorized data, including after provider reads. This candidate does not yet wire into the read API; in-flight response/revocation races require BFF and persistent-store integration testing.

## Acceptance boundaries

No real login, identity provider selection, cookie transport, session database, credential, external exchange, production or live Planning Center access. Tests rehearse two lifecycle instances sharing a serialized in-memory transaction fixture, replay, rotation, idle/absolute and credential expiry, changed consent, logout, store failure and static exclusion. They are not proof of distributed durability or security certification. Next: select approved provider and persistence environment with explicit authorization, implement actual durable adapter and adversarial integration, HTTPS BFF, atomic login consumption, secure cookie/CSRF and real mapping/consent controls. Preserve all visual checkpoints and historical Connect promotion HOLD.

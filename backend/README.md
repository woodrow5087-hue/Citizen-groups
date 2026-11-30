# Rally One staging backend candidate

Server-only authentication infrastructure, separate from the accepted fictional frontend and the older loopback pilot. Nothing in this package is copied into the static build, registered as a Netlify function or enabled by inherited environment variables. No live credentials or member records are supported by the current authorization.

## What works in the synthetic validation

- `openid-client` authorization code flow, S256 PKCE, state, nonce, exact issuer/client/callback, RS256 and **explicit application-level JWKS signature checks** (`enableNonRepudiationChecks`). TLS alone is not substituted for signature validation.
- Private PostgreSQL schema, non-owner/non-superuser app role, forced organization RLS, composite foreign keys and serializable async transactions. Grants require explicit active adult consent mapping. Registry changes automatically advance the authorization version. The app role can only read approved mappings and update consent; it cannot insert/delete identities or change roles, groups, subjects, active status or versions.
- One-use, short-lived encrypted pending transactions bound to the browser and organization; newer login/logout cancels prior pending/in-flight issuance. Session issuance is committed before a cookie is returned.
- Organization-specific opaque `__Host-` Secure/HttpOnly/SameSite=Lax session and binding cookies; CSRF and exact origin for mutations. Cookies/fixtures never become permissions in the existing client app.
- Digest-only sessions, bounded idle/absolute/credential lifetime, atomic rotation, logout/withdrawal and final authorization checks after protected reads. No refresh grants or live provider writes; expiration requires sign-in again.
- AES-256-GCM envelopes bound to organization, purpose and record, with issuer/client binding for credentials and an external organization-key resolver. Test keys/certificates are ephemeral. No production key-store vendor is selected.
- Bounded request/provider bodies, no redirects from token/JWKS transport, no-store responses, generic errors, durable organization rate budgets, per-process physical exchange/read limits and bounded deadlines. Process-local concurrency is not a distributed platform limit; edge limits and operational cleanup still require deployment review.

## Endpoints in the isolated handler

All routes are under `/api/organizations/{configured-slug}/`. There is no tenant creation or membership-grant endpoint.

| Method | Route | Purpose |
|---|---|---|
| GET | auth/context | Anonymous browser binding and CSRF token, without identity |
| POST | auth/login | CSRF-protected login start; returns configured authorization URL |
| GET | auth/callback | Browser-bound one-use exchange; redirects to query-free session status |
| GET | session | Minimal authenticated organization/role status |
| POST | rotate / logout / withdraw | CSRF-protected session lifecycle / consent withdrawal |
| GET | member | Existing minimized group/gathering contract; no browser-supplied group/person or raw provider fields |

The E7A defense-in-depth boundary is reused after actual library verification. The E7B synchronous store remains an unchanged rehearsal, not a disguised SQL adapter. PostgreSQL is the new concrete session authority for this isolated backend; old browser/pilot owners are not imported as authentication or migrated.

## Run locally — disposable synthetic database only

Use the pinned PostgreSQL17 image from `.github/workflows/staging-backend.yml`, bound to loopback, database `rally_auth_test`, user `rally_test` and the explicitly synthetic password in that workflow. No existing/shared database: the **test fixture resets its schema** and rejects non-loopback hosts, other database names and other admin usernames. The migration itself contains no destructive reset and is never run by application startup.

1. `npm ci --ignore-scripts` in this directory.
2. Set `RALLY_TEST_PG_URL` to that disposable loopback database and run `npm test` here.
3. Install the root locked dependencies/Chromium, then run `node backend/test/browser.mjs` from the repository root with the same test URL. This checks a real cross-site HTTPS callback and browser cookie behavior; only the fixture browser trusts the temporary self-signed certificate.
4. `npm audit` here checks the entire isolated dependency tree. Root application package/lock stay unchanged.

The fixture uses a signed HTTPS mock issuer, actual PostgreSQL application-role connections and real SQL locking/rollback. This is not Planning Center interoperability, a penetration test or independent human security review. No public mock login service is deployed.

## Activation is a separate boundary

`src/deployment.mjs` is only a composition seam. Its manifest must be trusted reviewed server configuration, never browser input or self-attested user flags; it is not proof of the review. No auto-loader or `netlify/functions` entry exists. Before wiring it:

- Verify effective Netlify team/shared variable inheritance, deploy contexts and scopes without printing secret values; no project variables alone is insufficient.
- Approve durable PostgreSQL ownership/region/budget, TLS, least privilege, migrations/rollback, cleanup schedule, backup/retention and organization grant administration. `pruneExpired` supplies bounded organization cleanup, not a deployed scheduler.
- Approve per-organization OAuth client registration, key custody/resolution/rotation and patched Node runtime. Resolve actual ordinary-member PCO eligibility, organization/person mapping, read scopes/version semantics and provider revocation using separately authorized artificial accounts. No admin/PAT fallback.
- Review the actual Netlify trusted host/deploy/client identity adapter (approved staging site ID, canonical branch and exact commit; Netlify primary staging deployments may use platform context `production` without being business-production releases) and authorize exact-commit synthetic staging deployment. Current staging APIs return401 to this unauthenticated channel; no effective environment or served build claim is inferred.
- Review same-origin frontend/game ports/XSS/storage boundaries before authenticated UI integration. Existing frontend stays untouched; no real data is hydrated into demo state.
- Independent human security review and branch protection remain mandatory before live member data or production. Existing release gate configuration stays blocked.

No canonical merge, default cutover or production deployment is authorized by this candidate.

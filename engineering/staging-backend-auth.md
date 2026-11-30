# Staging backend and authentication — audit and implementation boundary

Base: canonical c43ad897b0eb7b1273661ea31c69fcc88c5687ae, merged PR175. Main remains32bed048; accepted0beb and all recovery refs preserved. Owner explicitly authorizes this infrastructure sprint; earlier finished-lane stops do not authorize frontend changes and do not block this new bounded work.

## Audit before implementation

| Existing owner | Finding / treatment |
|---|---|
| Foundation/member context/records/conversation/game owners | Browser-local fictional application remains unchanged. No fixture role becomes authentication, no automatic migration, no private session data enters existing storage or game ports. |
| 11A–11E / E6B–C loopback pilot | Synthetic identity and local HTTP laboratory are not deployable authentication or tenant authority. Preserve unchanged and keep excluded from publication. |
| E7A / E7C identity boundary | Pinned exact issuer/client/nonce/time and explicit approved person/group/consent mapping are useful defense in depth. An injected verifier receipt alone is not signature verification. A maintained OIDC client must perform the actual code/PKCE/JWKS exchange first. PCO no-slash issuer and numeric organization claim are preserved. |
| E7B lifecycle | Hash-only opaque sessions, expiry, one-use issuance, rotation and revalidation policies remain. Synchronous transaction callbacks/registry snapshot cannot implement asynchronous SQL safely; concrete backend succeeds the rehearsal and does not expose it as HTTP or create another active owner for the same session. |
| Existing member read projection | Reuse its strict minimized group/gathering projection after server authorization; browser never supplies a trusted session shape, person/group IDs, role or provider token. |
| Publication / dependencies | Root build is an explicit allowlist and excludes pilot/engineering/backend. Keep root package/lock and Netlify configuration unchanged. Isolated private backend package owns its locked OIDC/PostgreSQL dependencies and tests, not a competing application architecture. |
| Staging / deployment | Owner-reported dedicated site/build/canonical mapping accepted as context. Unauthenticated Netlify API401 prevents independently inspecting private project/environment settings. Shared variable inheritance, durable service/key custody and HTTP-site access must be reviewed before backend activation. No new endpoint is auto-enabled. |
| Governance | Current canonical CI passes; historical evidence and source-specific failures remain preserved. Human security review and server-enforced branch protection are mandatory before live data/production; not satisfied by this sprint. |

## Concrete design

Server-only BFF → maintained `openid-client` → configured issuer; asynchronous PostgreSQL is the authoritative owner of pending OAuth transactions, approved organization grants, sessions, revocation and encrypted provider credential records. Each organization has an explicit internal ID/slug, exact provider organization/issuer/client/callback and separate secret-key references. No email matching, self-enrollment, UI roles or implicit organization choice. Provider credentials and raw claims never reach browser JSON, URLs after callback, application storage, caches or logs.

Every database operation is parameterized and scoped to a server-resolved organization inside a transaction. Private schema, non-owner role, forced RLS and composite organization foreign keys add independent checks. Approved mapping administration is outside the application role: SQL permits SELECT and UPDATE(consent) only on that registry, not identity/role/group edits, enrollment or deletion. RLS does not protect against a compromised backend process capable of changing context; scoped secret-store policies and independent review remain required. PostgreSQL is implemented/tested locally; no managed vendor, region, spend, backup or retention service is provisioned.

Each organization has a separate host-only Secure/HttpOnly/SameSite=Lax opaque session cookie and browser-binding cookie. Routes resolve only configured organization slugs; a cookie from another organization never authorizes its route. Start/rotate/logout/withdraw require exact same origin, JSON and binding CSRF. OAuth pending state is one-use, short-lived, encrypted and bound to the browser, organization, nonce, S256 PKCE and exact callback. Code exchange occurs outside SQL locks; session issuance rechecks current approved grant/version in a transaction. Sessions have idle/absolute/credential expiry, atomic rotation and explicit revocation. Recheck authorization after protected provider reads; define the final transaction as authorization linearization, not a claim that bytes already in flight can be recalled.

Encrypted transaction secrets and provider tokens use standard AES-256-GCM with organization/purpose/record binding as authenticated data and organization-specific key resolution. Test keys are ephemeral; no production KMS chosen or keys stored beside ciphertext. No refresh grant or upstream provider writes are enabled; credential/session expiry requires reauthentication. Logout/revocation remove local authorization and credential access; upstream provider revocation/interoperability remains a reviewed deployment requirement.

## Validation / stop

Use genuine local PostgreSQL with the application role and an HTTPS mock issuer issuing signed synthetic ID tokens; no network route to live Planning Center and no live credentials. Cover wrong issuer/audience/organization/nonce/signature, PKCE/state/browser binding, callback replay/concurrency, consent/version changes, cross-tenant rows and credential substitution, transaction rollback, two-instance session rotation, persistence, logout/withdrawal and expiry, CSRF/host/method/body limits and no-store/no token leakage. Add ordinary CI without modifying existing gates; verify static published bytes againstc43.

Deployable composition remains disabled until an operator-approved environment/secret/store manifest is supplied and reviewed. No automatic environment inheritance, public backend deployment, canonical merge/default cutover or production. Final candidate, evidence and concrete next authorization boundary belong in the tracker/PR. Human security review and branch protection remain open, even if every mock test passes.

## Current verification limits

Unauthenticated HTTPS HEAD requests to staging root and /foundation2/ return401, as does the site API. Access restriction is observed, but effective environment inheritance and served source cannot be independently attested through this channel. No credentials/login were requested. A listed active design-protection ruleset does not establish effective protection on rally-one/develop: the effective branch-rules endpoint returned an empty list and classic protection was inaccessible to this integration. No rule or permission settings were changed. Independent human security review and effective branch protection remain mandatory before live data or production.

Activation binds the dedicated staging origin, operator-approved site UUID, canonical branch and exact approved/runtime commit, plus a separate business-environment classification. Netlify's `production` platform context is permitted only with those staging pins; it never authorizes a business-production release. The unregistered adapter rechecks trusted deployment observations on each request. The actual site UUID/context adapter remains an operator-reviewed activation prerequisite.

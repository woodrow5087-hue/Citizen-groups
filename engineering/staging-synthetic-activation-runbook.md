# Synthetic staging activation runbook — NOT AUTHORIZED TO EXECUTE

Companion to [readiness recommendation](staging-infrastructure-readiness.md). Accepted mock-only checkpoint: PR176 `60d4c1814789847843f6b6bd441aa1533d160dda`. No real member data, Planning Center credentials, production release or default cutover. This is an ordered future operator procedure, with evidence and stop conditions; no command below implies present authorization. Current frontend remains unchanged.

## Authorization ledger

| Gate | Required owner authorization / proof | Current state |
|---|---|---|
| G0 preparation | Research, review and runbook; record acceptance of60d4 only | Authorized; completed documentation, no runtime change |
| G1 procurement | Named provider/plan/region/budget/account owner, backup targets and separate AWS key custody | NOT AUTHORIZED; no projects/services created |
| G2 credentials and implementation | Explicit synthetic credential introduction plus bounded adapter/ops implementation; reviewed inheritance receipt and bootstrap trust | NOT AUTHORIZED; no credentials introduced |
| G3 canonical merge | Exact future disabled deployment source and merge strategy, preserved canonical/frontend/recovery proof | NOT AUTHORIZED; canonical remainsc43 |
| G4 synthetic activation | Exact eventual commit + deploy ID + site UUID + time window + named operator and tested rollback | NOT AUTHORIZED; no function registered/enabled |
| G5 live data / production | Independent human security signoff, effective branch protection, live-provider permission/privacy review and distinct release authorization | NOT AUTHORIZED; never implied by G1–G4 |

If merge creates a new commit, its SHA is the actual deployment SHA. Do not falsely pin60d4 as a merge commit's runtime identity. Confirm and approve the eventual commit after merge while backend remains disabled, before G4. Automatic publishing on canonical makes **G3 a deployment-impacting decision**, even with a disabled backend. No owner must approve a hypothetical unknown SHA as already verified.

## 0 — Capture baseline (read-only)

Operator records remote canonical/main and accepted recovery refs; PR176 acceptance and its passed28 backend tests/1041 app units/Foundation/fullQA; old failure evidence stays source-labeled. Reuse unchanged accepted evidence; no physical-app retesting or historical rendering investigation. Confirm private site UUID/team, canonical branch, actual current deploy ID/commit, build/function regions and current immutable rollback deployment. Previous accepted mock-only static preview is not proof of hosted auth. Export metadata-only environment resolution receipt with sources/scopes/contexts; inspect integrations and post-processing. No raw environment dump.

Stop if source differs from reviewed baseline, unexpected inherited/live credentials are present, private access is absent, or proposed regional/service terms differ from approval. Save receipts privately outside static publication.

## 1 — Only after G1: provision isolated synthetic resources

Create named staging-only Neon project/PostgreSQL17 in approved region, no production data clone or automatic preview branches. Select pooled and direct endpoints; enforce certificate verification and least privilege. Create separate staging security account/secret custody per approved design, MFA/two-person recovery, budgets/alerts and audit storage. Record provider IDs, region, limits and recovery settings, never secret values. Confirm actual quote and backup/history window. If the approved plan cannot meet targets, stop for a revised decision; do not quietly upgrade.

Take no provider marketplace/Netlify integration action that automatically imports broad credentials. No live issuer enrollment. A synthetic issuer must be explicitly approved, HTTPS, signed, tightly allowlisted and private where feasible; never expose an unrestricted mock-login service. Localhost mock certificates are not deployed or trusted globally.

## 2 — Only after G2: credentials, migration and adapter rehearsal

Provision separate migration/login roles, synthetic issuer clients and per-org/purpose key versions in approved custody. Populate only two clearly artificial organizations and explicit adult-consent test mappings. Bootstrap runtime access through verified short-lived trust if available; otherwise stop for explicit restricted-staging fallback authorization. Use site-specific Functions scope only for the exact primary staging context; no secrets in builds, previews, frontend, repository or GitHub general QA. Secret references are not proof of effective secret isolation. Verify environment-size limits and sanitized logs.

On the **direct** DB endpoint, migration operator takes a session advisory lock, verifies migration ledger/checksum/schema absence, applies reviewed001 once and records its checksum/transaction outcome. Verify no privileged role inheritance/ownership/BYPASSRLS, table grants, RLS/FKs/version trigger and absence of grants to PUBLIC. App role must fail identity/role/group/active/version writes, insert/delete mappings and cross-org reads/writes while consent withdrawal succeeds. Never execute `backend/test/fixture.mjs` against hosted storage: it is a destructive disposable-loopback fixture, not a hosted migration/test runner.

Complete reviewed adapter/ops gaps from readiness table before publishing any route. Test real pooled `pg` startup options, transaction-local tenant isolation across reused connections, TLS errors, warm/frozen pool reuse, acquisition queue bounds, cold resume, restart and independent-instance rotation. Test a second process with the same DB to prove global admission/leases and accounting of rejected work. Exercise bounded cleanup on enough synthetic rows to cross batch boundaries and verify no active credential/redemption is deleted. These hosted rehearsals need a separately reviewed non-destructive harness; the existing28 local tests alone cannot prove them.

Bind Netlify site/deploy/context/published metadata and trusted IP to a reviewed manifest/receipt. Use no invented `context.commit`/`context.branch`; use control-plane deploy-ID→source proof. Preserve both Set-Cookie headers, canonical origin only, JSON no-store responses, direct function-path denial and no request-header authority. Test missing or mismatched deployment metadata => unavailable. A private-site viewer is not a church identity. No automatic backend service created at import time before activation checks.

## 3 — Only after G3: disabled canonical deployment

Review exact diff against accepted frontend; backend dependencies/function bundles must remain server-only, frontend237-file inventory unchanged. Run existing tests unchanged plus new deployment-adapter/operational coverage on final source. Preserve reference images, thresholds and every historical blocker. Resolve introduced regressions; do not retry/relax historical comparisons to conceal failure.

Owner authorizes the concrete merge SHA/strategy only after review. Keep explicit backend admission OFF, credential scopes isolated and routes denied. Verify resulting remote canonical SHA, Netlify immutable deploy ID/commit, served application hashes and absence of accessible auth endpoints. Record actual merge SHA and runtime artifact checksums. The build's COMMIT_REF alone does not establish actual serving identity; control-plane and runtime context must agree. Other sites/production remain unchanged. If these cannot be verified, G4 remains blocked.

## 4 — Only after G4: enable exact synthetic deployment

Owner receipt names exact canonical commit, site UUID, deploy ID, approved synthetic organizations/issuer, enabled route set, operator/time window and rollback deploy ID. Enable only that reviewed configuration and create the authorized deploy needed for environment changes. Attest its actual deploy ID/source before admitting traffic; a second activation deploy has a new ID requiring the recorded approval procedure. Keep previous immutable disabled deployment available. A manifest boolean is not owner approval.

Validate through actual Netlify private access and HTTPS, using an isolated test browser profile:

- Positive code/PKCE/JWKS flow, exact callback, secure host-only HttpOnly/Lax cookies; reload and minimized member read. No provider tokens, raw claims or key bytes in JSON, URLs after callback, web storage, static files, logs or error pages.
- State/nonce/signature/issuer/audience/org/expiry rejection, wrong browser binding, replay, concurrent callback, superseded login and logout race; unknown subject and provider role claims cannot create/elevate membership.
- Two churches with same issuer/subject remain isolated at HTTP, SQL and vault layers. Mapping/version/consent revocation during provider read denies the response. Concurrent two-instance rotation has one winner; restart preserves authorized sessions, never process-local authority.
- Exact-origin CSRF, methods/body bounds, alternate hosts/deploy previews/direct aliases, missing identity metadata, key/DB/provider outage and cold starts fail closed without leaking data. Verify current deadlines; no silent timeout increases.
- Distributed client/org admission counts failed requests, withstands separate instances and expired leases; throttling/outage produces bounded behavior and no uncontrolled upstream work. Cleanup lease overlap, expired data backlog, metrics/redaction and billing alarms operate as designed.
- Real Safari cross-site callback/cookies/private-site wall, logout and focus/keyboard/VoiceOver for any new authentication UI. This is new auth acceptance, not a repetition or relabeling of accepted frontend journeys. Verify reduced motion/accessibility if that future UI changes.

Record exact deploy/commit, request IDs, sanitized results and explicit failed checks. No token-bearing network exports or raw callback URLs in evidence. Any cross-org authorization failure, credential exposure, identity mismatch, failed revocation or unbounded admission triggers immediate rollback. Performance/recovery/budget targets must meet approved thresholds; failures do not authorize adjusting them silently.

## 5 — Rollback / incident containment

1. Deny new auth/member admission at the operator-controlled gate; if that control isn't proven, use Netlify's approved rollback to the prior **disabled** immutable deployment. Do not rely on an environment edit without the deploy it requires. Verify real requests are denied.
2. Revoke synthetic DB runtime login and issuer clients, disable runtime secret access; invalidate all staging sessions/pending/credentials. Account for warm instances/cached keys until TTL expires or processes are replaced. Preserve sanitized audit evidence; no blind data deletion.
3. Restore the reviewed disabled static runtime and check hash inventory, route denial, canonical/source receipts and production/main unchanged. Never roll back into the disposable mock fixture or re-enable old sessions. Platform rollback and changing the Git canonical ref are different actions: do not reset/force-push canonical.
4. Leave forward schema additions intact. Restore DB only to a separate isolated target when necessary, under the approved recovery procedure. Verify ledger/RLS/grants and key-version access; discard restored auth state and reconcile grants against current approved operator records. Demonstrate fresh synthetic login before any new activation authorization.
5. Record cause, impacted synthetic orgs, evidence, spend and status. Remove/revoke rather than repurpose staging credentials; require a fresh exact-deploy approval before re-enabling. No automatic promotion, live provider fallback or production action.

Proposed rehearsal acceptance: execute a controlled outage/rollback and a separate-target backup restore, demonstrate RPO<=24h/RTO<=4h and retention7days, and verify zero production effects. These targets require owner/provider approval and have not been achieved by this documentation sprint.

## Handoff receipt template (all unset until reviewed)

Record reviewer/operator/time; procurement/credential/merge/activation authorization IDs separately; exact source and artifact hash; canonical/main/recovery refs; site/team/deploy IDs and context/region; redacted environment matrix; DB project/role/schema ledger IDs; secret version references and IAM review; synthetic issuer/test-org IDs; distributed limit/cleanup proofs; recovery/rollback proof; CI and application byte-equivalence; Safari/new-auth accessibility outcomes; unresolved blockers; final owner go/no-go. Never include secret values. No field's presence substitutes for its independent verification.

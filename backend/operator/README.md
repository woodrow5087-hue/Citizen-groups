# Operator-only first read — remaining owner requirements

The implementation and synthetic validation are authorized. **Credential creation/introduction and a real authenticated run still require explicit owner approval.** Nothing starts on import, no Netlify function is registered, and the example configuration is disabled. Use the same PR176 branch; no canonical merge or hosted resources are needed for the local capability proof.

The owner has already verified Rally One Development550330, Alex's Church Center login and Member role, Wednesday Crew3297653, event58587646 on December2,2026,18:30–20:00 America/Denver, and the one-fictional-person unanswered roster. Do not request those again. The reader verifies UTC **December3,01:30–03:00Z**, not December2UTC. `AC206307507` is a profile identifier, never stripped/converted into a canonical ID. Only authenticated `/groups/v2/me` supplies the canonical Person ID; `/my_membership` must agree. Test fixtures deliberately use an unrelated synthetic Person ID.

## 1. Approve and register the development OAuth client

After explicit approval to create/use its credentials, register a dedicated **confidential/web OAuth application**, suggested name `Rally One — Operator Read (Development)`:

- Application/home URL: `https://rally-one-staging.netlify.app`.
- **Only callback for this local proof:** `https://127.0.0.1:8743/oauth/callback` (exact scheme, literal IP, port, path; no trailing slash, wildcard, localhost alias or tunnel).
- Authorization requests: `response_type=code`, scopes **`openid groups`**, S256 PKCE, nonce/state and `prompt=select_account`; the existing library supplies these. No extra People/Services scope or client-credentials/PAT fallback.
- Issuer `https://api.planningcenteronline.com`; authorize `/oauth/authorize`; token `/oauth/token`; signing keys `/oauth/discovery/keys`, all on that origin. Token exchange is the sole POST, authentication protocol only. All Groups calls are GET-only and pinned to2026-11-10.

Confirm the provider registration accepts that exact HTTPS loopback URI. It has not been verified through the owner-only app-registration UI. If rejected, report the restriction and stop; do not silently change to HTTP, a remote callback, a tunnel or hosted activation. The operator browser and Node process must run on the **same local computer**. A browser on your iPhone cannot use the desktop's127.0.0.1. An existing shared/cloud runtime is not implicitly approved for credential storage or port forwarding.

A product OAuth scope is not a provider-enforced read-only grant. The operator code constrains methods/paths and stops on denied access without changing Alex's permissions. App registration UI may not have per-scope controls; the authorization request is where the code requests the two scopes.

## 2. Approve local custody and prepare private files

Approve one named operator/computer and one-run use of this dev client's secret. **Never paste client secret, tokens, passwords, raw callback URLs or HAR captures into chat, git, command-line arguments or reports.** Supply a nonsecret client ID and approval reference; the secret stays on the operator's computer.

On a trusted Unix/macOS computer with patched Node22.12+ and backend locked dependencies installed (`npm ci --ignore-scripts` in backend), use an owner-only directory outside the checkout, cloud-sync folders and browser downloads. Directory0700; approval JSON, secret and TLS files0600, owned by that operator. The CLI rejects symlinks, wrong ownership, group/world-readable files and oversized files. Do not set secrets in shell history or environment variables. Export the client secret directly from approved custody into the private secret file; no tokens are written by the program. Application/config-secret approval flags reflect the separate recorded decision, not permission conferred by the software itself.

Prepare a certificate trusted by the local browser for **IP SAN127.0.0.1**, with its private key protected identically. Use an approved local CA/certificate tool; any CA trust installation is the owner's local action, not performed here. Never disable TLS verification globally or reuse the temporary self-signed synthetic-test certificates. The certificate and key must correspond. Keep port8743 free. Do not expose this listener beyond loopback.

Copy `approved-config.example.json` into that private directory; replace client ID and absolute private file paths. Keep `personId:null` for canonical ID discovery; do not set it toAC206307507 or guess a numeric conversion. Set the two approval flags true **only after explicit credential and authenticated-read permission**, recording its reference. No paid KMS/DB provisioning is needed for this nonpersistent one-shot proof; this does not waive hosted key-custody requirements.

## 3. Approve the actual run and sign in as Alex

When credential/callback/TLS/custody approval is recorded, run from the checkout:

`node backend/operator/preflight.mjs --approved-config /absolute/private/operator/config.json`

The command line contains only the configuration path. The process retrieves public discovery, validates its existing profile, binds127.0.0.1:8743 and prints a private one-use local start URL. Open it on that computer in a browser/profile explicitly signed in as Alex. Account selection prevents assuming the owner's administrator session is Alex. No elevated user, impersonation or permission adjustment is allowed. Do not send invitations, login/reminder emails or change RSVP/email data under this authorization; any necessary outbound login/account-setup operation needs separate approval.

The listener lasts at most5minutes, binds a Secure/HttpOnly/Lax cookie, consumes a matching callback once, performs the existing signed OIDC/PKCE checks, and runs seven bounded resource GETs. It then redirects to a query-free local completion page and stops. No database, persistent credential store, refresh, member-session issuance or frontend hydration occurs. The callback returns generic text only; the minimized proof appears **only in the private terminal**. No raw exceptions or provider bodies are logged. Avoid terminal recording/syncing; preserve only an approved redacted receipt, then close the process/browser profile and remove temporary files under the owner's custody policy. Revoke the test app/grant through owner-approved account controls after the experiment; no revoke API request is sent by the tool.

## 4. Review canonical identity and first-read result

The private result must show org550330, a canonical numeric Person ID from `/groups/v2/me`, verified OIDC subject (which can differ), the same Person in Member membership for G3297653, eventE58587646 with correct relationship/time, and actual RSVP response. Confirm Alex's canonical ID against the owner's development record before approving any future Rally grant. First discovery is **not** automatic enrollment: no grant/session is created. Record only necessary synthetic identifiers, pass/fail and the version; never whole Person/roster records or tokens.

One roster record is an enforced boundary: more records, unfinished pagination or another person's row fail closed. A forbidden403/not-exposed404 or absent RSVP remains explicit, never inferred `not_sent`; other authorization/transport/schema failures yield a generic restricted/unavailable result. If ordinary-member access fails, provide the endpoint/status outcome for a separately approved support decision; do not increase permissions or use an admin token. The operation retains the existing5s read deadline and rechecks membership at the end. The original S7 browser projection and every mock-mode/session/state owner remain unchanged.

Hosted testing remains separate: owner-only Netlify inheritance/deploy identity, durable database/secret bootstrap, migration/global admission/cleanup prerequisites and exact merge/activation approval from `engineering/staging-synthetic-activation-runbook.md` still apply. Independent human security review and effective branch protection remain mandatory before real member data or production. No such approval is implied by this local operator proof.

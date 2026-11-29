# E7A — Production authentication architecture (contract only)

Status: implementation rehearsal; **no real identity provider selected, no production authentication enabled**. The existing 11A–11E synthetic laboratory remains separate. PR172 E6C passed all three workflows on the unchanged SHA after a historical Connect screenshot discrepancy on its first run; root cause and promotion hold remain open.

## Proposed trust boundaries

1. Member opens the PWA. A future same-origin HTTPS backend-for-frontend (BFF) starts an authorization-code login using a maintained OIDC client library, transaction-specific state, nonce, S256 PKCE, and a pinned exact callback. Store state/nonce/verifier server-side, bind to browser, atomically consume once. Do not allow client-chosen issuer, callback or return URL. No token or provider credential in browser JS or local storage.
2. Trusted library adapter exchanges the code and validates issuer, signature against trusted configured JWKS, algorithm, client/audience, nonce and time claims. Discovery/rotation, key fetching limits, TLS, client authentication, and replay controls remain adapter and deployment acceptance requirements. No handwritten JWT verification. E7A's injected verifier receipt is only trusted *inside server code*. It is not proof of signature verification.
3. E7A defense-in-depth boundary checks pinned context, a narrow ID-token receipt, freshness and single-client audience. The exact stable issuer/subject plus configured organization identifies an existing approved mapping. No email/name matching, claims-based roles, self-enrollment or inferred tenant. Mapping owner must supply explicit adult eligibility, active access, approved consent, version and only groups:read. The E7A result is **eligible**, not a logged-in session.
4. Future session owner mints/rotates an opaque high-entropy identifier using a durable shared transactional store; only digest and minimal grant reference stored. Host-only Secure HttpOnly SameSite=Lax cookie with appropriate path and bounded idle/absolute expiry; separate CSRF protection for writes and exact-origin BFF. Lax is proposed for top-level authorization-code callback compatibility, subject to provider flow review. Revalidate mapping/consent/version on every member read and before returning data; revoke and invalidate on withdrawal/logout/expiry. No session token in URLs. No persistent raw ID or access token in member payload. The server-owned provider credential strategy is separate and unresolved.
5. Existing minimized group-view contract remains the authorized read projection. Source outage/denial/stale data must fail closed. No group IDs chosen by browser. No production route should be created by this slice.

## Standards and design decisions

- OpenID Connect Core 1.0 §3.1.3.7 and §5.7: https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation
- OAuth 2.0 Security BCP, RFC 9700 §2.1: https://www.rfc-editor.org/rfc/rfc9700.html#section-2.1
- Chosen restricted profile (not universal OIDC requirements): single audience, mandatory nonce, 5-minute transaction age, 30-second issued-at tolerance, verifier 5-second deadline and maximum two in-flight exchanges by default. These are candidate controls pending actual provider and security review. Synthetic tests use deliberately fictional issuer and code, no external requests.

## Remaining required gates

E7B: durable session store interface and replay/rotation/revocation concurrency rehearsal. E7C: reviewed actual OIDC library adapter and BFF integration using isolated test issuer, HTTPS, secret storage, cookie/CSRF and adversarial validation. Provider choice and configuration need explicit authorization; no live credentials until environment and church approvals. Confirm actual Planning Center member identity/token permissions separately. Obtain authorized organization mapping, notice/consent, safeguarding, retention, privacy and security review and restricted staging test before live pilot. Existing documentary release gates remain mandatory; successful synthetic CI is not a production security assessment.

E7A modifies no UI, production configuration, synthetic session implementation or static bundle. Existing tests and immutable references remain unchanged. 

## E7B successor
The provisional lifecycle/store port and its limitations are documented in `engineering/e7b-session-lifecycle.md`. No production runtime wiring is authorized.

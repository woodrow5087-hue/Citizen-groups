import { AsyncLocalStorage } from "node:async_hooks";
import * as oidc from "openid-client";
import { boundedBody } from "./primitives.mjs";
export class OidcRejected extends Error {}
export class ProviderUnavailable extends Error {}
// Explicit trusted server metadata; no browser-chosen issuer/discovery/URLs.
export function createOidcAdapter({
  metadata,
  clientId,
  clientSecret,
  redirectUri,
  fetch = globalThis.fetch,
}) {
  const issuer = new URL(metadata.issuer);
  if (
    issuer.protocol !== "https:" ||
    issuer.username ||
    issuer.password ||
    issuer.search ||
    issuer.hash
  )
    throw TypeError("HTTPS issuer required");
  for (const name of ["authorization_endpoint", "token_endpoint", "jwks_uri"])
    if (new URL(metadata[name]).origin !== issuer.origin)
      throw TypeError("Issuer endpoint boundary");
  if (new URL(redirectUri).protocol !== "https:" || !clientId || !clientSecret)
    throw TypeError("Confidential client configuration required");
  const exchangeScope = new AsyncLocalStorage();
  const config = new oidc.Configuration(
    metadata,
    clientId,
    { id_token_signed_response_alg: "RS256" },
    oidc.ClientSecretBasic(clientSecret),
  );
  config[oidc.customFetch] = async (url, options) => {
    if (new URL(url).origin !== issuer.origin)
      throw Error("Issuer network boundary");
    let response, bytes;
    try {
      response = await fetch(url, {
        ...options,
        redirect: "error",
        signal: AbortSignal.any([
          ...(options.signal ? [options.signal] : []),
          ...(exchangeScope.getStore() ? [exchangeScope.getStore()] : []),
          AbortSignal.timeout(5000),
        ]),
      });
      if (response.status >= 500 || response.status === 429) {
        await response.body?.cancel();
        throw new ProviderUnavailable();
      }
      bytes = await boundedBody(response.body, 65536);
    } catch {
      throw new ProviderUnavailable();
    }
    return new Response(bytes, {
      status: response.status,
      headers: response.headers,
    });
  };
  // Require application-level JWKS signature checks in addition to TLS and claims.
  oidc.enableNonRepudiationChecks(config);
  return Object.freeze({
    issuer: metadata.issuer,
    clientId,
    redirectUri,
    async begin({ state, nonce, verifier }) {
      return oidc.buildAuthorizationUrl(config, {
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid groups",
        state,
        nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
      }).href;
    },
    async exchange({ url, state, nonce, verifier, signal }) {
      let tokens;
      try {
        tokens = await exchangeScope.run(signal, () =>
          oidc.authorizationCodeGrant(config, new URL(url), {
            expectedState: state,
            expectedNonce: nonce,
            pkceCodeVerifier: verifier,
            idTokenExpected: true,
          }),
        );
      } catch (e) {
        for (
          let cause = e, depth = 0;
          cause && depth < 5;
          cause = cause.cause, depth++
        )
          if (cause instanceof ProviderUnavailable)
            throw new ProviderUnavailable();
        throw new OidcRejected();
      }
      return {
        claims: tokens.claims(),
        tokens: {
          access_token: tokens.access_token,
          token_type: tokens.token_type,
          expires_in: tokens.expires_in,
          ...(tokens.refresh_token
            ? { refresh_token: tokens.refresh_token }
            : {}),
        },
      };
    },
  });
}

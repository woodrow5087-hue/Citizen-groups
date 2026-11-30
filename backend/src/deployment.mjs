// No implicit environment import or Netlify function registration. A reviewed
// server configuration receipt is not itself proof of security approval.
export function assertStagingActivation(m) {
  const uuid = (value) =>
    typeof value === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      value,
    );
  const checks = {
    origin: m?.origin === "https://rally-one-staging.netlify.app",
    environment: m?.businessEnvironment === "staging",
    site: uuid(m?.siteId) && m.siteId === m.approvedStagingSiteId,
    branch: m?.branch === "rally-one/develop",
    // Netlify's primary staging-branch deploy may have platform context production.
    context: ["branch-deploy", "production"].includes(m?.context),
    synthetic: m?.syntheticOnly === true,
    inheritance: m?.sharedInheritanceVerified === true,
    store: m?.durableStoreApproved === true,
    keys: m?.keyCustodyApproved === true,
    authorization:
      typeof m?.deploymentAuthorization === "string" &&
      m.deploymentAuthorization.length > 8,
    commit:
      /^[a-f0-9]{40}$/.test(m?.approvedCommit || "") &&
      m.actualCommit === m.approvedCommit,
  };
  if (Object.values(checks).some((v) => !v))
    throw Error("Staging backend activation remains blocked");
  if (m.liveData === true || m.production === true)
    throw Error("Live data and production require separate reviewed release");
  return Object.freeze(checks);
}
export function createNetlifyHandler({
  app,
  manifest,
  clientKeyForContext,
  deploymentForContext,
}) {
  assertStagingActivation(manifest);
  if (
    typeof clientKeyForContext !== "function" ||
    typeof deploymentForContext !== "function"
  )
    throw TypeError("Trusted edge deployment and client adapters required");
  return async (request, context) => {
    try {
      const observed = deploymentForContext(context);
      assertStagingActivation({
        ...manifest,
        origin: new URL(request.url).origin,
        siteId: observed.siteId,
        branch: observed.branch,
        context: observed.context,
        actualCommit: observed.commit,
      });
    } catch {
      return new Response('{"state":"unavailable"}', {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    }
    return app.handle(request, { clientKey: clientKeyForContext(context) });
  };
}

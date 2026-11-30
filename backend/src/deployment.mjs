// No implicit environment import or Netlify function registration. This is a
// reviewed-composition seam; private project visibility is not authentication.
export function assertStagingActivation(m) {
  const checks = {
    origin: m?.origin === "https://rally-one-staging.netlify.app",
    context: m?.context === "branch-deploy",
    synthetic: m?.syntheticOnly === true,
    inheritance: m?.sharedInheritanceVerified === true,
    store: m?.durableStoreApproved === true,
    keys: m?.keyCustodyApproved === true,
    authorization:
      typeof m?.deploymentAuthorization === "string" &&
      m.deploymentAuthorization.length > 8,
    commit: /^[a-f0-9]{40}$/.test(m?.approvedCommit || ""),
  };
  if (Object.values(checks).some((v) => !v))
    throw Error("Staging backend activation remains blocked");
  if (m.liveData === true || m.production === true)
    throw Error("Live data and production require separate reviewed release");
  return Object.freeze(checks);
}
export function createNetlifyHandler({ app, manifest, clientKeyForContext }) {
  assertStagingActivation(manifest);
  if (typeof clientKeyForContext !== "function")
    throw TypeError("Trusted edge identity adapter required");
  return (request, context) =>
    app.handle(request, { clientKey: clientKeyForContext(context) });
}

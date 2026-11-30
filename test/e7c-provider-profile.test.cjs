'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {PCO_ISSUER,validIssuer,organizationMatches,checkDiscovery}=require('../pilot/e7c-provider-profile.cjs');
const d={issuer:PCO_ISSUER,authorization_endpoint:PCO_ISSUER+'/oauth/authorize',token_endpoint:PCO_ISSUER+'/oauth/token',jwks_uri:PCO_ISSUER+'/oauth/discovery/keys',userinfo_endpoint:PCO_ISSUER+'/oauth/userinfo',revocation_endpoint:PCO_ISSUER+'/oauth/revoke',scopes_supported:['openid','groups'],response_types_supported:['code'],grant_types_supported:['authorization_code'],response_modes_supported:['query'],code_challenge_methods_supported:['S256'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_basic'],claims_supported:['iss','sub','aud','exp','iat','organization_id']};
test('public discovery capability contract rejects drift in pinned destinations and required capabilities',()=>{
 assert.deepEqual(checkDiscovery(d),[]);
 for(const [key,value] of Object.entries({issuer:PCO_ISSUER+'/',token_endpoint:'https://other.invalid/token',jwks_uri:'https://other.invalid/keys',scopes_supported:['openid'],code_challenge_methods_supported:['plain'],id_token_signing_alg_values_supported:['none'],claims_supported:['sub']}))assert.ok(checkDiscovery({...d,[key]:value}).length,key);
});
test('exact issuer comparison does not normalize aliases or unsafe URLs',()=>{
 assert.equal(validIssuer(PCO_ISSUER),true);
 for(const x of [PCO_ISSUER+'/',PCO_ISSUER+'/other','http://api.planningcenteronline.com','https://api.planningcenteronline.com?x=1','https://user@api.planningcenteronline.com','https://api.planningcenteronline.com:443'])assert.equal(validIssuer(x),false,x);
 assert.equal(validIssuer('https://issuer.example.invalid/'),true);
 assert.equal(organizationMatches(PCO_ISSUER,'123456',{organization_id:123456}),true);
 assert.equal(organizationMatches(PCO_ISSUER,'123456',{}),false);
});

'use strict';
// Server-only, public configuration profile. No credentials, token exchange,
// identity-provider connection or account data. Exact issuer strings are
// identity keys: URL parsing must not silently add a slash.
const PCO_ISSUER='https://api.planningcenteronline.com';
const DISCOVERY=PCO_ISSUER+'/.well-known/openid-configuration';
function validIssuer(value){
 if(typeof value!=='string')return false;
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return false;
  if(u.origin===PCO_ISSUER)return value===PCO_ISSUER;
  return u.href===value||(u.pathname==='/'&&u.href===value+'/');
 }catch{return false;}
}
function organizationMatches(issuer,configured,claims){
 if(issuer!==PCO_ISSUER)return true;
 // The documented PCO ID-token organization_id is numeric. Do not derive
 // tenant from name/email or let an absent/mismatched claim reach mapping.
 return Number.isSafeInteger(claims.organization_id)&&claims.organization_id>0&&String(claims.organization_id)===configured;
}
function checkDiscovery(d){
 const failures=[];
 if(!d||typeof d!=='object'||Array.isArray(d))return ['Missing discovery document'];
 const expected={issuer:PCO_ISSUER,authorization_endpoint:PCO_ISSUER+'/oauth/authorize',token_endpoint:PCO_ISSUER+'/oauth/token',jwks_uri:PCO_ISSUER+'/oauth/discovery/keys',userinfo_endpoint:PCO_ISSUER+'/oauth/userinfo',revocation_endpoint:PCO_ISSUER+'/oauth/revoke'};
 for(const [key,value] of Object.entries(expected))if(d[key]!==value)failures.push(key+' changed');
 const required={scopes_supported:['openid','groups'],response_types_supported:['code'],grant_types_supported:['authorization_code'],response_modes_supported:['query'],code_challenge_methods_supported:['S256'],id_token_signing_alg_values_supported:['RS256'],token_endpoint_auth_methods_supported:['client_secret_basic'],claims_supported:['iss','sub','aud','exp','iat','organization_id']};
 for(const [key,values] of Object.entries(required))if(!Array.isArray(d[key])||!values.every(v=>d[key].includes(v)))failures.push(key+' missing required capability');
 return failures;
}
module.exports={PCO_ISSUER,DISCOVERY,validIssuer,organizationMatches,checkDiscovery};

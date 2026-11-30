'use strict';
// Server-only architecture rehearsal. Not a JWT verifier or login service.
// The verifier port MUST be an independently reviewed OIDC library adapter
// bound to a configured issuer/client, signature/JWKS, PKCE, state, nonce
// and exact redirect. No such production adapter is supplied or enabled.
// This boundary accepts only the trusted library's validated ID-token claims,
// never browser JSON, decoded unverified JWTs, access tokens or userinfo.
const {timingSafeEqual}=require('node:crypto');
const {validIssuer,organizationMatches}=require('./e7c-provider-profile.cjs');
const freeze=Object.freeze;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const opaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const text=(v,n=255)=>typeof v==='string'&&v.length>0&&v.length<=n&&/^[\x21-\x7e]+$/.test(v);
const internalId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v);
const eq=(a,b)=>opaque(a)&&opaque(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const https=v=>{try{const u=new URL(v);return typeof v==='string'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href===v;}catch{return false;}};
const deny=()=>freeze({state:'restricted'});
const unavailable=()=>freeze({state:'unavailable'});
function createIdentityBoundary({issuer,clientId,redirectUri,organizationId,verifyCodeWithOidcLibrary,lookupApprovedMapping,now=Date.now,deadlineMs=5000,maxConcurrent=2}={}){
 if(!validIssuer(issuer)||!https(redirectUri)||!text(clientId)||!internalId(organizationId)||
  typeof verifyCodeWithOidcLibrary!=='function'||typeof lookupApprovedMapping!=='function'||typeof now!=='function'||
  !Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>8)
  throw TypeError('Invalid identity boundary configuration');
 // Only server-owned transaction code may invoke this port after atomically
 // consuming state and binding to the same browser. Do not expose as HTTP.
 let active=0;
 async function verifyTransaction(tx){
  if(!exact(tx,['code','codeVerifier','nonce','redirectUri','startedAt'])||!text(tx.code,512)||
   !opaque(tx.codeVerifier)||!opaque(tx.nonce)||tx.redirectUri!==redirectUri||!Number.isSafeInteger(tx.startedAt))return deny();
  const started=now();
  if(!Number.isSafeInteger(started)||tx.startedAt<0||started<tx.startedAt||started-tx.startedAt>=300000)return deny();
  // Saturation fails closed. An uncooperative adapter retains its physical
  // slot until settlement, even after the caller's deadline.
  if(active>=maxConcurrent)return unavailable();
  active++;
  const controller=new AbortController();let timer;
  try{
   const work=Promise.resolve().then(()=>verifyCodeWithOidcLibrary(freeze({issuer,clientId,redirectUri,
    code:tx.code,codeVerifier:tx.codeVerifier,expectedNonce:tx.nonce}),controller.signal));
   work.then(()=>{active--;},()=>{active--;});
   const result=await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('deadline'));},deadlineMs);})]);
   const at=now();
   if(!Number.isSafeInteger(at)||at<started||at-tx.startedAt>=300000)return deny();
   // A narrow adapter receipt, not a self-attested browser 'verified' flag.
   // This only has authority because the function is a trusted server dependency.
   if(!exact(result,['kind','claims'])||result.kind!=='validated-id-token'||!obj(result.claims))return deny();
   const c=result.claims,second=Math.floor(at/1000);
   // Deliberately single-client audiences only. No implicit trust in other
   // audiences or in roles/email/tenant claims from the identity provider.
   const aud=c.aud===clientId||(Array.isArray(c.aud)&&c.aud.length===1&&c.aud[0]===clientId);
   if(c.iss!==issuer||!aud||(Object.hasOwn(c,'azp')&&c.azp!==clientId)||
    !text(c.sub)||!eq(c.nonce,tx.nonce)||!Number.isSafeInteger(c.exp)||!Number.isSafeInteger(c.iat)||
    c.exp<=second||c.iat<0||c.iat>second+30||c.iat<Math.floor(tx.startedAt/1000)-30||c.exp<=c.iat||
    (Object.hasOwn(c,'nbf')&&(!Number.isSafeInteger(c.nbf)||c.nbf>second))||
    c.exp>Math.floor(Number.MAX_SAFE_INTEGER/1000))return deny();
   if(!organizationMatches(issuer,organizationId,c))return deny();
   const identity=freeze({issuer,subject:c.sub,organizationId});
   // Exact issuer/subject/organization mapping from an existing approved
   // registry. No email/name auto-linking, self-enrollment or token roles.
   let mapping;try{mapping=lookupApprovedMapping(identity);}catch{return unavailable();}
   if(!obj(mapping)||mapping.issuer!==issuer||mapping.subject!==c.sub||mapping.organizationId!==organizationId||
    mapping.active!==true||mapping.adult!==true||mapping.consent!==true||!internalId(mapping.personId)||
    !internalId(mapping.groupId)||!internalId(mapping.version)||!Array.isArray(mapping.scopes)||mapping.scopes.length!==1||mapping.scopes[0]!=='groups:read')return deny();
   const end=now();
   if(!Number.isSafeInteger(end)||end<at||end>=c.exp*1000||end-tx.startedAt>=300000)return deny();
   return freeze({state:'eligible',identity,grant:freeze({personId:mapping.personId,groupId:mapping.groupId,version:mapping.version,
    scopes:freeze(['groups:read'])}),credentialExpiresAt:c.exp*1000});
  }catch{return unavailable();}finally{clearTimeout(timer);}
 }
 // No token minting, cookies, session storage or production wiring in E7A.
 return freeze({verifyTransaction});
}
module.exports={createIdentityBoundary};

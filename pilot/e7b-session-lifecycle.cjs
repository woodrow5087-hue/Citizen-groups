'use strict';
// Server-only session contract rehearsal. The injected store MUST provide
// serializable, atomic, durable transactions with commit-before-return and
// rollback on failure. No production adapter, cookies, HTTP or login routes.
// Trusted caller alone supplies the result of E7A + consumed login ID.
const {randomBytes,createHash}=require('node:crypto');
const freeze=Object.freeze;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const opaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/.test(v);
const text=v=>typeof v==='string'&&v.length>0&&v.length<=255&&/^[\x21-\x7e]+$/.test(v);
const digest=v=>createHash('sha256').update(v).digest('base64url');
const secret=()=>randomBytes(32).toString('base64url');
const restricted=()=>freeze({state:'restricted'});
const unavailable=()=>freeze({state:'unavailable'});
const scopes=v=>Array.isArray(v)&&v.length===1&&v[0]==='groups:read';
const grantShape=g=>exact(g,['personId','groupId','version','scopes'])&&id(g.personId)&&id(g.groupId)&&id(g.version)&&scopes(g.scopes);
const copyGrant=g=>freeze({personId:g.personId,groupId:g.groupId,version:g.version,scopes:freeze(['groups:read'])});
const copyIdentity=i=>freeze({issuer:i.issuer,subject:i.subject,organizationId:i.organizationId});
function createSessionLifecycle({store,issuer,organizationId,lookupApprovedMapping,now=Date.now,idleMs=1800000,absoluteMs=28800000}={}){
 let url;try{url=new URL(issuer);}catch{throw TypeError('Invalid session issuer');}
 if(url.protocol!=='https:'||url.href!==issuer||url.username||url.password||url.search||url.hash||!id(organizationId)||
 !store||typeof store.transact!=='function'||typeof lookupApprovedMapping!=='function'||typeof now!=='function'||
 !Number.isSafeInteger(idleMs)||idleMs<1||!Number.isSafeInteger(absoluteMs)||absoluteMs<idleMs||absoluteMs>28800000)
 throw TypeError('Invalid session lifecycle configuration');
 const identityShape=i=>exact(i,['issuer','subject','organizationId'])&&i.issuer===issuer&&i.organizationId===organizationId&&text(i.subject);
 const eligible=e=>exact(e,['state','identity','grant','credentialExpiresAt'])&&e.state==='eligible'&&identityShape(e.identity)&&grantShape(e.grant)&&Number.isSafeInteger(e.credentialExpiresAt);
 const time=()=>{const t=now();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-28800000)throw Error('Invalid clock');return t;};
 function grantCurrent(i,g){
  const m=lookupApprovedMapping(copyIdentity(i));
  if(m&&typeof m.then==='function')throw Error('Mapping adapter must provide a synchronous authoritative snapshot');
  return !!m&&m.issuer===i.issuer&&m.subject===i.subject&&m.organizationId===i.organizationId&&
   m.active===true&&m.adult===true&&m.consent===true&&scopes(m.scopes)&&
   m.personId===g.personId&&m.groupId===g.groupId&&m.version===g.version;
 }
 // The store callback runs synchronously inside a serializable transaction.
 // Production DB adapter must enforce these semantics, TTL cleanup, limits,
 // and atomic claim uniqueness across processes; in-memory tests do not.
 async function transaction(work){try{return await store.transact(work);}catch{return unavailable();}}
 function current(t,d,k){
  const r=t.get(d);
  if(!r)return null;
  if(!exact(r,['digest','identity','grant','createdAt','lastSeen','expiresAt'])||r.digest!==d||!identityShape(r.identity)||!grantShape(r.grant)||
   ![r.createdAt,r.lastSeen,r.expiresAt].every(Number.isSafeInteger)||r.createdAt<0||r.lastSeen<r.createdAt||r.expiresAt<=r.createdAt||
   r.expiresAt-r.createdAt>absoluteMs||k<r.lastSeen||k>=r.expiresAt||k-r.lastSeen>=idleMs||
   !grantCurrent(r.identity,r.grant)){t.remove(d);return null;}
  return r;
 }
 async function issueAfterVerifiedLogin(input){
  if(!exact(input,['loginId','verifiedAt','eligibility'])||!opaque(input.loginId)||!Number.isSafeInteger(input.verifiedAt)||!eligible(input.eligibility))return restricted();
  // Snapshot immutable E7A result before awaiting the store. Never accept
  // a client-provided eligibility receipt or login ID in a future BFF.
  const e=input.eligibility,i=copyIdentity(e.identity),g=copyGrant(e.grant),credentialExpiresAt=e.credentialExpiresAt,
   loginDigest=digest(input.loginId),verifiedAt=input.verifiedAt;
  return transaction(t=>{
   const k=time();
   if(verifiedAt<0||k<verifiedAt||k-verifiedAt>=60000||credentialExpiresAt<=k||!grantCurrent(i,g))return restricted();
   // The upstream BFF must consume state before verifying; claimLogin is
   // an additional atomic issuance guard for the same server transaction.
   if(!t.claimLogin(loginDigest,verifiedAt+300000,k))return restricted();
   const token=secret(),d=digest(token),expiresAt=Math.min(k+absoluteMs,credentialExpiresAt);
   t.insert(freeze({digest:d,identity:i,grant:g,createdAt:k,lastSeen:k,expiresAt}));
   return freeze({state:'issued',sessionToken:token,expiresAt});
  });
 }
 async function inspect(token,{touch=false}={}){
  if(!opaque(token)||typeof touch!=='boolean')return restricted();
  const d=digest(token);
  return transaction(t=>{
   const k=time(),r=current(t,d,k);if(!r)return restricted();
   if(touch)t.update(freeze({...r,lastSeen:k}));
   // Server-internal authorization context. Never serialize it to a browser.
   return freeze({state:'authorized',identity:copyIdentity(r.identity),grant:copyGrant(r.grant),expiresAt:r.expiresAt});
  });
 }
 async function rotate(token){
  if(!opaque(token))return restricted();
  const d=digest(token);
  return transaction(t=>{
   const k=time(),r=current(t,d,k);if(!r)return restricted();
   const next=secret(),nd=digest(next);
   t.remove(d);t.insert(freeze({...r,digest:nd,lastSeen:k}));
   return freeze({state:'rotated',sessionToken:next,expiresAt:r.expiresAt});
  });
 }
 async function logout(token){
  if(!opaque(token))return restricted();
  return transaction(t=>{t.remove(digest(token));return freeze({state:'signed-out'});});
 }
 // First disable/change the approved mapping in its authoritative registry,
 // then revoke its sessions. Pending login invalidation is upstream.
 async function revokeIdentity(identity){
  if(!identityShape(identity))return restricted();
  const i=copyIdentity(identity);
  return transaction(t=>{t.removeIdentity(i);return freeze({state:'revoked'});});
 }
 return freeze({issueAfterVerifiedLogin,inspect,rotate,logout,revokeIdentity});
}
module.exports={createSessionLifecycle};

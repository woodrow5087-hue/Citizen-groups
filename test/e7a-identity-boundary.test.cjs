'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs');
const {createIdentityBoundary}=require('../pilot/e7a-identity-boundary.cjs');
const epoch=Date.parse('2026-11-29T12:00:00Z'),issuer='https://issuer.example.invalid/',clientId='fictional-rally',redirectUri='https://rally.example.invalid/callback',organizationId='sample-org';
const tx={code:'fictional-code',codeVerifier:'a'.repeat(43),nonce:'b'.repeat(43),redirectUri,startedAt:epoch};
const claims={iss:issuer,aud:clientId,sub:'fictional-subject',nonce:tx.nonce,iat:epoch/1000,exp:epoch/1000+600};
const mapping={issuer,subject:claims.sub,organizationId,active:true,adult:true,consent:true,personId:'sample-person',groupId:'sample-group',version:'v1',scopes:['groups:read']};
const receipt=c=>({kind:'validated-id-token',claims:c});
const setup=(opts={})=>createIdentityBoundary({issuer,clientId,redirectUri,organizationId,now:()=>epoch,verifyCodeWithOidcLibrary:async()=>receipt(claims),lookupApprovedMapping:()=>mapping,...opts});
test('E7A trusted verifier receives pinned settings and only minimized identity/grant escapes',async()=>{
 let called=0;
 const auth=setup({verifyCodeWithOidcLibrary:async(p,signal)=>{called++;assert.equal(signal.aborted,false);assert.deepEqual(p,{issuer,clientId,redirectUri,code:tx.code,codeVerifier:tx.codeVerifier,expectedNonce:tx.nonce});return receipt({...claims,email:'untrusted@example.invalid',roles:['admin'],organizationId:'other'});},
 lookupApprovedMapping:i=>{assert.deepEqual(i,{issuer,subject:claims.sub,organizationId});return {...mapping,privateNote:'never return'};}});
 const r=await auth.verifyTransaction(tx);assert.equal(called,1);assert.equal(r.state,'eligible');
 assert.deepEqual(r.identity,{issuer,subject:claims.sub,organizationId});
 assert.deepEqual(r.grant,{personId:mapping.personId,groupId:mapping.groupId,version:'v1',scopes:['groups:read']});
 assert.equal(r.credentialExpiresAt,claims.exp*1000);
 assert.doesNotMatch(JSON.stringify(r),/fictional-code|email|admin|privateNote|nonce|codeVerifier/);
 assert.equal(Object.isFrozen(r.grant.scopes),true);
});
test('E7A rejects forged transactions before verifier invocation',async()=>{
 let calls=0;const auth=setup({verifyCodeWithOidcLibrary:async()=>{calls++;return receipt(claims);}});
 for(const bad of [{...tx,role:'admin'},{...tx,redirectUri:'https://evil.invalid/'},{...tx,nonce:'invalid'},{...tx,codeVerifier:'x'},{...tx,startedAt:epoch-300000},{...tx,startedAt:epoch+1},{...tx,code:''}])
  assert.deepEqual(await auth.verifyTransaction(bad),{state:'restricted'});
 assert.equal(calls,0);
});
test('E7A claim and receipt failures cannot reach the mapping owner',async()=>{
 let mapped=0;
 const cases=[claims,{kind:'decoded-token',claims},...[
  {iss:'https://other.example.invalid/'},{aud:'other'},{aud:[clientId,'other']},{azp:'other'},
  {sub:''},{nonce:'c'.repeat(43)},{exp:epoch/1000},{exp:Infinity},{iat:epoch/1000+31},
  {iat:epoch/1000-31},{nbf:epoch/1000+1}
 ].map(c=>receipt({...claims,...c}))];
 for(const result of cases){
  const auth=setup({verifyCodeWithOidcLibrary:async()=>result,lookupApprovedMapping:()=>{mapped++;return mapping;}});
  assert.deepEqual(await auth.verifyTransaction(tx),{state:'restricted'});
 }
 assert.equal(mapped,0);
 assert.equal((await setup({verifyCodeWithOidcLibrary:async()=>receipt({...claims,aud:[clientId],azp:clientId})}).verifyTransaction(tx)).state,'eligible');
});
test('E7A exact approved adult consent mapping, not token profile, determines access',async()=>{
 for(const g of [null,{...mapping,issuer:'other'},{...mapping,subject:'different'},{...mapping,organizationId:'other'},
  {...mapping,active:false},{...mapping,adult:false},{...mapping,consent:'true'},{...mapping,scopes:['groups:read','admin']},{...mapping,groupId:'../other'},{...mapping,version:''}]){
  const auth=setup({lookupApprovedMapping:()=>g});
  assert.deepEqual(await auth.verifyTransaction(tx),{state:'restricted'});
 }
 assert.deepEqual(await setup({lookupApprovedMapping:()=>{throw Error('private');}}).verifyTransaction(tx),{state:'unavailable'});
});
test('E7A expired transaction during verification fails closed',async()=>{
 let clock=epoch;const auth=setup({now:()=>clock,verifyCodeWithOidcLibrary:async()=>{clock+=300000;return receipt(claims);}});
 assert.deepEqual(await auth.verifyTransaction(tx),{state:'restricted'});
});
test('E7A verifier timeout retains physical slot until noncooperative work settles',async()=>{
 let finish,signal;const auth=setup({maxConcurrent:1,deadlineMs:15,verifyCodeWithOidcLibrary:(_,s)=>{signal=s;return new Promise(r=>{finish=r;});}});
 const first=await auth.verifyTransaction(tx);assert.deepEqual(first,{state:'unavailable'});assert.equal(signal.aborted,true);
 assert.deepEqual(await auth.verifyTransaction(tx),{state:'unavailable'});
 finish(receipt(claims));await new Promise(r=>setImmediate(r));
 const later=auth.verifyTransaction(tx);await new Promise(r=>setImmediate(r));finish(receipt(claims));assert.equal((await later).state,'eligible');
});
test('E7A production adapter required; never wired into synthetic runtime or static build',()=>{
 assert.throws(()=>setup({verifyCodeWithOidcLibrary:undefined}),/Invalid identity/);
 assert.throws(()=>setup({issuer:'http://issuer.example.invalid/'}),/Invalid identity/);
 assert.throws(()=>setup({redirectUri:'https://rally.example.invalid/callback?next=x'}),/Invalid identity/);
 for(const file of ['../scripts/build.cjs','../foundation2/index.html','../pilot/s11e-local-review.cjs','../pilot/s11a-synthetic-auth.cjs']){
  assert.doesNotMatch(fs.readFileSync(require.resolve(file),'utf8'),/e7a-identity-boundary/);
 }
});

test('E7C documented Planning Center issuer is exact and organization claim is mandatory',async()=>{
 const pco='https://api.planningcenteronline.com',org='123456';
 const g={...mapping,issuer:pco,organizationId:org};
 let mapped=0;
 const pcoSetup=c=>setup({issuer:pco,organizationId:org,verifyCodeWithOidcLibrary:async()=>receipt(c),lookupApprovedMapping:i=>{mapped++;assert.equal(i.organizationId,org);return g;}});
 const valid={...claims,iss:pco,organization_id:123456};
 assert.equal((await pcoSetup(valid).verifyTransaction(tx)).state,'eligible');assert.equal(mapped,1);
 for(const c of [{...valid,iss:pco+'/'},{...valid,organization_id:789},{...valid,organization_id:undefined},{...valid,organization_id:'123456'},{...valid,organization_id:123456.1}]){
  assert.deepEqual(await pcoSetup(c).verifyTransaction(tx),{state:'restricted'});
 }
 assert.equal(mapped,1);
 assert.throws(()=>setup({issuer:pco+'/'}),/Invalid identity/);
});

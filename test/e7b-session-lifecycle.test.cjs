'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto'),fs=require('node:fs');
const {createSessionLifecycle}=require('../pilot/e7b-session-lifecycle.cjs');
const epoch=Date.parse('2026-11-29T12:00:00Z'),issuer='https://issuer.example.invalid/',organizationId='sample-org';
const identity={issuer,organizationId,subject:'sample-a'},grant={personId:'person-a',groupId:'group-a',version:'v1',scopes:['groups:read']};
const approved={...identity,...grant,active:true,adult:true,consent:true};
const token=()=>randomBytes(32).toString('base64url');
// Test-only serialized copy-on-write store. Real persistence, distributed
// locking, limits and retention must be implemented and reviewed separately.
function fixture(){
 let sessions=new Map(),claims=new Map(),tail=Promise.resolve(),fail=false;
 const store={transact(work){
  const result=tail.then(()=>{
   const rows=new Map(sessions),used=new Map(claims);
   const tx={get:k=>rows.get(k),insert:r=>{if(rows.has(r.digest))throw Error('duplicate');rows.set(r.digest,r);},
    update:r=>{if(!rows.has(r.digest))throw Error('missing');rows.set(r.digest,r);},remove:k=>rows.delete(k),
    removeIdentity:i=>{for(const [k,r] of rows)if(r.identity.issuer===i.issuer&&r.identity.subject===i.subject&&r.identity.organizationId===i.organizationId)rows.delete(k);},
    claimLogin(k,expiresAt,now){for(const [key,exp] of used)if(exp<=now)used.delete(key);if(used.has(k))return false;used.set(k,expiresAt);return true;}};
   const value=work(tx);if(fail){fail=false;throw Error('commit failed');}
   sessions=rows;claims=used;return value;
  });tail=result.catch(()=>{});return result;
 }};
 return {store,snapshot:()=>({sessions:[...sessions.values()],claims:[...claims]}),failCommit:()=>{fail=true;}};
}
function setup(opts={}){
 const db=fixture();let clock=epoch,mapping=approved;
 const config={store:db.store,issuer,organizationId,now:()=>clock,lookupApprovedMapping:()=>mapping,...opts};
 const api=createSessionLifecycle(config),second=createSessionLifecycle(config);
 const input=(patch={})=>({loginId:token(),verifiedAt:clock,eligibility:{state:'eligible',identity,grant,credentialExpiresAt:epoch+28800000},...patch});
 return {db,api,second,input,setTime:v=>{clock=v;},setMapping:v=>{mapping=v;}};
}
test('E7B one verified login yields at most one opaque session across instances; digest only stored',async()=>{
 const h=setup(),input=h.input();
 const both=await Promise.all([h.api.issueAfterVerifiedLogin(input),h.second.issueAfterVerifiedLogin(input)]);
 assert.deepEqual(both.map(r=>r.state).sort(),['issued','restricted']);
 const r=both.find(r=>r.state==='issued');assert.match(r.sessionToken,/^[A-Za-z0-9_-]{43}$/);
 assert.equal(h.db.snapshot().sessions.length,1);assert.equal(h.db.snapshot().claims.length,1);
 const stored=JSON.stringify(h.db.snapshot());assert.ok(!stored.includes(r.sessionToken));assert.ok(!stored.includes(input.loginId));
 const verified=await h.second.inspect(r.sessionToken);assert.equal(verified.state,'authorized');assert.deepEqual(verified.grant,grant);
 assert.equal(verified.sessionToken,undefined);
});
test('E7B refuses stale, malformed, cross-tenant or unapproved eligibility',async()=>{
 const h=setup(),good=h.input();
 for(const input of [{...good,verifiedAt:epoch-60000},{...good,verifiedAt:epoch+1},{...good,role:'admin'},
 {...good,eligibility:{...good.eligibility,credentialExpiresAt:epoch}},
 {...good,eligibility:{...good.eligibility,identity:{...identity,organizationId:'other'}}},
 {...good,eligibility:{...good.eligibility,grant:{...grant,scopes:['groups:read','admin']}}}]){
  assert.deepEqual(await h.api.issueAfterVerifiedLogin(input),{state:'restricted'});
 }
 h.setMapping({...approved,consent:false});assert.deepEqual(await h.api.issueAfterVerifiedLogin(good),{state:'restricted'});
 assert.equal(h.db.snapshot().sessions.length,0);
});
test('E7B concurrent rotation accepts only one successor and retains original deadline',async()=>{
 const h=setup(),r=await h.api.issueAfterVerifiedLogin(h.input());h.setTime(epoch+5000);
 const results=await Promise.all([h.api.rotate(r.sessionToken),h.second.rotate(r.sessionToken)]);
 assert.deepEqual(results.map(x=>x.state).sort(),['restricted','rotated']);
 const next=results.find(x=>x.state==='rotated');assert.equal(next.expiresAt,r.expiresAt);assert.notEqual(next.sessionToken,r.sessionToken);
 assert.equal((await h.api.inspect(r.sessionToken)).state,'restricted');
 assert.equal((await h.second.inspect(next.sessionToken)).state,'authorized');assert.equal(h.db.snapshot().sessions.length,1);
 assert.equal(h.db.snapshot().sessions[0].createdAt,epoch);
});
test('E7B idle expiry, absolute expiry, credential expiry and backwards clock fail closed',async()=>{
 for(const scenario of ['idle','absolute','credential','rollback']){
  const h=setup({idleMs:100,absoluteMs:200}),i=h.input();
  if(scenario==='credential')i.eligibility.credentialExpiresAt=epoch+40;
  const r=await h.api.issueAfterVerifiedLogin(i);assert.equal(r.state,'issued');
  if(scenario==='absolute'){h.setTime(epoch+90);assert.equal((await h.api.inspect(r.sessionToken,{touch:true})).state,'authorized');h.setTime(epoch+180);await h.api.inspect(r.sessionToken,{touch:true});h.setTime(epoch+200);}
  else h.setTime(epoch+({idle:100,credential:40,rollback:-1}[scenario]));
  assert.equal((await h.api.inspect(r.sessionToken)).state,'restricted');
  assert.equal(h.db.snapshot().sessions.length,0);
 }
});
test('E7B passive inspection does not extend idle lifetime; authorized activity can',async()=>{
 const h=setup({idleMs:100,absoluteMs:400}),r=await h.api.issueAfterVerifiedLogin(h.input());
 h.setTime(epoch+80);assert.equal((await h.api.inspect(r.sessionToken)).state,'authorized');
 h.setTime(epoch+100);assert.equal((await h.api.inspect(r.sessionToken)).state,'restricted');
 const n=await h.api.issueAfterVerifiedLogin(h.input());h.setTime(epoch+180);await h.api.inspect(n.sessionToken,{touch:true});
 h.setTime(epoch+210);assert.equal((await h.api.inspect(n.sessionToken)).state,'authorized');
});
test('E7B withdrawal, changed mapping, explicit revocation and logout invalidate access across instances',async()=>{
 const h=setup();
 const a=await h.api.issueAfterVerifiedLogin(h.input()),b=await h.second.issueAfterVerifiedLogin(h.input());
 h.setMapping({...approved,version:'v2'});
 assert.equal((await h.second.inspect(a.sessionToken)).state,'restricted');
 assert.equal((await h.api.rotate(b.sessionToken)).state,'restricted');
 h.setMapping(approved);
 const c=await h.api.issueAfterVerifiedLogin(h.input()),d=await h.second.issueAfterVerifiedLogin(h.input());
 h.setMapping({...approved,consent:false});
 assert.deepEqual(await h.api.revokeIdentity(identity),{state:'revoked'});
 assert.equal((await h.second.inspect(c.sessionToken)).state,'restricted');
 assert.equal((await h.api.inspect(d.sessionToken)).state,'restricted');
 h.setMapping(approved);const e=await h.api.issueAfterVerifiedLogin(h.input());
 assert.deepEqual(await h.second.logout(e.sessionToken),{state:'signed-out'});
 assert.deepEqual(await h.api.logout(e.sessionToken),{state:'signed-out'});
 assert.equal((await h.api.inspect(e.sessionToken)).state,'restricted');
});
test('E7B unavailable mapping or failed store commit never returns successful issuance or rotation',async()=>{
 const h=setup(),i=h.input();h.db.failCommit();
 assert.deepEqual(await h.api.issueAfterVerifiedLogin(i),{state:'unavailable'});
 assert.equal(h.db.snapshot().sessions.length,0);assert.equal(h.db.snapshot().claims.length,0);
 const r=await h.api.issueAfterVerifiedLogin(i);h.db.failCommit();
 assert.deepEqual(await h.api.rotate(r.sessionToken),{state:'unavailable'});
 assert.equal((await h.second.inspect(r.sessionToken)).state,'authorized');
 const bad=setup({lookupApprovedMapping:()=>{throw Error('registry unavailable');}});
 assert.deepEqual(await bad.api.issueAfterVerifiedLogin(bad.input()),{state:'unavailable'});
});
test('E7B session architecture is not wired into synthetic lab or public build',()=>{
 for(const file of ['../scripts/build.cjs','../foundation2/index.html','../pilot/s11e-local-review.cjs','../pilot/s11a-synthetic-auth.cjs'])
  assert.doesNotMatch(fs.readFileSync(require.resolve(file),'utf8'),/e7b-session-lifecycle/);
});

test('E7C session contract accepts exact Planning Center issuer without normalizing identity',async()=>{
 const pco='https://api.planningcenteronline.com',org='123456';
 const i={...identity,issuer:pco,organizationId:org};
 const h=setup({issuer:pco,organizationId:org,lookupApprovedMapping:()=>({...approved,...i})});
 const input=h.input();input.eligibility.identity=i;
 const result=await h.api.issueAfterVerifiedLogin(input);assert.equal(result.state,'issued');
 const inspected=await h.api.inspect(result.sessionToken);assert.equal(inspected.identity.issuer,pco);
 assert.deepEqual(await h.api.revokeIdentity({...i,issuer:pco+'/'}),{state:'restricted'});
 assert.equal((await h.api.inspect(result.sessionToken)).state,'authorized');
 assert.throws(()=>setup({issuer:pco+'/'}),/Invalid session lifecycle/);
});

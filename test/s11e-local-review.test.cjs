'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {createLocalPilot}=require('../pilot/s11e-local-review.cjs');
const fs=require('node:fs');
async function lab(t,opts={}){
 const app=createLocalPilot(opts);const url=await app.start();t.after(()=>app.close());
 async function get(cookie){const r=await fetch(url+'/',{headers:cookie?{cookie}:{}});const html=await r.text();return {r,html,cookie:cookie||r.headers.get('set-cookie')?.split(';')[0],csrf:html.match(/name="csrf" value="([^"]+)"/)?.[1]};}
 async function post(page,action,extra={}){return fetch(url+'/action',{method:'POST',redirect:'manual',headers:{cookie:page.cookie,origin:url,'content-type':'application/x-www-form-urlencoded',...extra},body:new URLSearchParams({csrf:page.csrf,action})});}
 async function readGroup(cookie,opts={}){
  const r=await fetch(url+'/api/v1/member/group',{headers:cookie?{cookie}:{},...opts});
  return {r,body:await r.json()};
 }
 return {url,get,post,readGroup};
}
test('11E.2 loopback lab uses no-store and restrictive headers; no live auth or protected content before consent',async t=>{
 const h=await lab(t),p=await h.get();assert.match(h.url,/^http:\/\/127\.0\.0\.1:/);
 assert.equal(p.r.status,200);assert.match(p.r.headers.get('cache-control'),/no-store/);
 assert.equal(p.r.headers.get('referrer-policy'),'same-origin');
 assert.match(p.r.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
 assert.match(p.r.headers.get('content-security-policy'),/default-src 'none'/);
 assert.match(p.html,/FICTIONAL REVIEW/);assert.doesNotMatch(p.html,/Wednesday Group|Sunday Group|sessionToken/);
 assert.ok(p.csrf);assert.equal((await fetch(h.url+'/pilot/s11a-synthetic-auth.cjs')).status,404);
});
test('11E.3 explicit opt-in executes existing chain, outage/empty distinguished, switch clears old view',async t=>{
 const h=await lab(t);let p=await h.get();assert.equal((await h.post(p,'consent-alpha')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Wednesday Group/);assert.doesNotMatch(p.html,/Sunday Group|sessionToken|person-alpha/);
 await h.post(p,'outage');p=await h.get(p.cookie);assert.match(p.html,/Information temporarily unavailable/);assert.doesNotMatch(p.html,/Wednesday Group|No upcoming gathering/);
 await h.post(p,'empty');p=await h.get(p.cookie);assert.match(p.html,/No upcoming gathering in this verified sample/);
 await h.post(p,'normal');p=await h.get(p.cookie);assert.match(p.html,/Wednesday gathering/);
 await h.post(p,'consent-beta');p=await h.get(p.cookie);assert.match(p.html,/Sunday Group/);assert.doesNotMatch(p.html,/Wednesday Group/);
 await h.post(p,'withdraw');p=await h.get(p.cookie);assert.doesNotMatch(p.html,/Sunday Group|Wednesday Group/);assert.match(p.html,/Choose to participate/);
});
test('E6A stale provider observations never expose old protected group data; restoration requires a fresh read',async t=>{
 const h=await lab(t);let p=await h.get();assert.equal((await h.post(p,'consent-alpha')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Wednesday Group/);
 assert.equal((await h.post(p,'stale')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Information temporarily unavailable/);
 assert.doesNotMatch(p.html,/Wednesday Group|Wednesday gathering|No upcoming gathering in this verified sample/);
 assert.equal((await h.post(p,'normal')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Wednesday Group/);
});

test('E6A explicit sample access revocation destroys current grants and requires fresh opt-in',async t=>{
 const h=await lab(t);let p=await h.get();await h.post(p,'consent-alpha');
 p=await h.get(p.cookie);assert.match(p.html,/Wednesday Group/);
 assert.equal((await h.post(p,'revoke-access')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Choose to participate/);
 assert.doesNotMatch(p.html,/Wednesday Group|Wednesday gathering|sessionToken|person-alpha/);
 assert.equal((await h.post(p,'normal')).status,303);
 p=await h.get(p.cookie);assert.doesNotMatch(p.html,/Wednesday Group/);
 assert.equal((await h.post(p,'consent-beta')).status,303);
 p=await h.get(p.cookie);assert.match(p.html,/Sunday Group/);assert.doesNotMatch(p.html,/Wednesday Group/);
});

test('11E.4 shutdown and reset require fresh opt-in, browser lab instances isolated',async t=>{
 const h=await lab(t);let a=await h.get(),b=await h.get();
 await h.post(a,'consent-alpha');await h.post(b,'consent-beta');a=await h.get(a.cookie);b=await h.get(b.cookie);
 assert.match(a.html,/Wednesday Group/);assert.match(b.html,/Sunday Group/);
 await h.post(a,'shutdown');a=await h.get(a.cookie);assert.match(a.html,/Review paused/);assert.doesNotMatch(a.html,/Wednesday Group/);
 assert.equal((await h.post(a,'consent-alpha')).status,409);
 await h.post(a,'restart');a=await h.get(a.cookie);assert.match(a.html,/Choose to participate/);assert.doesNotMatch(a.html,/Wednesday Group/);
 assert.match((await h.get(b.cookie)).html,/Sunday Group/);
});
test('11E.4 rejects wrong origin/CSRF/cookie, unknown action and remote host',async t=>{
 const h=await lab(t),p=await h.get(),b=await h.get();
 assert.equal((await h.post(p,'consent-alpha',{origin:'https://evil.invalid'})).status,403);
 assert.equal((await h.post(p,'consent-alpha',{origin:'null'})).status,403);
 assert.equal((await h.post({...p,csrf:b.csrf},'consent-alpha')).status,403);
 assert.equal((await h.post({...p,cookie:'rally_lab=bogus'},'consent-alpha')).status,403);
 assert.equal((await h.post(p,'arbitrary')).status,409);
 assert.equal((await fetch(h.url+'/',{headers:{'x-forwarded-for':'192.0.2.1'}})).status,403);
 assert.doesNotMatch((await h.get(p.cookie)).html,/Wednesday Group/);
});
test('11E.4 bounded capacity and expiry remove local lab state',async t=>{
 let n=Date.parse('2026-11-25T12:00:00Z');const h=await lab(t,{now:()=>n,maxLabs:1}),p=await h.get();
 await h.post(p,'consent-alpha');assert.match((await h.get(p.cookie)).html,/Wednesday Group/);
 assert.equal((await h.get()).r.status,503);n+=30*60*1000;
 const q=await h.get();assert.equal(q.r.status,200);assert.doesNotMatch(q.html,/Wednesday Group/);
});
test('11E.6 no pilot files copied by static build or imported from app entry',()=>{
 const build=fs.readFileSync(require.resolve('../scripts/build.cjs'),'utf8'),index=fs.readFileSync(require.resolve('../index.html'),'utf8');
 assert.doesNotMatch(build,/s11e-local-review|s11e-pilot-view|['"]pilot['"]/);
 assert.doesNotMatch(index,/s11e-local-review|s11e-pilot-view/);
});

test('E6B member API uses existing verified session and returns only the permitted projection',async t=>{
 const h=await lab(t,{maxLabs:2}),anonymous=await h.readGroup();
 const denied={state:'restricted',source:null,checkedAt:null,group:null,nextGathering:null};
 assert.equal(anonymous.r.status,403);assert.deepEqual(anonymous.body,denied);
 assert.equal(anonymous.r.headers.get('set-cookie'),null);
 let a=await h.get(),b=await h.get();
 assert.deepEqual((await h.readGroup(a.cookie)).body,denied);
 assert.equal((await h.post(a,'consent-alpha')).status,303);
 assert.equal((await h.post(b,'consent-beta')).status,303);
 const first=await h.readGroup(a.cookie),second=await h.readGroup(b.cookie);
 assert.equal(first.r.status,200);assert.equal(second.r.status,200);
 assert.match(first.r.headers.get('content-type'),/^application\/json/);
 assert.match(first.r.headers.get('cache-control'),/no-store/);
 assert.equal(first.r.headers.get('cross-origin-resource-policy'),'same-origin');
 assert.equal(first.r.headers.get('access-control-allow-origin'),null);
 assert.deepEqual(Object.keys(first.body).sort(),['checkedAt','group','nextGathering','source','state']);
 assert.deepEqual(first.body.group,{name:'Wednesday Group'});
 assert.deepEqual(second.body.group,{name:'Sunday Group'});
 assert.equal(first.body.source,'synthetic-verified-member');
 assert.deepEqual(Object.keys(first.body.nextGathering).sort(),['startsAt','title']);
 assert.equal(first.body.nextGathering.title,'Wednesday gathering');
 assert.ok(Number.isFinite(Date.parse(first.body.checkedAt)));
 assert.ok(Date.parse(first.body.nextGathering.startsAt)>Date.parse(first.body.checkedAt));
 assert.doesNotMatch(JSON.stringify(first.body),/sessionToken|person-alpha|group-alpha|Sunday Group|csrf|nonce/);
});
test('E6B member API distinguishes empty calendar, outage, stale source, revocation and reauthorization',async t=>{
 const h=await lab(t),p=await h.get();await h.post(p,'consent-alpha');
 assert.equal((await h.readGroup(p.cookie)).body.state,'ready');
 await h.post(p,'empty');let response=await h.readGroup(p.cookie);
 assert.equal(response.r.status,200);assert.deepEqual(response.body.group,{name:'Wednesday Group'});assert.equal(response.body.nextGathering,null);
 for(const mode of ['stale','outage']){
  await h.post(p,mode);response=await h.readGroup(p.cookie);
  assert.equal(response.r.status,503);
  assert.deepEqual(response.body,{state:'unavailable',source:null,checkedAt:null,group:null,nextGathering:null});
 }
 await h.post(p,'normal');assert.equal((await h.readGroup(p.cookie)).body.state,'ready');
 await h.post(p,'revoke-access');response=await h.readGroup(p.cookie);assert.equal(response.r.status,403);assert.equal(response.body.group,null);
 await h.post(p,'normal');assert.equal((await h.readGroup(p.cookie)).r.status,403);
 await h.post(p,'consent-beta');response=await h.readGroup(p.cookie);assert.deepEqual(response.body.group,{name:'Sunday Group'});
 await h.post(p,'logout');assert.equal((await h.readGroup(p.cookie)).r.status,403);
});
test('E6B member API rejects client identity selection, unsupported methods and cross-origin requests',async t=>{
 const h=await lab(t),p=await h.get();await h.post(p,'consent-alpha');
 for(const method of ['POST','PUT','DELETE','OPTIONS']){
  const r=await fetch(h.url+'/api/v1/member/group',{method,headers:{cookie:p.cookie}});
  assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET');
 }
 for(const suffix of ['?groupId=group-beta','?subject=beta','/group-beta']){
  assert.equal((await fetch(h.url+'/api/v1/member/group'+suffix,{headers:{cookie:p.cookie}})).status,404);
 }
 for(const headers of [{origin:'https://evil.invalid'},{authorization:'Bearer fake'}]){
  const r=await h.readGroup(p.cookie,{headers:{cookie:p.cookie,...headers}});
  assert.equal(r.r.status,403);assert.equal(r.body.group,null);
 }
 const r=await fetch(h.url+'/api/v1/member/group',{headers:{cookie:p.cookie,'sec-fetch-site':'cross-site'}});
 assert.equal(r.status,403);assert.doesNotMatch(await r.text(),/Wednesday Group/);
 assert.equal((await h.readGroup(p.cookie)).body.group.name,'Wednesday Group');
});
test('E6B expired cookie cannot retrieve member data or allocate a new lab',async t=>{
 let now=Date.parse('2026-11-29T12:00:00Z');const h=await lab(t,{now:()=>now,maxLabs:1}),p=await h.get();
 await h.post(p,'consent-alpha');assert.equal((await h.readGroup(p.cookie)).r.status,200);
 now+=30*60*1000;
 const r=await h.readGroup(p.cookie);assert.equal(r.r.status,403);assert.equal(r.body.group,null);assert.equal(r.r.headers.get('set-cookie'),null);
 assert.equal((await h.get()).r.status,200);
});

test('E6C member presentation is a data-free shell with narrowly scoped CSP, no anonymous allocation',async t=>{
 const h=await lab(t,{maxLabs:1});
 const r=await fetch(h.url+'/member'),html=await r.text();
 assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);
 assert.match(r.headers.get('cache-control'),/no-store/);
 assert.match(r.headers.get('content-security-policy'),/script-src 'self'; connect-src 'self'/);
 assert.match(r.headers.get('content-security-policy'),/form-action 'none'/);
 assert.match(html,/id="member-details"[^>]* hidden/);
 assert.doesNotMatch(html,/Wednesday Group|Sunday Group|sessionToken|person-alpha|group-alpha/);
 const script=await fetch(h.url+'/member-view.js');
 assert.match(script.headers.get('content-type'),/^text\/javascript/);
 const js=await script.text();
 assert.match(js,/fetch\('\/api\/v1\/member\/group'/);
 assert.doesNotMatch(js,/localStorage|sessionStorage|indexedDB|innerHTML|document\.cookie/);
 const a=await h.get();assert.equal(a.r.status,200);await h.post(a,'consent-alpha');
 const signed=await fetch(h.url+'/member',{headers:{cookie:a.cookie}});
 assert.equal(await signed.text(),html,'Member shell never contains server member data');
 assert.equal((await fetch(h.url+'/member?subject=beta')).status,404);
 assert.equal((await fetch(h.url+'/member-view.js?x=1')).status,404);
 assert.equal((await fetch(h.url+'/member',{headers:{'sec-fetch-site':'cross-site'}})).status,403);
});

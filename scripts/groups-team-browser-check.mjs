// Approved presentation integration: exercise real saved records, native targets
// and return origins. No engine/permission/storage policy is mocked.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const base=process.argv[2];assert.ok(base,'Pass the built/immutable preview origin');
const engine=process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch({headless:true});
const out='test-results/groups-team/'+engine.name(),results=[];await mkdir(out,{recursive:true});let failure=null;
const key=role=>'rally-one-foundation2-v1:'+role+':primary';
const get=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function scenario(p,role){await p.locator('#preview-tools>summary').click();await p.locator('#scenario').selectOption(role);}
async function check(p,name){
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>null)));});await frames(p);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow');
 const a=await new AxeBuilder({page:p}).analyze();assert.deepEqual(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],name+' accessibility');
 const sizes=await p.locator('#today button:visible,#today summary:visible').evaluateAll(a=>a.map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));
 assert.ok(sizes.every(x=>x.width>=43&&x.height>=43),name+' native controls '+JSON.stringify(sizes));
 await p.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});
}
async function focusOrigin(p,id){await p.waitForFunction(id=>document.activeElement?.dataset.returnFocus===id,id);}
async function contentFocus(p,visible,name){
 const state=await p.locator('#today').evaluate(e=>({active:e===document.activeElement,visible:e.matches(':focus-visible'),style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));
 assert.equal(state.visible,visible,name+' content focus-visible');
 if(visible){assert.equal(state.active,true,name+' route handoff');assert.notEqual(state.style,'none',name+' visible keyboard outline');assert.ok(state.width>=2,name+' keyboard outline size');}
 else assert.equal(state.style,'none',name+' no persistent content outline');
}
async function keyboardControl(p,name){
 await p.keyboard.press('Tab');
 const state=await p.evaluate(()=>{const e=document.activeElement;return{control:e?.matches('a,button,input,textarea,select,summary'),visible:e?.matches(':focus-visible'),style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}});
 assert.equal(state.control,true,name+' native keyboard control');assert.equal(state.visible,true,name+' keyboard focus-visible');assert.notEqual(state.style,'none',name+' visible control outline');assert.ok(state.width>=2,name+' control outline size');
 await contentFocus(p,false,name+' transfers from content');
}
try{
 for(const width of [320,375,390,430])for(const [role,route] of [['group','groups'],['team','team']]){
  const ctx=await browser.newContext({viewport:{width,height:844},timezoneId:'America/Denver',reducedMotion:width===320?'reduce':'no-preference'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));await p.goto(new URL('/foundation2/',base).href);await p.locator('.adaptive-today').waitFor();await scenario(p,role);await p.locator('#primary-nav [data-route='+route+']').click();
  const legacy=await p.evaluate(()=>Object.fromEntries(['rallypoint-phase1-2026','rallypoint-today-ui-v1','rallypoint-wednesday-chat-lab-v1','rallypoint-blank-battle-v1'].map(k=>[k,localStorage.getItem(k)])));
  await check(p,width+'-'+route+'-pending');
  const before=await p.locator('.group-primary,.team-primary').evaluate(e=>e.getBoundingClientRect().height);
  if(route==='groups'){
   const unread=await get(p,'rally-one-foundation2-v1:group:conversation');
   await p.locator('[data-group-action=group-rsvp][data-value=going]').click();
   assert.equal(await p.locator('.group-response-status strong').innerText(),'Going');
   assert.equal(await get(p,'rally-one-foundation2-v1:group:conversation'),unread,'RSVP never reads a message');
   const saved=JSON.parse(await get(p,key(role)));assert.ok(Object.values(saved.eventResponses.records).some(r=>r.kind==='group'&&r.value==='going'));
   await check(p,width+'-groups-going');
   assert.ok(await p.locator('.group-primary').evaluate((e,h)=>e.getBoundingClientRect().height<=h,before),'Saved RSVP must compact the primary widget');
   await p.reload();await p.locator('.group-primary').waitFor();assert.equal(await p.locator('.group-response-status strong').innerText(),'Going');
   await p.locator('[data-group-action=group-rsvp][data-value=maybe]').click();assert.equal(await p.locator('.group-response-status strong').innerText(),'Maybe');
   await p.locator('[data-group-action=group-rsvp][data-value=clear]').click();assert.equal(await p.locator('.group-response-status strong').innerText(),'RSVP open');
   await p.locator('[data-rel-contact=anna]').click();await p.locator('.relational-dialog[open]').waitFor();await p.keyboard.press('Escape');await focusOrigin(p,'groups-contact-anna');
   await p.locator('.group-care-detail>summary').click();await p.locator('[data-return-focus=groups-care-conversation]').click();await p.frameLocator('#premium-connect').locator('#thread-input').waitFor();await p.locator('.connect-return').click();await focusOrigin(p,'groups-care-conversation');
   assert.equal(await p.locator('.group-care-detail').getAttribute('open'),'','Back reveals the actual care origin');
  }else{
   await p.locator('[data-team-action=serving-response][data-value=confirmed]').click();assert.equal(await p.locator('.team-availability strong').innerText(),'Confirmed');
   await check(p,width+'-team-confirmed');assert.ok(await p.locator('.team-primary').evaluate((e,h)=>e.getBoundingClientRect().height<=h,before),'Confirmed primary must compact');
   await p.locator('[data-team-action=serving-response][data-value=declined]').click();
   assert.equal(await p.locator('.team-assignment+.team-coverage.is-needed').count(),1,'Decline foregrounds the genuine coverage response');
   await p.locator('[data-team-action=serving-coverage][data-value=request]').click();await check(p,width+'-team-coverage');
   await p.reload();await p.locator('.team-primary').waitFor();assert.equal(await p.locator('[data-team-action=serving-coverage]').getAttribute('data-value'),'withdraw');
   await p.locator('[data-return-focus=huddle-connect]').click();await p.frameLocator('#premium-connect').locator('#room-scroll').waitFor();await p.locator('.connect-return').click();await focusOrigin(p,'huddle-connect');
   await p.locator('[data-team-action=serving-coverage][data-value=withdraw]').click();await p.locator('[data-team-action=serving-response][data-value=confirmed]').click();assert.equal(await p.locator('[data-team-action=serving-coverage]').count(),0);
   await p.locator('details.team-coverage>summary').click();assert.equal(await p.locator('.team-coverage a').isVisible(),true,'Existing full serving tools remain reachable');
  }
  await p.evaluate(()=>document.documentElement.style.fontSize='200%');await check(p,width+'-'+route+'-enlarged');
  assert.deepEqual(await p.evaluate(()=>Object.fromEntries(['rallypoint-phase1-2026','rallypoint-today-ui-v1','rallypoint-wednesday-chat-lab-v1','rallypoint-blank-battle-v1'].map(k=>[k,localStorage.getItem(k)]))),legacy);assert.deepEqual(errors,[]);
  results.push({width,route,responses:'passed',persistence:'passed',focus:'passed',enlarged:'passed',legacyKeysUnchanged:true});await ctx.close();
 }
 for(const role of ['visitor','leader','unavailable','group-denied','serving-outage']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),p=await ctx.newPage();await p.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));await p.goto(new URL('/foundation2/',base).href);await p.locator('.adaptive-today').waitFor();await scenario(p,role);
  for(const route of ['groups','team']){await p.locator('#primary-nav [data-route='+route+']').click();await check(p,role+'-'+route);if(role==='visitor')assert.equal(await p.locator('[data-group-action],[data-team-action],[data-chat-open]').count(),0);}
  if(role==='leader')assert.equal(await p.locator('.team-leader-notice').count(),1);
  results.push({role,permissionViews:'passed'});await ctx.close();
 }
 for(const touch of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'}),p=await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));await p.goto(new URL('/foundation2/',base).href);await p.locator('.adaptive-today').waitFor();await scenario(p,'connected');
  const activate=async locator=>touch?locator.tap():locator.click();
  await activate(p.locator('#primary-nav [data-route=groups]'));await contentFocus(p,false,'Pointer/touch route');
  await activate(p.locator('[data-group-action=group-rsvp][data-value=going]'));await contentFocus(p,false,'Pointer/touch saved response');
  await keyboardControl(p,'Tab after response');
  for(let i=0;i<80;i++){if(await p.evaluate(()=>document.activeElement?.matches('#primary-nav [data-route=team]')))break;await p.keyboard.press('Tab');}
  assert.equal(await p.evaluate(()=>document.activeElement?.matches('#primary-nav [data-route=team]')),true,'Team reached through native Tab order');
  await p.keyboard.press('Enter');await p.locator('.team-primary').waitFor();await contentFocus(p,true,'Keyboard route');
  await p.screenshot({path:out+'/focus-'+(touch?'touch':'pointer')+'-keyboard-content.png',animations:'disabled'});
  await keyboardControl(p,'Tab after route');
  await p.screenshot({path:out+'/focus-'+(touch?'touch':'pointer')+'-keyboard-control.png',animations:'disabled'});
  await activate(p.locator('.team-primary .group-overline'));await contentFocus(p,false,'Pointer/touch clears keyboard indication');
  await p.screenshot({path:out+'/focus-'+(touch?'touch':'pointer')+'-content-clear.png',animations:'disabled'});
  results.push({touch,inputModality:'passed',persistentContentOutline:false,keyboardContentAndControlFocus:'passed'});await ctx.close();
 }
}catch(e){failure=String(e.stack||e);throw e;}finally{await browser.close();await writeFile(out+'/results.json',JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceStatus:execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),base,engine:engine.name(),results,failure},null,2));}
console.log('Groups/Team passed '+results.length+' context/viewport journeys in '+engine.name());

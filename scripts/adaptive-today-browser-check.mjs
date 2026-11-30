import assert from 'node:assert/strict';import {chromium,webkit} from 'playwright';import AxeBuilder from '@axe-core/playwright';import {mkdir,writeFile} from 'node:fs/promises';import {execFileSync} from 'node:child_process';
const base=process.argv[2],out='test-results/adaptive-today/'+(process.env.CONVERGENCE_BROWSER||'chromium');await mkdir(out,{recursive:true});const browser=await(process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium).launch();const results=[];let failure=null;
try{for(const role of ['visitor','group','team','connected','leader'])for(const width of [320,390]){
 const c=await browser.newContext({viewport:{width,height:844},timezoneId:'America/Denver',reducedMotion:width===320?'reduce':'no-preference'});const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.setFixedTime(new Date('2026-12-02T12:00:00Z'));await p.goto(new URL('/foundation2/',base).href);await p.locator('.adaptive-today').waitFor();await p.locator('#preview-tools>summary').click();await p.locator('#scenario').selectOption(role);await p.evaluate(()=>document.fonts.ready);assert.equal(await p.locator('#today .rolebar,#today [onclick]').count(),0);
 const check=async state=>{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),role+state+' overflow');const a=await new AxeBuilder({page:p}).analyze();assert.deepEqual(a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],role+state+' axe');await p.screenshot({path:out+'/'+role+'-'+width+'-'+state+'.png',fullPage:true,animations:'disabled'});};await check('pending');
 if(role==='leader'){assert.equal(await p.locator('.sig-priority-domain').getAttribute('data-stack-size'),'3');assert.equal(await p.locator('.community.wide').count(),1,'Three actual responsibilities leave no half-empty community row');}
 if(role==='connected'){
  const trigger=p.locator('[popovertarget=adaptive-serve-response]').first();await trigger.click();assert.equal(await p.locator('#adaptive-serve-response').evaluate(el=>el.matches(':popover-open')),true);await p.keyboard.press('Escape');assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
  assert.equal(await p.locator('.sig-priority-domain').getAttribute('data-stack-size'),'2');
  assert.equal(await p.locator('.community.wide').count(),0);
  if(width===390){const bounds=await p.evaluate(()=>({scripture:document.querySelector('.scripture').getBoundingClientRect().bottom,nav:document.querySelector('#primary-nav').getBoundingClientRect().top}));assert.ok(bounds.scripture<bounds.nav,'Default iPhone viewport exposes commitment, secondary widgets, people and Scripture');}
  const cursor=await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:connected:conversation'));
  await trigger.click();await p.locator('#adaptive-serve-response [data-command=serve]').click();
  assert.equal(await p.locator('.sig-priority-domain').getAttribute('data-stack-size'),'1');
  assert.equal(await p.locator('.priority').getAttribute('data-motion-task'),'group-rsvp','Secondary-first save keeps the genuine remaining commitment');
  assert.equal(await p.locator('.community.wide').count(),1,'Real secondary response reclaims the empty grid position');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:connected:conversation')),cursor);
  await check('partial');
 }
 if(role!=='visitor'){
  const before=await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:'+document.querySelector('#scenario').value+':conversation'));
  if(await p.locator('.priority [data-command=rsvp-maybe]').count())await p.locator('.priority [data-command=rsvp-maybe]').click();
  if(await p.locator('.priority [data-command=serve-decline]').count())await p.locator('.priority [data-command=serve-decline]').click();
  if(role==='leader')for(const button of await p.locator('[data-command=leader]').all()){await p.locator('.leader-actions summary').click();await button.click();break;}
  if(role!=='leader'){assert.equal(await p.locator('.sig-completion--complete').count(),1);
   assert.equal(await p.locator('.community:not(.wide)').count(),0,'No half-empty community row after completion');
   if(role==='connected')assert.equal(await p.locator('.coming>summary').count(),1,'One plans disclosure');
   assert.equal(await p.locator('[data-ask-entry]:visible').count(),1,'One visible Ask entry');
   await check('all-set');await p.reload();await p.locator('.adaptive-today').waitFor();assert.equal(await p.locator('.sig-completion--complete').count(),1,'Real responses survive reload');}
  const after=await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:'+document.querySelector('#scenario').value+':conversation'));assert.equal(after,before,'Responding never marks conversation read');
  if(role==='group'||role==='connected'){await p.locator('a.community').click();await p.frameLocator('#premium-connect').locator('#screen-thread').waitFor();await p.goBack();await p.locator('.adaptive-today').waitFor();assert.match(await p.locator('a.community').innerText(),/You’re caught up/,'Only opening actual group thread advances unread');assert.equal(await p.locator('a.community').getAttribute('data-unread'),'0');assert.equal(await p.locator('a.community .big').count(),0,'Caught-up invitation has no oversized zero count');assert.equal(await p.locator('[data-return-focus=today-connect]').evaluate(el=>el===document.activeElement),true,'Contextual Connect restores origin focus');}
 }
 await p.evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await p.locator('.adaptive-today').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=32),'200% actually enlarges adaptive content');await check('enlarged');assert.deepEqual(errors,[]);results.push({role,width,axe:'passed',persistence:'passed',nativePopover:role==='connected'?'passed':'not-applicable'});await c.close();
}}catch(e){failure=String(e.stack||e);throw e;}finally{await browser.close();await writeFile(out+'/results.json',JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceStatus:execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim(),base,results,failure},null,2));}console.log('Adaptive Today passed '+results.length+' role/viewport journeys');

// Fictional-only presentation rehearsal over existing domain/state owners.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2];assert.ok(base,'Pass static review origin');
const engine=process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium;
const out='test-results/executive-product/'+engine.name();await mkdir(out,{recursive:true});
const browser=await engine.launch(),results=[];
const clock='2026-12-02T17:00:00Z';
try{
 for(const [role,width,scale] of [['visitor',390,1],['connected',390,1],['team',390,1],['leader',390,1],['leader',320,1],['leader',430,1],['leader',320,2]]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Denver',reducedMotion:scale===2?'reduce':'no-preference',...(role==='leader'&&width===390?{recordVideo:{dir:out,size:{width:390,height:844}}}:{})});
  await context.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q);});
  const page=await context.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===new URL(base).origin||['data:','blob:'].includes(url.protocol))return route.continue();external.push(url.origin);return route.abort();});
  await page.clock.setFixedTime(new Date(clock));await page.goto(new URL('/foundation2/',base).href);if(await page.locator('#foundation-welcome').isVisible())await page.locator('#foundation-welcome').press('Escape');
  await page.locator('.greeting').waitFor();
  await page.locator('#preview-tools>summary').click();await page.locator('#scenario').selectOption(role);
  if(role==='connected')await page.locator('#preview-tools>summary').click(); // same option may retain disclosure
  if(await page.locator('#preview-tools[open]').count())await page.locator('#preview-tools>summary').click();
  const name={visitor:'Riley',connected:'Jordan',team:'Sam',leader:'Morgan'}[role];
  await page.locator('#preview-tools>summary').click();await page.locator('#member-profile-open').click();
  await page.locator('#member-profile input[name=name]').fill(name);await page.locator('#member-profile button[type=submit]').click();
  if(scale===2)await page.addStyleTag({content:':root{font-size:200%!important}'});
  const save=async name=>{await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>null)));});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+role+name+width+scale);await page.screenshot({path:out+'/'+role+'-'+width+'-'+scale+'-'+name+'.png',fullPage:true,animations:'disabled'});};
  await save('today');
  assert.equal(await page.locator('#primary-nav a').count(),4);
  const baseline=await page.evaluate(()=>({primary:localStorage.getItem('rallypoint-phase1-2026'),today:localStorage.getItem('rallypoint-today-ui-v1')}));
  if(role==='visitor'){
   assert.equal(await page.locator('[data-command]').count(),0);
   await page.locator('#primary-nav [data-route=groups]').click();await page.locator('[data-rel-entry=discovery]').first().click();await page.locator('[data-rel=close]').click();
   assert.equal(await page.locator('[data-group-action]').count(),0);
  }else{
   if(role!=='team'){
    await page.locator('#primary-nav [data-route=groups]').click();await save('groups');
    await page.locator('[data-group-action=group-rsvp][data-value=going]').click();await page.reload();if(await page.locator('#foundation-welcome').isVisible())await page.locator('#foundation-welcome').press('Escape');
    assert.equal(await page.locator('[data-group-action=group-rsvp][data-value=going]').getAttribute('aria-pressed'),'true');
    if(role==='leader'){
     assert.equal(await page.locator('.leader-review-row').count(),2);
     const labels=await new AxeBuilder({page}).withRules(['label-content-name-mismatch']).analyze();assert.deepEqual(labels.violations.map(v=>v.id),[]);
     await page.locator('[data-group-action=group-care-prayed]').click();
     await page.locator('.group-care-detail summary').click();await page.locator('[data-rel-care-options]').click();
     assert.equal(await page.locator('.relational-dialog').getAttribute('data-panel'),'prayer');
     await page.locator('#rel-prayer').fill('An explicitly authored fictional prayer for the rehearsal.');
     await page.locator('[data-rel=post]').click();await page.locator('[data-rel=close]').click();
     assert.equal(await page.evaluate(()=>document.activeElement?.dataset.returnFocus),'groups-care-review');
     await page.locator('[data-rel-care-options]').click();
     await page.locator('[data-rel=followup]').click();await page.locator('#direct-input').fill('Fictional check-in for our rehearsal. No external delivery.');
     await page.locator('.relational-dialog [data-action=send]').click();
     await page.locator('[data-rel=close]').click();
     assert.equal(await page.evaluate(()=>document.activeElement?.dataset.returnFocus),'groups-care-review');
     // Care was human-authored; a review button did not manufacture it.
     const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('rally-one-foundation2-v1:leader:primary')));
     assert.ok(saved.companionCare.marcus.completedAt);assert.notEqual(saved.attendance.marcus,'here');
     await page.locator('[data-group-action=group-leader][data-value=marcus]').click();
     assert.equal(await page.locator('.leader-review-row').count(),1);await save('care-and-review');
     await page.locator('[data-rel-entry=leader]').click();await page.locator('[data-rel=attendance][data-id=anna][data-value=here]').click();await page.locator('[data-rel=close]').click();
    }
   }
   await page.locator('#primary-nav [data-route=team]').click();
   await page.locator('[data-team-action=serving-response][data-value=declined]').click();
   await page.locator('[data-team-action=serving-coverage][data-value=request]').click();await save('coverage');
   await page.locator('[data-team-action=serving-coverage][data-value=withdraw]').click();await page.locator('[data-team-action=serving-response][data-value=confirmed]').click();
   await page.locator('[data-return-focus=team-connect]').click();
   const frame=page.frameLocator('#premium-connect');await frame.getByRole('tab',{name:'Plans',exact:true}).click();
   await page.locator('.connect-return').click();assert.equal(await page.evaluate(()=>document.activeElement?.dataset.returnFocus),'team-connect');
   await page.locator('#primary-nav [data-route=today]').click();
   if(role==='leader'){
    assert.equal(await page.locator('.priority').getAttribute('data-motion-task'),'leader-checkins');
    assert.doesNotMatch(await page.locator('.priority').innerText(),/Date unavailable/);
    await page.locator('.leader-actions>summary').click();await save('leader-priority');
    await page.locator('[data-command=leader][data-person=taylor]').click();
   }
   assert.equal(await page.locator('.greeting h1').innerText(),'You’re all set.');
   await page.reload();if(await page.locator('#foundation-welcome').isVisible())await page.locator('#foundation-welcome').press('Escape');assert.equal(await page.locator('.greeting h1').innerText(),'You’re all set.');await save('all-set');
  }
  await page.locator('#primary-nav [data-route=read]').click();
  assert.ok(await page.locator('.shell.signature-reading').count());
  if(scale===1)assert.ok(await page.locator('.header').evaluate(e=>e.getBoundingClientRect().height)<=50);
  await page.locator('[data-read-action=read]').click();
  await page.locator('[data-return-focus=classic-launch]').click();await page.locator('[data-read-view=home]').click();
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.returnFocus),'classic-launch');await save('read');
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(axe.violations.map(v=>v.id),[]);
  const after=await page.evaluate(()=>({primary:localStorage.getItem('rallypoint-phase1-2026'),today:localStorage.getItem('rallypoint-today-ui-v1')}));assert.deepEqual(after,baseline);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const video=page.video();await context.close();if(video)await video.saveAs(out+'/leader-journey.webm');
  results.push({role,width,scale,clock,fictional:true,localOnly:true,status:'passed'});console.log('Executive product passed',engine.name(),role,width,scale);
 }
 // Short-screen response sheet: original native popover, safe bounds and Escape.
 const ctx=await browser.newContext({viewport:{width:390,height:600},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q);});
 const p=await ctx.newPage();await p.goto(new URL('/foundation2/',base).href);if(await p.locator('#foundation-welcome').isVisible())await p.locator('#foundation-welcome').press('Escape');
 await p.locator('button[popovertarget=adaptive-serve-response]').click();
 const bounds=await p.locator('.adaptive-response:popover-open').boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=600);
 await p.locator('#foundation-welcome').press('Escape');assert.equal(await p.locator('.adaptive-response:popover-open').count(),0);
 await ctx.close();
}finally{await browser.close();await writeFile(out+'/results.json',JSON.stringify(results,null,2));}

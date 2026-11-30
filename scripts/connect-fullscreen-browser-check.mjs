import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2];assert.ok(base,'Pass a Foundation preview origin');
const engine=process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch();
const out='test-results/connect-fullscreen';await mkdir(out,{recursive:true});const results=[];
const settled=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function geometry(page,screen,short=false){
 await page.locator('body.foundation-conversation').waitFor();
 const g=await page.evaluate(screen=>{
  const frame=document.querySelector('#premium-connect'),d=frame.contentDocument,r=frame.getBoundingClientRect();
  const scroll=d.querySelector('#'+screen+'-scroll'),composer=d.querySelector('#'+screen+'-form');
  const a=scroll.getBoundingClientRect(),b=composer.getBoundingClientRect();
  const visible=selector=>getComputedStyle(document.querySelector(selector)).display!=='none';
  return {width:r.width,height:r.height,top:r.top,viewport:visualViewport.height,viewportWidth:innerWidth,
   parentHeight:document.documentElement.scrollHeight,outerOverflow:document.documentElement.scrollWidth>innerWidth+1,
   scrollHeight:a.height,composerBottom:r.top+b.bottom,composerHeight:b.height,
   header:visible('.header'),nav:visible('#primary-nav'),footer:visible('.preview-footer'),
   scrollOverflow:getComputedStyle(scroll).overflowY,innerOverflow:d.documentElement.scrollWidth>d.documentElement.clientWidth+1};
 },screen);
 assert.equal(g.header,false);assert.equal(g.nav,false);assert.equal(g.footer,false);
 assert.equal(g.outerOverflow,false);assert.equal(g.innerOverflow,false);
 assert.ok(g.width>=g.viewportWidth-2,'Conversation must use phone width');
 assert.ok(g.composerBottom<=g.viewport+3,'Composer must stay inside resized visual viewport: '+JSON.stringify(g));
 assert.ok(g.scrollHeight>=(short?80:Math.min(320,g.viewport*.42)),'Readable independent message viewport: '+JSON.stringify(g));
 assert.match(g.scrollOverflow,/auto|scroll/);
 if(!short)assert.ok(g.parentHeight<=g.viewport+3,'Normal conversation must not require outer scrolling: '+JSON.stringify(g));
 return g;
}
try{
 for(const width of [320,375,390,430]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'America/Denver',reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));
  await page.goto(new URL('/foundation2/',base).href);await page.locator('.greeting').waitFor();
  const frame=page.frameLocator('#premium-connect');
  await page.locator('.header-connect').click();await frame.locator('body.connect-member').waitFor();
  assert.equal(await page.locator('#primary-nav').isVisible(),true,'Inbox preserves tabs');
  const inboxHeight=await page.locator('#premium-connect').evaluate(e=>e.getBoundingClientRect().height);
  assert.equal(await frame.locator('.inbox-header .topline>.brand').isVisible(),false,'Only the parent app brand remains');
  assert.ok(await frame.locator('.story-ring').first().evaluate(e=>e.getBoundingClientRect().width>=60),'Readable people portraits');
  const inboxBox=await page.locator('#premium-connect').boundingBox();assert.ok(inboxBox.width>=width-2,'Inbox is an edge-to-edge destination');
  await page.screenshot({path:out+'/'+engine.name()+'-'+width+'-inbox.png'});
  await frame.locator('.people-rail [data-person=Jess]').click();await frame.locator('#screen-direct:not([hidden])').waitFor();await settled(page);
  const initial=await geometry(page,'direct');assert.ok(initial.height>inboxHeight+50,'Conversation should gain meaningful height');
  for(let i=0;i<8;i++){await frame.locator('#direct-input').fill('Fictional message '+i+'. A locally saved conversation message.');await frame.locator('#direct-form .send-btn').click();}
  await frame.locator('#direct-input').fill('An unsent local draft');await frame.locator('#direct-input').evaluate(e=>e.blur());await settled(page);
  await frame.locator('#direct-scroll').evaluate(e=>e.scrollTop=80);await settled(page);
  const before=await frame.locator('#direct-scroll').evaluate(e=>e.scrollTop);
  assert.ok(before>0);
  for(let i=0;i<3;i++){await page.evaluate(()=>{visualViewport.dispatchEvent(new Event('scroll'));visualViewport.dispatchEvent(new Event('resize'));});await settled(page);}
  assert.ok(Math.abs(await frame.locator('#direct-scroll').evaluate(e=>e.scrollTop)-before)<=1,'Viewport pan must preserve reading position');
  await page.screenshot({path:out+'/'+engine.name()+'-'+width+'-direct.png'});
  await frame.locator('#direct-input').focus();await page.setViewportSize({width,height:450});await settled(page);
  const shortened=await geometry(page,'direct',true);
  assert.equal(await frame.locator('#direct-input').inputValue(),'An unsent local draft');
  await page.setViewportSize({width,height:844});await settled(page);
  // Explicitly simulate the iOS split between layout and visual viewport.
  // This is not native keyboard proof: the actual phone remains the owner gate.
  await page.evaluate(()=>{
   Object.defineProperties(visualViewport,{height:{configurable:true,value:390},offsetTop:{configurable:true,value:105}});
   visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));
  });await settled(page);
  assert.equal(await page.locator('body.foundation-connect-keyboard').count(),1);
  const anchor=await page.evaluate(()=>{
   const f=document.querySelector('#premium-connect'),c=f.contentDocument.querySelector('#direct-form');
   return f.getBoundingClientRect().top+c.getBoundingClientRect().bottom-(visualViewport.offsetTop+visualViewport.height);
  });
  assert.ok(Math.abs(anchor)<=3,'Composer aligns to panned visual viewport bottom: '+anchor);
  await page.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));});await settled(page);
  assert.equal(await page.locator('body.foundation-connect-keyboard').count(),0);
  assert.equal(await frame.locator('#direct-input').inputValue(),'An unsent local draft');
  await page.reload();await frame.locator('#screen-direct:not([hidden])').waitFor();await settled(page);
  await geometry(page,'direct');assert.equal(await frame.locator('#direct-input').inputValue(),'An unsent local draft');
  await frame.locator('#direct-input').focus();await frame.locator('#direct-form .send-btn').click();
  assert.equal(await frame.locator('#direct-input').evaluate(e=>e===document.activeElement),true,'Pointer Send retains composer focus');
  assert.match(await frame.locator('#direct-new-messages').innerText(),/An unsent local draft/);
  await frame.locator('#screen-direct [data-open=inbox]').click();await frame.locator('#screen-inbox:not([hidden])').waitFor();
  assert.equal(await page.locator('#primary-nav').isVisible(),true,'Inbox restores main navigation');
  await page.locator('.connect-return').click();await page.locator('.greeting').waitFor();
  assert.equal(await page.locator('.header-connect').evaluate(e=>e===document.activeElement),true,'Origin focus');
  await page.locator('#primary-nav [data-route=groups]').click();
  await page.locator('.group-conversation [data-chat-open=group]').click();await frame.locator('#screen-thread:not([hidden])').waitFor();await settled(page);
  const thread=await geometry(page,'thread');
  const care=frame.locator('.foundation-group-care');
  assert.equal(await care.getAttribute('open'),null,'Ordinary group chat must not open as a care dashboard');
  assert.equal(await frame.locator('#prayer-moment').isVisible(),false);
  assert.equal(await frame.locator('.care-cues').isVisible(),false);
  assert.equal(await frame.locator('#thread-new-messages .message').count(),4);
  assert.equal(await frame.locator('#thread-scroll').evaluate(e=>e.lastElementChild.id),'thread-new-messages','Latest messages—not prayer/suggestions—end the timeline');
  const latest=await frame.locator('#thread-scroll').evaluate(e=>{
   const b=e.querySelector('#thread-new-messages .message:last-child .bubble').getBoundingClientRect(),r=e.getBoundingClientRect();
   return b.top>=r.top-2&&b.bottom<=r.bottom+2;
  });
  assert.ok(latest,'Opening group chat must show the complete latest message bubble');
  await page.screenshot({path:out+'/'+engine.name()+'-'+width+'-group.png'});
  await care.locator('summary').click();
  assert.equal(await frame.locator('#prayer-moment').isVisible(),true);
  assert.equal(await frame.locator('.care-cues').isVisible(),true);
  await page.screenshot({path:out+'/'+engine.name()+'-'+width+'-group-care.png'});
  await care.locator('summary').click();
  assert.equal(await frame.locator('#prayer-moment').isVisible(),false);
  assert.equal(await frame.locator('#thread-new-messages .message').count(),4,'Opening/closing optional care does not create a message');
  await frame.locator('#screen-thread [data-open=inbox]').click();await frame.locator('#screen-inbox:not([hidden])').waitFor();
  await frame.locator('#moment-open').click();await frame.locator('#screen-thread:not([hidden])').waitFor();
  assert.equal(await frame.locator('#prayer-moment').isVisible(),true,'Explicit prayer shortcut reveals group care');
  assert.equal(await care.getAttribute('open'),'');
  await frame.locator('#screen-thread [data-open=inbox]').click();await frame.locator('#screen-inbox:not([hidden])').waitFor();
  await frame.locator('.conversation-row[data-open=thread]').click();await frame.locator('#screen-thread:not([hidden])').waitFor();
  assert.equal(await care.getAttribute('open'),null,'Normal reentry collapses the optional tools again');
  await frame.locator('#screen-thread [data-open=inbox]').click();await frame.locator('#screen-inbox:not([hidden])').waitFor();
  await page.locator('.connect-return').click();await page.locator('.group-conversation').waitFor();
  await page.locator('.group-conversation [data-chat-open=group]').click();await frame.locator('#screen-thread:not([hidden])').waitFor();
  await page.goBack();await page.locator('.group-conversation').waitFor();assert.equal(await page.locator('#primary-nav').isVisible(),true);
  await page.locator('#primary-nav [data-route=team]').click();
  await page.locator('[data-return-focus=team-connect]').click();await frame.locator('#screen-room:not([hidden])').waitFor();await settled(page);
  const room=await geometry(page,'room');await page.screenshot({path:out+'/'+engine.name()+'-'+width+'-room.png'});
  await frame.getByRole('tab',{name:'Plans',exact:true}).click();assert.equal(await frame.locator('#room-panel-plans').isVisible(),true);
  await frame.getByRole('tab',{name:'People',exact:true}).click();assert.equal(await frame.locator('#room-panel-people').isVisible(),true);
  await frame.getByRole('tab',{name:'Chat',exact:true}).click();await settled(page);
  if(width===390){
   await page.evaluate(()=>document.documentElement.style.fontSize='200%');
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#premium-connect').contentDocument.documentElement).fontSize==='32px');
   assert.ok(await frame.locator('#room-scroll').evaluate(e=>e.clientHeight>100),'Enlarged room retains readable scrolling region');
   assert.ok(await frame.locator('html').evaluate(e=>e.scrollWidth<=innerWidth+1),'Enlarged room does not overflow horizontally');
   await page.evaluate(()=>document.documentElement.style.fontSize='');await settled(page);
   const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
   assert.deepEqual(axe.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[]);
  }
  await page.locator('.connect-return').click();await page.locator('.team-assignment').waitFor();
  assert.equal(await page.locator('#primary-nav').isVisible(),true);assert.deepEqual(errors,[]);
  results.push({width,inboxHeight,initial,shortened,thread,room});await context.close();
 }
}finally{await writeFile(out+'/'+engine.name()+'.json',JSON.stringify(results,null,2));await browser.close();}

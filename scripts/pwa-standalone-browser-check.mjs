// Emulated display mode is not native Home Screen / iPhone acceptance.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2];assert.ok(base);
const engine=process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(),out='test-results/pwa-standalone/'+engine.name(),results=[];
await mkdir(out,{recursive:true});
try{
 for(const width of [320,390,430]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q);});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('/foundation2/',base).href);if(await page.locator('#foundation-welcome').isVisible())await page.locator('#foundation-welcome').press('Escape');await page.locator('.greeting').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-rally-display'),'standalone');
  assert.equal(await page.locator('.foundation-launch').count(),0);
  for(const file of ['manifest.webmanifest','pwa/icon-180.png','pwa/icon-192.png','pwa/icon-512.png']){
   const r=await ctx.request.get(new URL('/foundation2/'+file,base).href);assert.equal(r.status(),200,file);
  }
  for(const route of ['today','groups','team','read']){
   await page.locator('#primary-nav [data-route='+route+']').click();
   await page.locator('#primary-nav [data-route='+route+'][aria-current=page]').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const nav=await page.locator('#primary-nav').boundingBox();assert.ok(nav.y>=0&&nav.y+nav.height<=844+1);
   await page.screenshot({path:out+'/'+width+'-'+route+'.png'});
  }
  await page.locator('.header-connect').click();const frame=page.frameLocator('#premium-connect');
  await frame.locator('body.connect-member').waitFor();await frame.locator('.people-rail [data-person=Jess]').click();
  await frame.locator('#screen-direct:not([hidden])').waitFor();
  assert.equal(await page.locator('#primary-nav').isVisible(),false);
  await frame.locator('#direct-input').fill('Standalone fictional draft');
  await page.reload();if(await page.locator('#foundation-welcome').isVisible())await page.locator('#foundation-welcome').press('Escape');await frame.locator('#screen-direct:not([hidden])').waitFor();
  assert.equal(await frame.locator('#direct-input').inputValue(),'Standalone fictional draft');
  await page.screenshot({path:out+'/'+width+'-connect.png'});
  await page.locator('.connect-return').click();await page.locator('#primary-nav [data-route=read][aria-current=page]').waitFor();
  // Use an actual hosted game entry, without changing its engine or progress.
  await page.locator('[data-game=blank]').click();
  await page.frameLocator('#foundation-game').locator('#bb-screen button').first().waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Hosted game must fit the installed shell');
  await page.locator('#standalone-mount>button').click();
  await page.locator('[data-return-focus=blank-launch]').waitFor();
  assert.equal(await page.locator('[data-return-focus=blank-launch]').evaluate(e=>e===document.activeElement),true);
  if(width===390){
   await page.setViewportSize({width:844,height:390});
   // Synthetic unequal display insets exercise the CSS contract without
   // claiming to reproduce native iPhone hardware/OS safe-area values.
   await page.evaluate(()=>{
    const s=document.documentElement.style;
    s.setProperty('--rally-safe-left','44px');s.setProperty('--rally-safe-right','12px');
    s.setProperty('--rally-safe-top','12px');s.setProperty('--rally-safe-bottom','21px');
   });
   for(const route of ['today','groups','team','read']){
    await page.locator('#primary-nav [data-route='+route+']').click();
    await page.locator('#primary-nav [data-route='+route+'][aria-current=page]').waitFor();
    const rect=await page.locator('#primary-nav').boundingBox();
    assert.ok(rect.x>=44&&rect.x+rect.width<=832,'Navigation respects asymmetric insets');
    assert.ok(Math.abs(rect.x+rect.width/2-(844+44-12)/2)<=2,'Navigation centered in safe rectangle');
    assert.ok(rect.y+rect.height<=390-21,'Navigation above bottom inset');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }
   await page.locator('#preview-tools>summary').click();
   await page.locator('#member-profile-open').click();
   const modal=page.locator('#member-dialog[open]');await modal.waitFor();
   const rect=await modal.boundingBox();
   assert.ok(rect.x>=44&&rect.x+rect.width<=832&&rect.y>=12&&rect.y+rect.height<=369,'Dialog inside safe rectangle');
   assert.match(await modal.evaluate(e=>getComputedStyle(e).overflowY),/auto|scroll/);
   await page.screenshot({path:out+'/landscape-profile.png'});
   await modal.locator('[data-member-close]').click();
   await page.locator('#member-dialog[open]').waitFor({state:'hidden'});
   await page.locator('#primary-nav [data-route=groups]').click();
   await page.locator('[data-rel-entry=people]').click();
   const people=page.locator('.relational-dialog[open]');await people.waitFor();
   const box=await people.boundingBox();
   assert.ok(box.x>=44&&box.x+box.width<=832&&box.y>=12&&box.y+box.height<=369,'Care/people dialog inside safe rectangle');
   await people.locator('[data-rel=close]').click();
   await page.evaluate(()=>{for(const key of ['left','right','top','bottom'])document.documentElement.style.removeProperty('--rally-safe-'+key);});
   await page.setViewportSize({width,height:844});
   await page.locator('#primary-nav [data-route=today]').click();
   assert.equal(await page.locator('#primary-nav').isVisible(),true);
  }
  assert.deepEqual(errors,[]);results.push({width,engine:engine.name(),display:'emulated standalone',routes:'passed',draft:'passed',game:'passed',landscape:width===390?'passed':'not exercised'});await ctx.close();
 }
}finally{await writeFile(out+'/results.json',JSON.stringify(results,null,2));await browser.close();}

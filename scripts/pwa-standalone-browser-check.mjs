// Emulated display mode is not native Home Screen / iPhone acceptance.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2];assert.ok(base);
const browser=await chromium.launch(),out='test-results/pwa-standalone',results=[];
await mkdir(out,{recursive:true});
try{
 for(const width of [320,390,430]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{const original=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q);});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('/foundation2/',base).href);await page.locator('.greeting').waitFor();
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
  await page.reload();await frame.locator('#screen-direct:not([hidden])').waitFor();
  assert.equal(await frame.locator('#direct-input').inputValue(),'Standalone fictional draft');
  await page.screenshot({path:out+'/'+width+'-connect.png'});
  await page.locator('.connect-return').click();await page.locator('#primary-nav [data-route=read][aria-current=page]').waitFor();
  assert.deepEqual(errors,[]);results.push({width,display:'emulated standalone',routes:'passed',draft:'passed'});await ctx.close();
 }
}finally{await writeFile(out+'/results.json',JSON.stringify(results,null,2));await browser.close();}

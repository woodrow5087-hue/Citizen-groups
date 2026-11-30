import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import local from '../pilot/s11e-local-review.cjs';
const lab=local.createLocalPilot(),url=await lab.start(),browser=await chromium.launch();
const out='test-results/s11e-local-review';await mkdir(out,{recursive:true});
const results=[];
try{
 for(const width of [320,390,430]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(url+'/'))external.push(r.url());});
  const click=async name=>{await page.getByRole('button',{name,exact:true}).click();await page.waitForLoadState('load');};
  const audit=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);const r=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(r.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[],name);await page.screenshot({path:out+'/'+width+'-'+name+'.png',fullPage:true,animations:'disabled'});};
  const api=async(status,state,group=null)=>{
   const r=await context.request.get(url+'/api/v1/member/group');assert.equal(r.status(),status);
   const body=await r.json();assert.equal(body.state,state);assert.equal(body.group?.name??null,group);
   assert.match(r.headers()['cache-control'],/no-store/);
  };
  await page.goto(url);await audit('consent');await api(403,'restricted');
  await click('Opt in as Sample A');await page.getByRole('heading',{name:'Wednesday Group'}).waitFor();await audit('member');await api(200,'ready','Wednesday Group');
  await click('Simulate outage');await page.getByRole('heading',{name:'Information temporarily unavailable'}).waitFor();assert.equal(await page.getByText('Wednesday Group',{exact:true}).count(),0);await audit('unavailable');
  await click('Restore simulated service');await page.getByRole('heading',{name:'Wednesday Group'}).waitFor();
  await click('Simulate stale provider data');await page.getByRole('heading',{name:'Information temporarily unavailable'}).waitFor();
  assert.equal(await page.getByText('Wednesday Group',{exact:true}).count(),0);await audit('stale');await api(503,'unavailable');
  await click('Restore simulated service');await page.getByRole('heading',{name:'Wednesday Group'}).waitFor();
  await click('Opt in / switch to Sample B');await page.getByRole('heading',{name:'Sunday Group'}).waitFor();assert.equal(await page.getByText('Wednesday Group',{exact:true}).count(),0);
  await click('Revoke this sample member’s access');await page.getByRole('heading',{name:'Choose to participate'}).waitFor();
  assert.equal(await page.getByText('Sunday Group',{exact:true}).count(),0);await audit('revoked');await api(403,'restricted');
  await click('Opt in as Sample A');await page.getByRole('heading',{name:'Wednesday Group'}).waitFor();
  await click('Withdraw sample consent');await page.getByRole('heading',{name:'Choose to participate'}).waitFor();await audit('withdrawn');await api(403,'restricted');
  await click('Stop lab and revoke all sample grants');await page.getByRole('heading',{name:'Review paused'}).waitFor();await click('Reset fictional lab (fresh opt-in required)');await page.getByRole('heading',{name:'Choose to participate'}).waitFor();
  // The new member screen consumes the actual API, not fixture data in HTML.
  await page.goto(url+'/member');await page.getByRole('status').getByText('No authorized group information.',{exact:false}).waitFor();
  assert.equal(await page.locator('#member-details').isVisible(),false);
  await page.goto(url);await click('Opt in as Sample A');
  await page.getByRole('link',{name:'Open member API experience'}).click();
  await page.locator('#member-group').getByText('Wednesday Group',{exact:true}).waitFor();
  assert.equal(await page.locator('#member-event').innerText(),'Wednesday gathering');
  await audit('api-member-ready');
  const cookie=await context.cookies(),csrf=(await context.request.get(url+'/')).text();
  const formToken=(await csrf).match(/name="csrf" value="([^"]+)"/)[1];
  const operate=async action=>{const r=await context.request.post(url+'/action',{headers:{origin:url},form:{csrf:formToken,action},maxRedirects:0});assert.equal(r.status(),303);};
  const refresh=()=>page.getByRole('button',{name:'Refresh group information'}).click();
  await operate('empty');await refresh();await page.locator('#member-event').getByText('No upcoming gathering in this verified sample.',{exact:true}).waitFor();
  await operate('stale');await refresh();await page.getByRole('status').getByText('Group information unavailable.',{exact:false}).waitFor();
  assert.equal(await page.locator('#member-group').textContent(),'');
  await operate('normal');await refresh();await page.locator('#member-group').getByText('Wednesday Group',{exact:true}).waitFor();
  // Synthetic malformed API response: must not render any fields.
  await page.route('**/api/v1/member/group',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({state:'ready',group:{name:'Wrong group'}})}));
  await refresh();await page.getByRole('status').getByText('Group information unavailable.',{exact:false}).waitFor();
  assert.equal(await page.locator('#member-group').textContent(),'');await page.unroute('**/api/v1/member/group');
  await operate('consent-beta');await refresh();await page.locator('#member-group').getByText('Sunday Group',{exact:true}).waitFor();
  assert.equal(await page.getByText('Wednesday Group',{exact:true}).count(),0);
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal(await page.locator('#member-group').textContent(),'');
  await refresh();await page.locator('#member-group').getByText('Sunday Group',{exact:true}).waitFor();
  await operate('revoke-access');await refresh();await page.getByRole('status').getByText('No authorized group information.',{exact:false}).waitFor();
  assert.equal(await page.locator('#member-group').textContent(),'');await audit('api-member-restricted');
  assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
  assert.equal((await context.cookies()).map(c=>c.name).join(','),cookie.map(c=>c.name).join(','));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);results.push({width,status:'passed',synthetic:true});
  await context.close();console.log('11E local synthetic browser passed '+width);
 }
}finally{await writeFile(out+'/results.json',JSON.stringify(results,null,2));await browser.close();await lab.close();}

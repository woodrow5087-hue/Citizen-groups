// Real installed-first-entry actions; existing domain owners and fixture identities stay separate.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.argv[2],engine=process.env.CONVERGENCE_BROWSER==='webkit'?webkit:chromium;
const out='test-results/installed-acceptance/'+engine.name();await mkdir(out,{recursive:true});const b=await engine.launch(),results=[];
try{
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'dark',reducedMotion:'reduce',timezoneId:'America/Denver'});
 await ctx.addInitScript(()=>{const original=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true,addEventListener(){}}:original(q);});
 const p=await ctx.newPage();await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));await p.goto(base+'/foundation2/');
 const welcome=p.locator('#foundation-welcome');assert.equal(await welcome.isVisible(),true,'First installed launch must open welcome without query flags');
 await welcome.getByRole('button',{name:'Create a demo profile',exact:true}).click();await welcome.getByRole('button',{name:'North Campus'}).click();await welcome.getByRole('button',{name:'Continue',exact:true}).click();await welcome.getByRole('button',{name:/Group Member \/ Serving Volunteer/}).click();await welcome.getByRole('button',{name:'Continue',exact:true}).click();await welcome.getByRole('button',{name:/Serving team/}).click();await welcome.getByRole('textbox',{name:'What should we call you?'}).fill('Jordan');await welcome.getByRole('button',{name:'Open Today',exact:true}).click();
 await p.reload();assert.equal(await welcome.isVisible(),false);assert.match(await p.locator('#today h1').innerText(),/Jordan/);
 const returning=await ctx.newPage();await returning.goto(base+'/foundation2/');assert.equal(await returning.locator('#foundation-welcome').isVisible(),false);assert.match(await returning.locator('#today h1').innerText(),/Jordan/);await returning.close();
 for(const mode of ['legacy','light','dark','system']){
  if(mode!=='legacy'){await p.locator('#preview-tools>summary').click();await p.locator('[name=appearance][value='+mode+']').check();await p.locator('#preview-tools>summary').click();}
  // Controlled safe-area values exercise the same variables bound to native env().
  await p.addStyleTag({content:':root{--rally-safe-top:59px!important;--rally-safe-bottom:34px!important}'});
  for(const route of ['today','groups','team','connect','read']){
   await p.locator('#primary-nav [data-route=today]').count();
   if(route==='connect')await p.locator('.header-connect').click();else await p.locator('#primary-nav [data-route='+route+']').click();
   if(route==='connect')await p.frameLocator('#premium-connect').locator('body.connect-member').waitFor();
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal page overflow');
   const header=await p.locator('.header').boundingBox();assert.ok(header.height<=109,'One safe top inset plus compact header');
   assert.equal(await p.locator('.header .brand em').evaluate(e=>getComputedStyle(e).color),'rgb(227, 0, 43)','Wordmark must match Citizen flag red in every appearance');
   if(route!=='read'){
    const names=['Dustin','Mandy','Aiden','Nick','Dom','Garrett'];
    for(const name of names)assert.equal(await p.getByRole('button',{name:'Open '+name+' demo portrait profile'}).count(),1);
    assert.deepEqual(await p.locator('[data-citizen-profile]').evaluateAll(es=>es.map(e=>e.dataset.citizenProfile)),names.map(n=>n.toLowerCase()),'Owner-specified portrait order');
    assert.equal(await p.locator('[data-citizen-profile] .citizen-portrait').evaluateAll(es=>es.every(e=>e instanceof HTMLImageElement&&e.complete&&e.naturalWidth===144&&e.naturalHeight===144&&e.getAttribute('src')==='../assets/rally-one/demo-portraits/'+e.closest('[data-citizen-profile]').dataset.citizenProfile+'.webp')),true,'Each original photograph crop loads');
   }
   if(route==='groups'){
    assert.equal(await p.locator('.group-primary-copy h2').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
    const sizes=await p.locator('.group-community-grid').evaluate(e=>[...e.children].map(x=>x.getBoundingClientRect().height));assert.ok(Math.abs(sizes[0]-sizes[1])<=2,'Paired group widgets stretch together');
   }
   if(route==='team'){const icon=await p.locator('.team-room-link .utility-icon svg').boundingBox();assert.ok(icon.width>=20&&icon.height>=20);}
   if(route==='groups'||route==='team'){
    const colors=await p.evaluate(route=>{const box=document.querySelector(route==='groups'?'.group-conversation':'.team-room-context');const text=box.querySelector(route==='groups'?'strong':'.team-room-link strong');const icon=box.querySelector(route==='groups'?'.group-widget-icon':'.utility-icon');const rgb=(e,k)=>getComputedStyle(e)[k].match(/[\d.]+/g).slice(0,3).map(Number);return {bg:rgb(box,'backgroundColor'),text:rgb(text,'color'),icon:rgb(icon,'color'),iconBg:rgb(icon,'backgroundColor')};},route);
    const lum=a=>a.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const ratio=(a,b)=>{const x=[lum(a),lum(b)].sort((a,b)=>a-b);return(x[1]+.05)/(x[0]+.05);};assert.ok(ratio(colors.text,colors.bg)>=4.5,'Actual widget text must remain readable');assert.ok(ratio(colors.icon,colors.iconBg)>=3,'Actual widget icon must remain visible');
   }
   const axe=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();results.push({mode,route,violations:axe.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});
   await p.screenshot({path:out+'/'+mode+'-'+route+'.png',fullPage:true,animations:'disabled'});
   if(route==='today'){
    const before=await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:connected:primary'));
    await p.getByRole('button',{name:'Open Dustin demo portrait profile'}).click();assert.match(await p.locator('.citizen-profile-dialog').innerText(),/No messages, attendance or care history/);await p.locator('[data-citizen-close]').click();assert.equal(await p.evaluate(()=>localStorage.getItem('rally-one-foundation2-v1:connected:primary')),before);
   }
   if(route==='connect'){
    const frame=p.frameLocator('#premium-connect');await frame.locator('.people-rail [data-person=Jess]').click();await frame.locator('#screen-direct:not([hidden])').waitFor();
    const back=await p.locator('.connect-return').boundingBox();assert.ok(back.y>=59,'Conversation return remains below the installed status area');
    const draft=frame.locator('#direct-input');await draft.fill('Fictional installed acceptance draft');await draft.focus();
    if(mode==='system'){await p.emulateMedia({colorScheme:'light'});await p.waitForFunction(()=>document.documentElement.dataset.rallyAppearance==='light');assert.equal(await draft.evaluate(e=>e===document.activeElement),true);}
    await p.setViewportSize({width:390,height:450});assert.equal(await draft.inputValue(),'Fictional installed acceptance draft');await p.setViewportSize({width:390,height:844});await p.locator('.connect-return').click();
   }
   await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
   const footer=await p.locator('.preview-footer').boundingBox(),nav=await p.locator('#primary-nav').boundingBox();assert.ok(footer.y+footer.height<=nav.y+1,'Last content remains above navigation at scroll end');
  }
 }
 await p.locator('#preview-tools>summary').click();await p.locator('#scenario').selectOption('leader');if(await p.locator('#preview-tools[open]').count())await p.locator('#preview-tools>summary').click();await p.locator('#primary-nav [data-route=groups]').click();
 for(const name of ['Dustin','Mandy','Aiden','Nick','Dom','Garrett']){assert.equal(await p.getByRole('button',{name:'Open '+name+' demo portrait profile'}).count(),1);assert.ok(!(await p.locator('.group-care,.group-leader').allInnerTexts()).join(' ').includes(name),'Authorized portraits must not be care personas');}
 await p.locator('#preview-tools>summary').click();await p.getByRole('button',{name:'Replay opening',exact:true}).click();assert.equal(await welcome.isVisible(),true);await p.keyboard.press('Escape');assert.equal(await welcome.isVisible(),false);
 await ctx.close();
}finally{await b.close();await writeFile(out+'/results.json',JSON.stringify(results,null,2));}
assert.ok(results.every(x=>!x.violations.length),'Installed accessibility findings; see results.json');console.log('Installed acceptance passed '+engine.name()+': '+results.length+' appearance/route states');

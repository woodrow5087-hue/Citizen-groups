// Evidence-only diagnostic. No app/source/fixture mutations, masks, threshold
// changes, replacement reference, gate waiver or automatic pass on pixel drift.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {webkit} from 'playwright';
import {PNG} from 'pngjs';
import visual from '../test/helpers/ux03-visual.cjs';
import transition from '../test/helpers/ux03-icon-transition.cjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const [approved,candidate]=process.argv.slice(2);
assert.ok(approved&&candidate,'Usage: node scripts/consolidation-connect-diagnostic.mjs <approved-dist> <candidate-dist>');
const experiment=process.env.CONNECT_ICON_EXPERIMENT==='1';
const corrected=process.env.CONNECT_CORRECTED_REFERENCE==='1';
assert.ok(!(experiment&&corrected),'Historical intervention and corrected-source verification are separate');
const out=resolve('test-results/consolidation-connect-diagnostic'+(experiment?'/inline-icon-experiment':corrected?'/corrected-source':''));
await mkdir(out,{recursive:true});
const report={purpose:'diagnostic only; strict Connect gate remains mandatory',reference:visual.reference.source,candidateCommit:process.env.CANDIDATE_COMMIT||null,protectedFiles:[],captures:[],pairs:[],experiments:[],errors:[]};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png','.jpg':'image/jpeg'};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function serve(directory){
 const root=resolve(directory),server=createServer(async(req,res)=>{
  try{let file=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));assert.ok(file===root||file.startsWith(root+sep));if((await stat(file)).isDirectory())file=resolve(file,'index.html');res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {server,url:'http://127.0.0.1:'+server.address().port+'/'};
}
const poses=[{key:'standalone-375-667',width:375,height:667},{key:'standalone-390-500',width:390,height:500},{key:'standalone-390-844',width:390,height:844},{key:'embedded-320-568',width:320,height:568,embedded:true}];
const servers=[],images=new Map();
let scratch,referenceDir=approved;
async function capture(kind,round,pose,url){
 const browser=await webkit.launch();
 try{
  const context=await browser.newContext({viewport:{width:pose.width,height:pose.height},isMobile:true,hasTouch:true,reducedMotion:'reduce',...(pose.embedded?{}:{timezoneId:'UTC',locale:'en-US'})});
  const page=await context.newPage(),errors=[],failedRequests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>failedRequests.push({url:r.url(),failure:r.failure()?.errorText}));
  await page.clock.setFixedTime(new Date('2026-11-23T12:00:00Z'));
  let target=page;
  if(pose.embedded){
   await page.goto(url);
   await page.locator('[data-welcome=login]:visible').click();await page.locator('[data-welcome=demo]:visible').click();await page.locator('#rp-gateway').waitFor({state:'hidden'});
   await page.locator('.profile-avatar').click();await page.locator('[data-action=s7-scenario][data-value=group-member]').click();await page.locator('#toast').waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Connect messaging inbox'}).click();
   target=page.frameLocator('.connect-overlay iframe');await target.locator('body.connect-member').waitFor();await target.locator('#toast').waitFor({state:'hidden'});
  }else await page.goto(new URL('connect-design-lab.html',url).href);
  await visual.prepareVisualState(pose.embedded?target.locator('body'):page);
  await visual.settlePaint(page);
  await visual.prepareVisualState(pose.embedded?target.locator('body'):page);
  await visual.settlePaint(page);
  const bytes=await visual.captureStable(page),key=pose.key+'-'+kind+'-'+round;
  images.set(key,bytes);await writeFile(resolve(out,key+'.png'),bytes);
  // Inspect only after the untouched strict-pose screenshot.
  const dom=await target.locator('body').evaluate(()=>{
   const read=e=>{if(!e)return null;const c=getComputedStyle(e);return {color:c.color,stroke:c.stroke,strokeWidth:c.strokeWidth,fill:c.fill,strokeLinecap:c.strokeLinecap,strokeLinejoin:c.strokeLinejoin,display:c.display,visibility:c.visibility,rect:e.getBoundingClientRect().toJSON()};};
   return {url:location.href,ready:document.readyState,fonts:document.fonts.status,devicePixelRatio,active:document.activeElement?.id||document.activeElement?.tagName,
    stylesheets:[...document.styleSheets].map(s=>s.href),
    icons:[...document.querySelectorAll('#search-toggle svg,#compose-toggle svg,.bottom-nav svg')].map(e=>{
     const use=e.querySelector('use'),href=use?.getAttribute('href'),symbol=href?.startsWith('#')?document.getElementById(href.slice(1)):null;
     return {href,svg:read(e),use:read(use),parent:read(e.parentElement),symbol:read(symbol),children:[...(symbol?.children||[])].map(read)};
    })};
  });
  report.captures.push({key,pose,kind,round,engine:await browser.version(),sha256:hash(bytes),dom,errors,failedRequests});
  assert.deepEqual(errors,[]);
  if(experiment){
   // Intervention only AFTER the unmodified capture. Never used by strict
   // ux03-visual-regression and never shipped to the application.
   const change=await target.locator('body').evaluate(()=>{
    return [...document.querySelectorAll('#search-toggle svg,#compose-toggle svg,.bottom-nav svg')].map(svg=>{
     const use=svg.querySelector('use'),href=use?.getAttribute('href'),symbol=href?.startsWith('#')?document.getElementById(href.slice(1)):null;
     if(!symbol||symbol.localName!=='symbol'||!symbol.hasAttribute('viewBox')||svg.children.length!==1||
        ![...symbol.children].every(n=>['circle','path','rect','line','polyline','polygon','ellipse'].includes(n.localName)))
      throw Error('Unexpected SVG experiment fixture: '+href);
     const before=svg.getBoundingClientRect().toJSON(),original=svg.outerHTML;
     const style=getComputedStyle(svg);
     const expected={color:style.color,stroke:style.stroke,strokeWidth:style.strokeWidth,fill:style.fill,strokeLinecap:style.strokeLinecap,strokeLinejoin:style.strokeLinejoin};
     svg.setAttribute('viewBox',symbol.getAttribute('viewBox'));
     const aspect=symbol.getAttribute('preserveAspectRatio');
     if(aspect)svg.setAttribute('preserveAspectRatio',aspect);
     use.replaceWith(...[...symbol.children].map(n=>n.cloneNode(true)));
     const after=svg.getBoundingClientRect().toJSON();
     return {href,before,after,expected,original,intervention:svg.outerHTML};
    });
   });
   assert.ok(change.length>=2);
   for(const x of change)assert.deepEqual(x.after,x.before,'Icon layout moved '+x.href);
   await visual.settlePaint(page);
   const direct=await visual.captureStable(page),inlineKey=key+'-inline';
   images.set(inlineKey,direct);await writeFile(resolve(out,inlineKey+'.png'),direct);
   report.experiments.push({key,inlineKey,change,inlineSHA256:hash(direct),baselineSHA256:hash(bytes),baselineVsInline:compare(key,inlineKey)});
   assert.deepEqual(errors,[]);
  }
  await context.close();
 }finally{await browser.close();}
}
function compare(a,b){
 const p=PNG.sync.read(images.get(a)),q=PNG.sync.read(images.get(b));
 assert.equal(p.width,q.width);assert.equal(p.height,q.height);
 let raw=0,x0=p.width,y0=p.height,x1=-1,y1=-1;
 for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++){
  const i=(y*p.width+x)*4;
  if(p.data[i]!==q.data[i]||p.data[i+1]!==q.data[i+1]||p.data[i+2]!==q.data[i+2]||p.data[i+3]!==q.data[i+3]){raw++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 }
 return {a,b,rawDifferentPixels:raw,bounds:raw?[x0,y0,x1,y1]:null};
}
try{
 if(corrected){scratch=await mkdtemp(resolve(tmpdir(),'rally-corrected-icons-'));referenceDir=resolve(scratch,'dist');report.transition=transition.prepareReference(approved,candidate,referenceDir);}
 for(const file of Object.keys(visual.reference.files)){
  const a=await readFile(resolve(referenceDir,file)),b=await readFile(resolve(candidate,file));
  if(corrected)transition.protectCorrected(file,a,b);else visual.protectSource(file,a,b);
  report.protectedFiles.push({file,sha256:hash(a)});
 }
 const a=await serve(referenceDir),b=await serve(candidate);servers.push(a.server,b.server);
 // Reverse source order on second round. Each capture gets a fresh browser
 // and context, so within-source variation can be distinguished from build
 // variation without changing any old capture or comparison.
 for(const pose of poses){
  for(const [kind,round,url] of [['reference',1,a.url],['candidate',1,b.url],['candidate',2,b.url],['reference',2,a.url]])await capture(kind,round,pose,url);
  const keys=['reference-1','candidate-1','candidate-2','reference-2'].map(x=>pose.key+'-'+x);
  for(const [i,j] of [[0,3],[1,2],[0,1],[3,2],[0,2],[3,1]])report.pairs.push(compare(keys[i],keys[j]));
  if(experiment){
   // Archived correct-paint evidence from artifact 15336702744.
   // Not a replacement reference or an acceptance criterion.
   const knownGood={
    'standalone-375-667':'60b62202fe96451bad610917e87020c9ee716bc0ae7d5846c63ff6495cac9600',
    'standalone-390-500':'a95458f21f260ea16da740311630290d8cd83ec21e0a1d300f9a9b2a4059f163',
    'standalone-390-844':'3c4eecf35d6772c89058a03b92a0939550ebaa65010f205dfa163e2eafdd0595',
    'embedded-320-568':'f3c37b8c211a23c4d8a2c03e2a25ce45d01ade7123fffa79de4c2170f8c67c28'
   }[pose.key];
   for(const e of report.experiments.filter(e=>e.key.startsWith(pose.key+'-'))){
    e.matchesArchivedGood=e.inlineSHA256===knownGood;
    e.baselineMatchesArchivedGood=e.baselineSHA256===knownGood;
    const known=keys.find(k=>hash(images.get(k))===knownGood);
    e.inlineVsKnownGood=known?compare(known,e.inlineKey):null;
   }
   for(const [i,j] of [[0,3],[1,2],[0,1],[3,2],[0,2],[3,1]])report.pairs.push(compare(keys[i]+'-inline',keys[j]+'-inline'));
  }
 }
 console.log(JSON.stringify({captures:report.captures.length,protectedFiles:report.protectedFiles.length,pairs:report.pairs,experiments:report.experiments.map(e=>({key:e.key,baselineMatchesArchivedGood:e.baselineMatchesArchivedGood,matchesArchivedGood:e.matchesArchivedGood,baselineVsInline:e.baselineVsInline,inlineVsKnownGood:e.inlineVsKnownGood}))}));
 if(corrected){
  assert.equal(report.captures.length,16);assert.equal(report.pairs.length,24);
  for(const pair of report.pairs)assert.equal(pair.rawDifferentPixels,0,'Corrected source not deterministic '+pair.a+' / '+pair.b);
  const good={'standalone-375-667':'60b62202fe96451bad610917e87020c9ee716bc0ae7d5846c63ff6495cac9600','standalone-390-500':'a95458f21f260ea16da740311630290d8cd83ec21e0a1d300f9a9b2a4059f163','standalone-390-844':'3c4eecf35d6772c89058a03b92a0939550ebaa65010f205dfa163e2eafdd0595','embedded-320-568':'f3c37b8c211a23c4d8a2c03e2a25ce45d01ade7123fffa79de4c2170f8c67c28'};
  for(const capture of report.captures)assert.equal(capture.sha256,good[capture.pose.key],'Corrected capture must match archived intended rendering '+capture.key);
 }
}catch(error){report.errors.push(String(error.stack||error));throw error;}
finally{await writeFile(resolve(out,'results.json'),JSON.stringify(report,null,2));for(const server of servers)await new Promise(r=>server.close(r));if(scratch)await rm(scratch,{recursive:true,force:true});}

'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {JSDOM}=require('jsdom'),{PNG}=require('pngjs');
const {buildIcons}=require('../scripts/build-rally-pwa.cjs');
const root=path.join(__dirname,'..');
test('Foundation install identity is scoped to its own route and preserves original stylesheet owners',()=>{
 const doc=new JSDOM(fs.readFileSync(path.join(root,'foundation2/index.html'),'utf8')).window.document;
 const m=JSON.parse(fs.readFileSync(path.join(root,'foundation2/manifest.webmanifest'),'utf8'));
 assert.equal(m.id,'./');assert.equal(m.scope,'./');assert.equal(m.start_url,'./');assert.equal(m.display,'standalone');
 assert.equal(doc.querySelector('link[rel=manifest]').getAttribute('href'),'manifest.webmanifest');
 assert.equal(doc.querySelector('meta[name=apple-mobile-web-app-title]').content,'Rally One');
 assert.equal(doc.querySelector('link[rel=apple-touch-icon]').getAttribute('href'),'pwa/icon-180.png');
 assert.equal(doc.querySelectorAll('link[rel=stylesheet]').length,2);
 assert.match(doc.querySelector('.foundation-launch').textContent,/We rally together so no one stands alone/);
});
test('Rally One icon variants preserve opaque graphite and centered Citizen silhouette, deterministically',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rally-pwa-icon-'));try{
  buildIcons(root,dir);
  for(const size of [180,192,512]){
   const file=path.join(dir,'foundation2/pwa/icon-'+size+'.png'),first=fs.readFileSync(file),png=PNG.sync.read(first);
   assert.equal(png.width,size);assert.equal(png.height,size);
   assert.deepEqual([...png.data.subarray(0,4)],[32,33,36,255]);
   let red=0;for(let i=0;i<png.data.length;i+=4)if(png.data[i]>170&&png.data[i+1]<20)red++;
   assert.ok(red>size*size*.05&&red<size*size*.4,'Nonempty, centered mark');
   buildIcons(root,dir);assert.deepEqual(fs.readFileSync(file),first);
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('installed display detection does not write storage and follows media changes / iOS fallback',()=>{
 const source=fs.readFileSync(path.join(root,'foundation2/pwa-display.js'),'utf8');
 for(const [match,ios,expected] of [[false,false,'browser'],[true,false,'standalone'],[false,true,'standalone']]){
  const dom=new JSDOM('<html></html>',{url:'https://rally.example/foundation2/',runScripts:'outside-only'});
  const w=dom.window;let change;const q={matches:match,addEventListener:(name,fn)=>{assert.equal(name,'change');change=fn;}};
  w.matchMedia=()=>q;Object.defineProperty(w.navigator,'standalone',{value:ios});w.eval(source);
  assert.equal(w.document.documentElement.dataset.rallyDisplay,expected);assert.equal(w.localStorage.length,0);
  q.matches=true;change();assert.equal(w.document.documentElement.dataset.rallyDisplay,'standalone');
  dom.window.close();
 }
});

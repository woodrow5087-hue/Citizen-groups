const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'dist');
const files=['rally-one-studio-today.js','rally-one-studio-today.css','index.html','rally-one-widgets.js','rally-one-launch-mode.js','rally-one-app-state.js','rally-one-navigation.js','rally-one-dialog-lifecycle.js','rally-one-memory-actions.js','rallypoint.js','rally-one-verse-circuit-entry.js','rallypoint-today.js','rallypoint-ui.js','rallypoint-group-view.js','rallypoint-group-experience.js','rallypoint-storage-guard.js','rallypoint-conversation-read-model.js','wednesday-chat-lab.js','wednesday-chat-lab.css','wednesday-chat-lab.html','rallypoint-wednesday-integrated.css','rallypoint.css','rallypoint-phase1.css','rallypoint-welcome.css','rallypoint-today-fluid.css','rallypoint-dashboard-v06.css','rallypoint-groups-v07.css','rallypoint-team-v08.css','rallypoint-read-v09.css','rallypoint-memorize.js','rallypoint-verseplay-ui.js','rallypoint-verseplay.css','rallypoint-studio-finish-v07.css','rallypoint-unified-v08.css','rallypoint-premium-alive.css','rallypoint-companion-decision.js','rallypoint-premium-alive.js','rallypoint-smart-dashboard.js','rallypoint-smart-dashboard.css','rallypoint-priority-board.js','rallypoint-priority-board.css','rallypoint-personal-companion.js','rallypoint-personal-companion.css','rallypoint-visual-unification.css','rallypoint-team-unification.css','rallypoint-read-unification.css','rally-one.css','rally-one-graphite-parity.css','connect-graphite-parity.css','rally-one-connect-alive-shell.css','rally-one-connect-usability-shell.css','rally-one-groups-v2.css','rally-one-groups-v2.js','rally-one-care-flow.css','rally-one-care-flow.js','rally-one-m5-mobile-parity.css','rally-one-unified-focus.js','rally-one-member-context.js','rally-one-intelligence.js','rally-one-s7-demo.js','rally-one-s7-demo.css','connect-alive.css','connect-usability.css','connect-alive.js','rallypoint-welcome.js','premium-hybrid-archive.html','blank-battle.html','blank-battle.css','blank-battle.js','verse-circuit-playground.html','connect-design-lab.html','connect-design-lab.css','connect-design-lab.js','connect-member.js'];
for(const file of files){const source=fs.readFileSync(path.join(root,file),'utf8');if(file.endsWith('.js'))new vm.Script(source,{filename:file});}
for(const asset of ['assets/citizen-flag.svg','assets/rally-one/title-card.jpg','assets/rally-one/community.webp','assets/rally-one/groups-v2-people.webp','assets/rally-one/anna.webp','assets/rally-one/jess.webp','assets/rally-one/marcus.webp','assets/rally-one/taylor.webp','assets/spotify.svg','assets/welcome-flow.svg','assets/campuses/central.jpg','assets/campuses/north.jpg','assets/campuses/maui.jpg','assets/campuses/online.jpg','assets/f09-mountain.svg','assets/paper-grain.svg','assets/fonts/Manrope.ttf','assets/fonts/OFL-Manrope.txt','docs/assets/visual_reference_warm_editorial_v1.png','docs/assets/citizen_church_logo_reference.png'])if(!fs.existsSync(path.join(root,asset)))throw Error('Missing approved/runtime asset: '+asset);
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const file of files)fs.copyFileSync(path.join(root,file),path.join(out,file));
// Only Netlify PR and branch previews receive the new default.
if(['deploy-preview','branch-deploy'].includes(process.env.CONTEXT)){
 const entry=path.join(out,'index.html');
 const experience=process.env.CONTEXT==='deploy-preview'?' data-default-experience="rally-one"':'';
 const html=fs.readFileSync(entry,'utf8').replace('<html lang="en">', '<html lang="en" data-default-today="board"'+experience+'>');
 fs.writeFileSync(entry,html);
}
for(const folder of ['assets','docs'])fs.cpSync(path.join(root,folder),path.join(out,folder),{recursive:true});
// Ship only the playable Verse Circuit runtime and approved reference for browser parity QA.
for(const folder of ['core','games','reference'])fs.cpSync(path.join(root,'verseplay',folder),path.join(out,'verseplay',folder),{recursive:true});
fs.mkdirSync(path.join(out,'verseplay','content'),{recursive:true});
fs.copyFileSync(path.join(root,'verseplay','content','john-15-12.json'),path.join(out,'verseplay','content','john-15-12.json'));
require('./build-chat-lab.cjs').buildChatDomainBundle(out);
// The legacy, protected preview build must remain byte-for-byte identical in
// GitHub QA. Actual Netlify PR previews and the canonical non-production
// branch publish an opt-in route; no production/default route change.
async function buildPreview(){
 const prPreview=process.env.NETLIFY==='true'&&process.env.CONTEXT==='deploy-preview';
 const canonicalPreview=process.env.NETLIFY==='true'&&process.env.CONTEXT==='branch-deploy'&&process.env.BRANCH==='rally-one/develop';
 if(prPreview||canonicalPreview){
  fs.cpSync(path.join(root,'foundation2'),path.join(out,'foundation2'),{recursive:true});
  require('./build-rally-pwa.cjs').buildIcons(root,out);
  const {makeServingPreviewBundle}=require('./build-serving-preview.cjs');
  const {makeGroupPreviewBundle}=require('./build-group-preview.cjs');
  // Fixed fictional executive demonstration snapshot; historical test clocks remain unchanged.
  const time=Date.parse('2026-12-02T12:00:00.000Z');
  const entry=path.join(out,'foundation2/index.html');
  fs.writeFileSync(entry,fs.readFileSync(entry,'utf8')
   .replace('Sample scenarios use fictional data.','Fictional demonstration · as of December 2, 2026. No live Planning Center observations.')
   .replace('href="../index.html"','href="../index.html?rallyOne=1"'));
  const bundles=await Promise.all([makeServingPreviewBundle(time),makeGroupPreviewBundle(time)]);
  for(const [index,filename] of ['serving-fixtures.js','group-fixtures.js'].entries()){
   new vm.Script(bundles[index],{filename});
   fs.writeFileSync(path.join(out,'foundation2',filename),bundles[index]);
  }
 }
 console.log('Built the Rally Point preview in dist, including approved references and the unchanged Citizen Connect archive.');
}
buildPreview().catch(error=>{console.error(error);process.exitCode=1;});

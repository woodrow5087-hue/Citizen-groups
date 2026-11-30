'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Intelligence=require('../rally-one-intelligence.js'),Context=require('../rally-one-member-context.js'),Model=require('../foundation2/today-model.js'),View=require('../foundation2/today-view.js');
const now=new Date('2026-11-26T12:00:00Z'),ui={name:'Friend',campus:'north',memberships:{group:true,team:true}},conversation={status:'ok',unreadCount:3};
// Secondary controls live in native popover templates until opened. Inspect the
// actual template content rather than requiring hidden live command buttons.
const commands=(doc,name)=>{const sel='[data-command="'+name+'"]';return [...doc.querySelectorAll(sel),...[...doc.querySelectorAll('template')].flatMap(t=>[...t.content.querySelectorAll(sel)])];};
const initial=()=>({role:'leader',rsvp:'',teamStatus:'pending',reached:[],prayers:[],rhythm:{},teamMessages:[]});
const project=(state,u=ui,c=conversation)=>Model.project(Intelligence.derive({state,ui:u,conversation:c,now}),now);
test('Foundation 2 shows every leader responsibility and chronological dates',()=>{const v=project(initial());assert.equal(v.primary.id,'serve-response');assert.deepEqual(v.secondary.map(x=>x.id),['group-rsvp','leader-checkins']);assert.deepEqual(v.schedule.map(x=>x.id),['serve','group']);assert.match(View.render(v),/data-command="leader"/);});
test('Foundation 2 uses canonical transitions and preserves optional unread activity',()=>{let s=initial();const original=s;for(const command of [Model.commandFor('serve'),Model.commandFor('rsvp'),Model.commandFor('leader','marcus'),Model.commandFor('leader','taylor')]){const r=Context.transition({state:s,ui,conversation,command,now});assert.equal(r.ok,true);s=r.state;}const v=project(s);assert.equal(v.calm,true);assert.equal(v.unread,3);assert.equal(original.rsvp,'');assert.equal(original.teamStatus,'pending');assert.equal(project(s,ui,{status:'unavailable'}).calm,false);});
test('Foundation 2 guest cannot perform member actions; escaped direct markup',()=>{const guest={...ui,memberships:{group:false,team:false}},s=initial();const v=project(s,guest);assert.equal(v.guest,true);assert.equal(v.primary,null);assert.equal(Context.transition({state:s,ui:guest,conversation,command:Model.commandFor('rsvp'),now}).ok,false);assert.doesNotMatch(View.render({...v,greeting:'<img onerror=x>'}),/<img onerror=x>/);});
test('Foundation 2 adds no files to the protected GitHub visual build',()=>{
 const fs=require('node:fs'),path=require('node:path');
 // The existing strict visual file-inventory gate performs the actual build check.
 const build=fs.readFileSync(path.join(__dirname,'../scripts/build.cjs'),'utf8');
 assert.match(build,/process\.env\.NETLIFY==='true'&&process\.env\.CONTEXT==='deploy-preview'/);
 assert.match(build,/fs\.cpSync\(path\.join\(root,'foundation2'\),path\.join\(out,'foundation2'\)/);
});

test('Foundation 2 direct Today matches the approved hierarchy without legacy markup transformations',()=>{
 const {JSDOM}=require('jsdom');
 const v=project(initial()),doc=new JSDOM('<main>'+View.render(v)+'</main>').window.document;
 assert.ok(doc.querySelector('.greeting h1'));
 assert.equal(doc.querySelectorAll('article.priority').length,1);
 assert.equal(doc.querySelectorAll('.responsibility').length,2);
 assert.equal(doc.querySelectorAll('.coming .event').length,2);
 assert.equal(commands(doc,'leader').length,2);
 const groupOnly=project(initial(),{...ui,memberships:{group:true,team:false}});
 const groupDoc=new JSDOM('<main>'+View.render(groupOnly)+'</main>').window.document;
 assert.ok(groupDoc.querySelector('.priority-photo img[src="signature-assets/adaptive/hero.jpg"]'));
 assert.equal(groupDoc.querySelectorAll('.community .mini img').length,3);
 assert.equal(doc.querySelector('.community').dataset.unread,'3');
 assert.match(doc.querySelector('.community').textContent,/3 New group messages/);
 assert.equal(doc.querySelector('[data-command="serve"]').tagName,'BUTTON');
});
test('Foundation 2 displays a truthful All Set, guest and unavailable state',()=>{
 const {JSDOM}=require('jsdom');
 let s=initial();
 for(const command of [Model.commandFor('serve'),Model.commandFor('rsvp'),Model.commandFor('leader','marcus'),Model.commandFor('leader','taylor')]){
  const r=Context.transition({state:s,ui,conversation,command,now});assert.equal(r.ok,true);s=r.state;
 }
 const parse=x=>new JSDOM('<main>'+View.render(x)+'</main>').window.document;
 const calm=parse(project(s));assert.equal(calm.querySelector('h1').textContent,'You’re all set.');
 assert.ok(calm.querySelector('.settled.sig-completion--complete'));assert.equal(calm.querySelector('.settled .coming'),null);assert.equal(calm.querySelectorAll('[data-command]').length,0);
 assert.equal(calm.querySelector('.utility a, a.utility').getAttribute('href'),'?screen=connect&thread=group');
 const guest=parse(project(initial(),{...ui,memberships:{group:false,team:false}}));
 assert.ok(guest.querySelector('.welcome-card a[href="?screen=groups"][data-route="groups"]'));
 assert.equal(guest.querySelector('.priority'),null);
 const unavailable=parse(project(s,ui,{status:'unavailable'}));
 assert.match(unavailable.querySelector('[role=status].utility').textContent,/Conversation unavailable/);
 assert.notEqual(unavailable.querySelector('h1').textContent,'You’re all set.');
});
test('Foundation 2 uses a recessed, accessible fixture selector and a single stylesheet',()=>{
 const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
 const root=path.join(__dirname,'..'),doc=new JSDOM(fs.readFileSync(path.join(root,'foundation2/index.html'),'utf8')).window.document;
 assert.equal(doc.querySelector('#preview-tools').tagName,'DETAILS');
 assert.equal(doc.querySelector('#preview-tools').hasAttribute('open'),false);
 assert.ok(doc.querySelector('#preview-tools summary[aria-label]'));
 assert.ok(doc.querySelector('#scenario option[value="leader"]'));
 assert.ok(doc.querySelector('.preview-footer a[href="../index.html"]'));
 assert.equal(doc.querySelectorAll('link[rel=stylesheet]').length,2); // Foundation CSS + unchanged VersePlay CSS
 const css=fs.readFileSync(path.join(root,'foundation2/design.css'),'utf8');
 for(const rule of ['.priority-body','.responsibility','.schedule','.settled-photo','@media(max-width:360px)','prefers-reduced-motion:reduce'])assert.ok(css.includes(rule),rule);
 assert.doesNotMatch(css,/rally-one-studio-today|rallypoint-phase1/);
 assert.match(css,/font-weight:200 800;/); // verified Manrope variable wght axis
});
test('Foundation 2 escapes source-backed responsibility, status and optional texts',()=>{
 const {JSDOM}=require('jsdom'),v=project(initial());
 const corrupted={...v,primary:{...v.primary,title:'<svg onload=alert(1)>',detail:'<img src=x onerror=alert(1)>'},
  secondary:[{...v.secondary[0],label:'<img src=x onerror=alert(1)>'}],
  schedule:[{...v.schedule[0],status:'<script>alert(1)</script>'}],passage:'<svg onload=alert(1)>'};
 const doc=new JSDOM('<main>'+View.render(corrupted)+'</main>').window.document;
 assert.equal(doc.querySelector('script'),null);
 assert.equal(doc.querySelector('[onerror],[onload]'),null);
 assert.match(doc.querySelector('.priority h2').textContent,/svg onload/);
});

const vTitle=(v,command)=>[v.primary,...v.secondary].find(x=>x?.command===command).title;
test('Foundation 2 visual reconciliation keeps compact actions meaningful and prioritizes authentic imagery',()=>{
 const {JSDOM}=require('jsdom');
 const current=project(initial()),doc=new JSDOM('<main>'+View.render(current)+'</main>').window.document;
 const trigger=doc.querySelector('.responsibility button[popovertarget]');
 assert.equal(trigger.getAttribute('aria-label'),'Review '+vTitle(current,'rsvp'));
 const compact=doc.querySelector('.responsibility template').content.querySelector('[data-command=rsvp]');
 assert.ok(compact);
 assert.equal(compact.textContent.trim(),'I’m going'); // Sunday serve precedes Wednesday group
 assert.equal(compact.getAttribute('aria-label'),'I’m going · '+vTitle(current,'rsvp'));
 assert.equal(compact.getAttribute('data-command'),'rsvp');
 const earlier=new Date('2026-11-25T12:00:00Z');
 const earlyModel=Model.project(Intelligence.derive({state:initial(),ui,conversation,now:earlier}),earlier);
 const earlyDoc=new JSDOM('<main>'+View.render(earlyModel)+'</main>').window.document;
 const serveCompact=earlyDoc.querySelector('.responsibility template').content.querySelector('[data-command=serve]');
 assert.equal(serveCompact.textContent.trim(),'Confirm');
 assert.equal(serveCompact.getAttribute('aria-label'),'Confirm · '+vTitle(earlyModel,'serve'));
 assert.equal(serveCompact.getAttribute('data-command'),'serve');
 const guest=project(initial(),{...ui,memberships:{group:false,team:false}});
 const guestDoc=new JSDOM('<main>'+View.render(guest)+'</main>').window.document;
 assert.ok(guestDoc.querySelector('.welcome-card.hero'));
 assert.match(guestDoc.querySelector('.welcome-card h2').textContent,/Life together/);
 assert.equal(guestDoc.querySelector('.welcome-card a').dataset.route,'groups');
 const adaptiveCss=require('node:fs').readFileSync(require('node:path').join(__dirname,'../foundation2/adaptive-today.css'),'utf8');
 assert.match(adaptiveCss,/url\('signature-assets\/adaptive\/hero.jpg'\)/);
 const fs=require('node:fs'),path=require('node:path');
 const markup=new JSDOM(fs.readFileSync(path.join(__dirname,'../foundation2/index.html'),'utf8')).window.document;
 assert.ok(markup.querySelector('.preview-avatar .preview-profile-icon svg'));
 assert.equal(markup.querySelector('.preview-initial').hidden,true);
 const spotify=markup.querySelector('.header-spotify');
 const legacy=new JSDOM(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8')).window.document;
 assert.equal(spotify.href,legacy.querySelector('.spotify-link').href);
 assert.equal(spotify.target,'_blank');
 assert.ok(spotify.relList.contains('noopener'));
 assert.equal(spotify.hidden,true);
 assert.equal(markup.querySelector('#preview-tools summary').getAttribute('aria-label'),'Open demo profile and scenario controls');
 const css=fs.readFileSync(path.join(__dirname,'../foundation2/design.css'),'utf8');
 for(const token of ['.priority-meta .kicker::before','.responsibility .action-compact','.welcome-photo img','.preview-avatar','.settled-photo']){
  assert.ok(css.includes(token),'Missing design-system element '+token);
 }
});

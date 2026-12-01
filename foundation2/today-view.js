/* Adaptive Today: one presentation owner over the authoritative read-only VM.
 * No role simulation, persistence, prioritization or permission decisions here. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./widgets.js'):root.FoundationWidgets,typeof module==='object'&&module.exports?require('./relational-domain.js'):root.FoundationRelationalDomain);if(typeof module==='object'&&module.exports)module.exports=api;else root.FoundationView=api;})(globalThis,function(W,Relations){
'use strict';
// Inactive native popover controls are absent from the live tree. The browser
// owns Escape/focus; the existing app/storage guard still owns every write.
if(typeof document!=='undefined'){
 document.addEventListener('beforetoggle',event=>{
  const panel=event.target;
  if(!panel.matches?.('.adaptive-response')||event.newState!=='open'||panel.querySelector('.adaptive-response-content'))return;
  panel.append(panel.querySelector('template').content.cloneNode(true));
  if(panel.closest('#today')?.querySelector('.storage-warning'))panel.querySelectorAll('[data-command]').forEach(button=>{button.disabled=true;button.setAttribute('aria-disabled','true');});
 },true);
 document.addEventListener('toggle',event=>{if(event.target.matches?.('.adaptive-response')&&event.newState==='closed')event.target.querySelector('.adaptive-response-content')?.remove();},true);
}
const esc=W.esc,arrow=W.icon('arrow');
const leaderPeople=ids=>ids.map(id=>Relations.contacts.find(person=>person.id===id)).filter(Boolean);
const leaderFaces=ids=>'<div class="leader-faces" aria-hidden="true">'+leaderPeople(ids).map(person=>'<img src="../assets/rally-one/'+esc(person.photo)+'.webp" alt="" width="36" height="36">').join('')+'</div>';
const detail=(p,v)=>p.command==='leader'?v.leaderIds.length+' sample follow-up'+(v.leaderIds.length===1?'':'s'):p.detail;
const valid=d=>d instanceof Date&&Number.isFinite(d.valueOf());
const date=d=>valid(d)?d.toLocaleDateString('en-US',{weekday:'short'})+' · '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'Date unavailable';
const clock=d=>valid(d)?d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).replace(/\s[AP]M$/,''):'';
const route=(r,label,cls='secondary',focus='today-'+r,query='')=>'<a class="'+cls+'" href="?screen='+r+query+'" data-route="'+r+'" data-return-focus="'+focus+'"'+(label.startsWith('<svg')?' aria-label="Open '+(r==='read'?'Scripture':r==='connect'?'conversation':r)+'"':'')+'>'+label+'</a>';
function actions(p,v){
 if(p.command==='leader')return '<details class="leader-actions"><summary>Review sample check-ins</summary>'+leaderPeople(v.leaderIds).map(person=>'<button class="secondary leader-review-action" data-command="leader" data-person="'+esc(person.id)+'"><img src="../assets/rally-one/'+esc(person.photo)+'.webp" alt="" width="36" height="36"><span>Mark '+esc(person.name)+' reviewed</span></button>').join('')+'<p class="leader-review-note">Review only · no contact or attendance recorded.</p>'+'</details>';
 const serving=p.command==='serve';
 return '<div class="actions"><button class="action" data-command="'+p.command+'" aria-label="'+esc((serving?'Confirm':'I’m going')+' · '+p.title)+'">'+(serving?'Confirm':'I’m going')+'</button><button class="secondary" data-command="'+(serving?'serve-decline':'rsvp-maybe')+'">'+(serving?'Can’t make it':'Maybe')+'</button></div>';
}
function responsePanel(p,v){
 const id='adaptive-'+p.id;
 return '<button class="arrow" popovertarget="'+esc(id)+'" aria-label="Review '+esc(p.title)+'">'+arrow+'</button><div class="adaptive-response" id="'+esc(id)+'" popover><template><div class="adaptive-response-content"><button class="secondary" popovertarget="'+esc(id)+'" popovertargetaction="hide">Close</button><h2>'+esc(p.title)+'</h2><p>'+(p.command==='leader'?'Undated sample review':esc(date(p.date)))+' · '+esc(detail(p,v))+'</p>'+actions(p,v)+'</div></template></div>';
}
function render(v,receipt='',schedulePreview=''){
 const items=[v.primary,...v.secondary].filter(Boolean),p=items[0],second=items.slice(1);
 const paired=second.length>0,wide=second.length%2?'':' wide';
 const campus=['north','central','maui','online'].includes(v.campus)?v.campus:'central';
 const photo=p?.command==='serve'?'../assets/campuses/'+campus+'.jpg':'signature-assets/adaptive/hero.jpg';
 const visual=p&&p.command!=='leader'?'<div class="priority-photo" aria-hidden="true"><img src="'+photo+'" alt="" width="260" height="150" decoding="async"></div>':'';
 const main=p?'<article class="tile wide priority dark priority--'+esc(p.command)+'" data-motion-task="'+esc(p.id)+'" aria-label="Next responsibility">'+visual+'<div class="eyebrow">'+(p.command==='leader'?'Human-led · your group':esc(date(p.date)))+'</div>'+(p.command==='leader'?leaderFaces(v.leaderIds):'')+'<h2>'+esc(p.title)+'</h2><p>'+esc(detail(p,v))+'</p>'+actions(p,v)+'</article>':v.guest?'<article class="tile wide hero settled welcome-card"><div class="eyebrow">Find your people</div><h2>Life together.</h2><p>Discover community at your own pace.</p><div class="actions">'+route('groups','Explore groups','action','today-groups')+'</div></article>':v.calm?'<article class="tile wide quiet settled sig-completion--complete"><span class="complete-mark" aria-hidden="true">'+W.icon('check')+'</span><div><div class="eyebrow red">All set</div><h2>Make room for connection.</h2><p class="muted">Nothing needs your response.</p></div></article>':'<article class="tile wide quiet"><p class="summary">'+esc(v.summary)+'</p></article>';
 const secondary=second.map(x=>'<article class="tile serve-tile responsibility'+(x.command==='leader'?' responsibility--leader':'')+'" data-motion-task="'+esc(x.id)+'"><div class="eyebrow red">'+esc(x.command==='serve'?'Serving':x.command==='rsvp'?'Your group':'Leader · local')+'</div>'+(x.command==='leader'?leaderFaces(v.leaderIds):valid(x.date)?'<div class="big">'+esc(clock(x.date))+'</div>':'')+'<h2>'+esc(x.title)+'</h2><div class="tile-foot"><p class="muted">'+esc(detail(x,v))+'</p>'+responsePanel(x,v)+'</div></article>').join('');
 const people=v.member&&!schedulePreview&&!v.unavailable?'<section class="wide community-people"><h2>Your people<span class="red">.</span></h2><div class="people">'+['jess','anna','marcus','taylor'].map(id=>'<button class="person" data-rel-contact="'+id+'" data-return-focus="adaptive-'+id+'"><img src="signature-assets/adaptive/'+id+'.jpg" alt=""><span>'+esc({anna:'Anna',jess:'Jess',marcus:'Marcus',taylor:'Taylor'}[id])+'</span></button>').join('')+'<button class="person" data-rel-entry="people" data-return-focus="signature-people" aria-label="Group people"><span class="round">+</span>Group</button></div></section>':'';
 const unread=Number.isInteger(v.unread)?v.unread:null,caught=unread===0;
 const community=v.member&&!v.unavailable&&!schedulePreview?'<a href="?screen=connect&amp;thread=group" data-route="connect" data-return-focus="today-connect" data-unread="'+esc(unread??'')+'" class="tile community'+wide+(caught?' is-caught-up':'')+(unread>0?' utility':'')+'"><div class="community-copy"><div class="eyebrow">Community</div>'+(caught?'<h2>You’re caught up.</h2><p>Say hello to your group.</p>':'<div class="big" aria-hidden="true">'+esc(unread===null?'—':String(unread).padStart(2,'0'))+'</div><p>'+(unread===null?'Messages unavailable':'<span class="screen-reader-only">'+esc(unread)+' </span>New group messages')+'</p>')+'</div><div class="community-foot"><div class="mini">'+['jess','anna','marcus'].map(id=>'<img src="signature-assets/adaptive/'+id+'.jpg" alt="">').join('')+'</div><span class="arrow" aria-hidden="true">'+arrow+'</span></div></a>':'';
 const team=!v.member&&!v.guest&&!schedulePreview&&!v.unknownTeam?'<article class="tile community team-room'+wide+'"><div><div class="eyebrow">Your team</div><h2>Team Room</h2></div>'+route('connect','Open','secondary','today-team-room','&channel=room')+'</article>':'';
 const read='<a class="tile wide scripture '+(!v.unavailable&&!v.unknownTeam&&!(v.unread>0)?'utility':'')+'" href="?screen=read" data-route="read" data-return-focus="today-read"><div><div class="eyebrow red">Today’s Scripture</div><h2>A moment with God</h2><p class="muted">'+esc(v.passage)+' · Optional</p></div><span class="arrow" aria-hidden="true">'+arrow+'</span></a>';
 const warning=v.unavailable?'<aside class="tile wide utility" role="status"><strong>Conversation unavailable</strong><p>Your saved messages are not assumed read.</p>'+route('connect','Review Connect')+'</aside>':v.unknownTeam?'<aside class="tile wide utility" role="status"><strong>Serving response unavailable</strong><p>No response inferred.</p>'+route('team','Review your schedule')+'</aside>':'';
 const paused=v.paused.length?'<details class="tile wide deferred-panel"><summary>Saved for later <span>'+v.paused.length+'</span></summary>'+v.paused.map(x=>'<div class="deferred-item"><strong>'+esc(x.title)+'</strong>'+actions(x,v)+'</div>').join('')+'</details>':'';
 const schedule=v.schedule.length?'<details class="coming"><summary>Your plans</summary><div class="schedule">'+v.schedule.map(x=>route(x.id==='group'?'groups':'team','<strong>'+esc(x.title)+'</strong><small><time datetime="'+esc(valid(x.date)?x.date.toISOString():'')+'">'+esc(date(x.date))+'</time> · '+esc(x.detail)+' · '+esc(x.status)+'</small>','event','agenda-'+x.id)).join('')+'</div></details>':'';
 const discover=v.guest?'<section class="tile wide"><div class="eyebrow red">Your next step</div><h2>Explore at your pace.</h2><button class="secondary" data-rel-entry="discovery" data-return-focus="adaptive-discover">Discover groups</button></section>':'';
 const care=v.authorizedLeader&&v.care?'<section class="tile wide leader"><div class="eyebrow red">Leader · optional care</div><h2>A moment of care.</h2><p>Review shared care in your group.</p>'+route('groups','Review request','secondary','adaptive-care')+'</section>':'';
 const tools='<div class="wide adaptive-tools"><button class="ask" aria-label="Ask Rally" data-ask-entry data-return-focus="today-ask">✧ &nbsp; Ask Rally <span aria-hidden="true">→</span></button>'+schedule+'<div class="adaptive-connection-menu"></div></div>';
 const named=v.name&&v.name!=='Friend';
 const personalGreeting=named&&/^Good (morning|afternoon|evening)\.$/.test(v.greeting);
 const profile='<button class="profile-entry" data-profile-entry data-return-focus="today-profile" aria-label="'+(named?'Edit profile for '+esc(v.name):'Personalize your greeting')+'">'+(named?esc(v.name):'Personalize')+'</button>';
 const greeting=personalGreeting?esc(v.greeting.slice(0,-1))+', '+profile:'';
 const title=greeting?'<h1 aria-label="'+esc(v.greeting.slice(0,-1)+', '+v.name+'.')+'">'+greeting+'<span class="red">.</span></h1>':'<h1>'+esc(v.greeting).replace(/\.$/,'<span class="red">.</span>')+'</h1>';
 const campusLabel={central:'Central campus',north:'North campus',maui:'Maui campus',online:'Online'}[v.campus]||v.campus;
 return '<div class="adaptive-today" data-composition="adaptive-v2" data-layout="'+(v.calm?'settled':paired?'pending':'partial')+'"><header class="greet greeting">'+title+'<div class="member-context"><p>'+esc(v.date)+' · '+esc(campusLabel)+'</p><p class="member-involvement">'+esc(v.involvement)+'</p>'+(!personalGreeting?profile:'')+'</div></header><p class="receipt" role="status" aria-live="polite">'+esc(receipt)+'</p><div class="grid sig-priority-domain" data-stack-size="'+items.length+'">'+main+discover+secondary+community+team+people+warning+paused+schedulePreview+read+care+tools+'</div></div>';
}
return Object.freeze({render});});

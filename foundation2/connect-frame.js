/* Foundation-only binding around the unchanged premium controller's public host
 * seam. Draft durability uses the existing guarded primary owner, never a second
 * message repository. The accepted UI still owns composers, tabs and scrolling. */
(function(){
'use strict';
const host=window.frameElement?.connectMember,member=window.RallyConnectMember;if(!host||!member)return;
let screen='inbox',person='',restoring=false,careEntry=false,groupCare=null;
const failed=new Set(),$=s=>document.querySelector(s);
// Track actual input modality inside this presentation, not a persisted flag.
// Native keyboard focus remains visible; touch-origin heading focus need not
// draw an enormous ring around the conversation title.
document.addEventListener('pointerdown',()=>{document.body.dataset.connectInput='pointer';},true);
document.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key.startsWith('Arrow'))document.body.dataset.connectInput='keyboard';},true);
for(const event of ['focusin','focusout'])document.addEventListener(event,()=>host.viewportChanged?.());
for(const form of document.querySelectorAll('.composer')){
 const input=form.querySelector('textarea'),send=form.querySelector('.send-btn');
 // A touch/pointer Send while editing should not blur the textarea and
 // dismiss the software keyboard. Keyboard navigation is untouched.
 send?.addEventListener('pointerdown',e=>{if(document.activeElement===input&&!send.disabled)e.preventDefault();});
}
const draftKey=(s,n)=>s==='direct'?'direct:'+n:s;
function sync(input){restoring=true;input.dispatchEvent(new Event('input',{bubbles:true}));restoring=false;}
function context(){
 const m=host.metadata(),care=m.care;
 const prayer=$('#prayer-moment');prayer.hidden=!care;
 if(groupCare)groupCare.querySelector('summary').textContent=care?'Prayer request · Message ideas':'Message ideas';
 $('#moment-open').hidden=!care||!host.access().group;
 if(care){
  prayer.querySelector('h3').textContent='A moment for '+care.person;
  prayer.querySelector('p').textContent=care.request;
  prayer.querySelector('.prayer-bottom>span').textContent=care.person+' · Shared sample request';
  $('#moment-open>span:not([class])').textContent=care.person+' shared a prayer request with your group.';
  const button=$('#prayer-action');button.disabled=care.stage!=='ready';button.setAttribute('aria-pressed',String(!!care.prayed));button.textContent=care.prayed?'Prayer marked on this device':'I prayed';
 }
 if(host.access().team){
  $('.room-identity h2').textContent=m.teamName;
  $('.room-identity p').textContent=m.teamLocation+' · Fictional team';
  $('.conversation-row[data-open=room] strong').textContent=m.teamName;
  $('.event-card p').textContent=m.teamLocation+' · Sample Room event';
  $('.plan-block p').textContent=m.teamLocation+' · Sample Room event';
 }
}
const setup=member.setup;
member.setup=()=>{setup();document.body.classList.add('foundation-connect-presentation');
 // The original controller owns messages and their chronology. Prayer and
 // drafting suggestions are optional tools, not messages at the end of a
 // thread. Move their existing nodes, preserving all bound handlers/state.
 groupCare=document.createElement('details');groupCare.className='foundation-group-care';
 const summary=document.createElement('summary');summary.textContent='Prayer request · Message ideas';
 const content=document.createElement('div');content.className='foundation-group-care-content';
 groupCare.append(summary,content);
 $('#thread-scroll').before(groupCare);
 content.append($('#prayer-moment'),$('.chat-caption'),$('.care-cues'));
 $('#screen-thread .chat-header-title p').textContent='Wednesday Group · Group chat';
 // An explicit inbox prayer shortcut still reveals the original prayer
 // action. Ordinary group entry is a conversation, not a care dashboard.
 $('#moment-open').addEventListener('click',()=>{careEntry=true;},true);
 $('.chat-caption').textContent='Fictional group conversation · Saved only on this device.';
 const failure=()=>{if($('#thread-input').disabled)host.report($('.chat-caption').textContent);};
 $('#thread-input').addEventListener('input',failure);document.addEventListener('click',failure);};
const show=member.show;
member.show=function(next,name){
 const priorScreen=screen,priorPerson=person;
 screen=next;person=name||'';
 if(next==='thread'&&groupCare&&(priorScreen!=='thread'||careEntry))groupCare.open=careEntry;
 if(next!=='thread'&&groupCare)groupCare.open=false;
 careEntry=false;
 document.body.classList.toggle('foundation-conversation',['direct','thread','room'].includes(next));
 show(next,name);context();
 if(next==='inbox')requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!window.frameElement?.isConnected||screen!=='inbox')return;
  // The deferred inbox-return callback follows the same parent-focus rule as
  // initial readiness below. A user move outside the frame always wins.
  const parentActive=parent.document.activeElement;
  if(parentActive!==window.frameElement&&parentActive!==parent.document.body&&parentActive!==parent.document.getElementById('today'))return;
  const active=document.activeElement;
  if(active!==document.body&&active?.isConnected&&!active.closest('[hidden]'))return;
  const selector=priorScreen==='direct'?'.conversation-row[data-person="'+priorPerson+'"]':priorScreen==='thread'||priorScreen==='room'?'.conversation-row[data-open="'+priorScreen+'"]':'#screen-inbox h2';
  const target=$(selector)||(priorScreen==='direct'?$('.people-rail [data-person="'+priorPerson+'"]'):null);if(target&&!target.closest('[hidden]')){if(target.tagName==='H2')target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
 }));
 if(next==='direct'||next==='room'){
  const input=$(next==='direct'?'#direct-input':'#room-input'),key=draftKey(next,person);
  if(!failed.has(key)){input.value=host.draft(next,person);sync(input);}
 }
 host.screenChanged(next,person);
};
const send=member.send;
member.send=function(s,n,text){const result=send(s,n,text);if(result){failed.delete(draftKey(s,n));host.report('');}else host.report('Message was not saved. Your earlier conversation and saved draft are preserved. No external delivery.');return result;};
const rsvp=member.rsvp;
member.rsvp=()=>{const wanted=!host.room().rsvp;rsvp();if(!!host.room().rsvp!==wanted)host.report('Room RSVP could not be saved. Earlier state is preserved.');else host.report('');};
member.pray=()=>{if(host.write('prayer',true))context();else host.report('Prayer state could not be saved. Earlier state is preserved.');};
for(const s of ['direct','room']){
 const input=$(s==='direct'?'#direct-input':'#room-input');
 input.addEventListener('input',()=>{
  if(restoring||screen!==s)return;
  const key=draftKey(s,person),ok=host.saveDraft(s,person,input.value);
  if(ok){failed.delete(key);input.removeAttribute('aria-invalid');host.report('');}
  else{failed.add(key);input.setAttribute('aria-invalid','true');host.report('Draft could not be saved. Keep this screen open to retain your unsaved text; reload restores the earlier saved draft.');}
 });
}
window.FoundationConnectFrame={navigate(next){
 if(next.screen===screen&&(next.screen!=='direct'||next.person===person))return;
 if(next.screen==='inbox')$('.screen:not([hidden]) [data-open=inbox]')?.click();
 else if(next.screen==='direct')$('.people-rail [data-person="'+next.person+'"]')?.click();
 else $('.conversation-row[data-open="'+next.screen+'"]')?.click();
}};
// Deferred controller scripts complete before DOMContentLoaded; images may
// still be loading. Expose only the bound, permission-filtered message UI.
document.addEventListener('DOMContentLoaded',()=>{
 if(!document.body.classList.contains('connect-member'))return;
 const active=parent.document.activeElement;
 const mayFocus=active===window.frameElement||active===parent.document.body||active===parent.document.getElementById('today');
 host.ready?.();
 // The accepted controller's initial focus happened while the frame was
 // unavailable. Restore its heading only if the user has not moved elsewhere.
 if(mayFocus){
  const heading=$('.screen:not([hidden]) .chat-header h2,.screen:not([hidden]) .room-identity h2,.screen:not([hidden]) .inbox-headline h2');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 }
},{once:true});
})();

/* Trusted same-origin reuse of the accepted premium Connect entry. The original
 * HTML/controllers remain immutable. This host owns only frame lifecycle/return
 * navigation; application and conversation adapters own every persisted field. */
(function(root){
'use strict';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function view(search){const p=new URLSearchParams(search);return p.get('thread')==='group'?{screen:'thread',person:''}:p.get('channel')==='room'?{screen:'room',person:''}:['Jess','Anna','Alex Morgan'].includes(p.get('person'))?{screen:'direct',person:p.get('person')}:{screen:'inbox',person:''};}
function href(screen,person){return '?screen=connect'+(screen==='thread'?'&thread=group':screen==='room'?'&channel=room':screen==='direct'?'&person='+encodeURIComponent(person):'');}
function render(returnRoute){return '<section class="premium-connect-page" aria-labelledby="route-title"><h1 id="route-title" class="connect-sr-only" tabindex="-1">Stay connected.</h1><div class="connect-toolbar"><button type="button" class="connect-return">‹ Back to '+esc(FoundationNavigation.names[returnRoute]||'Today')+'</button><p>Fictional conversations · Only on this device. No external delivery.</p></div><p class="connect-host-notice" role="status"></p><div id="premium-connect-mount"><p role="status">Opening Connect…</p></div></section>';}
function mount({container,host,storage,key,search,onScreen,onReturn}){
 const frame=document.createElement('iframe');frame.id='premium-connect';frame.title='Connect inbox and conversations';
 const controller=new AbortController();let disposed=false,restoring=false,loaded=false;
 let desired=view(search),activeScreen='inbox',keyboardMode=false;
 const notice=document.querySelector('.connect-host-notice'),shell=document.querySelector('.shell');
 document.body.classList.add('foundation-connect-active');
 const composerFocused=()=>!!frame.contentDocument?.activeElement?.matches('.composer textarea');
 const setShellVar=(name,value)=>{if(shell.style.getPropertyValue(name)!==value)shell.style.setProperty(name,value);};
 const isConversation=()=>loaded&&['thread','direct','room'].includes(activeScreen);
 const updateLayout=()=>{
  if(disposed)return;
  document.body.classList.toggle('foundation-conversation',isConversation());
  fit();
 };
 const report=message=>{if(notice){notice.textContent=message;notice.setAttribute('role',message?'alert':'status');}};
 frame.connectMember={...host,...desired,storage,report,viewportChanged(){if(!disposed)requestAnimationFrame(()=>fit());},screenChanged(screen,person){
 if(disposed)return;
 activeScreen=screen;
 if(loaded)updateLayout();
 if(!restoring){
  // A visible conversation can be opened before the iframe's images finish
  // loading. Final load reconciliation must retain that actual user choice.
  desired={screen,person:person||''};onScreen(screen,person);
 }}};
 // Small viewport units stay fixed as Safari's address bar moves. This hidden
 // layout ruler is not a scroll area and never participates in focus or state.
 const ruler=document.createElement('div');ruler.setAttribute('aria-hidden','true');
 ruler.style.cssText='position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
 // Do not expose static sample controls before the real permission/controller
 // setup has bound them. DOM readiness must not wait for slow photographs.
 const opening=document.createElement('p');opening.setAttribute('role','status');opening.textContent='Opening Connect…';
 frame.inert=true;frame.style.visibility='hidden';frame.setAttribute('aria-hidden','true');
 container.replaceChildren(opening,frame,ruler);
 frame.connectMember.ready=()=>{
  if(disposed||loaded)return;
  loaded=true;opening.remove();frame.inert=false;frame.style.visibility='';frame.removeAttribute('aria-hidden');fit();
  restoring=true;try{frame.contentWindow.FoundationConnectFrame.navigate(desired);}finally{restoring=false;}
  updateLayout();
 };
 const back=document.querySelector('.connect-return');back.onclick=onReturn;
 const fit=()=>{
  if(disposed)return;
  const viewport=window.visualViewport;
  // Document coordinates are invariant under page scroll/pan. Using the
  // viewport-relative top here fed parent scrolling back into iframe height.
  const stableHeight=ruler.getBoundingClientRect().height||window.innerHeight;
  // The visual viewport still shrinks for the software keyboard. Its offset
  // is a pan, not extra height; do not turn keyboard panning into a resize.
  const bottom=Math.min(stableHeight,viewport?viewport.height:window.innerHeight);
  const nav=document.getElementById('primary-nav').getBoundingClientRect().height;
  const fontSize=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
  const scale=Math.max(1,fontSize/16);
  // The inbox retains its accepted geometry. A real, permission-checked
  // conversation consumes the available visual viewport, not the page's
  // original nav clearance. Ignore visualViewport.offsetTop: that is pan.
  // Exception: very short/enlarged-text layouts may scroll the outer document
  // rather than collapse the message viewport or hide the composer.
  const fullBottom=viewport?viewport.height:window.innerHeight;
  // Safari can pan its visual viewport to a focused iframe textarea. Align
  // the shell with that visible rectangle while the keyboard is present.
  // Normal browsing and enlarged text retain the previous document flow.
  keyboardMode=isConversation()&&!!viewport&&scale<=1.25&&Math.abs((viewport.scale||1)-1)<.05&&
   (composerFocused()||keyboardMode)&&(stableHeight-fullBottom>80||viewport.offsetTop>12);
  document.body.classList.toggle('foundation-connect-keyboard',keyboardMode);
  if(keyboardMode){
   setShellVar('--connect-viewport-top',Math.max(0,viewport.offsetTop)+'px');
   setShellVar('--connect-viewport-height',fullBottom+'px');
  }else{
   shell.style.removeProperty('--connect-viewport-top');shell.style.removeProperty('--connect-viewport-height');
  }
  const safeBottom=parseFloat(getComputedStyle(shell).paddingBottom)||0;
  const top=keyboardMode?frame.getBoundingClientRect().top-shell.getBoundingClientRect().top:
   frame.getBoundingClientRect().top+window.scrollY;
  const conversationMin=scale>1?360*scale:(activeScreen==='room'?300:260);
  const height=(isConversation()?(keyboardMode?Math.max(1,Math.floor(fullBottom-top-safeBottom)):
   Math.max(conversationMin,Math.floor(fullBottom-top-safeBottom))):
   Math.max(360*scale,Math.floor(bottom-top-nav-14)))+'px';
  if(frame.style.height!==height)frame.style.height=height;
  try{if(loaded)frame.contentDocument.documentElement.style.fontSize=getComputedStyle(document.documentElement).fontSize;}catch(_){/* disposed frame */}
 };
 const observer=new ResizeObserver(fit);observer.observe(document.querySelector('.connect-toolbar'));observer.observe(document.getElementById('primary-nav'));if(notice)observer.observe(notice);
 const mutation=new MutationObserver(fit);mutation.observe(document.documentElement,{attributes:true,attributeFilter:['style','class']});
 const pan=()=>{if(isConversation()&&(keyboardMode||composerFocused()))fit();};
 window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',pan);
 frame.addEventListener('load',()=>{if(frame.contentDocument?.URL==='about:blank')return;fit();if(!loaded){opening.remove();report('Connect could not open. Saved conversations are preserved. Return and try again.');}});
 const base=new URL('../',window.location.href).href;
 fetch(new URL('connect-design-lab.html',base),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Connect entry unavailable');return r.text();}).then(html=>{
  if(disposed)return;
  const marker='<script src="connect-design-lab.js" defer></script>';
  if(html.split(marker).length!==2||html.split('<head>').length!==2)throw Error('Unsupported Connect entry');
  // Isolate the accepted controller's storage dependency before deferred scripts
  // execute. This is a narrow port, not access to the original app's records.
  const port='<base href="'+esc(base)+'"><script>Object.defineProperty(window,"localStorage",{value:window.frameElement.connectMember.storage});parent.RallyAppearance?.applyDocument(document);<\/script>';
  frame.srcdoc=html.replace('<head>','<head>'+port)
   .replace('</head>','<link rel="stylesheet" href="foundation2/connect-fullscreen.css"><link rel="stylesheet" href="foundation2/appearance.css"></head>')
   .replace(marker,'<script src="foundation2/connect-frame.js" defer></script>'+marker);
 }).catch(error=>{if(!disposed){opening.remove();frame.remove();report('Connect could not open. Saved conversations are preserved. Return and try again.');}});
 fit();
 return {key,frame,restore(nextSearch){desired=view(nextSearch);Object.assign(frame.connectMember,desired);if(!loaded)return;restoring=true;try{frame.contentWindow.FoundationConnectFrame?.navigate(desired);}finally{restoring=false;}},dispose(){disposed=true;document.body.classList.remove('foundation-conversation','foundation-connect-active','foundation-connect-keyboard');shell.style.removeProperty('--connect-viewport-top');shell.style.removeProperty('--connect-viewport-height');controller.abort();observer.disconnect();mutation.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',pan);opening.remove();frame.remove();ruler.remove();}};
}
root.FoundationConnectPresentation=Object.freeze({view,href,render,mount});
})(globalThis);

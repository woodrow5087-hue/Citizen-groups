/* Animated demo entry. Profile and membership state remain owned by Foundation. */
(function(){
 'use strict';
 const dialog=document.getElementById('foundation-welcome');
 const welcome=dialog.querySelector('.rp-entry');
 const actions=welcome.querySelector('.rp-entry-actions');
 const login=dialog.querySelector('.rp-onboard');
 const profileButton=document.getElementById('member-profile-open');
 const profileMenu=document.getElementById('preview-tools');
 const main=document.getElementById('today');
 let revealTimer,readyTimer;
 function revealActions(){
  dialog.classList.add('rp-gateway--ready');
  dialog.dataset.screen='welcome';
  actions.inert=false;
  actions.querySelector('[data-entry-action=profile]').focus({preventScroll:true});
 }
 function open(){
  if(dialog.open)return;
  profileMenu.open=false;
  welcome.hidden=false;
  login.hidden=true;
  dialog.setAttribute('aria-label','Welcome to Rally One');
  dialog.classList.remove('rp-gateway--reveal','rp-gateway--ready');
  dialog.dataset.screen='splash';
  actions.inert=true;
  dialog.showModal();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   dialog.classList.add('rp-gateway--reveal');
   revealActions();
   return;
  }
  revealTimer=setTimeout(()=>dialog.classList.add('rp-gateway--reveal'),300);
  readyTimer=setTimeout(revealActions,1500);
 }
 function finish(){
  clearTimeout(revealTimer);
  clearTimeout(readyTimer);
  dialog.close();
  main.focus({preventScroll:true});
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
 dialog.addEventListener('click',event=>{
  switch(event.target.closest('[data-entry-action]')?.dataset.entryAction){
   case 'login':
    welcome.hidden=true;
    login.hidden=false;
    dialog.dataset.screen='login';
    dialog.setAttribute('aria-label','Demo sign-in');
    login.querySelector('h2').focus();
    break;
   case 'back':
    login.hidden=true;
    welcome.hidden=false;
    dialog.dataset.screen='welcome';
    dialog.setAttribute('aria-label','Welcome to Rally One');
    actions.querySelector('[data-entry-action=login]').focus();
    break;
   case 'continue':finish();break;
   case 'profile':finish();profileButton.click();break;
  }
 });
 document.getElementById('foundation-welcome-replay').addEventListener('click',open);
 const url=new URL(location.href);
 if(url.searchParams.get('welcome')==='1'){
  url.searchParams.delete('welcome');
  history.replaceState(history.state,'',url);
  open();
 }
})();

/* Animated entry and local setup. The app owns the guarded profile save. */
(function(root){
 'use strict';
 const campuses=[
  ['central','Central','Albuquerque'],
  ['north','North','Albuquerque'],
  ['maui','Maui','Hawai‘i'],
  ['online','Online','Wherever you are']
 ];
 const roles=[
  ['guest','Exploring / Guest','Visiting or discovering community','compass'],
  ['connected','Group Member / Serving Volunteer','A group, a team, or both','people'],
  ['leader','Group or Team Leader','Church verification is required for leader access','shield']
 ];
 const glyphs={
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15 9-2 5-4 1 2-5z"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m2 9v-2a6 6 0 0 0-3-5"/>',
  shield:'<path d="m12 2 8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
  team:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  check:'<path d="m4 12 5 5 11-11"/>'
 };
 const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+glyphs[name]+'</svg>';
 const steps=['campus','role','involvement'];
 function mount({saveProfile,openToday,profileComplete=()=>false}){
  const dialog=document.getElementById('foundation-welcome');
  const welcome=dialog.querySelector('.rp-entry');
  const actions=welcome.querySelector('.rp-entry-actions');
  const login=dialog.querySelector('#foundation-login-title').closest('section');
  const setup=dialog.querySelector('[data-welcome-setup]');
  const form=setup.querySelector('form');
  const profileMenu=document.getElementById('preview-tools');
  const main=document.getElementById('today');
  let revealTimer,readyTimer,stage,campus,role,group,team,name;
  function revealActions(){
   dialog.classList.add('rp-gateway--ready');
   dialog.dataset.screen='welcome';
   actions.inert=false;
   actions.querySelector('[data-entry-action=profile]').focus({preventScroll:true});
  }
  function open(){
   if(dialog.open)return;
   profileMenu.open=false;
   campus=role=name='';
   group=team=false;
   welcome.hidden=false;
   login.hidden=setup.hidden=true;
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
  function headings(kicker,title,description){
   return '<div class="rp-screen-heading"><p class="rp-kicker">'+kicker+'</p><h2 id="foundation-setup-title" tabindex="-1">'+title+'</h2><p>'+description+'</p></div>';
  }
  function card(section,value,title,description,glyph,selected){
   return '<button type="button" class="rp-onboard-card" data-'+section+'="'+value+'" aria-pressed="'+selected+'"><span class="rp-onboard-card-icon">'+icon(glyph)+'</span><span class="rp-onboard-card-copy"><strong>'+title+'</strong><small>'+description+'</small></span><span class="rp-onboard-card-check" aria-hidden="true">'+(selected?'✓':'')+'</span></button>';
  }
  function campusCards(){
   return '<div class="rp-campus-grid" role="group" aria-label="Choose your campus">'+campuses.map(([id,title,place])=>
    '<button type="button" class="rp-campus-card" data-campus="'+id+'" aria-pressed="'+(campus===id)+'"><img src="../assets/campuses/'+id+'.jpg" alt=""><span class="rp-campus-shade"></span><span class="rp-campus-copy"><strong>'+(id==='online'?title:title+' Campus')+'</strong><small>'+place+'</small></span><span class="rp-campus-check" aria-hidden="true">'+icon('check')+'</span></button>'
   ).join('')+'</div>';
  }
  function canContinue(){
   if(stage==='campus')return !!campus;
   if(stage==='role')return !!role;
   return role==='guest'||group||team;
  }
  function render(next,focusSelector='h2'){
   stage=next;
   welcome.hidden=login.hidden=true;
   setup.hidden=false;
   dialog.dataset.screen=stage;
   const index=steps.indexOf(stage);
   const progress=setup.querySelector('.rp-step-dots');
   progress.setAttribute('aria-label','Step '+(index+1)+' of '+steps.length);
   [...progress.children].forEach((dot,i)=>dot.classList.toggle('is-current',i===index));
   const labels={campus:'Choose your campus',role:'Choose your role',involvement:'Personalize your demo'};
   dialog.setAttribute('aria-label',labels[stage]);
   let content;
   if(stage==='campus'){
    content=headings('Your campus','Where do you call home?','Choose the campus you call home.')+campusCards();
   }else if(stage==='role'){
    content=headings('Your connection','Let’s find your place.','How are you connected to Citizen Church?')+
     '<div class="rp-onboard-options" role="group" aria-label="Choose your role">'+roles.map(([id,title,description,glyph])=>card('role',id,title,description,glyph,role===id)).join('')+'</div>';
   }else{
    content=headings('Your community',role==='guest'?'Make yourself at home.':'Connected, your way.',role==='guest'?'Explore groups, serving, and Scripture at your own pace.':'Choose a small group, a serving team, or both.');
    if(role!=='guest'){
     content+='<div class="rp-onboard-options" role="group" aria-label="Your involvement">'+
      card('involvement','group','Small group','Gatherings, conversations and connections','people',group)+
      card('involvement','team','Serving team','Commitments and team communication','team',team)+'</div>';
    }
    if(role==='leader')content+='<div class="rp-onboard-confirm"><strong>Leadership needs verification</strong><p>This demo opens as a member. Citizen Church must verify leader access.</p></div>';
    content+='<label class="rp-onboard-field">What should we call you?<input type="text" name="name" autocomplete="given-name" maxlength="24" placeholder="First name (optional)"></label>';
   }
   form.innerHTML='<div class="rp-onboard-content'+(focusSelector==='h2'?' rp-onboard-content--enter':'')+'">'+content+'</div><div class="rp-onboard-spacer"></div><p role="status" class="rp-save-error" hidden></p><button class="rp-onboard-continue" type="submit" '+(canContinue()?'':'disabled')+'>'+(stage==='involvement'?'Open Today':'Continue')+'</button><small class="rp-onboard-foot">Local demo</small>';
   if(stage==='involvement')form.elements.name.value=name;
   if(focusSelector==='h2')dialog.scrollTop=0;
   form.querySelector(focusSelector).focus({preventScroll:true});
  }
  function backToWelcome(focus){
   login.hidden=setup.hidden=true;
   welcome.hidden=false;
   dialog.dataset.screen='welcome';
   dialog.setAttribute('aria-label','Welcome to Rally One');
   dialog.scrollTop=0;
   actions.querySelector('[data-entry-action='+focus+']').focus();
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  dialog.addEventListener('click',event=>{
   const button=event.target.closest('button');
   if(!button)return;
   const choice=button.dataset;
   if(choice.campus){campus=choice.campus;render(stage,'[data-campus='+campus+']');return;}
   if(choice.role){
    if(role!==choice.role){role=choice.role;group=role!=='guest';team=false;}
    render(stage,'[data-role='+role+']');
    return;
   }
   if(choice.involvement){
    if(choice.involvement==='group')group=!group;
    else team=!team;
    render(stage,'[data-involvement='+choice.involvement+']');
    return;
   }
   switch(choice.entryAction){
    case 'login':
     welcome.hidden=true;
     login.hidden=false;
     dialog.dataset.screen='login';
     dialog.setAttribute('aria-label','Demo sign-in');
     login.querySelector('h2').focus();
     break;
    case 'back':backToWelcome('login');break;
    case 'previous':
     if(stage==='campus')backToWelcome('profile');
     else render(steps[steps.indexOf(stage)-1]);
     break;
    case 'continue':finish();break;
    case 'profile':render('campus');break;
   }
  });
  form.addEventListener('input',event=>{if(event.target.name==='name')name=event.target.value;});
  form.addEventListener('submit',event=>{
   event.preventDefault();
   if(!canContinue())return;
   if(stage!=='involvement'){render(steps[steps.indexOf(stage)+1]);return;}
   const scenario=role==='guest'?'visitor':group&&team?'connected':group?'group':'team';
   let result;
   try{result=saveProfile({scenario,name,campus});}
   catch{result={ok:false,reason:'Local storage is unavailable.'};}
   if(result.ok){finish();openToday();return;}
   const status=form.querySelector('[role=status]');
   status.hidden=false;
   status.textContent=result.reason||'The demo profile could not be saved.';
  });
  document.getElementById('foundation-welcome-replay').addEventListener('click',open);
  const url=new URL(location.href);
  let completed=false;
  try{completed=['connected','group','team','visitor'].includes(localStorage.getItem('rally-one-foundation2-v1:onboarding-scenario'));}catch{}
  completed=completed||profileComplete();
  const firstInstalled=document.documentElement.dataset.rallyDisplay==='standalone'&&!completed;
  if(url.searchParams.get('welcome')==='1'||firstInstalled){
   url.searchParams.delete('welcome');
   history.replaceState(history.state,'',url);
   open();
  }
 }
 root.FoundationWelcome=Object.freeze({mount});
})(globalThis);

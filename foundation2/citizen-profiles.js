/* Read-only recovery of the original authorized photo catalog. No activity,
   membership, message, attendance or pastoral-care identity mapping. */
(function(){
 'use strict';
 const ids=['dustin','mandy','aiden','nick','dom','garrett'];
 const people=ids.map(id=>RallyGroupsV2.profiles.find(p=>p.id===id));
 // Direct crops of the six owner-supplied photographs; no generated or retouched faces.
 const face=p=>'<img class="citizen-portrait" src="../assets/rally-one/demo-portraits/'+p.id+'.webp" width="144" height="144" alt="" aria-hidden="true">';
 const buttons=()=>people.map(p=>'<button type="button" class="citizen-person" data-citizen-profile="'+p.id+'" aria-label="Open '+p.name+' demo portrait profile">'+face(p)+'<span>'+p.name+'</span></button>').join('');
 const dialog=document.createElement('dialog');dialog.className='citizen-profile-dialog';dialog.setAttribute('aria-label','Citizen demonstration portrait');document.body.append(dialog);
 let origin;
 function close(){dialog.close();origin?.isConnected&&origin.focus();}
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 window.addEventListener('popstate',()=>{if(dialog.open)close();});
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-citizen-close]'))close();});
 document.addEventListener('click',e=>{
  const button=e.target.closest('[data-citizen-profile]');if(!button)return;
  const person=people.find(p=>p.id===button.dataset.citizenProfile);if(!person)return;
  origin=button;
  dialog.innerHTML='<button type="button" data-citizen-close>Back</button>'+face(person)+'<h2>'+person.name+'</h2><p>Citizen demonstration portrait, supplied for the original prototype. Not a connected member account.</p><p>No messages, attendance or care history are attributed to this profile.</p>';
  dialog.showModal();
 });
 function enhance(root,route){
  if(!['today','groups','team','connect'].includes(route)||root.querySelector('[data-citizen-rail]'))return;
  const section=document.createElement('section');section.className='citizen-community';section.dataset.citizenRail='';section.setAttribute('aria-label','Citizen demonstration portraits');
  section.innerHTML='<h2>Citizen community</h2><div class="citizen-people">'+buttons()+'</div><small>Demo portraits · fictional activity</small>';
  const today=root.querySelector('.community-people .people'),group=root.querySelector('.group-contact-rail');
  if(today||group){
   const rail=today||group;
   rail.insertAdjacentHTML('afterbegin',buttons());rail.classList.add('with-citizen-portraits');
   rail.dataset.citizenRail='';
   const heading=rail.closest('section');
   const note=heading.querySelector('.group-contact-note')||document.createElement('small');note.classList.add('citizen-note');note.textContent='Citizen demo portraits; care and messages use fictional personas.';if(!note.isConnected)heading.append(note);
  }else{
   const target=root.querySelector('.relational-actions')||root.querySelector('#connect-mount')||root.lastElementChild;
   if(target)target.before(section);else root.append(section);
  }
 }
 window.FoundationCitizenProfiles=Object.freeze({enhance});
})();

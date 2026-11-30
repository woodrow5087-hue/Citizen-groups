/* Foundation 2 Gate 5B/C — Team.
 * Availability AND coverage use only canonical RallyMemberContext transitions.
 * These write browser-local fictional state; no staff notifications, attendance
 * or real coverage requests are implied.
 */
(function(root,factory){
 'use strict';
 const Widgets=typeof module==='object'&&module.exports?require('./widgets.js'):root.FoundationWidgets;
 const api=factory(Widgets);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.FoundationTeam=api;
})(typeof window!=='undefined'?window:null,function(Widgets){
'use strict';
const esc=Widgets.esc;
function project(snapshot){
 const c=snapshot.context,m=snapshot.model;
 const member=c.permissions.team;
 const response=member?c.team.response:'not-joined';
 return Object.freeze({
  member,response,authorizedLeader:member&&c.permissions.teamLeader,
  shift:member&&m.serveDate instanceof Date&&Number.isFinite(m.serveDate.valueOf())?m.serveDate:null,
  location:m.serveLocation||'North Campus',teamName:'Welcome Team',
  campus:c.identity.campus,coverage:member&&c.team.coverage,
  hasUnreadGroup:c.group.status==='ok'&&c.group.unreadCount>0
 });
}
function commandFor(kind,value){
 if(kind==='serving-response'&&['confirmed','declined'].includes(value))
  return {type:'serving-response',value};
 if(kind==='serving-coverage'&&['request','withdraw'].includes(value))
  return {type:'serving-coverage',value};
 return null;
}
function render(vm,{feedback='',blocked=false,servingPreview=''}={}){
 const header='<section class="team-page" aria-labelledby="route-title"><span class="eyebrow">TEAM · SERVE TOGETHER</span>'+
  '<h1 id="route-title" tabindex="-1">'+(vm.member?'Your team.':'Find your team.')+'</h1>';
 if(servingPreview)return header+servingPreview+'</section>';
 if(!vm.member)return header+'<p class="route-lead">You have not joined a fictional serving team in this demo scenario.</p>'+
  '<div class="route-preview-card team-form-empty"><span class="team-empty-icon">'+Widgets.icon('people')+'</span>'+
  '<span class="route-stage-label">NO SERVING MEMBERSHIP</span><h2>Make people feel at home.</h2>'+
  '<p>Explore fictional serving roles at your own pace. Browsing never creates a membership, commits you to a shift or sends a message.</p>'+ 
  '<button type="button" class="experience-discover" data-rel-entry="serving-discovery" data-return-focus="team-serving-discovery">Explore sample serving roles</button>'+
  '<a class="route-full-app" href="../index.html">Explore the existing demo <span aria-hidden="true">↗</span></a></div></section>';
 const campus=['north','central','maui','online'].includes(vm.campus)?vm.campus:'north';
 const status=vm.response==='confirmed'?'Confirmed':vm.response==='declined'?'Unable to serve':vm.response==='pending'?'Response needed':'Response unavailable';
 const answered=['confirmed','declined'].includes(vm.response);
 const date=vm.shift?vm.shift.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+' · '+vm.shift.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):vm.response==='declined'?'You marked that you cannot serve.':'No verified upcoming shift';
 const dateMark=vm.shift?'<div class="team-date-mark" aria-hidden="true"><span>'+esc(vm.shift.toLocaleDateString('en-US',{month:'short'}))+'</span><b>'+esc(vm.shift.getDate())+'</b></div>':'';
 const text='<section class="team-assignment team-form-assignment team-primary'+(answered?' is-answered':'')+'" aria-labelledby="team-assignment-title">'+
  '<img class="team-assignment-photo" src="../assets/campuses/'+campus+'.jpg" alt="'+esc(vm.location)+'" width="260" height="180" decoding="async">'+
  '<div class="team-primary-copy"><span class="group-overline">Next assignment · sample</span><div class="team-assignment-main">'+dateMark+
  '<div class="team-assignment-copy"><h2 id="team-assignment-title">'+esc(vm.teamName)+'</h2>'+(answered?'<p class="team-assignment-location">'+esc(date)+' · '+esc(vm.location)+'</p>':'<p>'+esc(date)+'</p><p class="team-assignment-location">'+esc(vm.location)+'</p>')+'</div></div>'+
  '<p class="team-purpose">Welcome people in.</p></div>'+
  '<div class="team-availability team-form-availability"><span>Availability</span><strong class="'+(vm.response==='confirmed'?'is-confirmed':'')+'">'+esc(status)+'</strong></div>'+
  (vm.response==='unknown'||blocked?'<p class="team-blocked">Saved availability cannot be changed safely until this data is resolved.</p>':
  '<div class="team-actions team-form-actions'+(vm.response==='pending'?' is-pending':'')+'" role="group" aria-label="Your serving availability">'+
  '<button type="button" data-team-action="serving-response" data-value="confirmed" aria-pressed="'+String(vm.response==='confirmed')+'"'+(vm.response==='confirmed'?' class="is-selected"':'')+'>Confirm serving</button>'+
  '<button type="button" data-team-action="serving-response" data-value="declined" aria-pressed="'+String(vm.response==='declined')+'"'+(vm.response==='declined'?' class="is-selected"':'')+'>Can’t make it</button></div>')+
  '<p class="team-disclosure team-form-disclosure">Sample availability · not recorded attendance.</p>'+
  (feedback?'<p class="group-feedback" role="status">'+esc(feedback)+'</p>':'')+'</section>';
 const room=Widgets.utility({title:'Open team conversation',detail:'Your team’s Room · Chat, Plans and People',icon:'chat',href:'?screen=connect&channel=room',route:'connect',focusId:'team-connect'}).replace('class="utility utility-link"','class="utility utility-link route-full-app team-room-link"');
 const context='<section class="team-room-context" aria-label="Team Room and huddle">'+room+'<div class="team-huddle-slot"></div></section>';
 const declined=vm.response==='declined',tag=declined?'section':'details';
 const title='<h2 id="team-coverage-title">Coverage and coordination</h2>';
 const coverage='<'+tag+' class="team-coverage team-form-coverage'+(declined?' is-needed':'')+'" aria-labelledby="team-coverage-title">'+
  (declined?'<span class="team-coverage-kicker">Coverage · sample</span>'+title:'<summary>'+title+Widgets.icon('arrow')+'</summary>')+
  '<p>'+(vm.coverage?'You have a fictional local coverage request saved for this declined serving shift.':declined?'If you cannot serve, you can save a fictional coverage request on this device.':'Coverage requests are available after you mark that you cannot serve.')+'</p>'+
  (declined&&!blocked?'<button type="button" class="team-coverage-action" data-team-action="serving-coverage" data-value="'+(vm.coverage?'withdraw':'request')+'">'+(vm.coverage?'Withdraw sample coverage request':'Request sample coverage')+'</button>':'')+
  '<p class="team-coverage-note">This is only a local scheduling fixture. No coverage message is delivered to teammates or church staff.</p>'+
  '<a class="route-full-app" href="../index.html">Open serving tools in the existing full demo <span aria-hidden="true">↗</span></a></'+tag+'>';
 const leader=vm.authorizedLeader?'<section class="team-leader-panel" aria-labelledby="team-leader-title"><span class="team-leader-icon">'+Widgets.icon('people')+'</span><div><h2 id="team-leader-title">Team leader</h2><p class="team-leader-notice">Authorized team-leader scenario · no attendance inferred from confirmations.</p></div></section>':'';
 return header+text+(declined?coverage+context:context+coverage)+leader+'</section>';
}
return Object.freeze({project,commandFor,render});
});

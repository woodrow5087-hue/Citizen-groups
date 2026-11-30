'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const App=require('../rally-one-app-state.js'),Session=require('../foundation2/member-session.js');
const View=require('../foundation2/today-view.js'),Groups=require('../foundation2/groups.js');
const now=new Date('2026-12-02T17:00:00Z'),conversation={status:'ok',unreadCount:3};
const ui={name:'Morgan',campus:'north',memberships:{group:true,team:true}};
function snapshot(state,identity=ui){return Session.derive({state,ui:identity,conversation,now,owner:'leader'});}
const doc=html=>new JSDOM(html).window.document;
test('undated leader reviews use familiar contacts without fabricating dates or mutating the decision',()=>{
 let state={...App.initialize(()=>null,true),role:'leader'};
 for(const [type,value] of [['group-rsvp','going'],['serving-response','confirmed']]){
  const current=snapshot(state);const kind=type==='group-rsvp'?'group':'team';
  const changed=Session.transition({state,ui,conversation,now,owner:'leader',command:{type,value,eventId:current.events[kind]}});assert.equal(changed.ok,true);state=changed.state;
 }
 const current=snapshot(state),view=Session.decision(current,now).view,before=JSON.stringify({state,view});
 const page=doc(View.render(view));assert.equal(page.querySelector('.priority').dataset.motionTask,'leader-checkins');
 assert.doesNotMatch(page.querySelector('.priority').textContent,/Date unavailable/);
 assert.match(page.querySelector('[data-command=leader][data-person=marcus]').textContent,/Marcus C\./);
 assert.match(page.querySelector('[data-command=leader][data-person=taylor]').textContent,/Taylor D\./);
 assert.equal(page.querySelectorAll('.priority .leader-faces img').length,2);
 assert.equal(JSON.stringify({state,view}),before);
});
test('leader rows retain exact review command IDs, deny nonleader projection and disappear after real review',()=>{
 const state={...App.initialize(()=>null,true),role:'leader'};
 const vm=Groups.project(snapshot(state).snapshot,conversation),before=JSON.stringify(vm),page=doc(Groups.render(vm));
 assert.equal(page.querySelectorAll('.leader-review-row').length,2);
 for(const id of vm.leaderIds){const button=page.querySelector('[data-group-action=group-leader][data-value='+id+']');assert.match(button.textContent,/Mark reviewed/);assert.ok(button.getAttribute('aria-label').startsWith('Mark reviewed · '));assert.deepEqual(Groups.commandFor('group-leader',id),{type:'leader-review',person:id});}
 assert.equal(JSON.stringify(vm),before);
 const changed=Session.transition({state,ui,conversation,now,owner:'leader',command:{type:'leader-review',person:'marcus'}});
 assert.equal(changed.ok,true);
 const after=doc(Groups.render(Groups.project(snapshot(changed.state).snapshot,conversation)));
 assert.equal(after.querySelector('[data-value=marcus][data-group-action=group-leader]'),null);
 assert.equal(after.querySelectorAll('.leader-review-row').length,1);
 const nextView=Session.decision(snapshot(changed.state),now).view;assert.match(View.render(nextView),/1 sample follow-up</);assert.doesNotMatch(View.render(nextView),/1 sample follow-ups/);
 assert.equal(doc(Groups.render(Groups.project(snapshot({...state,role:'member'}).snapshot,conversation))).querySelector('.group-leader'),null);
 assert.equal(Session.transition({state:{...state,role:'member'},ui,conversation,now,owner:'connected',command:{type:'leader-review',person:'marcus'}}).ok,false);
 assert.equal(changed.state.directMessages.length,state.directMessages.length);
 assert.deepEqual(changed.state.attendance,state.attendance);
});
test('contextual care reuses existing optional prayer entry and is absent without group membership',()=>{
 const state=App.initialize(()=>null,true);
 const member=doc(Groups.render(Groups.project(snapshot(state).snapshot,conversation)));
 assert.ok(member.querySelector('.group-care [data-rel-care-options][data-return-focus=groups-care-review]'));
 const visitor=Groups.project(snapshot(state,{...ui,memberships:{group:false,team:false}}).snapshot,conversation);
 assert.equal(doc(Groups.render(visitor)).querySelector('[data-rel-care-options]'),null);
});

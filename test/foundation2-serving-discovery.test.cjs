'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const Team=require('../foundation2/team.js');
const Domain=require('../foundation2/relational-domain.js');

function buildHarness({team=false,local=true,initialInterest=[]}={}){
 const dom=new JSDOM('<!doctype html><main id="root"></main>',{
  url:'https://rally.example/foundation2/',runScripts:'outside-only'
 });
 const {window}=dom;
 window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
 window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
 const source=fs.readFileSync(path.join(__dirname,'../foundation2/relational-ui.js'),'utf8');
 window.eval(source);
 const root=window.document.getElementById('root');
 const opener=window.document.createElement('button');
 opener.type='button';opener.dataset.relEntry='serving-discovery';
 opener.dataset.returnFocus='team-serving-discovery';
 opener.textContent='Explore sample serving roles';
 root.append(opener);
 const effects=[];
 let state={interest:[...initialInterest]};
 const api={
  root,owner:()=> 'visitor',local:()=>local,blocked:()=>!local,
  session:()=>({snapshot:{context:{permissions:{team,group:false,groupLeader:false}}}}),
  state:()=>state,route:()=> 'team',
  perform:command=>{
   const result=Domain.change({state,session:api.session(),command});
   if(result.ok)state=result.state;
   effects.push({command,ok:result.ok});
   return result;
  },
  navigate:(...args)=>effects.push(args)
 };
 window.FoundationRelational.create(api);
 return {window,root,opener,dialog:window.document.querySelector('dialog'),effects,state:()=>state};
}

test('visitor Team supplies a native in-Foundation serving entry, without membership or signup',()=>{
 const doc=new JSDOM(Team.render({
  member:false,response:'not-joined',shift:null,authorizedLeader:false
 })).window.document;
 const entry=doc.querySelector('[data-rel-entry="serving-discovery"]');
 assert.ok(entry);
 assert.equal(entry.tagName,'BUTTON');
 assert.equal(entry.getAttribute('type'),'button');
 assert.equal(entry.dataset.returnFocus,'team-serving-discovery');
 assert.equal(doc.querySelectorAll('[data-team-action]').length,0);
 assert.match(doc.querySelector('.route-preview-card').textContent,/Browsing never creates a membership/);
 assert.match(doc.querySelector('.route-preview-card').textContent,/no/i);
});

test('fictional serving roles open, return, and close with focus; no command, storage or network side effects',()=>{
 const {window,opener,dialog,effects}=buildHarness();
 opener.focus();opener.click();
 assert.equal(dialog.open,true);
 assert.equal(dialog.dataset.panel,'serving-discovery');
 assert.equal(dialog.querySelectorAll('[data-rel="serving-role"]').length,3);
 assert.match(dialog.textContent,/not current church openings/i);
 dialog.querySelector('[data-rel="serving-role"][data-id="kids"]').click();
 assert.equal(dialog.dataset.panel,'serving-role');
 assert.match(dialog.textContent,/screening and training/i);
 assert.match(dialog.textContent,/no one is contacted/i);
 dialog.querySelector('[data-rel="serving-discovery"]').click();
 assert.equal(dialog.dataset.panel,'serving-discovery');
 dialog.querySelector('[data-rel="close"]').click();
 assert.equal(dialog.open,false);
 assert.equal(window.document.activeElement,opener);
 assert.deepEqual(effects,[]);
});

test('an existing team member or read-only provider scenario cannot enter fictional serving exploration',()=>{
 for(const options of [{team:true},{local:false}]){
  const {opener,dialog,effects}=buildHarness(options);
  opener.click();
  assert.equal(dialog.open,false);
  assert.deepEqual(effects,[]);
 }
});

test('serving interests use existing guarded interest owner, preserve group choices, and reverse safely',()=>{
 const {opener,dialog,state,effects}=buildHarness({initialInterest:['1']});
 opener.click();
 dialog.querySelector('[data-rel="serving-role"][data-id="kids"]').click();
 const button=dialog.querySelector('[data-rel="serving-interest"][data-id="kids"]');
 assert.equal(button.getAttribute('aria-pressed'),'false');
 button.click();
 assert.deepEqual(state().interest,['1','serve:kids']);
 assert.equal(dialog.querySelector('[data-rel="serving-interest"]').getAttribute('aria-pressed'),'true');
 dialog.querySelector('[data-rel="serving-discovery"]').click();
 dialog.querySelector('[data-rel="serving-role"][data-id="kids"]').click();
 assert.equal(dialog.querySelector('[data-rel="serving-interest"]').getAttribute('aria-pressed'),'true');
 dialog.querySelector('[data-rel="serving-interest"]').click();
 assert.deepEqual(state().interest,['1']);
 assert.deepEqual(effects.map(x=>x.ok),[true,true]);
});

test('unknown role and team-member attempt cannot save serving interest',()=>{
 const {opener,dialog,effects,state}=buildHarness();
 opener.click();
 dialog.querySelector('[data-rel="serving-role"][data-id="kids"]').click();
 const unknown=Domain.change({state:state(),session:{snapshot:{context:{permissions:{team:false}}}},
  command:{type:'serving-interest',id:'untrusted'}});
 assert.equal(unknown.ok,false);
 const member=Domain.change({state:state(),session:{snapshot:{context:{permissions:{team:true}}}},
  command:{type:'serving-interest',id:'kids'}});
 assert.equal(member.ok,false);
 assert.deepEqual(state().interest,[]);
 assert.deepEqual(effects,[]);
});

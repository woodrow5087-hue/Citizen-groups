'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const Team=require('../foundation2/team.js');

function buildHarness({team=false,local=true}={}){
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
 const api={
  root,owner:()=> 'visitor',local:()=>local,blocked:()=>!local,
  session:()=>({snapshot:{context:{permissions:{team,group:false,groupLeader:false}}}}),
  state:()=>({interest:[]}),route:()=> 'team',
  perform:command=>{effects.push(command);return {ok:true};},
  navigate:(...args)=>effects.push(args)
 };
 window.FoundationRelational.create(api);
 return {window,root,opener,dialog:window.document.querySelector('dialog'),effects};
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
 assert.match(dialog.textContent,/Nothing is saved or sent/i);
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

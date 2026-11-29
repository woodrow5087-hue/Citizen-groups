/* Local-only member view. Never persist, cache or accept browser-supplied
 * identity. Server verification is authoritative; shape/freshness checks are
 * defensive presentation checks, not authorization. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const panel=$('member-details'),status=$('member-status'),group=$('member-group'),
 event=$('member-event'),time=$('member-time'),source=$('member-source');
 let generation=0,request=null,expiry=null,deadline=null;
 const now=()=>Date.now();
 const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=100&&!/[<>\x00-\x1f\x7f]/.test(v);
 const instant=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,19)===v.slice(0,19);
 function clear(message){
  generation++;request?.abort();request=null;clearTimeout(expiry);clearTimeout(deadline);
  panel.hidden=true;for(const el of [group,event,time,source])el.textContent='';
  status.textContent=message;
 }
 const unavailable='Group information unavailable. Refresh to try again.';
 const restricted='No authorized group information. Return to the fictional review to opt in.';
 function valid(v){
  if(!exact(v,['state','source','checkedAt','group','nextGathering'])||v.state!=='ready'||v.source!=='synthetic-verified-member'||!instant(v.checkedAt)||!exact(v.group,['name'])||!text(v.group.name))return false;
  const age=now()-Date.parse(v.checkedAt);
  return age>=0&&age<60000&&(v.nextGathering===null||(exact(v.nextGathering,['title','startsAt'])&&text(v.nextGathering.title)&&instant(v.nextGathering.startsAt)&&Date.parse(v.nextGathering.startsAt)>now()));
 }
 async function refresh(){
  clear('Checking your authorized group…');
  if(document.visibilityState==='hidden'){clear('Group details hidden.');return;}
  const mine=generation,controller=new AbortController();request=controller;
  deadline=setTimeout(()=>{if(mine===generation)clear(unavailable);},12000);
  try{
   const response=await fetch('/api/v1/member/group',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
   if(mine!==generation)return;
   if(response.status===403){clear(restricted);return;}
   if(response.status!==200||!response.headers.get('content-type')?.startsWith('application/json')){clear(unavailable);return;}
   const v=await response.json();
   if(mine!==generation||document.visibilityState==='hidden')return;
   if(!valid(v)){clear(unavailable);return;}
   clearTimeout(deadline);request=null;
   group.textContent=v.group.name;
   event.textContent=v.nextGathering?.title||'No upcoming gathering in this verified sample.';
   time.textContent=v.nextGathering?new Date(v.nextGathering.startsAt).toLocaleString('en-US',{timeZone:'UTC',dateStyle:'medium',timeStyle:'short'})+' UTC (fictional)':'';
   source.textContent='Synthetic source · Checked '+v.checkedAt;
   panel.hidden=false;status.textContent='Group information verified.';
   // Bounded display lifetime, no background polling or session keep-alive.
   const remaining=Math.min(30000,60000-(now()-Date.parse(v.checkedAt)),v.nextGathering?Date.parse(v.nextGathering.startsAt)-now():30000);
   expiry=setTimeout(()=>{if(mine===generation)clear('Verification window ended. Refresh to see current information.');},Math.max(0,remaining));
  }catch{if(mine===generation)clear(unavailable);}
 }
 $('member-refresh').addEventListener('click',refresh);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clear('Group details hidden.');else refresh();});
 window.addEventListener('pagehide',()=>clear('Group details hidden.'));
 window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
 refresh();
})();

'use strict';
// Opt-in public preflight only. No authenticated requests, no redirect
// following, no environment secrets and no response body logging.
const {DISCOVERY,checkDiscovery}=require('../pilot/e7c-provider-profile.cjs');
async function main(){
 const r=await fetch(DISCOVERY,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
 if(!r.ok||!r.headers.get('content-type')?.includes('json')||!r.body)throw Error('Discovery unavailable');
 const reader=r.body.getReader();let size=0;const parts=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();throw Error('Discovery too large');}parts.push(Buffer.from(value));}}
 finally{reader.releaseLock();}
 const issues=checkDiscovery(JSON.parse(Buffer.concat(parts).toString('utf8')));
 if(issues.length){for(const issue of issues)console.error(issue);process.exitCode=1;return;}
 console.log('Planning Center public discovery matches candidate contract. Member authorization and real token exchange remain unverified.');
}
if(require.main===module)main().catch(()=>{console.error('Planning Center public discovery check unavailable or invalid.');process.exitCode=1;});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {authorized,verify}=require('../scripts/demo-portrait-authorization.cjs');
test('only the six owner-authorized original portrait assets are admitted',()=>{
 assert.deepEqual(Object.keys(authorized).map(x=>x.split('/').pop()),['aiden.webp','dom.webp','dustin.webp','garrett.webp','mandy.webp','nick.webp']);
 for(const file of Object.keys(authorized)){const bytes=readFileSync(file);verify(file,bytes);const changed=Buffer.from(bytes);changed[0]^=1;assert.throws(()=>verify(file,changed),/bytes changed/);}
 assert.throws(()=>verify('assets/rally-one/demo-portraits/other.webp',Buffer.alloc(0)),/not explicitly authorized/);
 assert.throws(()=>verify('assets/rally-one/demo-portraits/sub/dustin.webp',Buffer.alloc(0)),/not explicitly authorized/);
});

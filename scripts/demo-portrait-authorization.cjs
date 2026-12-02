// Owner-authorized six original photograph crops from immutable commit 90f30b1.
// Exact paths and bytes only; no directory exclusion or reference transition.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const authorized=Object.freeze({
  "assets/rally-one/demo-portraits/aiden.webp": "23701c4e31766253e552db630c81bdb1db01a1de0029ba94646f411d8c392ce6",
  "assets/rally-one/demo-portraits/dom.webp": "6f40b88639329bdf649188cabfce910144514fedba27dc3fda155eede3a0b32a",
  "assets/rally-one/demo-portraits/dustin.webp": "c891e444fe634308bb4f924273287a2d9e01eec18973651e16b270c64dedb907",
  "assets/rally-one/demo-portraits/garrett.webp": "e57e69e46ea6224949b896367ef35bea4b4f68f0eafa4fd64061942b48444f12",
  "assets/rally-one/demo-portraits/mandy.webp": "90e49e805c8c372e1299413c03e89dfaf130f141a91a19f0fff94b5e435a4e25",
  "assets/rally-one/demo-portraits/nick.webp": "3278f4a0baee76cc0a26ede0e0dcb458a5c28de33c11779be6568bd65038814a"
});
function verify(file,bytes){assert.ok(Object.hasOwn(authorized,file),'Portrait asset is not explicitly authorized: '+file);assert.equal(createHash('sha256').update(bytes).digest('hex'),authorized[file],'Authorized portrait bytes changed: '+file);}
module.exports=Object.freeze({authorized,verify});

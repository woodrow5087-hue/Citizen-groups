'use strict';
// Authorized, reversible seven-icon source transition. The original immutable
// reference and its manifest remain authoritative for every historical byte.
// The derived reference is computed from the ORIGINAL, never the candidate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const visual=require('./ux03-visual.cjs');
const file='connect-design-lab.html';
const changes=Object.freeze([
  [
    "<svg class=\"icon\"><use href=\"#i-search\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><circle cx=\"10.8\" cy=\"10.8\" r=\"6.8\"/><path d=\"m16 16 5 5\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-edit\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><path d=\"M12 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7\"/><path d=\"m15 5 4-4 4 4-11 11-5 1 1-5z\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-house\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><path d=\"m3 11 9-8 9 8v10h-7v-7h-4v7H3z\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-people\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 21v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 5a5 5 0 0 1 3 5\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-bubble\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><path d=\"M20 11.5a8 8 0 0 1-8.5 8 9 9 0 0 1-4-.9L3 20l1.4-4.5A8.4 8.4 0 0 1 3 11.5a8.5 8.5 0 0 1 17 0z\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-team\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"7\" r=\"3\"/><path d=\"M5 21v-2a7 7 0 0 1 14 0v2M5 9a3 3 0 0 0 0 6M19 9a3 3 0 0 1 0 6\"/></svg>"
  ],
  [
    "<svg class=\"icon\"><use href=\"#i-book\"/></svg>",
    "<svg class=\"icon\" viewBox=\"0 0 24 24\"><path d=\"M12 5C9 3 6 3 2 4v16c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1zm0 0v16\"/></svg>"
  ]
].map(x=>Object.freeze(x)));
function substitute(source,pairs){
 let s=source.toString('utf8');
 for(const [from,to] of pairs){
  assert.equal(s.split(from).length,2,'Expected exactly one authorized icon fragment');
  s=s.replace(from,to);
 }
 return Buffer.from(s);
}
function derive(original){
 visual.protectSource(file,original,original);
 return substitute(original,changes);
}
function restore(corrected){
 const original=substitute(corrected,changes.map(([a,b])=>[b,a]));
 visual.protectSource(file,original,original);
 assert.ok(derive(original).equals(corrected),'Correction differs from exact authorized transformation');
 return original;
}
function protectCorrected(fileName,approved,candidate){
 if(fileName===file){
  restore(approved);
  assert.ok(approved.equals(candidate),'Protected corrected Connect HTML changed');
 }else visual.protectSource(fileName,approved,candidate);
}
function prepareReference(originalDir,candidateDir,destination){
 const manifest=[];
 for(const name of Object.keys(visual.reference.files)){
  const original=fs.readFileSync(path.resolve(originalDir,name)),candidate=fs.readFileSync(path.resolve(candidateDir,name));
  visual.protectSource(name,original,original);
  const expected=name===file?derive(original):original;
  protectCorrected(name,expected,candidate);
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  manifest.push({file:name,originalSHA256:hash(original),correctedSHA256:hash(expected)});
 }
 // The original build remains untouched. Never overwrite an existing dir.
 assert.ok(!fs.existsSync(destination),'Derived reference directory must not exist');
 fs.cpSync(originalDir,destination,{recursive:true,errorOnExist:true,force:false});
 fs.writeFileSync(path.resolve(destination,file),derive(fs.readFileSync(path.resolve(originalDir,file))));
 return {source:visual.reference.source,transition:'owner-authorized-seven-inline-svg-icons',files:manifest};
}
module.exports={changes,derive,restore,protectCorrected,prepareReference};

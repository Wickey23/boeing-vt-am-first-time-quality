import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {referenceInventory,captureReference,resolveReference} from "../lib/cad-persistent-reference";
const base:CadPart={...DEFAULT_CAD_PART,holes:[{id:"h1",xMm:5,yMm:0,diameterMm:3}]};
const entry=(part:CadPart,kind:string)=>referenceInventory(part).find(e=>e.kind===kind)!;
test("semantic hole and datum IDs survive parameter changes",()=>{
 const revised={...base,widthMm:55,holes:[{...base.holes![0],diameterMm:4}]};
 for(const kind of ["hole","datum"]){
  const ref=captureReference("doc",[base],0,entry(base,kind).key);
  assert.equal(resolveReference(ref,"doc",[base,revised],1).status,"resolved");
  assert.equal(resolveReference(ref,"other",[base,revised],1).status,"wrong-document");
 }
});
test("suppression resolves again after restoration; deletion breaks continuity",()=>{
 const ref=captureReference("doc",[base],0,entry(base,"hole").key);
 const suppressed={...base,suppressedIds:["h1"]};
 assert.equal(resolveReference(ref,"doc",[base,suppressed],1).status,"suppressed");
 assert.equal(resolveReference(ref,"doc",[base,suppressed,base],2).status,"resolved");
 const deleted={...base,holes:[]};
 const result=resolveReference(ref,"doc",[base,deleted,base],2);
 assert.equal(result.status,"deleted");assert.equal(result.atRevision,2);
 assert.equal(resolveReference(ref,"doc",[base],0,deleted).status,"deleted");
});
test("base definition changes and unavailable source snapshots fail closed",()=>{
 const ref=captureReference("doc",[base],0,entry(base,"base").key);
 assert.equal(resolveReference(ref,"doc",[base,{...base,profile:"circle"}],1).status,"changed-kind");
 assert.equal(resolveReference(ref,"doc",[{...base,widthMm:44}],0).status,"history-unavailable");
 const later=captureReference("doc",[base,{...base,widthMm:50}],1,entry(base,"base").key);
 assert.equal(resolveReference(later,"doc",[base,{...base,widthMm:50}],0).status,"history-unavailable");
});
test("pattern identity includes its seed and method",()=>{
 const p:CadPart={...base,patterns:[{id:"p1",sourceId:"h1",kind:"linear",count:2,dxMm:6,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:0}]};
 const ref=captureReference("doc",[p],0,entry(p,"pattern").key);
 const changed:CadPart={...p,patterns:[{...p.patterns![0],kind:"mirror"}]};
 assert.equal(resolveReference(ref,"doc",[p,changed],1).status,"changed-kind");
});

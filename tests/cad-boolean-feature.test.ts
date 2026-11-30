import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,saveBooleanFeature,removeBooleanFeature,removeStudioItem,readMultiStudio} from "../lib/cad-multi-studio";
import {booleanPlan} from "../lib/cad-precision-boolean";
import {validateBooleanPreview} from "../lib/cad-boolean-preview";
test("Boolean definitions persist and protect dependencies without altering source bodies",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","A",8);d=addStudioBody(d,"b","B",8);
 const f={id:"f",name:"Join",kind:"union" as const,target:"a",tool:"b"};
 const next=saveBooleanFeature(d,f);assert.deepEqual(next.bodies,d.bodies);assert.deepEqual(readMultiStudio(JSON.parse(JSON.stringify(next))).booleans,[f]);
 assert.throws(()=>removeStudioItem(next,"a"),/dependent Boolean/);
 assert.throws(()=>saveBooleanFeature(next,{...f,tool:"missing"}),/operands/);
 assert.throws(()=>saveBooleanFeature(next,{...f,id:"a"}),/Duplicate/);
 assert.equal(removeStudioItem(removeBooleanFeature(next,"f"),"a").bodies.length,1);
});
test("Boolean preview checks actual triangle mesh and rejects invalid indices",()=>{
 const p=booleanPlan("intersect",{kind:"box",min:[0,0,0],max:[2,2,2]},{kind:"box",min:[1,1,1],max:[3,3,3]});
 const vertices=[1,1,1,2,1,1,2,2,1,1,2,1,1,1,2,2,1,2,2,2,2,1,2,2];
 const triangles=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
 assert.equal(validateBooleanPreview(p,vertices,triangles).triangles,12);
 assert.throws(()=>validateBooleanPreview(p,vertices,[...triangles.slice(0,-1),99]),/index/);
 assert.throws(()=>validateBooleanPreview(p,vertices,triangles.slice(0,-3)),/mesh rejected/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain,planStudioChain} from "../lib/cad-boolean-chain";
import {EMPTY_MULTI,addStudioBody,setIndependentBodyReference,saveBooleanFeature,removeBooleanFeature,readMultiStudio} from "../lib/cad-multi-studio";
import {principalReference} from "../lib/cad-reference-plane";
const box=(id:string,min:number[],max:number[])=>({id,kind:"box",box:{kind:"box",min,max}});
test("chain uses actual occupied cells, not intermediate bounding box",()=>{
 const nodes=[box("a",[0,0,0],[2,2,2]),box("b",[1,1,1],[3,3,3]),{id:"u",kind:"union",target:"a",tool:"b"},box("c",[1,0,0],[2,3,3]),{id:"r",kind:"intersect",target:"u",tool:"c"}];
 const p=analyzeBooleanChain(nodes,"r");assert.equal(p.operationCount,2);assert.equal(p.stages.u.expectedVolumeMm3,15);assert.equal(p.expectedVolumeMm3,7);assert.deepEqual(p.expectedBounds,[[1,0,0],[2,3,3]]);
 assert.throws(()=>analyzeBooleanChain([...nodes.slice(0,-1),{id:"r",kind:"union",target:"missing",tool:"c"}],"r"),/precede/);
});
test("persistent Boolean DAG protects downstream features and rejects cycles",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","A",8);d=addStudioBody(d,"b","B",8);d=setIndependentBodyReference(d,"b",principalReference("XY",[20,0,0]));d=addStudioBody(d,"c","C",8);
 d=saveBooleanFeature(d,{id:"u",name:"Union",kind:"union",target:"a",tool:"b"});
 d=saveBooleanFeature(d,{id:"v",name:"Intersect",kind:"intersect",target:"u",tool:"c"});
 assert.equal(planStudioChain(d,"intersect","u","c","v").expectedVolumeMm3,9600);
 assert.throws(()=>saveBooleanFeature(d,{id:"u",name:"Union",kind:"union",target:"v",tool:"b"}),/cycle/);
 assert.throws(()=>removeBooleanFeature(d,"u"),/dependent/);
 assert.deepEqual(readMultiStudio(JSON.parse(JSON.stringify(d))).booleans,d.booleans);
 const moved=setIndependentBodyReference(d,"b",principalReference("XY",[10,0,0]));assert.notDeepEqual(planStudioChain(d,"intersect","u","c","v").nodes,planStudioChain(moved,"intersect","u","c","v").nodes);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain,planStudioChain} from "../lib/cad-boolean-chain";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
import {EMPTY_MULTI,addStudioBody,setIndependentBodyReference} from "../lib/cad-multi-studio";
import {principalReference} from "../lib/cad-reference-plane";
const cylinder=(id:string,radiusMm:number,heightMm:number,origin:number[],direction=[0,0,1])=>({id,kind:"cylinder",cylinder:{kind:"cylinder",radiusMm,heightMm,origin,direction}});
test("coaxial annular cut and downstream intersection have analytical volume",()=>{
 const a=cylinder("a",2,4,[0,0,0]),b=cylinder("b",1,6,[0,0,-1]),c=cylinder("c",3,2,[0,0,1]);
 const p=analyzeBooleanChain([a,b,{id:"ring",kind:"subtract",target:"a",tool:"b"},c,{id:"r",kind:"intersect",target:"ring",tool:"c"}],"r");
 assert.ok(p.curved);assert.ok(Math.abs(p.stages.ring.expectedVolumeMm3-12*Math.PI)<1e-9);
 assert.ok(Math.abs(p.expectedVolumeMm3-6*Math.PI)<1e-9);assert.deepEqual(p.expectedBounds,[[-2,-2,1],[2,2,3]]);
 assert.throws(()=>analyzeBooleanChain([a,cylinder("b",1,4,[1,0,0],[1,0,0]),{id:"r",kind:"union",target:"a",tool:"b"}],"r"),/parallel/);
});
test("principal rotated rectangular geometry remains exact, not a rotated AABB approximation",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","A",8);d=addStudioBody(d,"b","B",8);
 d=setIndependentBodyReference(d,"b",principalReference("XZ",[0,0,4]));
 const b=primitiveForBody(d,d.bodies[1]);assert.equal(b.kind,"box");
 if(b.kind==="box"){assert.deepEqual(b.min,[-20,-8,-11]);assert.deepEqual(b.max,[20,0,19]);}
 assert.ok(planStudioChain(d,"intersect","a","b").expectedVolumeMm3>0);
});

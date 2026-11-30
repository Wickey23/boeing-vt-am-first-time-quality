import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
import {readAxialCylinder,primitiveForBody} from "../lib/cad-boolean-primitives";
import {EMPTY_MULTI,addNamedSketch,updateNamedSketch,addStudioBody} from "../lib/cad-multi-studio";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
const cyl=(id:string,origin:number[],radiusMm:number,heightMm:number,direction=[.6,0,.8])=>({id,kind:"cylinder",cylinder:{kind:"cylinder",origin,radiusMm,heightMm,direction}});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test("oblique stepped cylinders retain true occupied-cell world bounds",()=>{
 const a=cyl("a",[0,0,0],2,3),b=cyl("b",[1.2,0,1.6],1,3),p=analyzeBooleanChain([a,b,{id:"r",kind:"union",target:"a",tool:"b"}],"r");
 close(p.expectedVolumeMm3,14*Math.PI);
 for(const [i,q] of [[-1.6,-2,-1.2],[3.8,2,4.6]].entries())q.forEach((v,j)=>close(p.expectedBounds[i][j],v));
});
test("reversed coaxial direction canonicalizes, nonparallel and non-unit inputs rejected",()=>{
 const a=cyl("a",[0,0,0],2,4),b=cyl("b",[3,0,4],1,6,[-.6,0,-.8]);
 const p=analyzeBooleanChain([a,b,{id:"r",kind:"subtract",target:"a",tool:"b"}],"r");close(p.expectedVolumeMm3,12*Math.PI);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[0,1,0],1,4,[0,0,1]),{id:"r",kind:"union",target:"a",tool:"b"}],"r"),/parallel/);
 assert.throws(()=>readAxialCylinder(cyl("b",[0,0,0],1,4,[1,1,0]).cylinder),/unit vector/);
 assert.throws(()=>analyzeBooleanChain([{id:"a",kind:"box",box:{kind:"box",min:[-5,-5,-5],max:[5,5,5]}},b,{id:"r",kind:"union",target:"a",tool:"b"}],"r"),/principal-axis/);
});

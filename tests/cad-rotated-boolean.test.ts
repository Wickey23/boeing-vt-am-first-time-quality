import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain,planStudioChain} from "../lib/cad-boolean-chain";
import {EMPTY_MULTI,addStudioBody,setIndependentBodyReference} from "../lib/cad-multi-studio";
const a={id:"a",kind:"box",box:{kind:"box",min:[-1,-1,0],max:[1,1,2]}};
const b={id:"b",kind:"rotated-box",box:{kind:"rotated-box",min:[-1,-1,0],max:[1,1,2],angleDeg:45}};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8);
test("45 degree intersection uses true octagonal footprint not AABB",()=>{
 const p=analyzeBooleanChain([a,b,{id:"r",kind:"intersect",target:"a",tool:"b"}],"r");
 close(p.expectedVolumeMm3,16*(Math.SQRT2-1));close(p.stages.a.expectedVolumeMm3,8);close(p.stages.b.expectedVolumeMm3,8);
 for(const [i,q] of p.expectedBounds.entries())for(let j=0;j<3;j++)close(q[j],[[-1,-1,0],[1,1,2]][i][j]);
 const union=analyzeBooleanChain([a,b,{id:"r",kind:"union",target:"a",tool:"b"}],"r");close(union.expectedVolumeMm3,16-p.expectedVolumeMm3);
 const cut=analyzeBooleanChain([a,b,{id:"r",kind:"subtract",target:"a",tool:"b"}],"r");close(cut.expectedVolumeMm3,8-p.expectedVolumeMm3);
});
test("rotated document bodies retain explicit orientation in chain plans",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","A",8);d=addStudioBody(d,"b","B",8);
 d=setIndependentBodyReference(d,"b",{kind:"custom",originMm:[0,0,0],rotationDeg:[0,0,30]});
 const p=planStudioChain(d,"intersect","a","b");assert.equal(p.nodes[1].kind,"rotated-box");assert.ok(p.expectedVolumeMm3>0&&p.expectedVolumeMm3<9600);
 const tilted=setIndependentBodyReference(d,"b",{kind:"custom",originMm:[0,0,0],rotationDeg:[30,0,0]});
 assert.equal(planStudioChain(tilted,"intersect","a","b").nodes[1].kind,"oriented-box");
});

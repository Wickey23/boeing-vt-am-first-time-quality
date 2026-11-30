import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
const a={id:"a",kind:"box",box:{kind:"box",min:[-1,-1,-1],max:[1,1,1]}};
const b={id:"b",kind:"oriented-box",box:{kind:"oriented-box",min:[-1,-1,-1],max:[1,1,1],origin:[0,0,0],rotationDeg:[45,0,0]}};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test("3D rotated cube intersection and union use actual polyhedral volumes",()=>{
 const p=analyzeBooleanChain([a,b,{id:"r",kind:"intersect",target:"a",tool:"b"}],"r");
 close(p.expectedVolumeMm3,16*(Math.SQRT2-1));close(p.stages.a.expectedVolumeMm3,8);close(p.stages.b.expectedVolumeMm3,8);
 const u=analyzeBooleanChain([a,b,{id:"r",kind:"union",target:"a",tool:"b"}],"r");close(u.expectedVolumeMm3,16-p.expectedVolumeMm3);
});
test("compound Euler rotation contained within a box preserves source volume",()=>{
 const outer={...a,box:{...a.box,min:[-5,-5,-5],max:[5,5,5]}};
 const inner={...b,box:{...b.box,origin:[1,0,0],rotationDeg:[25,35,15]}};
 const p=analyzeBooleanChain([outer,inner,{id:"r",kind:"subtract",target:"a",tool:"b"}],"r");
 close(p.expectedVolumeMm3,992);close(p.stages.b.expectedVolumeMm3,8);
 assert.throws(()=>analyzeBooleanChain([outer,{...inner,box:{...inner.box,origin:[50,0,0]}},{id:"r",kind:"intersect",target:"a",tool:"b"}],"r"),/overlap/);
});

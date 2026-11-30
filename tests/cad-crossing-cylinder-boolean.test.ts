import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
const cyl=(id:string,origin:number[],direction:number[],radiusMm=1,heightMm=6)=>({id,kind:"cylinder",cylinder:{kind:"cylinder",origin,direction,radiusMm,heightMm}});
const a=cyl("a",[0,0,-3],[0,0,1]),b=cyl("b",[-3,0,0],[1,0,0]);
const op=(kind:string)=>({id:"r",kind,target:"a",tool:"b"});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test("perpendicular equal-radius cylinder intersection has exact Steinmetz volume",()=>{
 const p=analyzeBooleanChain([a,b,op("intersect")],"r");close(p.expectedVolumeMm3,16/3);assert.deepEqual(p.expectedBounds,[[-1,-1,-1],[1,1,1]]);
 const u=analyzeBooleanChain([a,b,op("union")],"r");close(u.expectedVolumeMm3,12*Math.PI-16/3);assert.deepEqual(u.expectedBounds,[[-3,-1,-3],[3,1,3]]);
});
test("60-degree crossing cylinders use true oblique intersection bounds and volume",()=>{
 const d=[Math.sqrt(3)/2,0,.5],b=cyl("b",d.map(x=>-4*x),d,1,8);
 const p=analyzeBooleanChain([a,b,op("intersect")],"r");
 close(p.expectedVolumeMm3,16/(3*d[0]));close(p.expectedBounds[1][0],1);close(p.expectedBounds[1][1],1);close(p.expectedBounds[1][2],Math.sqrt(3));
});
test("reject clipped, skew, unequal radius, and splitting crossing-cylinder subtraction",()=>{
 assert.throws(()=>analyzeBooleanChain([a,b,op("subtract")],"r"),/splits/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[-.5,0,0],[1,0,0],1,1),op("intersect")],"r"),/end cap/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[-3,.2,0],[1,0,0]),op("intersect")],"r"),/skew/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[-3,0,0],[1,0,0],.8),op("intersect")],"r"),/equal cylinder radii/);
});

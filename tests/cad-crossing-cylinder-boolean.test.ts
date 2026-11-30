import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
const cyl=(id:string,origin:number[],direction:number[],radiusMm=1,heightMm=6)=>({id,kind:"cylinder",cylinder:{kind:"cylinder",origin,direction,radiusMm,heightMm}});
const a=cyl("a",[0,0,-3],[0,0,1]),b=cyl("b",[-3,0,0],[1,0,0]);
const op=(kind:string)=>({id:"r",kind,target:"a",tool:"b"});
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test("perpendicular equal-radius cylinder intersection has exact Steinmetz volume",()=>{
 const p=analyzeBooleanChain([a,b,op("intersect")],"r");close(p.expectedVolumeMm3,16/3);for(const [i,q] of [[-1,-1,-1],[1,1,1]].entries())q.forEach((v,j)=>close(p.expectedBounds[i][j],v));
 const u=analyzeBooleanChain([a,b,op("union")],"r");close(u.expectedVolumeMm3,12*Math.PI-16/3);assert.deepEqual(u.expectedBounds,[[-3,-1,-3],[3,1,3]]);
});
test("60-degree crossing cylinders use true oblique intersection bounds and volume",()=>{
 const d=[Math.sqrt(3)/2,0,.5],b=cyl("b",d.map(x=>-4*x),d,1,8);
 const p=analyzeBooleanChain([a,b,op("intersect")],"r");
 close(p.expectedVolumeMm3,16/(3*d[0]));close(p.expectedBounds[1][0],1);close(p.expectedBounds[1][1],1);close(p.expectedBounds[1][2],Math.sqrt(3));
});
test("reject clipped, skew, and splitting crossing-cylinder subtraction",()=>{
 assert.throws(()=>analyzeBooleanChain([a,b,op("subtract")],"r"),/splits/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[-.5,0,0],[1,0,0],1,1),op("intersect")],"r"),/end cap/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[-3,.2,0],[1,0,0]),op("intersect")],"r"),/skew/);

});

test("unequal radius intersection, union and cross-hole use independent reference volume",()=>{
 const large=cyl("a",[0,0,-4],[0,0,1],2,8),small=cyl("b",[-4,0,0],[1,0,0],1,8);
 // High precision reference from independent integration of 8*cos(t)^2*sqrt(4-sin(t)^2).
 const overlap=12.160319905383187;
 const p=analyzeBooleanChain([large,small,op("intersect")],"r");close(p.expectedVolumeMm3,overlap);
 for(const [i,q] of [[-2,-1,-1],[2,1,1]].entries())q.forEach((v,j)=>close(p.expectedBounds[i][j],v));
 const cut=analyzeBooleanChain([large,small,op("subtract")],"r");close(cut.expectedVolumeMm3,32*Math.PI-overlap);assert.deepEqual(cut.expectedBounds,[[-2,-2,-4],[2,2,4]]);
 const union=analyzeBooleanChain([large,small,op("union")],"r");close(union.expectedVolumeMm3,40*Math.PI-overlap);
 assert.throws(()=>analyzeBooleanChain([large,small,{...op("subtract"),target:"b",tool:"a"}],"r"),/splits/);
});
test("unequal radii at oblique angle integrate volume and maintain finite bounds",()=>{
 const d=[Math.sqrt(3)/2,0,.5],large=cyl("a",[0,0,-6],[0,0,1],2,12),small=cyl("b",d.map(v=>-6*v),d,1,12);
 const p=analyzeBooleanChain([large,small,op("intersect")],"r");close(p.expectedVolumeMm3,12.160319905383187/d[0]);
 assert.ok(p.expectedBounds[1].every(Number.isFinite));
});

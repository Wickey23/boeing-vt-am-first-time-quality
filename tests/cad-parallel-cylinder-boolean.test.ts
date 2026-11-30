import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
const cyl=(id:string,origin:number[],radiusMm=2,heightMm=4,direction=[0,0,1])=>({id,kind:"cylinder",cylinder:{kind:"cylinder",origin,radiusMm,heightMm,direction}});
const op=(id:string,kind:string,target:string,tool:string)=>({id,kind,target,tool});
const a=cyl("a",[0,0,0]),b=cyl("b",[2,0,0]),lens=8*Math.PI/3-2*Math.sqrt(3);
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,JSON.stringify({a,b}));
test("parallel offset circular arcs produce true lens, union and crescent volumes",()=>{
 for(const [kind,expected] of [["intersect",4*lens],["union",32*Math.PI-4*lens],["subtract",16*Math.PI-4*lens]] as const){
  const p=analyzeBooleanChain([a,b,op("r",kind,"a","b")],"r");close(p.expectedVolumeMm3,expected);
  if(kind==="intersect")for(const [i,q] of [[0,-Math.sqrt(3),0],[2,Math.sqrt(3),4]].entries())q.forEach((v,j)=>close(p.expectedBounds[i][j],v));
 }
});
test("axial slabs and downstream intersection preserve actual circular boundary area",()=>{
 const p=analyzeBooleanChain([a,cyl("b",[2,0,2]),op("u","union","a","b"),cyl("c",[0,0,1],2,2),op("r","intersect","u","c")],"r");
 close(p.expectedVolumeMm3,8*Math.PI);
 close(p.stages.u.expectedVolumeMm3,32*Math.PI-2*lens);
});
test("oblique parallel offset intersection retains volume independent of axis orientation",()=>{
 const p=analyzeBooleanChain([cyl("a",[0,0,0],2,4,[.6,0,.8]),cyl("b",[0,2,0],2,4,[.6,0,.8]),op("r","intersect","a","b")],"r");close(p.expectedVolumeMm3,4*lens);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[4,0,0]),op("r","union","a","b")],"r"),/Tangent/);
 assert.throws(()=>analyzeBooleanChain([a,cyl("b",[5,0,0]),op("r","union","a","b")],"r"),/overlap/);
});

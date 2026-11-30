import {test} from "node:test";
import assert from "node:assert/strict";
import {trianglesIntersect,screenTriangleIntersections,type Point3,type AuditTriangle} from "../lib/stl-intersection-screen";
const a:Point3[]=[[0,0,0],[4,0,0],[0,4,0]];
const t=(points:Point3[],ids:number[]):AuditTriangle=>({points,ids});
test("noncoplanar crossing",()=>assert.equal(trianglesIntersect(a,[[1,1,-1],[1,1,1],[2,1,0]]),true));
test("coplanar overlap and separation",()=>{
 assert.equal(trianglesIntersect(a,[[1,1,0],[2,1,0],[1,2,0]]),true);
 assert.equal(trianglesIntersect(a,[[3,3,0],[4,3,0],[3,4,0]]),false);
});
test("parallel separated planes",()=>assert.equal(trianglesIntersect(a,a.map(([x,y,z])=>[x,y,z+1])),false));
test("screen records an intersection pair but excludes shared vertex pairs",()=>{
 const b:Point3[]=[[1,1,-1],[1,1,1],[2,1,0]];
 assert.equal(screenTriangleIntersections([t(a,[0,1,2]),t(b,[3,4,5])]).status,"intersection");
 assert.equal(screenTriangleIntersections([t(a,[0,1,2]),t(b,[0,4,5])]).status,"clear-screen");
});
test("bounded sweep reports incomplete rather than clear",()=>{
 const triangles=[t(a,[0,1,2]),t(a,[0,1,2]),t(a,[0,1,2])];
 assert.equal(screenTriangleIntersections(triangles,1).status,"budget-exceeded");
 assert.equal(screenTriangleIntersections(triangles,3).status,"clear-screen");
});

test("hierarchy finds an intersection across separate spatial branches",()=>{
 const separated=Array.from({length:80},(_,i)=>t([[i*10,0,0],[i*10+2,0,0],[i*10,2,0]],[i*3,i*3+1,i*3+2]));
 const intersecting=t([[401,.2,-1],[401,.2,1],[401,1,0]],[1000,1001,1002]);
 const result=screenTriangleIntersections([...separated,intersecting]);
 assert.equal(result.status,"intersection");
 assert.deepEqual(result.pair,[40,80]);
});
test("hierarchy matches exhaustive SAT for deterministic separated and intersecting sets",()=>{
 let seed=1234;const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 for(let run=0;run<20;run++){
  const triangles=Array.from({length:32},(_,i)=>{
   const x=random()*20,y=random()*20,z=random()*20;
   const s=run%2===0?.1:4;
   return t([[x,y,z],[x+s,y,z+s],[x,y+s,z-s]],[i*3,i*3+1,i*3+2]);
  });
  const expected=triangles.some((a,i)=>triangles.slice(i+1).some(b=>trianglesIntersect(a.points,b.points)));
  assert.equal(screenTriangleIntersections(triangles).status,expected?"intersection":"clear-screen");
 }
});
test("spatial hierarchy avoids quadratic candidate work on disjoint triangles",()=>{
 const triangles=Array.from({length:1000},(_,i)=>t([[i*10,0,0],[i*10+1,0,0],[i*10,1,0]],[i*3,i*3+1,i*3+2]));
 const result=screenTriangleIntersections(triangles,20000);
 assert.equal(result.status,"clear-screen");
 assert.ok(result.sweepPairs<20000);
});

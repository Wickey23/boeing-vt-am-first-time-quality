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

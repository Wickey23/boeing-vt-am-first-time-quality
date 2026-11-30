import {test} from "node:test";
import assert from "node:assert/strict";
import {depthHandle,draggedDepth,rayAxisParameter} from "../lib/cad-depth-handle";
import {principalReference} from "../lib/cad-reference-plane";
const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-8);
test("depth handles respect forward, reverse, symmetric and two-sided local geometry",()=>{
 const f=depthHandle(undefined,8,{kind:"forward"},2);assert.deepEqual(f.origin,[0,0,10]);assert.deepEqual(f.direction,[0,0,1]);assert.equal(draggedDepth(f,3),11);
 const r=depthHandle(undefined,8,{kind:"reverse"},2);assert.deepEqual(r.origin,[0,0,-6]);assert.deepEqual(r.direction,[0,0,-1]);assert.equal(draggedDepth(r,2),10);
 const s=depthHandle(undefined,8,{kind:"symmetric"},2);assert.deepEqual(s.origin,[0,0,6]);assert.equal(draggedDepth(s,2),12);
 const t=depthHandle(undefined,8,{kind:"two-sided",negativeMm:3},0);assert.deepEqual(t.origin,[0,0,5]);near(draggedDepth(t,-100),3.05);
 const rotated=depthHandle(principalReference("XZ",[1,2,3]),8,{kind:"forward"},0);near(rotated.origin[0],1);near(rotated.origin[1],-6);near(rotated.origin[2],3);near(rotated.direction[1],-1);
});
test("camera-ray projection recovers axial displacement and refuses near-parallel views",()=>{
 near(rayAxisParameter([0,0,0],[0,0,1],[10,0,4],[-1,0,0])!,4);
 near(rayAxisParameter([0,0,0],[0,0,1],[10,0,0],[-Math.SQRT1_2,0,Math.SQRT1_2])!,10);
 assert.equal(rayAxisParameter([0,0,0],[0,0,1],[1,0,0],[0,0,1]),null);
 const h=depthHandle(undefined,8,{kind:"forward"},0);assert.equal(draggedDepth(h,-20),.1);assert.equal(draggedDepth(h,10000),2000);
});

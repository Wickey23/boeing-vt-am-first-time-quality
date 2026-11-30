import {test} from "node:test";
import assert from "node:assert/strict";
import {analyzeBooleanChain} from "../lib/cad-boolean-chain";
const box=(id:string,min:number[],max:number[])=>({id,kind:"box",box:{kind:"box",min,max}});
const cylinder=(id:string,origin:number[],radiusMm:number,heightMm:number,direction=[0,0,1])=>({id,kind:"cylinder",cylinder:{kind:"cylinder",origin,radiusMm,heightMm,direction}});
const op=(id:string,kind:string,target:string,tool:string)=>({id,kind,target,tool});
const plate=box("a",[-5,-5,0],[5,5,4]);
test("two disjoint through holes integrate exact circular volume through a feature chain",()=>{
 const p=analyzeBooleanChain([plate,cylinder("b",[-2,0,-1],1,6),op("h","subtract","a","b"),cylinder("c",[2,0,-1],1,6),op("r","subtract","h","c")],"r");
 assert.equal(p.operationCount,2);assert.ok(p.curved);assert.ok(Math.abs(p.expectedVolumeMm3-(400-8*Math.PI))<1e-9);assert.deepEqual(p.expectedBounds,[[-5,-5,0],[5,5,4]]);
});
test("concentric annular stages mixed with plate preserve exact bounds and volumes",()=>{
 const p=analyzeBooleanChain([plate,cylinder("b",[0,0,3],2,3),op("boss","union","a","b"),cylinder("c",[0,0,-1],1,8),op("r","subtract","boss","c")],"r");
 assert.ok(Math.abs(p.expectedVolumeMm3-(400+2*Math.PI))<1e-9);assert.deepEqual(p.expectedBounds,[[-5,-5,0],[5,5,6]]);
});
test("principal X axis mixed intersection is evaluated in the correct frame",()=>{
 const p=analyzeBooleanChain([box("a",[0,-5,-5],[4,5,5]),cylinder("b",[2,1,0],2,4,[1,0,0]),op("r","intersect","a","b")],"r");
 assert.ok(Math.abs(p.expectedVolumeMm3-8*Math.PI)<1e-9);assert.deepEqual(p.expectedBounds,[[2,-1,-2],[4,3,2]]);
});
test("mixed planning rejects partial footprint, nonparallel axes, overlapping nonconcentric disks and empty result",()=>{
 assert.throws(()=>analyzeBooleanChain([plate,cylinder("b",[4,0,0],2,4),op("r","subtract","a","b")],"r"),/partition cell/);
 assert.throws(()=>analyzeBooleanChain([plate,cylinder("b",[0,0,-1],2,6),op("h","subtract","a","b"),cylinder("c",[1,0,0],2,4),op("r","subtract","h","c")],"r"),/disjoint/);
 assert.throws(()=>analyzeBooleanChain([plate,cylinder("b",[0,0,-1],2,6),op("h","subtract","a","b"),cylinder("c",[0,0,0],2,4,[1,0,0]),op("r","union","h","c")],"r"),/parallel/);
 assert.throws(()=>analyzeBooleanChain([plate,cylinder("b",[0,0,0],1,4),op("r","subtract","b","a")],"r"),/empty/);
});

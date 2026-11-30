import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,addSketchEntities,type SketchEntity} from "../lib/cad-sketch-entities";
import {pickSketchDragTarget,sketchDragPreview} from "../lib/cad-sketch-drag";
const line=(id:string,x:number,y:number,X:number,Y:number):SketchEntity=>({id,kind:"line",construction:false,a:{x,y},b:{x:X,y:Y}});
test("drag endpoint preserves shared adjacent endpoints, snap and source",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,[line("a",0,0,10,0),line("b",10,0,10,10)]);
 const target=pickSketchDragTarget(s,{x:10,y:0},.2,"a");assert.deepEqual(target,{id:"a",kind:"b"});
 const n=sketchDragPreview(s,target!,{x:2.2,y:3.1},1,[]);
 assert.deepEqual(n.entities,[line("a",0,0,12,3),line("b",12,3,10,10)]);
 assert.deepEqual(s.entities,[line("a",0,0,10,0),line("b",10,0,10,10)]);
});
test("translation can preserve a horizontal constraint; incompatible endpoint edits fail closed",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,[line("a",0,0,10,0)]);
 const c=[{id:"h",kind:"horizontal" as const,line:"a"}];
 assert.deepEqual(sketchDragPreview(s,{id:"a",kind:"entity"},{x:2,y:3},1,c).entities,[line("a",2,3,12,3)]);
 assert.throws(()=>sketchDragPreview(s,{id:"a",kind:"b"},{x:0,y:2},1,c),/constraints/);
 assert.throws(()=>sketchDragPreview(s,{id:"a",kind:"b"},{x:-10,y:0},1,[]),/endpoints/);
});
test("circle radius and center handles are distinct and validated",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]);
 assert.deepEqual(pickSketchDragTarget(s,{x:0,y:0},.2,"c"),{id:"c",kind:"center"});
 assert.deepEqual(pickSketchDragTarget(s,{x:5,y:0},.2,"c"),{id:"c",kind:"radius"});
 const q=sketchDragPreview(s,{id:"c",kind:"radius"},{x:3,y:0},1,[]).entities[0];assert.ok(q.kind==="circle");assert.equal(q.radius,8);
 assert.throws(()=>sketchDragPreview(s,{id:"c",kind:"radius"},{x:-5,y:0},1,[]),/radius/);
});

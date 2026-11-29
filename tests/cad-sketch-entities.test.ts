import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,createSketchEntities,addSketchEntities,deleteSketchEntity,updateSketchEntity,sketchToProfile,validateSketch,type SketchEntity} from "../lib/cad-sketch-entities";
let count=0;const id=()=>String(++count);
const p=(x:number,y:number)=>({x,y});
test("rectangle creates independent line entities and a valid polygon",()=>{
 const entities=createSketchEntities("rectangle",[p(-10,-5),p(10,5)],false,id);
 const s=addSketchEntities(EMPTY_SKETCH,entities);
 assert.equal(s.entities.length,4);assert.equal(sketchToProfile(s).profile,"polygon");
 assert.equal(sketchToProfile(s).vertices?.length,4);
 assert.throws(()=>sketchToProfile(deleteSketchEntity(s,entities[0].id)),/closed line loop|Open/);
 assert.equal(EMPTY_SKETCH.entities.length,0);
});
test("construction and point entities do not become solid boundaries",()=>{
 const entities=[...createSketchEntities("circle",[p(0,0),p(5,0)],false,id),...createSketchEntities("line",[p(0,0),p(1,1)],true,id),...createSketchEntities("point",[p(2,2)],false,id)];
 assert.deepEqual(sketchToProfile(addSketchEntities(EMPTY_SKETCH,entities)),{profile:"circle",diameterMm:10,vertices:undefined});
});
test("reject offset circles, arcs, disconnected profiles and duplicate identities",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,createSketchEntities("circle",[p(2,0),p(5,0)],false,id));
 assert.throws(()=>sketchToProfile(s),/origin-centered/);
 const arc=addSketchEntities(EMPTY_SKETCH,createSketchEntities("arc",[p(0,0),p(5,0),p(0,5)],false,id));
 assert.throws(()=>sketchToProfile(arc),/Arcs/);
 const loops=[...createSketchEntities("rectangle",[p(-10,-10),p(-5,-5)],false,id),...createSketchEntities("rectangle",[p(5,5),p(10,10)],false,id)];
 assert.throws(()=>sketchToProfile(addSketchEntities(EMPTY_SKETCH,loops)),/Multiple/);
 assert.throws(()=>validateSketch({...s,entities:[s.entities[0],s.entities[0]]}),/duplicate/);
});
test("updates preserve entity identity and reject invalid geometry",()=>{
 const e=createSketchEntities("line",[p(0,0),p(5,0)],false,id)[0] as Extract<SketchEntity,{kind:"line"}>;
 const s=addSketchEntities(EMPTY_SKETCH,[e]);const updated=updateSketchEntity(s,e.id,{...e,b:p(10,0)});
 assert.deepEqual(updated.entities[0],{...e,b:p(10,0)});
 assert.throws(()=>updateSketchEntity(s,e.id,{...e,b:p(0,0)}),/endpoints/);
});

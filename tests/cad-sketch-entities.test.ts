import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,createSketchEntities,addSketchEntities,deleteSketchEntity,updateSketchEntity,sketchToProfile,sketchExtrusionDraft,validateSketch,type SketchEntity} from "../lib/cad-sketch-entities";
import {DEFAULT_CAD_PART,cadPartMetrics} from "../lib/native-cad-part";
import {verifiedCadExport} from "../lib/cad-mesh-verification";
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

test("outer polygon with positioned circular regions becomes a verified perforated extrusion",()=>{
 const entities=[...createSketchEntities("rectangle",[p(-20,-15),p(20,15)],false,id),...createSketchEntities("circle",[p(-8,0),p(-5,0)],false,id),...createSketchEntities("circle",[p(8,0),p(10,0)],false,id)];
 const patch=sketchToProfile(addSketchEntities(EMPTY_SKETCH,entities));
 assert.equal(patch.profile,"polygon");assert.equal(patch.holes?.length,2);
 const part=sketchExtrusionDraft(DEFAULT_CAD_PART,patch);
 assert.ok(Math.abs(cadPartMetrics(part).volumeMm3-(1200-Math.PI*13)*8)<1e-8);
 assert.equal(verifiedCadExport(part).verification.pass,true);
});
test("centered outer circle and nested inner circle form a verified annular extrusion",()=>{
 const entities=[...createSketchEntities("circle",[p(0,0),p(12,0)],false,id),...createSketchEntities("circle",[p(0,0),p(4,0)],false,id)];
 const patch=sketchToProfile(addSketchEntities(EMPTY_SKETCH,entities));
 assert.equal(patch.profile,"circle");assert.equal(patch.diameterMm,24);assert.equal(patch.holes?.[0].diameterMm,8);
 assert.equal(verifiedCadExport(sketchExtrusionDraft(DEFAULT_CAD_PART,patch)).verification.pass,true);
});
test("nested regions reject outside, overlapping and touching circles",()=>{
 const outer=createSketchEntities("rectangle",[p(-10,-10),p(10,10)],false,id);
 for(const circles of [
  createSketchEntities("circle",[p(9,0),p(11,0)],false,id),
  [...createSketchEntities("circle",[p(0,0),p(3,0)],false,id),...createSketchEntities("circle",[p(4,0),p(7,0)],false,id)],
  createSketchEntities("circle",[p(8,0),p(10,0)],false,id)
 ])assert.throws(()=>sketchToProfile(addSketchEntities(EMPTY_SKETCH,[...outer,...circles])),/inside|overlap|touch/);
});
test("replacing a sketch-derived profile cannot retain stale hole dependencies",()=>{
 const old={...DEFAULT_CAD_PART,holeDiameterMm:4,holes:[{id:"old",xMm:10,yMm:0,diameterMm:4}]};
 const patch=sketchToProfile(addSketchEntities(EMPTY_SKETCH,createSketchEntities("rectangle",[p(-10,-10),p(10,10)],false,id)));
 const next=sketchExtrusionDraft(old,patch);
 assert.equal(next.holeDiameterMm,0);assert.equal(next.holes?.length,0);assert.equal(old.holes.length,1);
});

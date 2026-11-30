import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,createSketchEntities,addSketchEntities,evaluateSketchCurve,approximateSketchEllipse,sketchToProfile,sketchExtrusionDraft} from "../lib/cad-sketch-entities";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {verifiedCadExport} from "../lib/cad-mesh-verification";
import {pickSketchEntity,mirrorSketchEntity} from "../lib/cad-sketch-edit";
import {sketchDragPreview} from "../lib/cad-sketch-drag";
const p=(x:number,y:number)=>({x,y});let i=0;const id=()=>String(++i);
test("rotated ellipse is retained as an exact curve definition and explicitly polygonized",()=>{
 const e=createSketchEntities("ellipse",[p(0,0),p(0,12),p(-6,0)],false,id)[0];assert.ok(e.kind==="ellipse");assert.equal(e.major,12);assert.equal(e.minor,6);
 const s=addSketchEntities(EMPTY_SKETCH,[e]);assert.equal(pickSketchEntity(s,p(0,12),.1),e.id);
 assert.throws(()=>sketchToProfile(s),/precision curve kernel/);
 const poly=approximateSketchEllipse(s,e.id,48,id);assert.equal(poly.entities.length,48);assert.equal(s.entities.length,1);
 assert.equal(verifiedCadExport(sketchExtrusionDraft(DEFAULT_CAD_PART,sketchToProfile(poly))).verification.pass,true);
});
test("cubic spline evaluates control geometry and supports picking and control-point drag",()=>{
 const e=createSketchEntities("spline",[p(0,0),p(0,8),p(8,8),p(8,0)],false,id)[0];assert.ok(e.kind==="spline");
 assert.deepEqual(evaluateSketchCurve(e,.5),p(4,6));
 const s=addSketchEntities(EMPTY_SKETCH,[e]);assert.equal(pickSketchEntity(s,p(4,6),.1),e.id);
 const d=sketchDragPreview(s,{id:e.id,kind:"c1"},p(2,0),1,[]).entities[0];assert.ok(d.kind==="spline");assert.deepEqual(d.c1,p(2,8));assert.deepEqual(e.c1,p(0,8));
});
test("three point arc supports clockwise and counterclockwise input, rejects collinearity",()=>{
 for(const y of [5,-5]){const e=createSketchEntities("three-point arc",[p(-5,0),p(0,y),p(5,0)],false,id)[0];assert.ok(e.kind==="arc");assert.equal(e.radius,5);assert.equal(e.sweepDeg,180);assert.equal(pickSketchEntity(addSketchEntities(EMPTY_SKETCH,[e]),p(0,y),.1),e.id);}
 assert.throws(()=>createSketchEntities("three-point arc",[p(0,0),p(2,0),p(4,0)],false,id),/non-collinear/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {extrusionInterval} from "../lib/cad-extrusion-end";
import {EMPTY_MULTI,addStudioBody,regenerateStudioBody,readMultiStudio,verifyStudioBody,setIndependentBodyReference,addNamedSketch,updateNamedSketch,setNamedSketchReference,linkedBodyStatus} from "../lib/cad-multi-studio";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
import {principalReference} from "../lib/cad-reference-plane";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
import {prepareMultiScene} from "../lib/cad-multi-scene";
test("extrusion modes have explicit total-depth semantics",()=>{
 assert.deepEqual(extrusionInterval(8),[0,8]);assert.deepEqual(extrusionInterval(8,{kind:"reverse"}),[-8,0]);
 assert.deepEqual(extrusionInterval(8,{kind:"symmetric"}),[-4,4]);assert.deepEqual(extrusionInterval(8,{kind:"two-sided",negativeMm:2}),[-2,6]);
 assert.throws(()=>extrusionInterval(8,{kind:"two-sided",negativeMm:8}),/each side/);
});
test("shared viewport, exact Boolean operand and persistence agree for symmetric block",()=>{
 let d=addStudioBody(EMPTY_MULTI,"b","Block",8);d=regenerateStudioBody(d,"b","Block",8,{kind:"symmetric"});
 assert.deepEqual(prepareMultiScene(d).bounds,{min:[-20,-15,-4],max:[20,15,4]});
 assert.deepEqual(primitiveForBody(d,d.bodies[0]),{kind:"box",min:[-20,-15,-4],max:[20,15,4]});
 assert.equal(verifyStudioBody(d,"b").verification.pass,true);
 const reopened=readMultiStudio(JSON.parse(JSON.stringify(d)));assert.deepEqual(reopened.bodies[0].extrusionEnd,{kind:"symmetric"});
 d=setIndependentBodyReference(reopened,"b",principalReference("XZ",[0,10,0]));
 const bounds=prepareMultiScene(d).bounds!;assert.deepEqual(bounds.min,[-20,6,-15]);assert.deepEqual(bounds.max,[20,14,15]);
});
test("linked reverse extrusion retains original sketch plane and regenerates after source edit",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Sketch");d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=addStudioBody(d,"b","Cylinder",8,"s",{kind:"reverse"});
 assert.equal(linkedBodyStatus(d,d.bodies[0]),"current");assert.equal(d.bodies[0].reference,undefined);
 const p=primitiveForBody(d,d.bodies[0]);assert.equal(p.kind,"cylinder");if(p.kind==="cylinder")assert.deepEqual(p.origin,[0,0,-8]);
 d=setNamedSketchReference(d,"s",principalReference("XY",[0,0,5]));assert.equal(linkedBodyStatus(d,d.bodies[0]),"stale");
 d=regenerateStudioBody(d,"b","Cylinder",8);assert.deepEqual(d.bodies[0].extrusionEnd,{kind:"reverse"});
 assert.equal(linkedBodyStatus(d,d.bodies[0]),"current");
 assert.equal(prepareMultiScene(d).bounds?.min[2],-3);assert.equal(prepareMultiScene(d).bounds?.max[2],5);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,regenerateStudioBody,readMultiStudio,verifyStudioBody,setIndependentBodyReference} from "../lib/cad-multi-studio";
import {extrusionGeometryPart} from "../lib/cad-extrusion-draft";
import {cadPartMetrics} from "../lib/native-cad-part";
import {prepareMultiScene} from "../lib/cad-multi-scene";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
import {principalReference} from "../lib/cad-reference-plane";
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,JSON.stringify({a,b}));
test("offset symmetric extrusion preserves true viewport and precision solid positions",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","Block",8);
 d=regenerateStudioBody(d,"a","Block",8,{kind:"symmetric"},null,{startOffsetMm:10,draftDeg:0});
 assert.deepEqual(prepareMultiScene(d).bounds,{min:[-20,-15,6],max:[20,15,14]});
 assert.deepEqual(primitiveForBody(d,d.bodies[0]),{kind:"box",min:[-20,-15,6],max:[20,15,14]});
 d=setIndependentBodyReference(d,"a",principalReference("XZ",[0,20,0]));
 close(prepareMultiScene(d).bounds!.min[1],6);close(prepareMultiScene(d).bounds!.max[1],14);
});
test("drafted rectangle has correct section dimensions, volume, mesh and persistent source profile",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","Block",8);
 d=regenerateStudioBody(d,"a","Block",8,{kind:"forward"},null,{startOffsetMm:3,draftDeg:10});
 const b=d.bodies[0],p=extrusionGeometryPart(b.part,b.extrusionEnd,b.extrusionOptions),delta=16*Math.tan(Math.PI/18);
 assert.equal(b.part.profile,"rectangle");assert.equal(p.profile,"loft");close(p.loft!.sections[1].widthMm,40-delta);
 const nominal=8*(40*30+(40-delta)*(30-delta)+(40+40-delta)*(30+30-delta))/6;
 close(cadPartMetrics(p).volumeMm3,nominal);
 assert.equal(verifyStudioBody(d,"a").verification.pass,true);
 assert.equal(prepareMultiScene(d).bounds!.min[2],3);assert.equal(prepareMultiScene(d).bounds!.max[2],11);
 assert.throws(()=>primitiveForBody(d,b),/not yet qualified/);
 d=readMultiStudio(JSON.parse(JSON.stringify(d)));assert.deepEqual(d.bodies[0].extrusionOptions,{startOffsetMm:3,draftDeg:10});
 assert.throws(()=>regenerateStudioBody(d,"a","Block",100,{kind:"forward"},null,{startOffsetMm:0,draftDeg:30}),/section dimensions/);
});
test("target cap respects offset and rejects tapered destination",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","Source",8);d=addStudioBody(d,"b","Target",8);
 d=regenerateStudioBody(d,"b","Target",8,{kind:"forward"},null,{startOffsetMm:20,draftDeg:0});
 d=regenerateStudioBody(d,"a","Source",8,{kind:"forward"},{targetId:"b",face:"start",offsetMm:0});assert.equal(d.bodies[0].part.depthMm,20);
 d=regenerateStudioBody(d,"b","Target",8,{kind:"forward"},null,{startOffsetMm:20,draftDeg:5});
 assert.throws(()=>regenerateStudioBody(d,"a","Source",20),/plain rectangular or circular/);
});

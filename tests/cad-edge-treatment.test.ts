import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,setStudioEdgeTreatment,verifyStudioBody,regenerateStudioBody,readMultiStudio} from "../lib/cad-multi-studio";
import {edgeTreatmentPart} from "../lib/cad-edge-treatment";
import {cadPartMetrics} from "../lib/native-cad-part";
import {pickPrism,currentGeometricPick} from "../lib/cad-prism-selection";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
test("one selected longitudinal chamfer removes only its corner",()=>{
 const d=addStudioBody(EMPTY_MULTI,"b","Block",8);
 const pick=pickPrism(d,"b",[20,15,4],"edge")!;assert.equal(pick.key,"edge:Z:1:1");
 const next=setStudioEdgeTreatment(d,"b",{edge:"edge:Z:1:1",kind:"chamfer",sizeMm:2},pick.signature);
 const p=edgeTreatmentPart(next.bodies[0].part,next.bodies[0].edgeTreatment);
 assert.equal(p.vertices?.length,5);assert.equal(cadPartMetrics(p).volumeMm3,9584);
 assert.equal(verifyStudioBody(next,"b").verification.pass,true);
 assert.equal(currentGeometricPick(next,pick),null);assert.throws(()=>primitiveForBody(next,next.bodies[0]),/not yet qualified/);
 assert.equal(d.bodies[0].edgeTreatment,undefined);
});
test("single chordal fillet persists and regenerates at the new depth",()=>{
 let d=addStudioBody(EMPTY_MULTI,"b","Block",8);
 d=setStudioEdgeTreatment(d,"b",{edge:"edge:Z:0:0",kind:"fillet",sizeMm:2});
 let p=edgeTreatmentPart(d.bodies[0].part,d.bodies[0].edgeTreatment);
 const exact=9600-8*(4-Math.PI);assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-exact)<.1);
 assert.equal(verifyStudioBody(d,"b").verification.pass,true);
 d=readMultiStudio(JSON.parse(JSON.stringify(d)));d=regenerateStudioBody(d,"b","Block",12);
 assert.equal(d.bodies[0].edgeTreatment?.kind,"fillet");assert.equal(verifyStudioBody(d,"b").verification.pass,true);
 p=edgeTreatmentPart(d.bodies[0].part,d.bodies[0].edgeTreatment);assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-exact*1.5)<.1);
 d=setStudioEdgeTreatment(d,"b",null);assert.equal(d.bodies[0].edgeTreatment,undefined);
});
test("rejects stale picks, oversized radius and incompatible draft",()=>{
 const d=addStudioBody(EMPTY_MULTI,"b","Block",8);
 assert.throws(()=>setStudioEdgeTreatment(d,"b",{edge:"edge:Z:1:1",kind:"fillet",sizeMm:2},"old"),/current verified edge/);
 assert.throws(()=>setStudioEdgeTreatment(d,"b",{edge:"edge:Z:1:1",kind:"fillet",sizeMm:16}),/half/);
 const next=setStudioEdgeTreatment(d,"b",{edge:"edge:Z:1:1",kind:"chamfer",sizeMm:2});
 assert.throws(()=>regenerateStudioBody(next,"b","Block",8,{kind:"forward"},null,{startOffsetMm:0,draftDeg:5}),/Remove edge treatment/);
});

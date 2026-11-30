import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,regenerateStudioBody,setIndependentBodyReference,addNamedSketch,updateNamedSketch} from "../lib/cad-multi-studio";
import {pickPrism,currentGeometricPick} from "../lib/cad-prism-selection";
import {principalReference} from "../lib/cad-reference-plane";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
test("box faces select stable analytic boundaries, never mesh diagonals",()=>{
 const d=addStudioBody(EMPTY_MULTI,"b","Block",8);
 const face=pickPrism(d,"b",[0,0,8],"face");assert.equal(face?.key,"cap:end");assert.equal(face?.cap,"end");assert.equal(face?.segments.length,8);
 assert.equal(pickPrism(d,"b",[20,0,4],"face")?.key,"face:X+");
 assert.equal(pickPrism(d,"b",[0,0,8],"edge"),null);
 const edge=pickPrism(d,"b",[0,15,8],"edge");assert.equal(edge?.kind,"edge");assert.equal(edge?.segments.length,2);
 assert.ok(currentGeometricPick(d,face));
 assert.equal(currentGeometricPick(regenerateStudioBody(d,"b","Block",12),face),null);
});
test("placed and reverse prism faces resolve in document coordinates",()=>{
 let d=addStudioBody(EMPTY_MULTI,"b","Block",8);d=setIndependentBodyReference(d,"b",principalReference("XZ",[1,20,3]));
 d=regenerateStudioBody(d,"b","Block",8,{kind:"reverse"},null,{startOffsetMm:2,draftDeg:0});
 // local interval [-6,2], XZ normal -Y, start at Y26, end at Y18.
 assert.equal(pickPrism(d,"b",[1,26,3],"face")?.cap,"start");
 assert.equal(pickPrism(d,"b",[1,18,3],"face")?.cap,"end");
});
test("cylinder cap and real rim are selectable without tessellation edges",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Circle");d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=addStudioBody(d,"b","Cylinder",8,"s");
 assert.equal(pickPrism(d,"b",[0,0,8],"face")?.cap,"end");
 assert.equal(pickPrism(d,"b",[5,0,4],"face")?.key,"cylindrical-side");
 assert.equal(pickPrism(d,"b",[5,0,8],"edge")?.key,"rim:end");
 assert.equal(pickPrism(d,"b",[5,0,4],"edge"),null);
});

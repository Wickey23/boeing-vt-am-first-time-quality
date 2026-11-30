import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addNamedSketch,updateNamedSketch,addStudioBody,regenerateStudioBody,linkedBodyStatus,readMultiStudio,removeStudioItem,verifyStudioBody} from "../lib/cad-multi-studio";
import {EMPTY_SKETCH,type SketchDocument} from "../lib/cad-sketch-entities";
const circle=(radius:number):SketchDocument=>({...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius}]});
test("multiple sketches and independent bodies preserve identity and round trip",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s1","Sketch 1");
 d=addNamedSketch(d,"s2","Sketch 2");
 d=updateNamedSketch(d,"s1",circle(5),[]);
 d=addStudioBody(d,"b1","Cylinder",8,"s1");
 d=addStudioBody(d,"b2","Block",8);
 assert.equal(d.bodies[0].part.diameterMm,10);assert.equal(d.bodies[1].part.widthMm,40);
 assert.deepEqual(readMultiStudio(JSON.parse(JSON.stringify(d))),JSON.parse(JSON.stringify(d)));
 assert.equal(verifyStudioBody(d,"b1").verification.pass,true);
});
test("sketch revision makes only linked body stale until verified regeneration",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Sketch");d=updateNamedSketch(d,"s",circle(5),[]);
 d=addStudioBody(d,"b","Cylinder",8,"s");d=addStudioBody(d,"other","Block",8);
 d=updateNamedSketch(d,"s",circle(7),[]);
 assert.equal(linkedBodyStatus(d,d.bodies[0]),"stale");assert.equal(linkedBodyStatus(d,d.bodies[1]),"independent");
 assert.throws(()=>verifyStudioBody(d,"b"),/stale/);
 assert.throws(()=>removeStudioItem(d,"s"),/dependent/);
 const next=regenerateStudioBody(d,"b","Cylinder",8);
 assert.equal(next.bodies[0].part.diameterMm,14);assert.equal(d.bodies[0].part.diameterMm,10);
 assert.equal(linkedBodyStatus(next,next.bodies[0]),"current");
});
test("invalid sketch cannot create or overwrite a body",()=>{
 const d=addNamedSketch(EMPTY_MULTI,"s","Empty");
 assert.throws(()=>addStudioBody(d,"b","Bad",8,"s"));
 assert.throws(()=>addNamedSketch(d,"s","Duplicate"),/Duplicate/);
 assert.equal(d.bodies.length,0);
});

test("advanced sketch constraints round-trip in a named sketch",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Named sketch");d=updateNamedSketch(d,"s",circle(5),[]);
 const geometry={...d.sketches[0].geometry,entities:[...d.sketches[0].geometry.entities,{id:"c2",kind:"circle" as const,construction:true,center:{x:0,y:0},radius:5}]};
 d=updateNamedSketch(d,"s",geometry,[{id:"k",kind:"concentric",a:"c",b:"c2"},{id:"r",kind:"equal-radius",a:"c",b:"c2"}]);
 assert.deepEqual(readMultiStudio(JSON.parse(JSON.stringify(d))).sketches[0].constraints,d.sketches[0].constraints);
});

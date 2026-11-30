import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,addFaceSketch,attachedSketchStatus,refreshFaceSketch,updateNamedSketch,readMultiStudio,regenerateStudioBody,linkedBodyStatus,removeStudioItem,verifyStudioBody,setIndependentBodyReference} from "../lib/cad-multi-studio";
import {sketchFaceFrame} from "../lib/cad-sketch-attachment";
import {referencePoint,principalReference} from "../lib/cad-reference-plane";
import {targetGeometrySignature} from "../lib/cad-extrusion-target";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
import {featureStates,setFeatureSuppression} from "../lib/cad-feature-history";
import {prepareMultiScene} from "../lib/cad-multi-scene";
const near=(a:number[],b:number[])=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-7),JSON.stringify({a,b}));
test("all six rectangular face frames use outward normal, including rotated placement",()=>{
 let d=addStudioBody(EMPTY_MULTI,"p","Parent",8);
 for(const [face,origin,tip] of [["cap:end",[0,0,8],[0,0,9]],["cap:start",[0,0,0],[0,0,-1]],["face:X+",[20,0,4],[21,0,4]],["face:X-",[-20,0,4],[-21,0,4]],["face:Y+",[0,15,4],[0,16,4]],["face:Y-",[0,-15,4],[0,-16,4]]] as const){
  const f=sketchFaceFrame(d.bodies[0],face);near(f.originMm,[...origin]);near(referencePoint(f,[0,0,1]),[...tip]);
 }
 d=setIndependentBodyReference(d,"p",principalReference("XZ",[1,20,3]));
 const f=sketchFaceFrame(d.bodies[0],"cap:end");near(f.originMm,[1,12,3]);near(referencePoint(f,[0,0,1]),[1,11,3]);
});
test("attached sketch creates a linked extrusion and invalidates transitively after parent changes",()=>{
 let d=addStudioBody(EMPTY_MULTI,"p","Parent",8);
 d=addFaceSketch(d,"s","Face sketch","p","cap:end",targetGeometrySignature(d.bodies[0]));
 d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=addStudioBody(d,"b","Child",4,"s");
 assert.deepEqual(d.featureOrder,["p","s","b"]);near(prepareMultiScene(d).components[1].bounds.min,[-5,-5,8]);
 d=readMultiStudio(JSON.parse(JSON.stringify(d)));d=regenerateStudioBody(d,"p","Parent",12);
 assert.equal(attachedSketchStatus(d,d.sketches[0]),"stale");assert.equal(linkedBodyStatus(d,d.bodies[1]),"stale");
 assert.throws(()=>verifyStudioBody(d,"b"),/stale/);assert.throws(()=>regenerateStudioBody(d,"b","Child",4),/Refresh/);
 d=refreshFaceSketch(d,"s");d=regenerateStudioBody(d,"b","Child",4);
 near(prepareMultiScene(d).components[1].bounds.min,[-5,-5,12]);
 assert.equal(verifyStudioBody(d,"b").verification.pass,true);
 assert.throws(()=>removeStudioItem(d,"p"),/dependent face sketches/);
 assert.equal(featureStates(setFeatureSuppression(d,"p",true)).get("b"),"blocked");
});
test("rejects forged signatures, invalid frames and mixed dependency cycles",()=>{
 let d=addStudioBody(EMPTY_MULTI,"p","Parent",8);
 assert.throws(()=>addFaceSketch(d,"s","Sketch","p","cap:end","old"),/current verified face/);
 d=addFaceSketch(d,"s","Sketch","p","cap:end",targetGeometrySignature(d.bodies[0]));
 assert.throws(()=>readMultiStudio({...d,sketches:[{...d.sketches[0],reference:principalReference("XY")}]}),/frame/);
 const {featureOrder,...legacy}=d;
 assert.throws(()=>readMultiStudio({...legacy,bodies:[{...d.bodies[0],source:{sketchId:"s",revision:1},reference:d.sketches[0].reference}]}),/cycle/);
});

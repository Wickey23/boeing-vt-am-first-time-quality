import {test} from "node:test";
import assert from "node:assert/strict";
import {principalReference,readSketchReference,referencePoint,exportReferenceBody} from "../lib/cad-reference-plane";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {EMPTY_MULTI,addNamedSketch,updateNamedSketch,setNamedSketchReference,addStudioBody,regenerateStudioBody,linkedBodyStatus,readMultiStudio,verifyStudioBody} from "../lib/cad-multi-studio";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
const close=(a:number[],b:number[])=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-7),JSON.stringify(a));
test("principal frames preserve handedness and map local extrusion normals",()=>{
 close(referencePoint(principalReference("XY"),[1,2,3]),[1,2,3]);
 close(referencePoint(principalReference("XZ"),[1,2,3]),[1,-3,2]);
 close(referencePoint(principalReference("YZ"),[1,2,3]),[3,1,2]); // rotation Rx Ry Rz
 assert.throws(()=>readSketchReference({kind:"XY",originMm:[0,0,0],rotationDeg:[90,0,0]}),/orientation/);
});
test("translated rotated solid is independently reverified and its vertices move",()=>{
 const r=principalReference("XZ",[100,20,30]),out=exportReferenceBody(DEFAULT_CAD_PART,r);
 assert.equal(out.verification.pass,true);
 const vertices=[...out.stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map(m=>m.slice(1).map(Number));
 assert.ok(vertices.length>0);
 close([0,1,2].map(i=>Math.min(...vertices.map(v=>v[i]))),[80,12,15]);
 close([0,1,2].map(i=>Math.max(...vertices.map(v=>v[i]))),[120,20,45]);
});
test("persistent reference changes invalidate linked bodies, retaining old placement",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Sketch");
 d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=setNamedSketchReference(d,"s",principalReference("XZ"));d=addStudioBody(d,"b","Body",8,"s");
 assert.equal(d.bodies[0].reference?.kind,"XZ");
 const n=setNamedSketchReference(d,"s",principalReference("YZ",[10,0,0]));assert.equal(linkedBodyStatus(n,n.bodies[0]),"stale");assert.equal(n.bodies[0].reference?.kind,"XZ");assert.throws(()=>verifyStudioBody(n,"b"),/stale/);
 const next=regenerateStudioBody(n,"b","Body",8);assert.equal(next.bodies[0].reference?.kind,"YZ");assert.equal(verifyStudioBody(next,"b").verification.pass,true);
 assert.deepEqual(JSON.parse(JSON.stringify(readMultiStudio(JSON.parse(JSON.stringify(next))))),JSON.parse(JSON.stringify(next)));
});

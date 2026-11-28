import {test} from "node:test";
import assert from "node:assert/strict";
import {validatePlacement,placePoint,boundsOfPoints,boundsPair,type Axis3} from "../lib/assembly-placement";
const close=(a:Axis3,b:Axis3)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-9));
test("world translation and XYZ rotation convention",()=>{
 close(placePoint([1,0,0],{translationMm:[10,20,30],rotationDeg:[0,0,90]}),[10,21,30]);
 close(placePoint([1,0,0],{translationMm:[0,0,0],rotationDeg:[90,90,0]}),[0,1,0]);
});
test("invalid placement inputs fail",()=>{
 assert.throws(()=>validatePlacement({translationMm:[0,0,Infinity],rotationDeg:[0,0,0]}),/Invalid/);
 assert.throws(()=>validatePlacement({translationMm:[0,0,0],rotationDeg:[0,0,361]}),/Invalid/);
 assert.throws(()=>validatePlacement({translationMm:[0,0],rotationDeg:[0,0,0]}),/Invalid/);
});
test("world bounds after rotation",()=>{
 const p={translationMm:[5,2,0] as Axis3,rotationDeg:[0,0,90] as Axis3};
 const bounds=boundsOfPoints(([[0,0,0],[2,0,0],[0,3,4],[2,3,4]] as Axis3[]).map(v=>placePoint(v,p)));
 close(bounds.min,[2,2,0]);close(bounds.max,[5,4,4]);
 assert.throws(()=>boundsOfPoints([]),/Empty/);
});
test("conservative separation contact and overlap classifications",()=>{
 const a={min:[0,0,0] as Axis3,max:[2,2,2] as Axis3};
 assert.equal(boundsPair(a,{min:[3,0,0],max:[5,2,2]}).status,"separated");
 assert.equal(boundsPair(a,{min:[2,0,0],max:[4,2,2]}).status,"possible-contact");
 const overlap=boundsPair(a,{min:[1,1,1],max:[3,3,3]});
 assert.equal(overlap.status,"possible-interference");assert.equal(overlap.overlapBoxVolumeMm3,1);
 assert.equal(boundsPair(a,{min:[2.00001,0,0],max:[4,2,2]}).status,"possible-contact");
});

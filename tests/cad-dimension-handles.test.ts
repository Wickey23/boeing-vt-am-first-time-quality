import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {dimensionHandles,dragDimension,dimensionDraft} from "../lib/cad-dimension-handles";
test("rectangle and circle expose only supported dimensions",()=>{
 assert.deepEqual(dimensionHandles(DEFAULT_CAD_PART).map(h=>h.key),["widthMm","depthMm","lengthMm"]);
 assert.deepEqual(dimensionHandles({...DEFAULT_CAD_PART,profile:"circle"}).map(h=>h.key),["diameterMm","depthMm"]);
 assert.equal(dimensionHandles({...DEFAULT_CAD_PART,profile:"sweep"}).length,0);
});
test("projected drag respects symmetric dimensions, screen axis and bounds",()=>{
 const [w,z]=dimensionHandles(DEFAULT_CAD_PART);
 assert.equal(dragDimension(w,10,0,{x:2,y:0}),50);
 assert.equal(dragDimension(z,0,-10,{x:0,y:-2}),13);
 assert.equal(dragDimension(w,-1000,0,{x:1,y:0}),.1);
 assert.equal(dragDimension(w,10000,0,{x:1,y:0}),2000);
 assert.throws(()=>dragDimension(w,10,0,{x:0,y:0}),/axis/);
});
test("draft dimension changes preserve the original and reject unsupported keys",()=>{
 const d=dimensionDraft(DEFAULT_CAD_PART,"widthMm",50);
 assert.equal(d.widthMm,50);assert.equal(DEFAULT_CAD_PART.widthMm,40);
 assert.throws(()=>dimensionDraft(DEFAULT_CAD_PART,"diameterMm",50),/Unsupported/);
 assert.throws(()=>dimensionDraft(DEFAULT_CAD_PART,"widthMm",NaN),/Unsupported/);
});

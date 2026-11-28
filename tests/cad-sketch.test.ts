import {test} from "node:test";
import assert from "node:assert/strict";
import {snapSketchPoint,sketchDimensionPatch} from "../lib/cad-sketch";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics} from "../lib/native-cad-part";
test("millimeter snap works in positive and negative quadrants",()=>{
 assert.deepEqual(snapSketchPoint({x:4.2,y:-3.8},1),{x:4,y:-4});
 assert.deepEqual(snapSketchPoint({x:4.24,y:-3.76},.5),{x:4,y:-4});
 assert.throws(()=>snapSketchPoint({x:1,y:2},0));
});
test("centered rectangle derives exact dimensions from a corner",()=>{
 const p=validateCadPart({...DEFAULT_CAD_PART,...sketchDimensionPatch("rectangle",{x:-20,y:12.5})});
 assert.equal(p.widthMm,40);assert.equal(p.lengthMm,25);
 assert.equal(cadPartMetrics(p).volumeMm3,8000);
});
test("circle and hole use Euclidean radius",()=>{
 assert.deepEqual(sketchDimensionPatch("circle",{x:3,y:4}),{profile:"circle",diameterMm:10});
 assert.deepEqual(sketchDimensionPatch("hole",{x:0,y:6}),{holeDiameterMm:12});
});
test("invalid or incompatible sketch dimensions cannot become committed geometry",()=>{
 assert.throws(()=>sketchDimensionPatch("rectangle",{x:0,y:10}));
 assert.throws(()=>sketchDimensionPatch("circle",{x:2000,y:0}));
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,...sketchDimensionPatch("hole",{x:20,y:0})}));
});

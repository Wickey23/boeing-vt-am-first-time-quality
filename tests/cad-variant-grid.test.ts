import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
import {DEFAULT_MESH_SENSITIVITY} from "../lib/cad-mesh-sensitivity";
import {generateCadVariants,evaluateCadVariants,variantGridBudget,type VariantBounds} from "../lib/cad-variant-experiment";
const width:VariantBounds={dimension:"widthMm",minMm:30,maxMm:40,steps:2};
const depth:VariantBounds={dimension:"depthMm",minMm:6,maxMm:8,steps:2};
test("joint grid includes simultaneous changes and skips only the identical baseline",()=>{
 const base:CadPart={...DEFAULT_CAD_PART,holes:[{id:"h",xMm:5,yMm:0,diameterMm:4}]};
 const snapshot=JSON.stringify(base);
 const rows=generateCadVariants(base,width,depth);
 assert.deepEqual(rows.map(v=>[v.value,v.secondValue]),[[30,6],[30,8],[40,6]]);
 for(const v of rows)assert.deepEqual(v.part,{...base,widthMm:v.value,depthMm:v.secondValue});
 assert.equal(JSON.stringify(base),snapshot);
});
test("duplicate and unsupported axes or excessive grids are rejected",()=>{
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,width,width),/distinct/);
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,width,{...depth,dimension:"diameterMm"}),/does not apply/);
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,{...width,steps:4},{...depth,steps:3}),/budget/);
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,{...width,steps:3},depth,4),/budget/);
 assert.equal(variantGridBudget(),9);
 const service={inputs:{structural:DEFAULT_SERVICE_SETUP,thermal:{conductivityWmK:10,baseTemperatureC:20,topFluxWm2:1000,resolution:6}},limits:{maxDisplacementMm:1}};
 assert.equal(variantGridBudget(service),6);
 assert.equal(variantGridBudget({...service,meshSensitivity:DEFAULT_MESH_SENSITIVITY}),4);
});
test("joint experiment retains matched conditions and candidate evidence",async()=>{
 const result=await evaluateCadVariants(DEFAULT_CAD_PART,width,DEFAULT_CAD_PREFLIGHT,undefined,depth);
 assert.deepEqual(result.secondBounds,depth);
 assert.equal(result.baseline.secondValue,8);
 assert.equal(result.candidates.length,3);
 assert.equal(result.rejected.length,0);
 const joint=result.candidates.find(c=>c.value===30&&c.secondValue===6)!;
 assert.equal(joint.volumeMm3,5400);
 assert.equal(joint.comparison.delta.buildHeightMm,-2);
 assert.deepEqual(joint.comparison.settings,DEFAULT_CAD_PREFLIGHT);
 assert.ok(joint.paretoCandidate);
});
test("invalid joint combinations retain both coordinates and cannot enter the feasible set",async()=>{
 const p:CadPart={...DEFAULT_CAD_PART,holeDiameterMm:20};
 const result=await evaluateCadVariants(p,{...width,minMm:10,maxMm:40},DEFAULT_CAD_PREFLIGHT,undefined,depth);
 assert.deepEqual(result.rejected.map(c=>[c.value,c.secondValue]),[[10,6],[10,8]]);
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].secondValue,6);
});

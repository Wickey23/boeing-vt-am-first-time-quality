import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {DEFAULT_MESH_SENSITIVITY,assessMeshSensitivity,evaluateCadMeshSensitivity,refinedServiceInputs,validateMeshSensitivityLimits} from "../lib/cad-mesh-sensitivity";
import {evaluateCadVariants} from "../lib/cad-variant-experiment";
import type {CadServiceInputs} from "../lib/cad-service-comparison";
const cube={...DEFAULT_CAD_PART,widthMm:12,lengthMm:12,depthMm:12};
const inputs:CadServiceInputs={structural:{...DEFAULT_SERVICE_SETUP,resolution:6},thermal:{conductivityWmK:10,baseTemperatureC:20,topFluxWm2:1000,resolution:6}};
test("refinement retains assumptions and uses smaller cells in both solvers",async()=>{
 const refined=refinedServiceInputs(inputs);
 assert.deepEqual(refined.structural,{...inputs.structural,resolution:8});
 assert.deepEqual(refined.thermal,{...inputs.thermal,resolution:9});
 const r=await evaluateCadMeshSensitivity(cube,inputs,DEFAULT_MESH_SENSITIVITY);
 assert.equal(r.coarse.sourceSha256,r.fine.sourceSha256);
 assert.ok(r.fine.structural.mesh.cellSizeMm<r.coarse.structural.mesh.cellSizeMm);
 assert.ok(r.fine.thermal.mesh.cellSizeMm<r.coarse.thermal.mesh.cellSizeMm);
 assert.ok(Number.isFinite(r.assessment.stressPercent));
 assert.ok(Number.isFinite(r.assessment.temperatureRisePercent));
 const wrong={...r.fine,sourceSha256:"0".repeat(64)};
 assert.throws(()=>assessMeshSensitivity(r.coarse,wrong,20,DEFAULT_MESH_SENSITIVITY),/fingerprints/);
 assert.throws(()=>assessMeshSensitivity(r.coarse,r.coarse,20,DEFAULT_MESH_SENSITIVITY),/refined/);
 const sensitive={...r.fine,structural:{...r.fine.structural,solver:{...r.fine.structural.solver,maxVonMisesMPa:r.coarse.structural.solver.maxVonMisesMPa*2}}};
 assert.ok(assessMeshSensitivity(r.coarse,sensitive,20,DEFAULT_MESH_SENSITIVITY).blockers.includes("MESH_STRESS_SENSITIVE"));
});
test("mesh sensitivity rejects invalid limits and maximum-resolution starts",()=>{
 assert.throws(()=>refinedServiceInputs({...inputs,structural:{...inputs.structural,resolution:12}}),/below/);
 assert.throws(()=>validateMeshSensitivityLimits({...DEFAULT_MESH_SENSITIVITY,stressPercent:0}),/positive/);
});
test("variant gate evaluates limits on both meshes and retains refinement evidence",async()=>{
 const r=await evaluateCadVariants(cube,{dimension:"widthMm",minMm:12,maxMm:18,steps:2},DEFAULT_CAD_PREFLIGHT,{inputs,limits:{maxDisplacementMm:1e-12},meshSensitivity:DEFAULT_MESH_SENSITIVITY});
 assert.equal(r.candidates.length,1);
 const c=r.candidates[0];
 assert.ok(c.meshSensitivity);
 assert.equal(c.meshSensitivity!.fine.sourceSha256,c.comparison.after.sourceSha256);
 assert.ok(c.blockers.includes("SERVICE_DISPLACEMENT_LIMIT"));
 assert.equal(c.paretoCandidate,false);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
import {compareCadService,validateCadServiceInputs,type CadServiceInputs} from "../lib/cad-service-comparison";
import {cadRevisionEvidence} from "../lib/cad-revision-evidence";
const inputs:CadServiceInputs={structural:{...DEFAULT_SERVICE_SETUP,resolution:6},thermal:{conductivityWmK:10,baseTemperatureC:20,topFluxWm2:1000,resolution:6}};
const cube={...DEFAULT_CAD_PART,widthMm:12,lengthMm:12,depthMm:12};
test("same CAD revision produces identical numerical results and source hashes",async()=>{
 const r=await compareCadService(cube,cube,inputs);
 assert.equal(r.before.sourceSha256,(await cadRevisionEvidence(cube)).stlSha256);
 assert.equal(r.before.sourceSha256,r.after.sourceSha256);
 assert.deepEqual(r.inputs,inputs);
 for(const d of Object.values(r.delta))assert.equal(d,0);
 assert.ok(r.before.structural.solver.maxVonMisesMPa>0);
 assert.ok(r.before.thermal.maxC>20);
 assert.ok(r.before.structural.solver.relativeResidual<=1e-8);
 assert.ok(r.before.thermal.solver.relativeResidual<=1e-8);
});
test("revised geometry retains solver assumptions and reports mesh resolution differences",async()=>{
 const r=await compareCadService(cube,{...cube,widthMm:18},inputs);
 assert.notEqual(r.before.sourceSha256,r.after.sourceSha256);
 assert.equal(r.before.structural.mesh.cellSizeMm,2);
 assert.equal(r.after.structural.mesh.cellSizeMm,3);
 assert.ok(Number.isFinite(r.delta.maxStressMPa));
 assert.ok(Number.isFinite(r.delta.maxTemperatureC));
 assert.equal(r.modelScope,"research-not-qualified");
});
test("invalid material or zero service force fails closed",async()=>{
 assert.throws(()=>validateCadServiceInputs({...inputs,structural:{...inputs.structural,forceZN:0}}),/nonzero/);
 assert.throws(()=>validateCadServiceInputs({...inputs,thermal:{...inputs.thermal,conductivityWmK:0}}),/conduction/);
 await assert.rejects(()=>compareCadService(cube,{...cube,depthMm:0},inputs));
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
import {elasticSolve} from "../lib/voxel-structural";
import {solveCadThermoelastic,compareCadThermoelastic,validateThermoelasticInputs,type ThermoelasticInputs} from "../lib/cad-thermoelastic";
const cube={...DEFAULT_CAD_PART,widthMm:12,lengthMm:12,depthMm:12};
const input:ThermoelasticInputs={structural:{...DEFAULT_SERVICE_SETUP,resolution:6,forceZN:0,poissonRatio:0},thermal:{conductivityWmK:10,baseTemperatureC:120,topFluxWm2:0,resolution:6},expansionPerK:1e-5,stressFreeTemperatureC:20};
test("zero thermal eigenstrain preserves the legacy elastic calculation",()=>{
 const cells:Array<[number,number,number]>=[[0,0,0],[0,0,1]];
 const setup={...input.structural,forceZN:10};
 const a=elasticSolve(cells,1,setup),b=elasticSolve(cells,1,setup,[0,0]);
 assert.equal(a.maxVonMisesMPa,b.maxVonMisesMPa);
 assert.equal(a.maxDisplacementMm,b.maxDisplacementMm);
 assert.throws(()=>elasticSolve(cells,1,setup,[0]),/match occupied cells/);
 assert.throws(()=>elasticSolve(cells,1,setup,[0,.02]),/small-strain/);
});
test("uniform heating without applied load expands clamped cube and maintains equilibrium",async()=>{
 const r=await solveCadThermoelastic(cube,input);
 assert.equal(r.mechanical.maxDisplacementMm,0);
 assert.equal(r.thermal.minC,120);assert.equal(r.thermal.maxC,120);
 assert.ok(Math.abs(r.thermal.maxEigenstrain-.001)<1e-12);
 assert.ok(r.combined.maxDisplacementMm>.008&&r.combined.maxDisplacementMm<.025);
 assert.ok(r.combined.maxVonMisesMPa>0);
 assert.ok(r.combined.relativeResidual<=1e-8);
 assert.ok(r.combined.relativeForceImbalance<=1e-4);
});
test("zero coefficient produces no coupling; identical revisions produce no deltas",async()=>{
 const zero={...input,expansionPerK:0,structural:{...input.structural,forceZN:10}};
 const r=await compareCadThermoelastic(cube,cube,zero);
 assert.equal(r.before.delta.maxVonMisesMPa,0);
 assert.equal(r.before.delta.maxDisplacementMm,0);
 assert.equal(r.before.sourceSha256,r.after.sourceSha256);
 for(const d of Object.values(r.delta))assert.equal(d,0);
});
test("inconsistent meshes and excessive thermal strain fail closed",async()=>{
 assert.throws(()=>validateThermoelasticInputs({...input,thermal:{...input.thermal,resolution:8}}),/match/);
 await assert.rejects(()=>solveCadThermoelastic(cube,{...input,expansionPerK:.0002}),/small-strain/);
});

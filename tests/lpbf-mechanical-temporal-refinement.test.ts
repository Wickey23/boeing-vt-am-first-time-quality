import {test} from "node:test";
import assert from "node:assert/strict";
import {studyMechanicalSampleOmission,studyMechanicalIncrementRefinement} from "../lib/lpbf-mechanical-temporal-refinement";
import type {PlasticMeshHistoryInput} from "../lib/lpbf-plastic-mesh-history-research";
const input:PlasticMeshHistoryInput={cells:[{x:0,y:0,layer:0,referenceTemperatureC:20}],pitchMm:1,layerHeightMm:1,
 material:{youngsModulusMPa:200000,poissonRatio:.3,thermalExpansionPerK:1e-5,initialYieldMPa:100,hardeningMPa:50000,sourceLabel:"Synthetic temporal sensitivity"},
 frames:[{timeSeconds:0,temperaturesC:[20],constraint:"clamped-base"},
 {timeSeconds:1,temperaturesC:[320],constraint:"clamped-base"},
 {timeSeconds:2,temperaturesC:[20],constraint:"clamped-base"},
 {timeSeconds:2,temperaturesC:[20],constraint:"rigid-motion-pins"}]};
test("M11 missing a known temperature peak can erase predicted plastic deformation",()=>{
 const r=studyMechanicalSampleOmission(input,[0,2,3]);
 assert.equal(r.productionActivationAuthorized,false);
 assert.deepEqual(r.omittedIndices,[1]);
 assert.equal(r.full.peakSampledTemperatureC,320);
 assert.equal(r.reduced.peakSampledTemperatureC,20);
 assert.ok(r.full.final.meanEquivalentPlasticStrain>0);
 assert.ok(r.full.cumulativePlasticDissipationNmm>0);
 assert.equal(r.reduced.final.meanEquivalentPlasticStrain,0);
 assert.equal(r.reduced.final.maxDisplacementMm,0);
 assert.equal(r.reduced.cumulativePlasticDissipationNmm,0);
 assert.ok(r.comparisons[2].maxNodalDifferenceMm>0);
 assert.throws(()=>studyMechanicalSampleOmission(input,[0,1,3]),/Retain both sides/);
});
test("M11 mechanical increment refinement preserves thermal peaks and same-time release",()=>{
 const r=studyMechanicalIncrementRefinement(input);
 assert.deepEqual(r.runs.map(x=>x.steps),[4,6,10]);
 assert.deepEqual(r.runs.map(x=>x.maxTemperatureIncrementC),[300,150,75]);
 assert.ok(r.runs.every(x=>x.peakSampledTemperatureC===320&&x.final.meanEquivalentPlasticStrain>0&&x.final.equilibrium.residualNormN<=x.final.equilibrium.toleranceN));
 for(const comparisons of [r.coarseToMedium,r.mediumToFine]){
  assert.deepEqual(comparisons.map(x=>x.timeSeconds),[0,1,2,2]);
  assert.deepEqual(comparisons.map(x=>x.constraint),["clamped-base","clamped-base","clamped-base","rigid-motion-pins"]);
  assert.ok(comparisons.every(x=>Number.isFinite(x.maxNodalDifferenceMm)&&Number.isFinite(x.meanPlasticStrainDifference)));
 }
});
test("M11 refuses a temperature-changing release",()=>{
 const frames=input.frames.map((f,i)=>i===3?{...f,temperaturesC:[21]}:f);
 assert.throws(()=>studyMechanicalIncrementRefinement({...input,frames}),/same-temperature release/);
});

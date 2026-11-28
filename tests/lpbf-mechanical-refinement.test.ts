import {test} from "node:test";
import assert from "node:assert/strict";
import {studyElasticMechanicalRefinement,studyPlasticMechanicalRefinement} from "../lib/lpbf-mechanical-refinement";
import type {ThermalMeshInput} from "../lib/lpbf-thermal-mesh-research";
import type {PlasticMeshHistoryInput} from "../lib/lpbf-plastic-mesh-history-research";
const elastic:ThermalMeshInput={cells:[{x:0,y:0,layer:0,temperatureC:70,referenceTemperatureC:20}],pitchMm:1,layerHeightMm:1,
 youngsModulusMPa:200000,poissonRatio:.3,thermalExpansionPerK:1e-5,yieldStressMPa:400,sourceLabel:"Synthetic refinement",constraint:"clamped-base"};
test("M11 elastic refinement preserves physical volume and matched nodes on three levels",()=>{
 const r=studyElasticMechanicalRefinement(elastic);
 assert.equal(r.productionActivationAuthorized,false);
 assert.deepEqual(r.runs.map(x=>x.cells),[1,8,64]);
 assert.deepEqual(r.runs.map(x=>x.tetrahedra),[6,48,384]);
 assert.deepEqual(r.runs.map(x=>x.volumeMm3),[1,1,1]);
 assert.equal(r.coarseToMedium.matchedNodes,8);
 assert.equal(r.mediumToFine.matchedNodes,27);
 assert.ok(r.runs.every(x=>x.elasticEnergyNmm>0&&x.equilibrium.relativeResidual<=1e-8));
 for(const p of [r.coarseToMedium,r.mediumToFine]){
  assert.ok(Number.isFinite(p.rmsDisplacementDifferenceMm)&&p.rmsDisplacementDifferenceMm<=p.maxDisplacementDifferenceMm);
  assert.ok(Number.isFinite(p.peakStressDifferenceMPa));
 }
});
test("M11 nonlinear refinement isolates identical thermal history and tracks plastic strain and gauge sensitivity",()=>{
 const input:PlasticMeshHistoryInput={cells:[{x:0,y:0,layer:0,referenceTemperatureC:20}],pitchMm:1,layerHeightMm:1,
 material:{youngsModulusMPa:200000,poissonRatio:.3,thermalExpansionPerK:1e-5,initialYieldMPa:100,hardeningMPa:50000,sourceLabel:"Synthetic refinement"},
 frames:[{timeSeconds:0,temperaturesC:[20],constraint:"clamped-base"},{timeSeconds:1,temperaturesC:[320],constraint:"clamped-base"},
 {timeSeconds:2,temperaturesC:[20],constraint:"clamped-base"},{timeSeconds:2,temperaturesC:[20],constraint:"rigid-motion-pins"}]};
 const r=studyPlasticMechanicalRefinement(input);
 assert.equal(r.productionActivationAuthorized,false);
 assert.deepEqual(r.runs.map(x=>x.cells),[1,8]);
 assert.deepEqual(r.runs.map(x=>x.volumeMm3),[1,1]);
 assert.deepEqual(r.comparisons.map(x=>x.timeSeconds),[0,1,2,2]);
 assert.ok(r.runs.every(x=>x.steps[1].meanEquivalentPlasticStrain>0&&x.steps[3].meanEquivalentPlasticStrain>0));
 assert.ok(r.runs.every(x=>x.steps.every(s=>s.equilibrium.residualNormN<=s.equilibrium.toleranceN)));
 for(const p of r.comparisons){
  assert.equal(p.matchedGauges,28);
  assert.ok(Number.isFinite(p.rmsGaugeExtensionDifferenceMm)&&p.rmsGaugeExtensionDifferenceMm<=p.maxGaugeExtensionDifferenceMm);
  assert.ok(Number.isFinite(p.meanPlasticStrainDifference)&&p.meanPlasticStrainDifference>=0);
 }
 assert.equal(r.comparisons[0].maxGaugeExtensionDifferenceMm,0);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {runPlasticMeshHistoryResearch,type PlasticMeshHistoryInput} from "../lib/lpbf-plastic-mesh-history-research";
import {solveThermalMeshResearch} from "../lib/lpbf-thermal-mesh-research";
const material={youngsModulusMPa:200000,poissonRatio:.3,initialYieldMPa:100,hardeningMPa:50000,thermalExpansionPerK:1e-5,sourceLabel:"Synthetic nonlinear verification only"};
const base:PlasticMeshHistoryInput={cells:[{x:0,y:0,layer:0,referenceTemperatureC:20},{x:0,y:0,layer:1,referenceTemperatureC:20}],pitchMm:.5,layerHeightMm:.25,material,frames:[
 {timeSeconds:0,temperaturesC:[20,20],constraint:"clamped-base"},
 {timeSeconds:1,temperaturesC:[320,320],constraint:"clamped-base"},
 {timeSeconds:2,temperaturesC:[20,20],constraint:"clamped-base"},
 {timeSeconds:3,temperaturesC:[20,20],constraint:"rigid-motion-pins"}]};
test("M11 nonlinear mesh agrees with linear elasticity below yield",()=>{
 const input={...base,frames:[base.frames[0],{...base.frames[1],temperaturesC:[30,30]}]};
 const r=runPlasticMeshHistoryResearch(input).steps[1];
 const elastic=solveThermalMeshResearch({cells:base.cells.map(c=>({...c,temperatureC:30})),pitchMm:base.pitchMm,layerHeightMm:base.layerHeightMm,youngsModulusMPa:material.youngsModulusMPa,poissonRatio:material.poissonRatio,thermalExpansionPerK:material.thermalExpansionPerK,yieldStressMPa:material.initialYieldMPa,sourceLabel:material.sourceLabel,constraint:"clamped-base"});
 assert.ok(Math.abs(r.maxVonMisesMPa-elastic.maxVonMisesMPa)<1e-6);
 assert.ok(Math.abs(r.maxDisplacementMm-elastic.maxDisplacementMm)<1e-9);
 assert.ok(r.elements.every(e=>e.state.equivalentPlasticStrain===0));
});
test("M11 nonlinear thermal cycle commits only equilibrated element states and retains plastic deformation",()=>{
 const report=runPlasticMeshHistoryResearch(base);
 const [start,hot,cool,release]=report.steps;
 assert.equal(start.maxVonMisesMPa,0);
 assert.ok(hot.elements.some(e=>e.state.equivalentPlasticStrain>0));
 assert.ok(hot.plasticDissipationNmm>0);
 assert.ok(release.maxDisplacementMm>1e-8);
 assert.equal(report.productionActivationAuthorized,false);
 for(const [i,s] of report.steps.entries()){
  assert.ok(s.equilibrium.residualNormN<=s.equilibrium.toleranceN);
  assert.ok(Math.hypot(...s.equilibrium.reactionForceN)<1e-5);
  assert.ok(Math.hypot(...s.equilibrium.reactionMomentNmm)<1e-5);
  assert.ok(s.elements.every(e=>e.vonMisesMPa<=e.yieldStressMPa+1e-6&&e.plasticDissipationNmm>=0));
  if(i>0)for(const [j,e] of s.elements.entries())assert.ok(e.state.equivalentPlasticStrain>=report.steps[i-1].elements[j].state.equivalentPlasticStrain);
 }
 assert.ok(cool.elements.some(e=>e.state.equivalentPlasticStrain>0));
});
test("M11 rejects missing reference and unsupported hardening",()=>{
 assert.throws(()=>runPlasticMeshHistoryResearch({...base,material:{...material,hardeningMPa:0}}),/positive hardening/);
 assert.throws(()=>runPlasticMeshHistoryResearch({...base,frames:[base.frames[1],base.frames[2]]}),/stress-free/);
});

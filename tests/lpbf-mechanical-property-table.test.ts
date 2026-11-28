import {test} from "node:test";
import assert from "node:assert/strict";
import {createMechanicalPropertyTable,type MechanicalPropertyTable} from "../lib/lpbf-mechanical-property-table";
import {runPlasticMeshHistoryResearch,type PlasticMeshHistoryInput} from "../lib/lpbf-plastic-mesh-history-research";
const material={youngsModulusMPa:200000,poissonRatio:.3,initialYieldMPa:400,hardeningMPa:50000,thermalExpansionPerK:1e-5,sourceLabel:"Synthetic table verification"};
const table:MechanicalPropertyTable={materialLabel:"Illustrative material",sourceLabel:material.sourceLabel,sourceKind:"synthetic",expansionConvention:"instantaneous-cte",
 points:[{...material,temperatureC:20},{...material,temperatureC:120,youngsModulusMPa:100000,thermalExpansionPerK:2e-5,initialYieldMPa:200}]};
const close=(a:number,b:number,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`Expected ${b}, got ${a}`);
const input:PlasticMeshHistoryInput={cells:[{x:0,y:0,layer:0,referenceTemperatureC:20}],pitchMm:1,layerHeightMm:1,material,frames:[
 {timeSeconds:0,temperaturesC:[20],constraint:"clamped-base"},{timeSeconds:1,temperaturesC:[70],constraint:"clamped-base"},
 {timeSeconds:1,temperaturesC:[70],constraint:"rigid-motion-pins"}]};
test("M11 property table interpolates moduli and integrates instantaneous expansion over knots",()=>{
 const t=createMechanicalPropertyTable(table);
 close(t.at(70).youngsModulusMPa,150000);
 close(t.at(70).initialYieldMPa,300);
 close(t.expansion(20,70),.000625);
 close(t.expansion(70,20),-.000625);
 close(t.expansion(20,120),.0015);
 assert.throws(()=>t.at(121),/outside supplied mechanical/);
 assert.throws(()=>createMechanicalPropertyTable({...table,points:[table.points[1],table.points[0]]}),/unordered/);
});
test("M11 constant property table reproduces original mechanical solver",()=>{
 const constant={...table,points:[{...material,temperatureC:20},{...material,temperatureC:120}]};
 const a=runPlasticMeshHistoryResearch(input),b=runPlasticMeshHistoryResearch({...input,propertyTable:constant});
 for(const [i,s] of a.steps.entries()){
  close(s.maxVonMisesMPa,b.steps[i].maxVonMisesMPa,1e-7);
  close(s.maxDisplacementMm,b.steps[i].maxDisplacementMm);
 }
});
test("M11 temperature-dependent mesh uses integrated expansion and local stiffness",()=>{
 const r=runPlasticMeshHistoryResearch({...input,propertyTable:table});
 const hot=r.steps[1],free=r.steps[2];
 assert.equal(r.productionActivationAuthorized,false);
 assert.equal(r.propertyTable?.sourceKind,"synthetic");
 assert.ok(hot.elements.every(e=>Math.abs(e.thermalStrain-.000625)<1e-12&&e.material.youngsModulusMPa===150000));
 assert.ok(free.maxVonMisesMPa<1e-5);
 for(const [i,n] of free.nodes.entries())for(let d=0;d<3;d++)close(free.displacement[i][d],.000625*n[d]);
 assert.throws(()=>runPlasticMeshHistoryResearch({...input,propertyTable:table,frames:[input.frames[0],{...input.frames[1],temperaturesC:[121]}]}),/outside supplied mechanical/);
});

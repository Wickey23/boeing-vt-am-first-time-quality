import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {LPBF_DEMO_INPUTS,LPBF_MODEL_VERSION} from "../lib/lpbf-transient";
import {compareCadProcessThermal,processThermalBlockers,validateProcessComparison} from "../lib/cad-process-thermal-comparison";
import {evaluateCadVariants,variantGridBudget} from "../lib/cad-variant-experiment";
const part={...DEFAULT_CAD_PART,widthMm:6,lengthMm:6,depthMm:6};
const inputs={...LPBF_DEMO_INPUTS,layerThicknessMm:.04,laserPowerW:0,recoatSecondsPerLayer:0,plateTemperatureC:25,ambientTemperatureC:25,resolution:6};
test("matched slab comparison preserves source identity and assumptions",async()=>{
 const r=await compareCadProcessThermal(part,part,inputs,DEFAULT_CAD_PREFLIGHT);
 assert.equal(r.before.sourceSha256,r.after.sourceSha256);
 assert.equal(r.before.engine,LPBF_MODEL_VERSION);
 assert.equal(r.delta.peakTemperatureC,0);
 assert.equal(r.delta.modeledDurationSeconds,0);
 assert.equal(r.withinModelRange,true);
 assert.equal(r.before.mesh.virtualSlabs,6);
 assert.ok(r.before.summary.relativeEnergyImbalance<=1e-4);
});
test("reject mismatched orientation and layer pitch",()=>{
 assert.throws(()=>validateProcessComparison(inputs,{...DEFAULT_CAD_PREFLIGHT,rotationDeg:{x:90,y:0,z:0}}),/zero build rotation/);
 assert.throws(()=>validateProcessComparison({...inputs,layerThicknessMm:.05},DEFAULT_CAD_PREFLIGHT),/layer pitch/);
});
test("solidus and numerical excursions produce explicit blockers",()=>{
 const summary={elapsedSeconds:1,absorbedEnergyJ:1,storedEnergyJ:1,plateEnergyJ:0,convectiveEnergyJ:0,relativeEnergyImbalance:0,peakSolidTemperatureC:2000,exceedsSolidus:true,timeSteps:1};
 assert.ok(processThermalBlockers({summary}).includes("PROCESS_MODEL_OUTSIDE_SOLID_STATE_RANGE"));
 assert.ok(processThermalBlockers({summary:{...summary,relativeEnergyImbalance:.01}}).includes("PROCESS_NUMERICAL_CHECK"));
});
test("optional process experiment retains per-variant evidence",async()=>{
 assert.equal(variantGridBudget(undefined,inputs),4);
 const r=await evaluateCadVariants(part,{dimension:"depthMm",minMm:6,maxMm:8,steps:2},DEFAULT_CAD_PREFLIGHT,undefined,undefined,inputs);
 assert.equal(r.candidates.length,1);
 assert.equal(r.candidates[0].processThermal?.sourceSha256,r.candidates[0].comparison.after.sourceSha256);
 assert.deepEqual(r.processInputs,inputs);
});

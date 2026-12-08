import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
import {calculateCoreHistory,coreHistoryDefaults,type CoreHistoryEvidence} from "../lib/core-lpbf-history";
import {solveCoreDeformation} from "../lib/core-deformation";
import {screenLpbfPreflight} from "../lib/lpbf-risk-preflight";
import {assessBuildFailure} from "../lib/core-failure-screen";
const bytes=createOrientaiBenchmarkStl("calibration-cube"),rotation={x:0,y:0,z:0},sha=createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
const input={youngModulusMPa:110000,poissonRatio:0,expansionPerK:1e-5,stressFreeC:25,clearanceMm:.001};
function history():CoreHistoryEvidence{
 const result=calculateCoreHistory(bytes,1,rotation,{...coreHistoryDefaults(.04),resolution:6,laserPowerW:0,ambientTemperatureC:25,plateTemperatureC:25,recoatSecondsPerLayer:0});
 return {identity:"test-history",sourceSha256:sha,candidateId:"O01",rotation,unitScale:1,...result,notice:"synthetic test",provenance:"HYPOTHETICAL_TRANSIENT_SOLID_MODEL"};
}
test("Zero thermal eigenstrain produces zero stress/displacement on actual active cells",()=>{
 const h=history(),d=solveCoreDeformation(bytes,h,0,input);
 assert.equal(d.mesh.cells,36);assert.equal(d.solver.maxDisplacementMm,0);assert.equal(d.solver.maxVonMisesMPa,0);assert.equal(d.clearanceStatus,"WITHIN_MODEL_CLEARANCE");
 assert.equal(d.displacement.values.length,36);
});
test("Uniform thermal strain gives expected expansion scale and linear elastic response",()=>{
 const h=history(),last=h.result.frames.length-1;
 // The real computed field is uniform at 25 C; set a hypothetical 15 C stress-free reference.
 const d=solveCoreDeformation(bytes,h,last,{...input,stressFreeC:15});
 // A fully clamped base constrains lateral expansion; peak top displacement need not equal the 1D free-expansion value exactly.
 assert.ok(d.topUpwardMm>.0015&&d.topUpwardMm<.0025,String(d.topUpwardMm));
 const doubled=solveCoreDeformation(bytes,h,last,{...input,stressFreeC:5});
 assert.ok(Math.abs(doubled.topUpwardMm-2*d.topUpwardMm)<1e-8);
 assert.ok(Math.abs(doubled.solver.maxVonMisesMPa-2*d.solver.maxVonMisesMPa)<1e-5);
 assert.equal(d.clearanceStatus,"EXCEEDS_DECLARED_CLEARANCE");
 assert.ok(d.solver.relativeResidual<=1e-8&&d.solver.relativeForceImbalance<=1e-4);
 const risk=screenLpbfPreflight(bytes,1,rotation,{x:250,y:250,z:300},45,sha);
 const assessment=assessBuildFailure(risk,null,null,null,null,h,d);
 assert.ok(assessment.findings.some(f=>f.code==="UPWARD_CLEARANCE"&&f.status==="review"));
});
test("Reject missing or invalid internal temperatures, solidus crossing and mismatched voxel identity",()=>{
 const h=history(),last=h.result.frames.length-1;
 assert.throws(()=>solveCoreDeformation(bytes,h,last,{...input,stressFreeC:-200,expansionPerK:.001}),/small-strain/);
 h.result.frames[0].aboveSolidus=true;
 assert.throws(()=>solveCoreDeformation(bytes,h,last,input),/solidus/);
 h.result.frames[0].aboveSolidus=false;
 h.result.occupiedCells![0]=[999,999,999];
 assert.throws(()=>solveCoreDeformation(bytes,h,last,input),/identities differ/);
});

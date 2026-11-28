import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {evaluateCadVariants} from "../lib/cad-variant-experiment";
import {solveCadServiceRevision} from "../lib/cad-service-comparison";
import {validateVariantServiceConstraints,serviceLimitBlockers,type VariantServiceConstraints} from "../lib/cad-variant-service-constraints";
const cube={...DEFAULT_CAD_PART,widthMm:12,lengthMm:12,depthMm:12};
const constraints:VariantServiceConstraints={inputs:{structural:{...DEFAULT_SERVICE_SETUP,resolution:6},thermal:{conductivityWmK:10,baseTemperatureC:20,topFluxWm2:1000,resolution:6}},limits:{maxDisplacementMm:1e-12}};
test("service constraint validation requires explicit valid limits",()=>{
 assert.throws(()=>validateVariantServiceConstraints({...constraints,limits:{}}),/at least one/);
 assert.throws(()=>validateVariantServiceConstraints({...constraints,limits:{maxStressMPa:0}}),/Invalid numerical/);
 assert.throws(()=>validateVariantServiceConstraints({...constraints,limits:{maxTemperatureC:-274}}),/Invalid numerical/);
 assert.doesNotThrow(()=>validateVariantServiceConstraints(constraints));
});
test("service model criteria reject limits and invalid solver diagnostics",async()=>{
 const summary=await solveCadServiceRevision(cube,constraints.inputs);
 assert.ok(serviceLimitBlockers(summary,constraints.limits).includes("SERVICE_DISPLACEMENT_LIMIT"));
 assert.deepEqual(serviceLimitBlockers(summary,{maxDisplacementMm:1e6,maxStressMPa:1e9,maxTemperatureC:1e6}),[]);
 const broken={...summary,structural:{...summary.structural,solver:{...summary.structural.solver,relativeForceImbalance:1}}};
 assert.deepEqual(serviceLimitBlockers(broken,constraints.limits),["SERVICE_NUMERICAL_CHECK"]);
});
test("service constraints block otherwise valid variants and retain source provenance",async()=>{
 const result=await evaluateCadVariants(cube,{dimension:"widthMm",minMm:12,maxMm:18,steps:2},DEFAULT_CAD_PREFLIGHT,constraints);
 assert.equal(result.candidates.length,1);
 const candidate=result.candidates[0];
 assert.ok(candidate.blockers.includes("SERVICE_DISPLACEMENT_LIMIT"));
 assert.equal(candidate.paretoCandidate,false);
 assert.equal(candidate.service?.sourceSha256,candidate.comparison.after.sourceSha256);
 assert.deepEqual(result.serviceConstraints,constraints);
});

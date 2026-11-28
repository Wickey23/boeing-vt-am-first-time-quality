import type {CadPart} from "./native-cad-part";
import {solveCadServiceRevision,validateCadServiceInputs,type CadServiceInputs} from "./cad-service-comparison";
import {serviceLimitBlockers,type ServiceSummary} from "./cad-variant-service-constraints";
export type MeshSensitivityLimits={stressPercent:number;displacementPercent:number;temperatureRisePercent:number;temperatureAbsoluteC:number};
export const DEFAULT_MESH_SENSITIVITY:MeshSensitivityLimits={stressPercent:10,displacementPercent:5,temperatureRisePercent:5,temperatureAbsoluteC:.1};
export function validateMeshSensitivityLimits(limits:MeshSensitivityLimits){
 if(![limits.stressPercent,limits.displacementPercent,limits.temperatureRisePercent].every(n=>Number.isFinite(n)&&n>0&&n<=100)||!Number.isFinite(limits.temperatureAbsoluteC)||limits.temperatureAbsoluteC<=0||limits.temperatureAbsoluteC>100)throw Error("Mesh sensitivity tolerances must be positive: percentage limits up to 100%, absolute temperature up to 100 °C.");
}
function relativeChange(a:number,b:number){return 100*Math.abs(a-b)/Math.max(Math.abs(a),Math.abs(b),1e-12);}
export function assessMeshSensitivity(coarse:ServiceSummary,fine:ServiceSummary,baseTemperatureC:number,limits:MeshSensitivityLimits){
 validateMeshSensitivityLimits(limits);
 if(coarse.sourceSha256!==fine.sourceSha256)throw Error("Cannot compare different geometry fingerprints.");
 if(!(fine.structural.mesh.cellSizeMm<coarse.structural.mesh.cellSizeMm&&fine.thermal.mesh.cellSizeMm<coarse.thermal.mesh.cellSizeMm))throw Error("Both solver meshes must be refined.");
 const stressPercent=relativeChange(coarse.structural.solver.maxVonMisesMPa,fine.structural.solver.maxVonMisesMPa);
 const displacementPercent=relativeChange(coarse.structural.solver.maxDisplacementMm,fine.structural.solver.maxDisplacementMm);
 const temperatureRisePercent=relativeChange(coarse.thermal.maxC-baseTemperatureC,fine.thermal.maxC-baseTemperatureC);
 const temperatureAbsoluteC=Math.abs(coarse.thermal.maxC-fine.thermal.maxC);
 const blockers:string[]=[];
 if(serviceLimitBlockers(coarse,{}).length||serviceLimitBlockers(fine,{}).length)blockers.push("SERVICE_NUMERICAL_CHECK");
 if(![stressPercent,displacementPercent,temperatureRisePercent,temperatureAbsoluteC].every(Number.isFinite))blockers.push("MESH_SENSITIVITY_UNAVAILABLE");
 if(stressPercent>limits.stressPercent)blockers.push("MESH_STRESS_SENSITIVE");
 if(displacementPercent>limits.displacementPercent)blockers.push("MESH_DISPLACEMENT_SENSITIVE");
 if(temperatureRisePercent>limits.temperatureRisePercent&&temperatureAbsoluteC>limits.temperatureAbsoluteC)blockers.push("MESH_TEMPERATURE_SENSITIVE");
 return {stressPercent,displacementPercent,temperatureRisePercent,temperatureAbsoluteC,blockers,withinSelectedTolerance:blockers.length===0};
}
export function refinedServiceInputs(inputs:CadServiceInputs){
 validateCadServiceInputs(inputs);
 const structural=Math.min(12,inputs.structural.resolution+2),thermal=Math.min(24,Math.max(inputs.thermal.resolution+2,Math.ceil(inputs.thermal.resolution*1.5)));
 if(structural<=inputs.structural.resolution||thermal<=inputs.thermal.resolution)throw Error("Choose starting resolutions below both solver maxima (12 structural, 24 thermal).");
 return {structural:{...inputs.structural,resolution:structural},thermal:{...inputs.thermal,resolution:thermal}};
}
export async function evaluateCadMeshSensitivity(part:CadPart,inputs:CadServiceInputs,limits:MeshSensitivityLimits,existingCoarse?:ServiceSummary){
 validateMeshSensitivityLimits(limits);
 const refined=refinedServiceInputs(inputs);
 const coarse=existingCoarse??await solveCadServiceRevision(part,inputs),fine=await solveCadServiceRevision(part,refined);
 const assessment=assessMeshSensitivity(coarse,fine,inputs.thermal.baseTemperatureC,limits);
 return {schema:1 as const,modelScope:"research-not-qualified",inputs,refinedInputs:refined,limits:{...limits},coarse,fine,assessment,limitation:"Two-resolution sensitivity only, not proof of convergence or validation. Relative changes use the larger magnitude as denominator; temperature is measured above prescribed base temperature with an absolute-change allowance. Peak stress at idealized clamped edges may be singular. No physical safety or manufacturing approval."};
}

import {validateCadServiceInputs,solveCadServiceRevision,type CadServiceInputs} from "./cad-service-comparison";
import type {MeshSensitivityLimits} from "./cad-mesh-sensitivity";
export type ServiceLimits={maxStressMPa?:number;maxDisplacementMm?:number;maxTemperatureC?:number};
export type VariantServiceConstraints={inputs:CadServiceInputs;limits:ServiceLimits;meshSensitivity?:MeshSensitivityLimits};
export type ServiceSummary=Awaited<ReturnType<typeof solveCadServiceRevision>>;
export function validateVariantServiceConstraints(value:VariantServiceConstraints){
 validateCadServiceInputs(value.inputs);
 const {maxStressMPa:s,maxDisplacementMm:d,maxTemperatureC:t}=value.limits;
 if(s===undefined&&d===undefined&&t===undefined)throw Error("Specify at least one numerical service limit.");
 if(s!==undefined&&(!Number.isFinite(s)||s<=0)||d!==undefined&&(!Number.isFinite(d)||d<=0)||t!==undefined&&(!Number.isFinite(t)||t< -273.15))throw Error("Invalid numerical service limit.");
}
export function serviceLimitBlockers(summary:ServiceSummary,limits:ServiceLimits):string[]{
 const s=summary.structural.solver,t=summary.thermal.solver;
 const required=[s.maxVonMisesMPa,s.maxDisplacementMm,summary.thermal.maxC,s.relativeResidual,t.relativeResidual,s.relativeForceImbalance,t.relativeEnergyImbalance];
 if(required.some(v=>typeof v!=="number"||!Number.isFinite(v))||s.relativeResidual>1e-8||t.relativeResidual>1e-8||Math.abs(s.relativeForceImbalance!)>1e-4||Math.abs(t.relativeEnergyImbalance)>1e-4)return ["SERVICE_NUMERICAL_CHECK"];
 const blockers:string[]=[];
 if(limits.maxStressMPa!==undefined&&s.maxVonMisesMPa>limits.maxStressMPa)blockers.push("SERVICE_STRESS_LIMIT");
 if(limits.maxDisplacementMm!==undefined&&s.maxDisplacementMm>limits.maxDisplacementMm)blockers.push("SERVICE_DISPLACEMENT_LIMIT");
 if(limits.maxTemperatureC!==undefined&&summary.thermal.maxC>limits.maxTemperatureC)blockers.push("SERVICE_TEMPERATURE_LIMIT");
 return blockers;
}

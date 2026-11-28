import {verifiedCadExport} from "./cad-mesh-verification";
import type {CadPart} from "./native-cad-part";
import {validateServiceSetup,type ServiceSetup} from "./service-load";
import {solvePartStructural} from "./voxel-structural";
import {solvePartThermal,type ThermalInput} from "./voxel-thermal";
export type CadServiceInputs={structural:ServiceSetup;thermal:ThermalInput};
export function validateCadServiceInputs(inputs:CadServiceInputs){
 validateServiceSetup(inputs.structural);
 const s=inputs.structural,t=inputs.thermal;
 if(Math.abs(s.forceXN)+Math.abs(s.forceYN??0)+Math.abs(s.forceZN)===0)throw Error("Specify a nonzero service force.");
 if(![t.conductivityWmK,t.baseTemperatureC,t.topFluxWm2,t.resolution].every(Number.isFinite)||t.conductivityWmK<=0||t.conductivityWmK>10000||t.baseTemperatureC< -273.15||t.topFluxWm2<0||t.topFluxWm2>1e8||!Number.isInteger(t.resolution)||t.resolution<6||t.resolution>24)throw Error("Invalid steady conduction inputs.");
}
export async function solveCadServiceRevision(part:CadPart,inputs:CadServiceInputs){
 validateCadServiceInputs(inputs);
 const {stl,verification}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl),buffer=bytes.buffer as ArrayBuffer;
 const sourceSha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const rotation={x:0,y:0,z:0};
 const structural=solvePartStructural(buffer,rotation,1,inputs.structural);
 const thermal=solvePartThermal(buffer,rotation,1,inputs.thermal);
 return {sourceSha256,nominalVolumeMm3:verification.nominalVolumeMm3,structural:{solver:structural.solver,mesh:structural.mesh,assessment:structural.assessment,limitations:structural.limitations},thermal:{minC:thermal.min,maxC:thermal.max,solver:thermal.solver,mesh:thermal.mesh,limitations:thermal.limitations}};
}
export async function compareCadService(baseline:CadPart,candidate:CadPart,inputs:CadServiceInputs){
 const applied={structural:{...inputs.structural},thermal:{...inputs.thermal}};
 validateCadServiceInputs(applied);
 const before=await solveCadServiceRevision(baseline,applied),after=await solveCadServiceRevision(candidate,applied);
 return {schema:1 as const,modelScope:"research-not-qualified",coordinateFrame:"original-part",inputs:applied,before,after,delta:{maxStressMPa:after.structural.solver.maxVonMisesMPa-before.structural.solver.maxVonMisesMPa,maxDisplacementMm:after.structural.solver.maxDisplacementMm-before.structural.solver.maxDisplacementMm,maxTemperatureC:after.thermal.maxC-before.thermal.maxC,heatInputW:after.thermal.solver.heatInputW-before.thermal.solver.heatInputW},limitation:"Independent linear-elastic service and steady-conduction research models, not coupled thermomechanics or LPBF process simulation. Identical input resolution counts do not guarantee identical voxel sizes or mesh convergence. Extreme-face loads and heat flux may act over different areas after redesign. No defect, fatigue, strength or certification conclusion."};
}

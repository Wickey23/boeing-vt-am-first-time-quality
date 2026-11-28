import {verifiedCadExport} from "./cad-mesh-verification";
import type {CadPart} from "./native-cad-part";
import {validateServiceSetup,type ServiceSetup} from "./service-load";
import {voxelizePart,solveVoxelSystem,type ThermalInput} from "./voxel-thermal";
import {elasticSolve} from "./voxel-structural";
export type ThermoelasticInputs={structural:ServiceSetup;thermal:ThermalInput;expansionPerK:number;stressFreeTemperatureC:number};
export function validateThermoelasticInputs(i:ThermoelasticInputs){
 validateServiceSetup(i.structural);
 const t=i.thermal;
 if(t.resolution!==i.structural.resolution)throw Error("Thermal and elastic resolution must match for direct cell-wise coupling.");
 if(!Number.isFinite(t.conductivityWmK)||t.conductivityWmK<=0||t.conductivityWmK>10000||!Number.isFinite(t.baseTemperatureC)||t.baseTemperatureC< -273.15||!Number.isFinite(t.topFluxWm2)||t.topFluxWm2<0||t.topFluxWm2>1e8)throw Error("Invalid steady thermal boundary inputs.");
 if(!Number.isFinite(i.expansionPerK)||i.expansionPerK<0||i.expansionPerK>.001||!Number.isFinite(i.stressFreeTemperatureC)||i.stressFreeTemperatureC< -273.15)throw Error("Invalid coefficient of expansion or stress-free reference temperature.");
}
export async function solveCadThermoelastic(part:CadPart,input:ThermoelasticInputs){
 validateThermoelasticInputs(input);
 const {stl,verification}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl);
 const sourceSha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const mesh=voxelizePart(bytes.buffer as ArrayBuffer,{x:0,y:0,z:0},1,input.structural.resolution);
 const thermal=solveVoxelSystem(mesh.cells,mesh.h,input.thermal);
 const strain=thermal.temperature.map(t=>input.expansionPerK*(t-input.stressFreeTemperatureC));
 const combined=elasticSolve(mesh.cells,mesh.h,input.structural,strain);
 const mechanical=elasticSolve(mesh.cells,mesh.h,input.structural);
 const summarize=(r:ReturnType<typeof elasticSolve>)=>({maxVonMisesMPa:r.maxVonMisesMPa,maxDisplacementMm:r.maxDisplacementMm,relativeResidual:r.relativeResidual,relativeForceImbalance:r.relativeForceImbalance,absoluteForceImbalanceN:r.absoluteForceImbalanceN,forceNormalizationN:r.forceNormalizationN,thermalForceScaleN:r.thermalForceScaleN,appliedForceN:r.appliedForceN,reactionForceN:r.reactionForceN});
 const combinedSummary=summarize(combined),mechanicalSummary=summarize(mechanical);
 if(![combinedSummary,mechanicalSummary].every(r=>Number.isFinite(r.relativeResidual)&&r.relativeResidual<=1e-8&&Number.isFinite(r.relativeForceImbalance)&&r.relativeForceImbalance<=1e-4&&Number.isFinite(r.maxVonMisesMPa)&&Number.isFinite(r.maxDisplacementMm))||!Number.isFinite(thermal.relativeEnergyImbalance)||thermal.relativeEnergyImbalance>1e-4)throw Error("Numerical equilibrium or energy check failed. Thermoelastic results withheld.");
 return {schema:1 as const,engine:"voxel-steady-thermoelastic-0.1",modelScope:"research-not-qualified",sourceSha256,inputs:{structural:{...input.structural},thermal:{...input.thermal},expansionPerK:input.expansionPerK,stressFreeTemperatureC:input.stressFreeTemperatureC},nominalVolumeMm3:verification.nominalVolumeMm3,mesh:{cells:mesh.cells.length,cellSizeMm:mesh.h,nodes:combined.nodes,tetrahedra:combined.tetrahedra},thermal:{minC:Math.min(...thermal.temperature),maxC:Math.max(...thermal.temperature),relativeResidual:thermal.relativeResidual,relativeEnergyImbalance:thermal.relativeEnergyImbalance,heatInputW:thermal.heatInputW,reactionHeatW:thermal.reactionHeatW,minEigenstrain:Math.min(...strain),maxEigenstrain:Math.max(...strain)},mechanical:mechanicalSummary,combined:combinedSummary,delta:{maxVonMisesMPa:combined.maxVonMisesMPa-mechanical.maxVonMisesMPa,maxDisplacementMm:combined.maxDisplacementMm-mechanical.maxDisplacementMm},limitation:"One-way steady conduction to small-strain linear elasticity on identical occupied voxels; isotropic constant thermal expansion and elastic properties, idealized extreme-face clamp. Thermal eigenstrain limited to 1% as a preliminary model guard. Difference of maxima is not a thermal-only stress field. Thermal equilibrium and force balance are numerical checks, not experimental validation or mesh convergence. No plasticity, transient deposition, stress relaxation, residual manufacturing stress or print distortion."};
}
export async function compareCadThermoelastic(baseline:CadPart,candidate:CadPart,input:ThermoelasticInputs){
 const before=await solveCadThermoelastic(baseline,input),after=await solveCadThermoelastic(candidate,input);
 return {schema:1 as const,before,after,delta:{combinedStressMPa:after.combined.maxVonMisesMPa-before.combined.maxVonMisesMPa,combinedDisplacementMm:after.combined.maxDisplacementMm-before.combined.maxDisplacementMm,steadyTemperatureC:after.thermal.maxC-before.thermal.maxC},limitation:before.limitation+" Different voxel sizes and boundary areas can affect revision comparisons."};
}

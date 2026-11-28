import type {CadPart} from "./native-cad-part";
import {verifiedCadExport} from "./cad-mesh-verification";
import {simulateLpbfTransient,validateLpbfInputs,type LpbfInputs,type LpbfResult} from "./lpbf-transient";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
export function validateProcessComparison(inputs:LpbfInputs,settings:CadPreflightSettings){
 validateLpbfInputs(inputs);
 if([settings.rotationDeg.x,settings.rotationDeg.y,settings.rotationDeg.z].some(v=>v!==0))throw Error("Uniform slab process comparison requires zero build rotation (original CAD Z).");
 if(settings.layerHeightMm!==undefined&&Math.abs(settings.layerHeightMm-inputs.layerThicknessMm)>1e-9)throw Error("Match preflight layer pitch and process layer thickness before comparison.");
}
export function processThermalBlockers(result:Pick<LpbfResult,"summary">){
 const s=result.summary;
 const blockers:string[]=[];
 if(![s.peakSolidTemperatureC,s.relativeEnergyImbalance,s.elapsedSeconds,s.absorbedEnergyJ].every(Number.isFinite)||s.relativeEnergyImbalance>1e-4)blockers.push("PROCESS_NUMERICAL_CHECK");
 if(s.exceedsSolidus)blockers.push("PROCESS_MODEL_OUTSIDE_SOLID_STATE_RANGE");
 return blockers;
}
export async function solveCadProcessThermal(part:CadPart,inputs:LpbfInputs,onProgress?:(done:number,total:number)=>void){
 const {stl,verification}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl);
 const sourceSha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const result=simulateLpbfTransient(bytes.buffer as ArrayBuffer,1,inputs,onProgress);
 const blockers=processThermalBlockers(result);
 return {sourceSha256,engine:result.engine,inputs:result.inputs,mesh:result.mesh,summary:result.summary,nominalVolumeMm3:verification.nominalVolumeMm3,voxelVolumeErrorPercent:100*(result.mesh.voxelVolumeMm3/verification.nominalVolumeMm3-1),slabHistory:result.frames.map(({field,...frame})=>frame),blockers,limitations:result.limitations};
}
export async function compareCadProcessThermal(baseline:CadPart,candidate:CadPart,inputs:LpbfInputs,settings:CadPreflightSettings,onProgress?:(stage:string,done:number,total:number)=>void){
 validateProcessComparison(inputs,settings);
 const before=await solveCadProcessThermal(baseline,inputs,(d,t)=>onProgress?.("Baseline",d,t));
 const after=await solveCadProcessThermal(candidate,inputs,(d,t)=>onProgress?.("Candidate",d,t));
 const withinModelRange=before.blockers.length===0&&after.blockers.length===0;
 return {schema:1 as const,modelScope:"research-not-qualified",inputs:{...inputs},rotationDeg:{x:0,y:0,z:0},before,after,withinModelRange,delta:{modeledDurationSeconds:after.summary.elapsedSeconds-before.summary.elapsedSeconds,absorbedEnergyJ:after.summary.absorbedEnergyJ-before.summary.absorbedEnergyJ,peakTemperatureC:withinModelRange?after.summary.peakSolidTemperatureC-before.summary.peakSolidTemperatureC:null},limitation:"Uniform heat deposition in coarse virtual slabs, original CAD Z only. Identical resolution counts may give different voxel sizes. A solidus excursion withholds temperature comparisons; numerical balance is not physical validation. Duration is modeled, not a slicer estimate. No prediction of actual melt pools, defects, residual stress or distortion."};
}

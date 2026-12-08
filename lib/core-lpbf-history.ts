import {simulateLpbfTransient,LPBF_DEMO_INPUTS,type LpbfInputs,type LpbfResult} from "./lpbf-transient";
import {auditSTL} from "./stl-mesh-audit";
import type {CoreProcessEvidence} from "./core-lpbf-study";
export const CORE_HISTORY_NOTICE="Unvalidated LPBF-inspired transient solid conduction. Coarse virtual slabs receive spatially uniform effective laser energy; no true moving beam, phase change, powder, supports or residual stress. Slab timeline is not individual physical layers.";
export const coreHistoryDefaults=(layerThicknessMm:number):LpbfInputs=>({...LPBF_DEMO_INPUTS,layerThicknessMm,absorbedFraction:.01,recoatSecondsPerLayer:.1,resolution:8});
export function useProcessInputs(input:LpbfInputs,p:CoreProcessEvidence):LpbfInputs{
 const s=p.input;return {...input,laserPowerW:s.powerW,scanSpeedMmS:s.speedMmS,hatchSpacingMm:s.hatchMm,layerThicknessMm:s.layerMm,plateTemperatureC:s.preheatC,conductivityWmK:s.conductivity,densityKgM3:s.density,specificHeatJKgK:s.heatCapacity};
}
export type CoreHistoryEvidence={identity:string;sourceSha256:string;candidateId:string;rotation:{x:number;y:number;z:number};unitScale:number;result:LpbfResult;volumeDeviation:number;notice:string;provenance:"HYPOTHETICAL_TRANSIENT_SOLID_MODEL"};
export function calculateCoreHistory(bytes:ArrayBuffer,scale:number,rotation:{x:number;y:number;z:number},input:LpbfInputs,progress?:(done:number,total:number)=>void){
 const audit=auditSTL(bytes,scale);
 if(typeof audit.solidVolumeMm3!=="number"||audit.solidVolumeMm3<=0||audit.findings.some(f=>f.level==="blocker"))throw Error("A valid enclosed STL is required.");
 const result=simulateLpbfTransient(bytes,scale,input,progress,rotation);
 const volumeDeviation=Math.abs(result.mesh.voxelVolumeMm3-audit.solidVolumeMm3)/audit.solidVolumeMm3;
 if(!Number.isFinite(volumeDeviation)||volumeDeviation>.15)throw Error("Voxel volume differs from the source by more than 15%. Refine the mesh; thin features may be unresolved.");
 if(!Number.isFinite(result.summary.relativeEnergyImbalance)||result.summary.relativeEnergyImbalance>1e-4||!result.frames.length||result.frames.some(f=>!Number.isFinite(f.timeSeconds)||!Number.isFinite(f.minC)||!Number.isFinite(f.maxC)||!f.field.values.every(Number.isFinite)))throw Error("Numerical checks failed; no transient evidence issued.");
 return {result,volumeDeviation};
}

import type {CadPart} from "./native-cad-part";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
import {verifiedCadExport} from "./cad-mesh-verification";
import {validateProcessComparison} from "./cad-process-thermal-comparison";
import {simulateMovingSource,validateMovingInputs,type MovingInputs} from "./lpbf-moving-source";
import {generateOccupiedVoxelScan} from "./lpbf-occupied-voxel-scan";
export async function solveCadMovingThermal(part:CadPart,inputs:MovingInputs,progress?:(done:number,total:number)=>void){
 validateMovingInputs(inputs);
 const {stl,verification}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl),buffer=bytes.buffer as ArrayBuffer;
 const sourceSha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const scan=await generateOccupiedVoxelScan(buffer,inputs);
 const result=simulateMovingSource(buffer,1,inputs,progress,scan.plan,1,undefined,"generated-voxel");
 return {sourceSha256,engine:result.engine,scan,mesh:result.mesh,summary:result.summary,numerics:result.numerics,nominalVolumeMm3:verification.nominalVolumeMm3,history:result.frames.map(({field,...f})=>f),limitations:result.limitations};
}
export async function compareCadMovingThermal(baseline:CadPart,candidate:CadPart,inputs:MovingInputs,settings:CadPreflightSettings,progress?:(stage:string,done:number,total:number)=>void){
 validateProcessComparison(inputs,settings);validateMovingInputs(inputs);
 const before=await solveCadMovingThermal(baseline,inputs,(d,t)=>progress?.("Baseline",d,t));
 const after=await solveCadMovingThermal(candidate,inputs,(d,t)=>progress?.("Candidate",d,t));
 return {schema:1 as const,modelScope:"research-not-qualified",inputs:{...inputs},rotationDeg:{x:0,y:0,z:0},before,after,delta:{poweredDistanceMm:after.scan.poweredDistanceMm-before.scan.poweredDistanceMm,elapsedSeconds:after.summary.elapsedSeconds-before.summary.elapsedSeconds,absorbedEnergyJ:after.summary.absorbedEnergyJ-before.summary.absorbedEnergyJ},limitation:"Generated geometry-specific voxel raster, not physical hatch spacing or a machine program. Mesh pitch and beam broadening can differ between revisions. Temperature and equilibrium phase indicators are diagnostics only; no temperature-based design ranking or defect prediction."};
}

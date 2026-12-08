import {simulateLpbfTransient,validateLpbfInputs,LPBF_DEMO_INPUTS,type LpbfInputs,type LpbfResult} from "./lpbf-transient";
import {voxelizePart} from "./voxel-thermal";
import {auditSTL} from "./stl-mesh-audit";
import type {CoreProcessEvidence} from "./core-lpbf-study";
export const CORE_HISTORY_NOTICE="Unvalidated LPBF-inspired transient solid conduction. Coarse virtual slabs receive spatially uniform effective laser energy; no true moving beam, phase change, powder, supports or residual stress. Slab timeline is not individual physical layers.";
export const coreHistoryDefaults=(layerThicknessMm:number):LpbfInputs=>({...LPBF_DEMO_INPUTS,layerThicknessMm,absorbedFraction:.01,recoatSecondsPerLayer:.1,resolution:8});
export function useProcessInputs(input:LpbfInputs,p:CoreProcessEvidence):LpbfInputs{
 const s=p.input;return {...input,laserPowerW:s.powerW,scanSpeedMmS:s.speedMmS,hatchSpacingMm:s.hatchMm,layerThicknessMm:s.layerMm,plateTemperatureC:s.preheatC,conductivityWmK:s.conductivity,densityKgM3:s.density,specificHeatJKgK:s.heatCapacity};
}
export type CoreHistoryEvidence={identity:string;sourceSha256:string;candidateId:string;rotation:{x:number;y:number;z:number};unitScale:number;result:LpbfResult;volumeDeviation:number;notice:string;provenance:"HYPOTHETICAL_TRANSIENT_SOLID_MODEL"};
/** Select a bounded geometry representation before performing expensive heat integration.
 * A global volume match is a screening gate, not evidence of local mesh convergence. */
export function selectCoreHistoryResolution(bytes:ArrayBuffer,scale:number,rotation:{x:number;y:number;z:number},input:LpbfInputs,maxResolution=16){
 validateLpbfInputs(input);
 if(bytes.byteLength>2*1024*1024)throw Error("Transient research worker limited to 2 MB STL meshes.");
 const audit=auditSTL(bytes,scale);
 if(typeof audit.solidVolumeMm3!=="number"||audit.solidVolumeMm3<=0||audit.findings.some(f=>f.level==="blocker"))throw Error("A valid enclosed STL is required.");
 if(audit.triangles>6000)throw Error("Transient research worker limited to 6,000 STL triangles.");
 const sourceVolume=audit.solidVolumeMm3;
 let best=Infinity,reason="No connected mesh met the geometry checks.";
 for(let resolution=input.resolution;resolution<=Math.min(16,maxResolution);resolution++){
  let mesh:ReturnType<typeof voxelizePart>;
  try{mesh=voxelizePart(bytes,rotation,scale,resolution);}catch(e){reason=e instanceof Error?e.message:"Voxelization failed.";continue;}
  const {cells,h}=mesh;
  const deviation=Math.abs(cells.length*h**3-sourceVolume)/sourceVolume;
  best=Math.min(best,deviation);
  if(!Number.isFinite(deviation)||deviation>.15||cells.length>5000||cells.length===0)continue;
  const z0=Math.min(...cells.map(c=>c[2]));
  if(!cells.some(c=>c[2]>z0)){reason="At least two occupied thermal slabs are required.";continue;}
  const keys=new Set(cells.map(c=>c.join(","))),visited=new Set<string>(),queue=cells.filter(c=>c[2]===z0);
  for(const c of queue)visited.add(c.join(","));
  for(let i=0;i<queue.length;i++){
   const [x,y,z]=queue[i];
   const adjacent:[number,number,number][]=[[x+1,y,z],[x-1,y,z],[x,y+1,z],[x,y-1,z],[x,y,z+1],[x,y,z-1]];
   for(const n of adjacent){const key=n.join(",");if(keys.has(key)&&!visited.has(key)){visited.add(key);queue.push(n);}}
  }
  if(visited.size!==cells.length){reason="Thermal voxels are not connected to the build-plate footprint. Add/verify supports.";continue;}
  return {resolution,volumeDeviation:deviation,sourceVolume};
 }
 throw Error(best>.15?"Voxel volume differs from the source by more than 15% at available resolutions. "+(Number.isFinite(best)?"Best volume difference: "+(100*best).toFixed(1)+"%. ":"")+"Thin features may be unresolved; a finer or conforming mesh is required.":reason);
}
export function calculateCoreHistory(bytes:ArrayBuffer,scale:number,rotation:{x:number;y:number;z:number},input:LpbfInputs,progress?:(done:number,total:number)=>void,maxResolution=16){
 const selected=selectCoreHistoryResolution(bytes,scale,rotation,input,maxResolution);
 const result=simulateLpbfTransient(bytes,scale,{...input,resolution:selected.resolution},progress,rotation);
 const volumeDeviation=Math.abs(result.mesh.voxelVolumeMm3-selected.sourceVolume)/selected.sourceVolume;
 if(!Number.isFinite(volumeDeviation)||volumeDeviation>.15)throw Error("Voxel volume differs from the source by more than 15%. Refine the mesh; thin features may be unresolved.");
 if(!Number.isFinite(result.summary.relativeEnergyImbalance)||result.summary.relativeEnergyImbalance>1e-4||!result.frames.length||result.frames.some(f=>!Number.isFinite(f.timeSeconds)||!Number.isFinite(f.minC)||!Number.isFinite(f.maxC)||!f.field.values.every(Number.isFinite)))throw Error("Numerical checks failed; no transient evidence issued.");
 return {result,volumeDeviation};
}

import {elasticSolve} from "./voxel-structural";
import {voxelizePart,projectVoxelValues} from "./voxel-thermal";
import type {CoreHistoryEvidence} from "./core-lpbf-history";
export const DEFORMATION_NOTICE="One-way, quasi-static, small-strain thermoelastic response of active solid voxels at one completed virtual slab, clamped at the base plane. Not accumulated residual stress, plastic strain, permanent curling, physical layer timing, or a validated recoater collision prediction. Surface colors are nearest-cell averages on undeformed STL.";
export type DeformationInput={youngModulusMPa:number;poissonRatio:number;expansionPerK:number;stressFreeC:number;clearanceMm:number};
export type CoreDeformationEvidence=ReturnType<typeof solveCoreDeformation>;
export function solveCoreDeformation(bytes:ArrayBuffer,history:CoreHistoryEvidence,frameIndex:number,input:DeformationInput){
 const {result,rotation,unitScale}=history;
 if(!Number.isInteger(frameIndex)||frameIndex<0||frameIndex>=result.frames.length)throw Error("Select an available virtual slab.");
 const frame=result.frames[frameIndex],snapshot=frame.cellSnapshot,sourceCells=result.occupiedCells;
 if(!snapshot||!sourceCells)throw Error("Recalculate thermal history to obtain internal cell states.");
 if(result.frames.slice(0,frameIndex+1).some(f=>f.aboveSolidus))throw Error("Thermal history crosses the assumed solidus before or at this slab; linear thermoelastic response withheld.");
 if(result.inputs.resolution>12||history.volumeDeviation>.10||result.summary.relativeEnergyImbalance>1e-4)throw Error("Thermoelastic coupling requires thermal resolution ≤12, source volume deviation ≤10%, and energy balance ≤1e-4.");
 if(!Number.isFinite(input.youngModulusMPa)||input.youngModulusMPa<=0||input.youngModulusMPa>1e7||!Number.isFinite(input.poissonRatio)||input.poissonRatio<=-1||input.poissonRatio>=.49||!Number.isFinite(input.expansionPerK)||input.expansionPerK<0||input.expansionPerK>.001||!Number.isFinite(input.stressFreeC)||input.stressFreeC< -273.15||!Number.isFinite(input.clearanceMm)||input.clearanceMm<=0)throw Error("Invalid elastic properties, stress-free temperature or clearance.");
 const mesh=voxelizePart(bytes,rotation,unitScale,result.inputs.resolution);
 if(mesh.cells.length!==sourceCells.length||Math.abs(mesh.h-result.mesh.cellSizeMm)>1e-8||mesh.cells.some((c,i)=>c.some((v,j)=>v!==sourceCells[i][j])))throw Error("Thermal and mechanical voxel identities differ.");
 const ids=snapshot.activeIndices,temps=snapshot.temperatureC;
 if(!ids.length||ids.length!==temps.length||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||i<0||i>=mesh.cells.length)||temps.some(t=>!Number.isFinite(t)))throw Error("Invalid active thermal snapshot.");
 const cells=ids.map(i=>mesh.cells[i]),strain=temps.map(t=>input.expansionPerK*(t-input.stressFreeC));
 const mechanical=elasticSolve(cells,mesh.h,{youngModulusMPa:input.youngModulusMPa,poissonRatio:input.poissonRatio,forceXN:0,forceYN:0,forceZN:0,resolution:result.inputs.resolution,fixedFace:"z-min"},strain);
 if(!Number.isFinite(mechanical.relativeForceImbalance)||mechanical.relativeForceImbalance>1e-4||mechanical.relativeResidual>1e-8||!Number.isFinite(mechanical.maxDisplacementMm)||!Number.isFinite(mechanical.maxVonMisesMPa))throw Error("Thermoelastic numerical equilibrium check failed.");
 const top=Math.max(...mechanical.nodeCoordinates.map(p=>p[2]));
 const topUpwardMm=Math.max(0,...mechanical.displacement.filter((_,i)=>Math.abs(mechanical.nodeCoordinates[i][2]-top)<1e-8).map(v=>v[2]));
 const project=(values:number[])=>{const full=mesh.cells.map(()=>0);ids.forEach((id,i)=>full[id]=values[i]);return projectVoxelValues(mesh,full);};
 const stress={values:project(mechanical.cellStress),min:Math.min(...mechanical.cellStress),max:Math.max(...mechanical.cellStress),units:"MPa" as const};
 const displacement={values:project(mechanical.cellDisplacement),min:Math.min(...mechanical.cellDisplacement),max:Math.max(...mechanical.cellDisplacement),units:"mm" as const};
 return {identity:history.identity,sourceSha256:history.sourceSha256,candidateId:history.candidateId,frameIndex,timeSeconds:frame.timeSeconds,cutHeightMm:frame.zMm,input:{...input},stress,displacement,mesh:{cells:cells.length,nodes:mechanical.nodes,tetrahedra:mechanical.tetrahedra,cellSizeMm:mesh.h},solver:{relativeResidual:mechanical.relativeResidual,relativeForceImbalance:mechanical.relativeForceImbalance,maxVonMisesMPa:mechanical.maxVonMisesMPa,maxDisplacementMm:mechanical.maxDisplacementMm},topUpwardMm,clearanceStatus:topUpwardMm>input.clearanceMm?"EXCEEDS_DECLARED_CLEARANCE":"WITHIN_MODEL_CLEARANCE",notice:DEFORMATION_NOTICE,provenance:"HYPOTHETICAL_QUASI_STATIC_THERMOELASTIC" as const};
}

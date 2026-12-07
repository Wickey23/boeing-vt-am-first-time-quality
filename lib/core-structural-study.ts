import {auditSTL} from "./stl-mesh-audit";
import {voxelizePart} from "./voxel-thermal";
import {solvePartStructural,type StructuralField} from "./voxel-structural";
import {validateServiceSetup,type ServiceSetup} from "./service-load";
export type CoreStructuralEvidence={identity:string;sourceSha256:string;field:StructuralField;volumeDeviation:number;provenance:"HYPOTHETICAL_SERVICE_LOAD";notice:string};
export const CORE_STRUCTURAL_NOTICE="Simplified service-load linear elastic FEM in original STL axes. Fixed extreme voxel plane, distributed force on opposite plane. No fatigue, buckling, manufacturing residual stress, plasticity, or qualified load-bearing decision.";
export function solveCoreStructural(bytes:ArrayBuffer,scale:number,input:ServiceSetup){
 validateServiceSetup(input);
 const audit=auditSTL(bytes,scale),mesh=voxelizePart(bytes,{x:0,y:0,z:0},scale,input.resolution);
 const nominal=audit.solidVolumeMm3;if(typeof nominal!=="number"||nominal<=0)throw Error("No valid enclosed source volume.");
 const volumeDeviation=Math.abs(mesh.cells.length*mesh.h**3-nominal)/nominal;
 if(volumeDeviation>.10)throw Error("Voxel volume differs from source STL by more than 10%; this coarse structural mesh is unsuitable. Refine or use a conforming structural model.");
 const field=solvePartStructural(bytes,{x:0,y:0,z:0},scale,input);
 if(!Number.isFinite(field.solver.relativeForceImbalance)||field.solver.relativeForceImbalance!>1e-4||field.solver.relativeResidual>1e-8||!Number.isFinite(field.solver.maxVonMisesMPa)||!Number.isFinite(field.solver.maxDisplacementMm))throw Error("Structural numerical equilibrium check failed.");
 return {field,volumeDeviation};
}

import {cadPartStl,cadPartMetrics,type CadPart} from "./native-cad-part";
import {auditSTL,type MeshAudit} from "./stl-mesh-audit";
export const CAD_VOLUME_RELATIVE_TOLERANCE=.01;
export type CadMeshVerification={mesh:MeshAudit;nominalVolumeMm3:number;relativeVolumeError:number;pass:boolean;reasons:string[]};
/** Geometry integrity only; never a strength, printability or certification result. */
export function verifyCadMesh(stl:string,nominalVolumeMm3:number):CadMeshVerification{
 if(!Number.isFinite(nominalVolumeMm3)||nominalVolumeMm3<=0)throw Error("Nominal CAD volume must be positive.");
 const bytes=new TextEncoder().encode(stl);
 const mesh=auditSTL(bytes.buffer as ArrayBuffer,1),reasons:string[]=[];
 if(mesh.triangles<4)reasons.push("Insufficient solid triangles.");
 if(mesh.openEdges!==0)reasons.push("Mesh has open boundary edges.");
 if(mesh.nonManifoldEdges!==0)reasons.push("Mesh is nonmanifold or inconsistently oriented.");
 if(mesh.degenerateTriangles)reasons.push("Mesh has zero-area or collapsed triangles.");
 if(mesh.nonManifoldVertices)reasons.push("Mesh has nonmanifold vertex neighborhoods.");
 if(mesh.intersectionScreen?.status==="intersection")reasons.push("Nonadjacent mesh triangles intersect or touch.");
 if(mesh.intersectionScreen?.status==="budget-exceeded")reasons.push("Intersection screening exceeded its work budget.");
 if(mesh.disconnectedShells!==1)reasons.push("Expected exactly one connected solid shell.");
 const volume=mesh.solidVolumeMm3;
 const relativeVolumeError=typeof volume==="number"&&Number.isFinite(volume)&&volume>0?Math.abs(volume-nominalVolumeMm3)/nominalVolumeMm3:Infinity;
 if(relativeVolumeError>CAD_VOLUME_RELATIVE_TOLERANCE)reasons.push("Mesh volume is unavailable or differs from nominal CAD volume by more than 1%.");
 return {mesh,nominalVolumeMm3,relativeVolumeError,pass:reasons.length===0,reasons};
}
export function verifiedCadExport(part:CadPart){
 const stl=cadPartStl(part),verification=verifyCadMesh(stl,cadPartMetrics(part).volumeMm3);
 if(!verification.pass)throw Error("CAD geometry verification failed: "+verification.reasons.join(" "));
 return {stl,verification};
}

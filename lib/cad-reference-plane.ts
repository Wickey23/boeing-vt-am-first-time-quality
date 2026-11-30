import {placePoint,validatePlacement,type Axis3,type Placement} from "./assembly-placement";
import {verifyCadMesh,verifiedCadExport} from "./cad-mesh-verification";
import type {CadPart} from "./native-cad-part";
export type SketchReference={kind:"XY"|"XZ"|"YZ"|"custom";originMm:Axis3;rotationDeg:Axis3};
export const XY_REFERENCE:SketchReference={kind:"XY",originMm:[0,0,0],rotationDeg:[0,0,0]};
const rotations={XY:[0,0,0],XZ:[90,0,0],YZ:[0,90,90]} as const;
export function readSketchReference(value:unknown):SketchReference{
 const v=value as SketchReference;
 if(!v||!["XY","XZ","YZ","custom"].includes(v.kind))throw Error("Invalid sketch reference plane.");
 const p=validatePlacement({translationMm:v.originMm,rotationDeg:v.rotationDeg});
 if(p.translationMm.some(n=>Math.abs(n)>1000))throw Error("Plane origin must be within ±1000 mm.");
 if(v.kind!=="custom"&&p.rotationDeg.some((n,i)=>n!==rotations[v.kind as keyof typeof rotations][i]))throw Error("Principal plane has invalid orientation.");
 return {kind:v.kind,originMm:p.translationMm,rotationDeg:p.rotationDeg};
}
export function principalReference(kind:"XY"|"XZ"|"YZ",originMm:Axis3=[0,0,0]):SketchReference{
 return readSketchReference({kind,originMm,rotationDeg:[...rotations[kind]]});
}
export function referencePlacement(ref:SketchReference):Placement{
 const p=readSketchReference(ref);return {translationMm:p.originMm,rotationDeg:p.rotationDeg};
}
export function referencePoint(ref:SketchReference,point:Axis3):Axis3{
 return placePoint(point,referencePlacement(ref));
}
/** Transform the verified local ASCII STL without changing triangle winding. Re-audit world geometry. */
export function exportReferenceBody(part:CadPart,reference:SketchReference){
 const frame=readSketchReference(reference),local=verifiedCadExport(part),placement=referencePlacement(frame);
 if(placement.translationMm.every(n=>n===0)&&placement.rotationDeg.every(n=>n===0))return local;
 const normalPlacement:Placement={translationMm:[0,0,0],rotationDeg:placement.rotationDeg};
 let vertices=0,normals=0;
 const stl=local.stl.replace(/(facet normal|vertex)\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)/g,(_,kind:string,x:string,y:string,z:string)=>{
  const p:Axis3=[Number(x),Number(y),Number(z)];if(p.some(v=>!Number.isFinite(v)))throw Error("Invalid local STL coordinate.");
  if(kind==="vertex")vertices++;else normals++;
  const q=placePoint(p,kind==="vertex"?placement:normalPlacement);
  return kind+" "+q.map(v=>Math.abs(v)<1e-12?0:v).join(" ");
 });
 if(vertices!==3*local.verification.mesh.triangles||normals!==local.verification.mesh.triangles)throw Error("Unexpected local STL format.");
 const verification=verifyCadMesh(stl,local.verification.nominalVolumeMm3);
 if(!verification.pass)throw Error("Placed body failed mesh verification: "+verification.reasons.join(" "));
 return {stl,verification};
}

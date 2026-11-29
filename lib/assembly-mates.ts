import {placePoint,validatePlacement,type Axis3,type Placement} from "./assembly-placement";
export type AssemblyMate={id:string;movingId:string;referenceId:string;kind:"point"|"axial-frame";movingPointMm:Axis3;referencePointMm:Axis3;offsetMm:number;twistDeg:number};
export type MateComponent={id:string;fixed:boolean;placement:Placement};
const zero:Axis3=[0,0,0];
const wrap=(angle:number)=>((angle+180)%360+360)%360-180;
function point(v:unknown):Axis3{
 if(!Array.isArray(v)||v.length!==3||v.some(n=>typeof n!=="number"||!Number.isFinite(n)||Math.abs(n)>100000))throw Error("Mate points must be finite local millimeter coordinates.");
 return [v[0],v[1],v[2]];
}
export function validateAssemblyMates(value:unknown,components:readonly MateComponent[]):AssemblyMate[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>12)throw Error("Invalid mate list.");
 const ids=new Set<string>(),movingIds=new Set<string>();
 return value.map(raw=>{
  if(!raw||typeof raw!=="object")throw Error("Invalid mate.");
  const m=raw as AssemblyMate;
  if(typeof m.id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(m.id)||ids.has(m.id)||movingIds.has(m.movingId))throw Error("Duplicate mate or more than one mate for a moving component.");
  const moving=components.find(c=>c.id===m.movingId),reference=components.find(c=>c.id===m.referenceId);
  if(!moving||!reference||moving===reference||moving.fixed||!reference.fixed)throw Error("Mate requires an unlocked moving component and a distinct fixed reference.");
  if(m.kind!=="point"&&m.kind!=="axial-frame")throw Error("Unsupported mate kind.");
  if(!Number.isFinite(m.offsetMm)||Math.abs(m.offsetMm)>100000||!Number.isFinite(m.twistDeg)||Math.abs(m.twistDeg)>360)throw Error("Invalid mate offset or twist.");
  if(m.kind==="point"&&(m.offsetMm!==0||m.twistDeg!==0))throw Error("Point coincidence requires zero offset and twist.");
  ids.add(m.id);movingIds.add(m.movingId);
  return {id:m.id,movingId:m.movingId,referenceId:m.referenceId,kind:m.kind,movingPointMm:point(m.movingPointMm),referencePointMm:point(m.referencePointMm),offsetMm:m.offsetMm,twistDeg:m.twistDeg};
 });
}
export function solveAssemblyMate(m:AssemblyMate,moving:MateComponent,reference:MateComponent){
 validateAssemblyMates([m],[moving,reference]);
 const rotationDeg:Axis3=m.kind==="point"?[...moving.placement.rotationDeg]:[reference.placement.rotationDeg[0],reference.placement.rotationDeg[1],wrap(reference.placement.rotationDeg[2]+m.twistDeg)];
 const refLocal:Axis3=[m.referencePointMm[0],m.referencePointMm[1],m.referencePointMm[2]+m.offsetMm];
 const target=placePoint(refLocal,reference.placement);
 const rotated=placePoint(m.movingPointMm,{translationMm:zero,rotationDeg});
 const placement=validatePlacement({translationMm:target.map((v,i)=>v-rotated[i]) as Axis3,rotationDeg});
 const actual=placePoint(m.movingPointMm,placement);
 const residualMm=Math.hypot(...actual.map((v,i)=>v-target[i]));
 if(!Number.isFinite(residualMm)||residualMm>1e-7)throw Error("Mate point residual exceeds numerical tolerance.");
 let axisResidual:number|null=null;
 if(m.kind==="axial-frame"){
  const a=placePoint([0,0,1],{translationMm:zero,rotationDeg}),b=placePoint([0,0,1],{translationMm:zero,rotationDeg:reference.placement.rotationDeg});
  axisResidual=Math.hypot(...a.map((v,i)=>v-b[i]));
  if(axisResidual>1e-9)throw Error("Mate axis alignment failed.");
 }
 return {placement,residualMm,axisResidual,targetMm:target,remainingDegreesOfFreedom:m.kind==="point"?3:0};
}

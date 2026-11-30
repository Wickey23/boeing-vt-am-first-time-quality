import {placePoint,validatePlacement,type Axis3,type Placement} from "./assembly-placement";
export type AssemblyMate={id:string;movingId:string;referenceId:string;kind:"point"|"axial-frame"|"revolute"|"slider";motionLimits?:[number,number];movingPointMm:Axis3;referencePointMm:Axis3;offsetMm:number;twistDeg:number};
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
  if(!["point","axial-frame","revolute","slider"].includes(m.kind))throw Error("Unsupported mate kind.");
  if(!Number.isFinite(m.offsetMm)||Math.abs(m.offsetMm)>100000||!Number.isFinite(m.twistDeg)||Math.abs(m.twistDeg)>360)throw Error("Invalid mate offset or twist.");
  if(m.kind==="point"&&(m.offsetMm!==0||m.twistDeg!==0))throw Error("Point coincidence requires zero offset and twist.");
  const motion=m.kind==="revolute"||m.kind==="slider";
  if(motion){
   const limits=m.motionLimits,cap=m.kind==="revolute"?360:100000,position=m.kind==="revolute"?m.twistDeg:m.offsetMm;
   if(!Array.isArray(limits)||limits.length!==2||!limits.every(n=>Number.isFinite(n)&&Math.abs(n)<=cap)||limits[0]>=limits[1]||position<limits[0]||position>limits[1])throw Error("Invalid joint travel limits or position.");
  }else if(m.motionLimits!==undefined)throw Error("Only motion joints accept travel limits.");
  ids.add(m.id);movingIds.add(m.movingId);
  return {id:m.id,movingId:m.movingId,referenceId:m.referenceId,kind:m.kind,movingPointMm:point(m.movingPointMm),referencePointMm:point(m.referencePointMm),offsetMm:m.offsetMm,twistDeg:m.twistDeg,...(motion?{motionLimits:[...m.motionLimits!] as [number,number]}:{})};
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
 if(m.kind!=="point"){
  const a=placePoint([0,0,1],{translationMm:zero,rotationDeg}),b=placePoint([0,0,1],{translationMm:zero,rotationDeg:reference.placement.rotationDeg});
  axisResidual=Math.hypot(...a.map((v,i)=>v-b[i]));
  if(axisResidual>1e-9)throw Error("Mate axis alignment failed.");
 }
 return {placement,residualMm,axisResidual,targetMm:target,remainingDegreesOfFreedom:m.kind==="point"?3:m.kind==="revolute"||m.kind==="slider"?1:0};
}

export function jointPosition(m:AssemblyMate):number{
 if(m.kind==="revolute")return m.twistDeg;
 if(m.kind==="slider")return m.offsetMm;
 throw Error("Selected mate has no controlled motion axis.");
}
export function mateAtPosition(m:AssemblyMate,position:number):AssemblyMate{
 if(!m.motionLimits||!Number.isFinite(position)||position<m.motionLimits[0]||position>m.motionLimits[1])throw Error("Joint position exceeds travel limits.");
 if(m.kind==="revolute")return {...m,twistDeg:position};
 if(m.kind==="slider")return {...m,offsetMm:position};
 throw Error("Selected mate has no controlled motion axis.");
}
export function mateKindLabel(kind:AssemblyMate["kind"]):string{
 return kind==="point"?"Coincident":kind==="axial-frame"?"Axial frame":kind==="revolute"?"Revolute joint":"Slider joint";
}

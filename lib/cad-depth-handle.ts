import type {Axis3} from "./assembly-placement";
import {referencePoint,XY_REFERENCE,type SketchReference} from "./cad-reference-plane";
import {extrusionInterval,type ExtrusionEnd} from "./cad-extrusion-end";
const dot=(a:Axis3,b:Axis3)=>a.reduce((s,x,i)=>s+x*b[i],0);
const sub=(a:Axis3,b:Axis3)=>a.map((x,i)=>x-b[i]) as Axis3;
export type DepthHandle={origin:Axis3;direction:Axis3;depthMm:number;scale:number;minDepthMm:number;maxDepthMm:number};
export function depthHandle(reference:SketchReference|undefined,depthMm:number,end:ExtrusionEnd,offsetMm:number):DepthHandle{
 const ref=reference??XY_REFERENCE,[start,finish]=extrusionInterval(depthMm,end,offsetMm);
 const reverse=end.kind==="reverse",cap=reverse?start:finish,origin=referencePoint(ref,[0,0,cap]),other=referencePoint(ref,[0,0,cap+(reverse?-1:1)]);
 return {origin,direction:sub(other,origin),depthMm,scale:end.kind==="symmetric"?2:1,minDepthMm:end.kind==="two-sided"?Math.max(.1,end.negativeMm+.05):.1,maxDepthMm:2000};
}
/** Closest parameter on the infinite extrusion axis to the camera ray.
 * Near-parallel views are rejected instead of amplifying tiny pointer motion. */
export function rayAxisParameter(origin:Axis3,direction:Axis3,rayOrigin:Axis3,rayDirection:Axis3):number|null{
 const c=dot(direction,rayDirection),den=1-c*c;
 if(!Number.isFinite(den)||den<.0025)return null;
 const r=sub(rayOrigin,origin),t=(dot(direction,r)-c*dot(rayDirection,r))/den;
 return Number.isFinite(t)?t:null;
}
export function draggedDepth(handle:DepthHandle,deltaMm:number){
 if(!Number.isFinite(deltaMm))return handle.depthMm;
 const n=Math.round((handle.depthMm+deltaMm*handle.scale)*100)/100;
 return Math.max(handle.minDepthMm,Math.min(handle.maxDepthMm,n));
}

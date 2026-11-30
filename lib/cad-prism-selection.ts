import type {Axis3} from "./assembly-placement";
import {referencePoint} from "./cad-reference-plane";
import {extrusionGeometryReference} from "./cad-extrusion-end";
import {targetGeometrySignature} from "./cad-extrusion-target";
import {linkedBodyStatus,type MultiStudio,type StudioBody} from "./cad-multi-studio";
import {featureStates} from "./cad-feature-history";
export type PickMode="body"|"face"|"edge";
export type GeometricPick={bodyId:string;signature:string;kind:"face"|"edge";key:string;label:string;segments:Axis3[];cap?:"start"|"end"};
const sub=(a:Axis3,b:Axis3)=>a.map((v,i)=>v-b[i]) as Axis3;
const dot=(a:Axis3,b:Axis3)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=(a:Axis3)=>Math.hypot(...a);
function distanceToSegment(p:Axis3,a:Axis3,b:Axis3){const v=sub(b,a),w=sub(p,a),t=Math.max(0,Math.min(1,dot(w,v)/dot(v,v)));return norm(sub(w,v.map(x=>x*t) as Axis3));}
function clean(b:StudioBody){const p=b.part;return ["rectangle","circle"].includes(p.profile)&&!b.edgeTreatment&&!b.extrusionOptions?.draftDeg&&!p.holeDiameterMm&&!p.holes?.length&&!p.surfaceFeatures?.length&&!p.patterns?.length&&(!p.corner||p.corner.kind==="none");}
function loop(points:Axis3[]):Axis3[]{return points.flatMap((p,i)=>[p,points[(i+1)%points.length]]);}
export function pickPrism(doc:MultiStudio,id:string,point:Axis3,mode:"face"|"edge"):GeometricPick|null{
 const b=doc.bodies.find(x=>x.id===id);
 if(!b||!clean(b)||featureStates(doc).get(id)!=="active"||linkedBodyStatus(doc,b)==="stale"||!point.every(Number.isFinite))return null;
 const p=b.part,d=p.depthMm,ref=extrusionGeometryReference(b.reference,d,b.extrusionEnd,b.extrusionOptions?.startOffsetMm),o=ref.originMm;
 const axes:Axis3[]=[[1,0,0],[0,1,0],[0,0,1]].map(a=>sub(referencePoint(ref,a as Axis3),o));
 const q=axes.map(a=>dot(sub(point,o),a)) as Axis3;
 const eps=.025,edgeTolerance=Math.max(.12,Math.min(1.5,Math.min(p.profile==="circle"?p.diameterMm:p.widthMm,p.profile==="circle"?p.diameterMm:p.lengthMm,d)*.12));
 const make=(kind:"face"|"edge",key:string,label:string,segments:Axis3[],cap?:"start"|"end"):GeometricPick=>({bodyId:id,signature:targetGeometrySignature(b),kind,key,label,segments:segments.map(v=>referencePoint(ref,v)),...(cap?{cap}:{})});
 if(p.profile==="circle"){
  const r=p.diameterMm/2,rho=Math.hypot(q[0],q[1]);if(q[2]<-eps||q[2]>d+eps||rho>r+eps)return null;
  const ring=(z:number)=>loop(Array.from({length:96},(_,i)=>[r*Math.cos(i*Math.PI/48),r*Math.sin(i*Math.PI/48),z] as Axis3));
  const cap=q[2]<d/2?"start":"end",z=cap==="start"?0:d,capDistance=Math.abs(q[2]-z);
  if(mode==="edge")return Math.hypot(rho-r,capDistance)<=edgeTolerance?make("edge","rim:"+cap,cap+" circular rim",ring(z)):null;
  if(capDistance<=eps)return make("face","cap:"+cap,cap+" planar face",ring(z),cap);
  // Mesh facets approximate the curved side; accept only points near the true cylinder.
  if(Math.abs(rho-r)<=Math.max(eps,r*.003))return make("face","cylindrical-side","cylindrical side", [...ring(0),...ring(d)]);
  return null;
 }
 const lo:Axis3=[-p.widthMm/2,-p.lengthMm/2,0],hi:Axis3=[p.widthMm/2,p.lengthMm/2,d];
 if(q.some((v,i)=>v<lo[i]-eps||v>hi[i]+eps))return null;
 const names=["X","Y","Z"];
 const candidates:{axis:number;side:number;distance:number}[]=[];
 for(let axis=0;axis<3;axis++)for(const side of [0,1])candidates.push({axis,side,distance:Math.abs(q[axis]-(side?hi[axis]:lo[axis]))});
 candidates.sort((a,b)=>a.distance-b.distance);
 if(mode==="face"){
  const {axis,side,distance}=candidates[0];if(distance>eps)return null;
  const u=(axis+1)%3,v=(axis+2)%3;
  const corners=([ [0,0],[1,0],[1,1],[0,1] ]).map(([a,b])=>{const x=[0,0,0] as Axis3;x[axis]=side?hi[axis]:lo[axis];x[u]=a?hi[u]:lo[u];x[v]=b?hi[v]:lo[v];return x;});
  const cap=axis===2?(side?"end":"start"):undefined;
  return make("face",cap?"cap:"+cap:"face:"+names[axis]+(side?"+":"-"),cap?cap+" planar face":names[axis]+(side?"+":"-")+" planar face",loop(corners),cap);
 }
 let best:{key:string;label:string;distance:number;points:Axis3[]}|null=null;
 for(let axis=0;axis<3;axis++)for(const a of [0,1])for(const b of [0,1]){
  const u=(axis+1)%3,v=(axis+2)%3,start=[0,0,0] as Axis3;start[axis]=lo[axis];start[u]=a?hi[u]:lo[u];start[v]=b?hi[v]:lo[v];
  const end=[...start] as Axis3;end[axis]=hi[axis];const distance=distanceToSegment(q,start,end),key=names[axis]+":"+a+":"+b;
  if(!best||distance<best.distance)best={key,label:names[axis]+" edge ("+names[u]+(a?"+":"-")+", "+names[v]+(b?"+":"-")+")",distance,points:[start,end]};
 }
 return best&&best.distance<=edgeTolerance?make("edge","edge:"+best.key,best.label,best.points):null;
}
export function currentGeometricPick(doc:MultiStudio,pick:GeometricPick|null){
 if(!pick)return null;const b=doc.bodies.find(b=>b.id===pick.bodyId);
 return b&&featureStates(doc).get(b.id)==="active"&&linkedBodyStatus(doc,b)!=="stale"&&targetGeometrySignature(b)===pick.signature?pick:null;
}

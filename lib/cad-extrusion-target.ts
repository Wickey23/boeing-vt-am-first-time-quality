import {referencePoint,XY_REFERENCE,type SketchReference} from "./cad-reference-plane";
import {extrusionGeometryReference} from "./cad-extrusion-end";
import {placePoint,type Axis3} from "./assembly-placement";
import type {StudioBody} from "./cad-multi-studio";
import type {CadPart} from "./native-cad-part";
export type FaceTermination={targetId:string;face:"start"|"end";offsetMm:number;mode?:"up-to-next"|"through-all"};
export type CommittedFaceTermination=FaceTermination&{targetSignature:string};
export function readFaceTermination(value:unknown):FaceTermination{
 const v=value as FaceTermination;
 if(!v||typeof v.targetId!=="string"||!v.targetId.length||v.targetId.length>100||!["start","end"].includes(v.face)||!Number.isFinite(v.offsetMm)||Math.abs(v.offsetMm)>2000)throw Error("Invalid extrusion face reference.");
 if(v.mode!==undefined&&v.mode!=="up-to-next"&&v.mode!=="through-all")throw Error("Invalid target termination mode.");
 if(v.mode==="through-all"&&v.offsetMm<.001)throw Error("Through-all requires positive clearance of at least 0.001 mm.");
 if(v.mode==="up-to-next"&&v.offsetMm!==0)throw Error("Up-to-next stops at the first target face without an offset.");
 return {targetId:v.targetId,face:v.mode?"start":v.face,offsetMm:v.offsetMm,...(v.mode?{mode:v.mode}:{})};
}
export function targetGeometrySignature(b:StudioBody){
 const {name,...shape}=b.part;
 return JSON.stringify([shape,b.reference??XY_REFERENCE,b.extrusionEnd??{kind:"forward"},b.source??null,b.faceTermination??null,...(b.extrusionOptions?[b.extrusionOptions]:[]),...(b.edgeTreatment?[b.edgeTreatment]:[])]);
}
const dot=(a:Axis3,b:Axis3)=>a.reduce((s,v,i)=>s+v*b[i],0);
const sub=(a:Axis3,b:Axis3)=>a.map((v,i)=>v-b[i]) as Axis3;
function normal(ref:SketchReference){return placePoint([0,0,1],{translationMm:[0,0,0],rotationDeg:ref.rotationDeg});}
function cleanPrism(p:CadPart){
 return ["rectangle","circle"].includes(p.profile)&&!p.holeDiameterMm&&!p.holes?.length&&!p.surfaceFeatures?.length&&!p.patterns?.length&&(!p.corner||p.corner.kind==="none");
}
/** A conservative finite face test: all corners of the source bounding
 * rectangle must project inside the real clean rectangular/circular end face.
 * Never terminate merely against an infinite plane or an AABB. */
export function resolveFaceDepth(part:CadPart,reference:SketchReference|undefined,target:StudioBody,request:FaceTermination){
 const spec=readFaceTermination(request),source=reference??XY_REFERENCE;
 if(target.edgeTreatment||target.extrusionOptions?.draftDeg||!cleanPrism(part)||!cleanPrism(target.part))throw Error("Up-to-face currently requires plain rectangular or circular prisms.");
 const dest=extrusionGeometryReference(target.reference,target.part.depthMm,target.extrusionEnd,target.extrusionOptions?.startOffsetMm);
 const n=normal(source),m=normal(dest),alignment=dot(n,m);
 if(Math.abs(Math.abs(alignment)-1)>1e-9)throw Error("Termination face must be parallel to the sketch plane.");
 const start=referencePoint(dest,[0,0,0]),end=referencePoint(dest,[0,0,target.part.depthMm]);
 const first=dot(sub(start,source.originMm),n),last=dot(sub(end,source.originMm),n);
 if(spec.mode&&Math.min(first,last)<.1)throw Error("Target-dependent extrusion requires both target end faces ahead of the sketch.");
 const face=spec.mode==="up-to-next"?(first<=last?start:end):spec.mode==="through-all"?(first>=last?start:end):spec.face==="start"?start:end;
 const distance=dot(sub(face,source.originMm),n),depth=distance+spec.offsetMm;
 if(!Number.isFinite(depth)||depth<.1||depth>2000||distance<=0)throw Error("Selected face must lie forward of the sketch within the extrusion depth limit.");
 const x=placePoint([1,0,0],{translationMm:[0,0,0],rotationDeg:dest.rotationDeg}),y=placePoint([0,1,0],{translationMm:[0,0,0],rotationDeg:dest.rotationDeg});
 const w=part.profile==="circle"?part.diameterMm:part.widthMm,h=part.profile==="circle"?part.diameterMm:part.lengthMm;
 for(const a of [-w/2,w/2])for(const b of [-h/2,h/2]){
  const q=sub(referencePoint(source,[a,b,distance]),face),u=dot(q,x),v=dot(q,y);
  if(target.part.profile==="rectangle"?Math.abs(u)>target.part.widthMm/2+1e-7||Math.abs(v)>target.part.lengthMm/2+1e-7:Math.hypot(u,v)>target.part.diameterMm/2+1e-7)throw Error("Projected source footprint does not fit inside the selected finite face.");
 }
 return depth;
}

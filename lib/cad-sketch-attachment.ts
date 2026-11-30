import type {Axis3} from "./assembly-placement";
import {readSketchReference,referencePoint,type SketchReference} from "./cad-reference-plane";
import {extrusionGeometryReference} from "./cad-extrusion-end";
import type {StudioBody} from "./cad-multi-studio";
export type SketchFaceKey="cap:start"|"cap:end"|"face:X+"|"face:X-"|"face:Y+"|"face:Y-";
export type SketchAttachment={bodyId:string;face:SketchFaceKey;signature:string};
export function readSketchAttachment(value:unknown):SketchAttachment{
 const v=value as SketchAttachment;
 if(!v||typeof v.bodyId!=="string"||!v.bodyId.length||v.bodyId.length>100||!["cap:start","cap:end","face:X+","face:X-","face:Y+","face:Y-"].includes(v.face)||typeof v.signature!=="string"||!v.signature.length||v.signature.length>100000)throw Error("Invalid sketch face attachment.");
 return {bodyId:v.bodyId,face:v.face,signature:v.signature};
}
/** Face-centered, right-handed frame, with +Z pointing out of the parent.
 * Compose local face bases with the existing XYZ placement convention. */
export function sketchFaceFrame(body:StudioBody,face:SketchFaceKey):SketchReference{
 const p=body.part,d=p.depthMm;
 if(!["rectangle","circle"].includes(p.profile)||body.edgeTreatment||body.extrusionOptions?.draftDeg||p.holeDiameterMm||p.holes?.length||p.surfaceFeatures?.length||p.patterns?.length||p.corner&&p.corner.kind!=="none")throw Error("Sketch attachment requires a plain rectangular or circular prism.");
 const base=extrusionGeometryReference(body.reference,d,body.extrusionEnd,body.extrusionOptions?.startOffsetMm);
 let center:Axis3,x:Axis3,y:Axis3,z:Axis3;
 switch(face){
  case "cap:end":center=[0,0,d];x=[1,0,0];y=[0,1,0];z=[0,0,1];break;
  case "cap:start":center=[0,0,0];x=[1,0,0];y=[0,-1,0];z=[0,0,-1];break;
  case "face:X+":center=[p.widthMm/2,0,d/2];x=[0,1,0];y=[0,0,1];z=[1,0,0];break;
  case "face:X-":center=[-p.widthMm/2,0,d/2];x=[0,-1,0];y=[0,0,1];z=[-1,0,0];break;
  case "face:Y+":center=[0,p.lengthMm/2,d/2];x=[-1,0,0];y=[0,0,1];z=[0,1,0];break;
  case "face:Y-":center=[0,-p.lengthMm/2,d/2];x=[1,0,0];y=[0,0,1];z=[0,-1,0];break;
  default:throw Error("Unsupported planar face.");
 }
 if(p.profile==="circle"&&!face.startsWith("cap:"))throw Error("Curved cylinder sides are not sketch planes.");
 const rotate=(v:Axis3)=>referencePoint(base,v).map((a,i)=>a-base.originMm[i]) as Axis3;
 const u=rotate(x),v=rotate(y),w=rotate(z),ry=Math.asin(Math.max(-1,Math.min(1,w[0])));
 const singular=Math.abs(Math.cos(ry))<1e-7;
 const rx=singular?Math.atan2(v[2],v[1]):Math.atan2(-w[1],w[2]),rz=singular?0:Math.atan2(-v[0],u[0]);
 const clean=(a:number)=>Math.abs(a)<1e-10?0:a;
 return readSketchReference({kind:"custom",originMm:referencePoint(base,center).map(clean) as Axis3,rotationDeg:[rx,ry,rz].map(a=>clean(a*180/Math.PI)) as Axis3});
}

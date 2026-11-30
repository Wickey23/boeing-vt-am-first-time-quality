import {readSketchReference,referencePoint,XY_REFERENCE,type SketchReference} from "./cad-reference-plane";
export type ExtrusionEnd={kind:"forward"}|{kind:"reverse"}|{kind:"symmetric"}|{kind:"two-sided";negativeMm:number};
export const FORWARD_EXTRUSION:ExtrusionEnd={kind:"forward"};
export function readExtrusionEnd(value:unknown,depthMm:number):ExtrusionEnd{
 if(!Number.isFinite(depthMm)||depthMm<.1||depthMm>2000)throw Error("Invalid extrusion total depth.");
 const e=value as ExtrusionEnd;
 if(!e||!["forward","reverse","symmetric","two-sided"].includes(e.kind))throw Error("Invalid extrusion end condition.");
 if(e.kind==="two-sided"){
  if(!Number.isFinite(e.negativeMm)||e.negativeMm<.05||depthMm-e.negativeMm<.05)throw Error("Two-sided extrusion requires at least 0.05 mm on each side of the sketch.");
  return {kind:"two-sided",negativeMm:e.negativeMm};
 }
 return {kind:e.kind};
}
export function extrusionInterval(depthMm:number,value:ExtrusionEnd=FORWARD_EXTRUSION,startOffsetMm=0):[number,number]{
 const e=readExtrusionEnd(value,depthMm);
 const start=e.kind==="forward"?0:e.kind==="reverse"?-depthMm:e.kind==="symmetric"?-depthMm/2:-e.negativeMm;
 if(!Number.isFinite(startOffsetMm)||Math.abs(startOffsetMm)>1000)throw Error("Start offset must be within ±1000 mm.");
 return [start+startOffsetMm,start+startOffsetMm+depthMm];
}
/** Keep the sketch reference unchanged. Shift the positive-depth solid along
 * its local normal; all exports and precision operands use this same frame. */
export function extrusionGeometryReference(reference:SketchReference|undefined,depthMm:number,end?:ExtrusionEnd,startOffsetMm=0):SketchReference{
 const frame=readSketchReference(reference??XY_REFERENCE),[start]=extrusionInterval(depthMm,end,startOffsetMm);
 return start===0?frame:readSketchReference({...frame,originMm:referencePoint(frame,[0,0,start])});
}

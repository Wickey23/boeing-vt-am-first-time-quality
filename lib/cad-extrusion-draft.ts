import {validateCadPart,type CadPart} from "./native-cad-part";
import {validateLoft,type CadLoft} from "./cad-loft";
import type {ExtrusionEnd} from "./cad-extrusion-end";
export type ExtrusionOptions={startOffsetMm:number;draftDeg:number};
export const DEFAULT_EXTRUSION_OPTIONS:ExtrusionOptions={startOffsetMm:0,draftDeg:0};
export function readExtrusionOptions(value:unknown):ExtrusionOptions{
 const o=value as ExtrusionOptions;
 if(!o||!Number.isFinite(o.startOffsetMm)||Math.abs(o.startOffsetMm)>1000||!Number.isFinite(o.draftDeg)||Math.abs(o.draftDeg)>30)throw Error("Extrusion start offset must be within ±1000 mm and draft within ±30 degrees.");
 return {startOffsetMm:o.startOffsetMm,draftDeg:o.draftDeg};
}
/** Keep the original prism definition editable; generate its tapered geometry
 * as two explicit parallel sections. Positive draft narrows the top. */
export function extrusionGeometryPart(part:CadPart,end?:ExtrusionEnd,options?:ExtrusionOptions):CadPart{
 const o=readExtrusionOptions(options??DEFAULT_EXTRUSION_OPTIONS);
 if(o.draftDeg===0)return part;
 if(end&&end.kind!=="forward")throw Error("Draft currently requires forward blind extrusion.");
 if(!["rectangle","circle"].includes(part.profile)||part.holeDiameterMm||part.holes?.length||part.surfaceFeatures?.length||part.patterns?.length||part.corner&&part.corner.kind!=="none")throw Error("Draft currently requires a plain rectangular or circular profile.");
 const w=part.profile==="circle"?part.diameterMm:part.widthMm,h=part.profile==="circle"?part.diameterMm:part.lengthMm;
 const delta=2*part.depthMm*Math.tan(o.draftDeg*Math.PI/180);
 const loft:CadLoft=validateLoft({kind:part.profile,sections:[{zMm:0,centerXMm:0,centerYMm:0,widthMm:w,lengthMm:h},{zMm:part.depthMm,centerXMm:0,centerYMm:0,widthMm:w-delta,lengthMm:h-delta}]});
 return validateCadPart({...part,profile:"loft",loft,vertices:undefined,holes:undefined,surfaceFeatures:undefined,patterns:undefined,suppressedIds:undefined});
}

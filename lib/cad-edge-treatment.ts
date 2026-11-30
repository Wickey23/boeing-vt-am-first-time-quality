import {validateCadPart,type CadPart} from "./native-cad-part";
import type {CadVertex} from "./cad-polygon";
export type EdgeTreatment={edge:"edge:Z:0:0"|"edge:Z:0:1"|"edge:Z:1:0"|"edge:Z:1:1";kind:"fillet"|"chamfer";sizeMm:number};
export function readEdgeTreatment(value:unknown):EdgeTreatment{
 const t=value as EdgeTreatment;
 if(!t||!/^edge:Z:[01]:[01]$/.test(t.edge)||!["fillet","chamfer"].includes(t.kind)||!Number.isFinite(t.sizeMm)||t.sizeMm<(t.kind==="fillet"?.6:.1))throw Error("Select an extrusion-parallel rectangular edge; fillet radius ≥0.6 mm or chamfer distance ≥0.1 mm.");
 return {edge:t.edge,kind:t.kind,sizeMm:t.sizeMm};
}
/** A single selected longitudinal edge is replaced by its actual local section.
 * Fillet uses sixteen straight chords per quarter-circle, not an exact B-rep. */
export function edgeTreatmentPart(part:CadPart,treatment?:EdgeTreatment):CadPart{
 if(!treatment)return part;
 const t=readEdgeTreatment(treatment),s=t.sizeMm;
 if(part.profile!=="rectangle"||part.holeDiameterMm||part.holes?.length||part.surfaceFeatures?.length||part.patterns?.length||part.corner&&part.corner.kind!=="none")throw Error("Edge treatment requires a plain rectangular prism.");
 if(s>=Math.min(part.widthMm,part.lengthMm)/2-.05)throw Error("Edge treatment size must be less than half the smaller side.");
 const x=part.widthMm/2,y=part.lengthMm/2,vertices:CadVertex[]=[];
 const corners=[{sx:1,sy:-1},{sx:1,sy:1},{sx:-1,sy:1},{sx:-1,sy:-1}];
 const a=t.edge.split(":");const sx=a[2]==="1"?1:-1,sy=a[3]==="1"?1:-1;
 corners.forEach((c,i)=>{
  if(c.sx!==sx||c.sy!==sy){vertices.push({xMm:c.sx*x,yMm:c.sy*y});return;}
  const cx=c.sx*(x-s),cy=c.sy*(y-s),steps=t.kind==="fillet"?16:1;
  for(let j=0;j<=steps;j++){const angle=(i-1+j/steps)*Math.PI/2;vertices.push({xMm:cx+s*Math.cos(angle),yMm:cy+s*Math.sin(angle)});}
 });
 return validateCadPart({...part,profile:"polygon",vertices,corner:undefined});
}

import {validateCadPart,cadPartMetrics,type CadPart} from "./native-cad-part";
import {activeCadDefinition} from "./cad-feature-state";
import {expandCadPatterns} from "./cad-patterns";
export type Point3=[number,number,number];
export type PrecisionPrimitive={kind:"box";min:Point3;max:Point3}|{kind:"rotated-box";min:Point3;max:Point3;angleDeg:number}|{kind:"oriented-box";min:Point3;max:Point3;origin:Point3;rotationDeg:Point3}|{kind:"cylinder";radiusMm:number;heightMm:number;origin:Point3;direction?:Point3};
export type PrecisionOperation={id:string;kind:"cut"|"fuse";tool:PrecisionPrimitive};
export type PrecisionPlan={base:PrecisionPrimitive;operations:PrecisionOperation[];nominalVolumeMm3:number};
/** First migration subset. Unsupported definitions must not be silently flattened to STL. */
export function precisionPlan(value:CadPart):PrecisionPlan{
 const original=validateCadPart(value);
 if(!["rectangle","circle"].includes(original.profile)||original.corner&&original.corner.kind!=="none")throw Error("Precision prototype supports square-corner rectangular and circular extrusions only.");
 const active=activeCadDefinition(original),p={...active,...expandCadPatterns(active)};
 const base:PrecisionPrimitive=p.profile==="rectangle"?
  {kind:"box",min:[-p.widthMm/2,-p.lengthMm/2,0],max:[p.widthMm/2,p.lengthMm/2,p.depthMm]}:
  {kind:"cylinder",radiusMm:p.diameterMm/2,heightMm:p.depthMm,origin:[0,0,0]};
 const operations:PrecisionOperation[]=[];
 const overrun=.1;
 const holes=[...(p.holeDiameterMm>0?[{id:"center",xMm:0,yMm:0,diameterMm:p.holeDiameterMm}]:[]),...(p.holes??[])];
 for(const h of holes)operations.push({id:h.id,kind:"cut",tool:{kind:"cylinder",radiusMm:h.diameterMm/2,heightMm:p.depthMm+2*overrun,origin:[h.xMm,h.yMm,-overrun]}});
 for(const f of p.surfaceFeatures??[]){
  operations.push({id:f.id,kind:f.kind==="boss"?"fuse":"cut",tool:{kind:"cylinder",radiusMm:f.diameterMm/2,heightMm:f.heightMm+overrun,origin:[f.xMm,f.yMm,f.kind==="boss"?p.depthMm-overrun:p.depthMm-f.heightMm]}});
 }
 return {base,operations,nominalVolumeMm3:cadPartMetrics(original).volumeMm3};
}
export interface PrecisionKernel<Shape>{
 create(primitive:PrecisionPrimitive):Shape;
 cut(body:Shape,tool:Shape):Shape;
 fuse(body:Shape,tool:Shape):Shape;
 volume(body:Shape):number;
 step(body:Shape):Blob;
 dispose(body:Shape):void;
}
export const PRECISION_VOLUME_TOLERANCE=1e-5;
/** Each kernel method must return a new independent shape; caller owns all handles. */
export function buildPrecisionStep<Shape>(part:CadPart,kernel:PrecisionKernel<Shape>){
 const plan=precisionPlan(part),owned=new Set<Shape>();
 const own=(s:Shape)=>{owned.add(s);return s;};
 try{
  let body=own(kernel.create(plan.base));
  for(const op of plan.operations){
   const tool=own(kernel.create(op.tool));
   const next=op.kind==="cut"?kernel.cut(body,tool):kernel.fuse(body,tool);
   if(owned.has(next))throw Error("Precision kernel Boolean returned a previously owned handle.");
   body=own(next);
  }
  const volumeMm3=kernel.volume(body);
  if(!Number.isFinite(volumeMm3)||volumeMm3<=0||Math.abs(volumeMm3-plan.nominalVolumeMm3)/plan.nominalVolumeMm3>PRECISION_VOLUME_TOLERANCE)throw Error("Precision kernel volume does not match the validated CAD definition.");
  const step=kernel.step(body);
  if(!(step instanceof Blob)||step.size===0)throw Error("Precision kernel returned no STEP data.");
  return {step,volumeMm3,operationCount:plan.operations.length};
 }finally{
  const cleanupErrors:unknown[]=[];
  for(const shape of [...owned].reverse())try{kernel.dispose(shape);}catch(error){cleanupErrors.push(error);}
  if(cleanupErrors.length)throw new AggregateError(cleanupErrors,"Precision kernel shape cleanup failed; output withheld.");
 }
}

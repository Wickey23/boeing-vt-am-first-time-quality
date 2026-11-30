import {assertActiveFeature} from "./cad-feature-history";
import {precisionPlan,PRECISION_VOLUME_TOLERANCE,type Point3,type PrecisionPrimitive,type PrecisionKernel} from "./cad-precision-kernel";
import {extrusionGeometryReference} from "./cad-extrusion-end";
import {linkedBodyStatus,type MultiStudio,type StudioBody} from "./cad-multi-studio";
export type BooleanKind="union"|"subtract"|"intersect";
export type Box=Extract<PrecisionPrimitive,{kind:"box"}>;
export type BooleanPlan={kind:BooleanKind;a:Box;b:Box;expectedVolumeMm3:number;expectedBounds:[Point3,Point3]};
const volume=(b:Box)=>b.max.reduce((n,v,i)=>n*(v-b.min[i]),1);
export function readBox(value:unknown):Box{
 const b=value as Box;
 if(!b||b.kind!=="box"||![b.min,b.max].every(p=>Array.isArray(p)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=3000))||b.max.some((v,i)=>v-b.min[i]<.1||v-b.min[i]>2000))throw Error("Invalid Boolean box.");
 return {kind:"box",min:[...b.min],max:[...b.max]};
}
export function booleanPlan(kind:BooleanKind,aValue:unknown,bValue:unknown):BooleanPlan{
 if(!["union","subtract","intersect"].includes(kind))throw Error("Unknown Boolean operation.");
 const a=readBox(aValue),b=readBox(bValue),min=a.min.map((v,i)=>Math.max(v,b.min[i])) as Point3,max=a.max.map((v,i)=>Math.min(v,b.max[i])) as Point3;
 const overlap=max.reduce((n,v,i)=>n*Math.max(0,v-min[i]),1);
 // Positive volumetric overlap only; reject touching, disjoint, and empty results in this initial single-solid workflow.
 if(max.some((v,i)=>v-min[i]<.001))throw Error("Operands must have positive volumetric overlap.");
 const va=volume(a),vb=volume(b),expectedVolumeMm3=kind==="union"?va+vb-overlap:kind==="subtract"?va-overlap:overlap;
 if(expectedVolumeMm3<=1e-6)throw Error("Boolean would remove the entire target.");
 let expectedBounds:[Point3,Point3]=kind==="union"?[a.min.map((v,i)=>Math.min(v,b.min[i])) as Point3,a.max.map((v,i)=>Math.max(v,b.max[i])) as Point3]:kind==="intersect"?[min,max]:[[...a.min],[...a.max]];
 if(kind==="subtract"){
  // A box subtraction can remove a complete end slab or split the target into two solids.
  for(let axis=0;axis<3;axis++)if([0,1,2].filter(i=>i!==axis).every(i=>min[i]===a.min[i]&&max[i]===a.max[i])){
   const left=min[axis]-a.min[axis],right=a.max[axis]-max[axis];
   if(left>1e-8&&right>1e-8)throw Error("Subtraction would split the target into disconnected solids.");
   if(left<=1e-8)expectedBounds[0][axis]=max[axis];else expectedBounds[1][axis]=min[axis];
  }
 }
 return {kind,a,b,expectedVolumeMm3,expectedBounds};
}
export function bodyBox(doc:MultiStudio,body:StudioBody):Box{
 assertActiveFeature(doc,body.id);
 if(linkedBodyStatus(doc,body)==="stale")throw Error("Regenerate stale operands first.");
 if(body.edgeTreatment)throw Error("Edge-treated bodies are not yet qualified for precision Boolean operations.");
 if(body.extrusionOptions?.draftDeg)throw Error("Drafted bodies are not yet qualified for precision Boolean operations.");
 const p=precisionPlan(body.part),frame=extrusionGeometryReference(body.reference,body.part.depthMm,body.extrusionEnd,body.extrusionOptions?.startOffsetMm);
 if(p.base.kind!=="box"||p.operations.length||frame.rotationDeg.some(v=>v!==0))throw Error("Initial precision Boolean supports translated, unrotated rectangular solids without secondary features.");
 const offset=(v:Point3)=>v.map((x,i)=>x+frame.originMm[i]) as Point3;
 return readBox({kind:"box",min:offset(p.base.min),max:offset(p.base.max)});
}
export function planStudioBoolean(doc:MultiStudio,kind:BooleanKind,target:string,tool:string){
 if(target===tool)throw Error("Choose two distinct bodies.");
 const a=doc.bodies.find(b=>b.id===target),b=doc.bodies.find(b=>b.id===tool);
 if(!a||!b)throw Error("Choose existing operands.");
 return booleanPlan(kind,bodyBox(doc,a),bodyBox(doc,b));
}
export interface BooleanKernel<S> extends PrecisionKernel<S>{intersect(a:S,b:S):S;inspect(s:S):{solidCount:number;bounds:[Point3,Point3]}}
export function checkBooleanEvidence(plan:Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">,e:{volumeMm3:number;solidCount:number;bounds:[Point3,Point3]}){
 if(e.solidCount!==1||!Number.isFinite(e.volumeMm3)||Math.abs(e.volumeMm3-plan.expectedVolumeMm3)/plan.expectedVolumeMm3>PRECISION_VOLUME_TOLERANCE)throw Error("Boolean volume or single-solid verification failed.");
 if(!Array.isArray(e.bounds)||e.bounds.length!==2||e.bounds.some((p,i)=>!Array.isArray(p)||p.length!==3||p.some((v,j)=>!Number.isFinite(v)||Math.abs(v-plan.expectedBounds[i][j])>1e-4)))throw Error("Boolean bounds verification failed.");
}
export function buildBooleanStep<S>(input:BooleanPlan,kernel:BooleanKernel<S>){
 const plan=booleanPlan(input.kind,input.a,input.b),owned:S[]=[];
 const own=(s:S)=>{if(owned.includes(s))throw Error("Boolean returned an already owned handle.");owned.push(s);return s;};
 try{
  const a=own(kernel.create(plan.a)),b=own(kernel.create(plan.b)),result=own(plan.kind==="union"?kernel.fuse(a,b):plan.kind==="subtract"?kernel.cut(a,b):kernel.intersect(a,b));
  const evidence={volumeMm3:kernel.volume(result),...kernel.inspect(result)};checkBooleanEvidence(plan,evidence);
  if(Math.abs(kernel.volume(a)-volume(plan.a))>1e-6*volume(plan.a)||Math.abs(kernel.volume(b)-volume(plan.b))>1e-6*volume(plan.b))throw Error("Boolean altered its source operands.");
  const step=kernel.step(result);if(!(step instanceof Blob)||!step.size)throw Error("Missing Boolean STEP.");
  return {step,...evidence};
 }finally{const errors:unknown[]=[];for(const s of owned.reverse())try{kernel.dispose(s);}catch(e){errors.push(e);}if(errors.length)throw new AggregateError(errors,"Boolean cleanup failed.");}
}

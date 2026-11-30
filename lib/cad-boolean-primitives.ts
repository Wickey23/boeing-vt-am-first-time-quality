import {readBox,type Box} from "./cad-precision-boolean";
import {precisionPlan,type Point3,type PrecisionPrimitive} from "./cad-precision-kernel";
import {readSketchReference,XY_REFERENCE} from "./cad-reference-plane";
import {placePoint} from "./assembly-placement";
import {linkedBodyStatus,type MultiStudio,type StudioBody} from "./cad-multi-studio";
export type AxialCylinder=Extract<PrecisionPrimitive,{kind:"cylinder"}>&{direction:Point3};
export type RotatedBox=Extract<PrecisionPrimitive,{kind:"rotated-box"}>;
export type OrientedBox=Extract<PrecisionPrimitive,{kind:"oriented-box"}>;
export type BooleanPrimitive=Box|AxialCylinder|RotatedBox|OrientedBox;
export function readOrientedBox(value:unknown):OrientedBox{
 const p=value as OrientedBox;
 if(!p||p.kind!=="oriented-box"||!Array.isArray(p.origin)||p.origin.length!==3||p.origin.some(v=>!Number.isFinite(v)||Math.abs(v)>1000)||!Array.isArray(p.rotationDeg)||p.rotationDeg.length!==3||p.rotationDeg.some(v=>!Number.isFinite(v)||Math.abs(v)>360))throw Error("Invalid oriented box placement.");
 const b=readBox({kind:"box",min:p.min,max:p.max});
 for(const x of [b.min[0],b.max[0]])for(const y of [b.min[1],b.max[1]])for(const z of [b.min[2],b.max[2]]){
  if(placePoint([x,y,z],{translationMm:p.origin,rotationDeg:p.rotationDeg}).some(v=>Math.abs(v)>3000))throw Error("Oriented box exceeds coordinate limits.");
 }
 return {kind:"oriented-box",min:b.min,max:b.max,origin:[...p.origin],rotationDeg:[...p.rotationDeg]};
}
export function readRotatedBox(value:unknown):RotatedBox{
 const p=value as RotatedBox;
 if(!p||p.kind!=="rotated-box"||!Number.isFinite(p.angleDeg)||Math.abs(p.angleDeg)>360)throw Error("Invalid rotated box.");
 const b=readBox({kind:"box",min:p.min,max:p.max});
 const cx=(b.min[0]+b.max[0])/2,cy=(b.min[1]+b.max[1])/2,r=Math.hypot(b.max[0]-cx,b.max[1]-cy);
 if(Math.abs(cx)+r>3000||Math.abs(cy)+r>3000)throw Error("Rotated box exceeds coordinate limits.");
 return {kind:"rotated-box",min:b.min,max:b.max,angleDeg:p.angleDeg};
}
const axis=(v:Point3)=>v.findIndex(n=>Math.abs(n)===1);
export function readAxialCylinder(value:unknown):AxialCylinder{
 const p=value as AxialCylinder;
 if(!p||p.kind!=="cylinder"||!Number.isFinite(p.radiusMm)||p.radiusMm<.05||p.radiusMm>1000||!Number.isFinite(p.heightMm)||p.heightMm<.1||p.heightMm>2000||!Array.isArray(p.origin)||p.origin.length!==3||p.origin.some(n=>!Number.isFinite(n)||Math.abs(n)>3000)||!Array.isArray(p.direction)||p.direction.length!==3||p.direction.some(n=>n!==0&&n!==1)||p.direction.filter(n=>n===1).length!==1)throw Error("Invalid principal-axis cylinder.");
 const a=axis(p.direction);
 if(p.origin.some((n,i)=>i===a?n+p.heightMm>3000:Math.abs(n)+p.radiusMm>3000))throw Error("Cylinder exceeds coordinate limits.");
 return {kind:"cylinder",radiusMm:p.radiusMm,heightMm:p.heightMm,origin:[...p.origin],direction:[...p.direction]};
}
export function primitiveForBody(doc:MultiStudio,body:StudioBody):BooleanPrimitive{
 if(linkedBodyStatus(doc,body)==="stale")throw Error("Regenerate stale operands first.");
 const plan=precisionPlan(body.part),frame=readSketchReference(body.reference??XY_REFERENCE),p=plan.base;
 if(plan.operations.length)throw Error("Boolean source operands must have no secondary features.");
 const placement={translationMm:frame.originMm,rotationDeg:frame.rotationDeg};
 const world=(q:Point3)=>placePoint(q,placement) as Point3;
 const vector=(q:Point3)=>{const v=placePoint(q,{...placement,translationMm:[0,0,0]});const rounded=v.map(n=>Math.round(n)) as Point3;if(v.some((n,i)=>Math.abs(n-rounded[i])>1e-9)||rounded.filter(n=>Math.abs(n)===1).length!==1)throw Error("Only principal-axis rotations are supported by this Boolean verifier.");return rounded;};
 if(p.kind==="box"){
  if(frame.rotationDeg[0]%360===0&&frame.rotationDeg[1]%360===0&&frame.rotationDeg[2]%90!==0){return readRotatedBox({kind:"rotated-box",min:p.min.map((v,i)=>v+frame.originMm[i]),max:p.max.map((v,i)=>v+frame.originMm[i]),angleDeg:frame.rotationDeg[2]});}
  // A signed permutation is an exact orthogonal transform; use its matrix rather than rounded world bounds.
  let dirs:Point3[];
  try{dirs=[vector([1,0,0]),vector([0,1,0]),vector([0,0,1])];}
  catch{return readOrientedBox({kind:"oriented-box",min:p.min,max:p.max,origin:frame.originMm,rotationDeg:frame.rotationDeg});}
  const min=frame.originMm.slice() as Point3,max=frame.originMm.slice() as Point3;
  for(let i=0;i<3;i++){const j=axis(dirs[i]),sign=dirs[i][j];min[j]+=sign===1?p.min[i]:-p.max[i];max[j]+=sign===1?p.max[i]:-p.min[i];}
  return readBox({kind:"box",min,max});
 }
 if(p.kind!=="cylinder")throw Error("Unexpected base primitive.");
 const d=vector([0,0,1]),i=axis(d),origin=world(p.origin);
 if(d[i]<0)origin[i]-=p.heightMm;
 const direction:[number,number,number]=[0,0,0];direction[i]=1;
 return readAxialCylinder({...p,origin,direction});
}

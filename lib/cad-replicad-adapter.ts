import type {Point3,PrecisionKernel} from "./cad-precision-kernel";
/** Structural subset of Replicad's public API. The host must initialize its own
 * pinned, same-origin OpenCascade WASM and call setOC before constructing this adapter.
 * No remote imports or mesh-to-STEP substitution.
 */
export interface ReplicadBody {
 rotate?(angle:number,position:Point3,direction:Point3):ReplicadBody;
 cut(tool:ReplicadBody):ReplicadBody;
 fuse(tool:ReplicadBody):ReplicadBody;
 blobSTEP():Blob;
 delete():void;
}
export interface ReplicadApi {
 makeBox(min:Point3,max:Point3):ReplicadBody;
 makeCylinder(radius:number,height:number,origin:Point3,direction:Point3):ReplicadBody;
 measureVolume(body:ReplicadBody):number;
}
export function replicadKernel(api:ReplicadApi):PrecisionKernel<ReplicadBody>{
 return {
  create:p=>{
   if(p.kind==="box")return api.makeBox(p.min,p.max);
   if(p.kind==="oriented-box"){
    const offset=(q:Point3)=>q.map((v,i)=>v+p.origin[i]) as Point3;
    let shape=api.makeBox(offset(p.min),offset(p.max));
    // R = Rx Ry Rz, about the translated local origin, matching placePoint.
    for(const i of [2,1,0]){
     if(p.rotationDeg[i]===0)continue;
     if(!shape.rotate){shape.delete();throw Error("Precision rotation API unavailable.");}
     const axis:Point3=[0,0,0];axis[i]=1;
     shape=shape.rotate(p.rotationDeg[i],p.origin,axis);
    }
    return shape;
   }
   if(p.kind==="rotated-box"){
    const shape=api.makeBox(p.min,p.max);
    if(!shape.rotate){shape.delete();throw Error("Precision rotation API unavailable.");}
    // Replicad rotate consumes the original wrapper; own only the returned shape.
    return shape.rotate(p.angleDeg,[(p.min[0]+p.max[0])/2,(p.min[1]+p.max[1])/2,p.min[2]],[0,0,1]);
   }
   return api.makeCylinder(p.radiusMm,p.heightMm,p.origin,p.direction??[0,0,1]);
  },
  cut:(body,tool)=>body.cut(tool),
  fuse:(body,tool)=>body.fuse(tool),
  volume:body=>api.measureVolume(body),
  step:body=>body.blobSTEP(),
  dispose:body=>body.delete()
 };
}

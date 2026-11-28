import type {Point3,PrecisionKernel} from "./cad-precision-kernel";
/** Structural subset of Replicad's public API. The host must initialize its own
 * pinned, same-origin OpenCascade WASM and call setOC before constructing this adapter.
 * No remote imports or mesh-to-STEP substitution.
 */
export interface ReplicadBody {
 cut(tool:ReplicadBody):ReplicadBody;
 fuse(tool:ReplicadBody):ReplicadBody;
 blobSTEP():Blob;
 delete():void;
}
export interface ReplicadApi {
 makeBox(min:Point3,max:Point3):ReplicadBody;
 makeCylinder(radius:number,height:number,origin:Point3,direction:Point3):ReplicadBody;
 measureShapeVolumeProperties(body:ReplicadBody):{volume:number;delete():void};
}
export function replicadKernel(api:ReplicadApi):PrecisionKernel<ReplicadBody>{
 return {
  create:p=>p.kind==="box"?api.makeBox(p.min,p.max):api.makeCylinder(p.radiusMm,p.heightMm,p.origin,[0,0,1]),
  cut:(body,tool)=>body.cut(tool),
  fuse:(body,tool)=>body.fuse(tool),
  volume:body=>{const properties=api.measureShapeVolumeProperties(body);try{return properties.volume;}finally{properties.delete();}},
  step:body=>body.blobSTEP(),
  dispose:body=>body.delete()
 };
}

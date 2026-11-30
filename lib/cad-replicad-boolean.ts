// Extended adapter for experimental precision Boolean operations.
import type {BooleanKernel} from "./cad-precision-boolean";
import type {Point3} from "./cad-precision-kernel";
import {replicadKernel,type ReplicadApi,type ReplicadBody} from "./cad-replicad-adapter";
export interface BooleanBody extends ReplicadBody{
 intersect(tool:ReplicadBody):BooleanBody;
 solids:ReplicadBody[];
 boundingBox:{bounds:Point3[];delete():void};
}
export function inspectBooleanBody(shape:BooleanBody){
 const bbox=shape.boundingBox;let bounds:[Point3,Point3];
 try{bounds=bbox.bounds.map(p=>Array.from(p)) as [Point3,Point3];}finally{bbox.delete();}
 const solids=shape.solids;
 try{return {bounds,solidCount:solids.length};}finally{for(const s of solids)if(s!==shape)s.delete();}
}
export function replicadBooleanKernel(api:ReplicadApi):BooleanKernel<BooleanBody>{
 const k=replicadKernel(api);
 return {...k,create:p=>k.create(p) as BooleanBody,cut:(a,b)=>k.cut(a,b) as BooleanBody,fuse:(a,b)=>k.fuse(a,b) as BooleanBody,intersect:(a,b)=>a.intersect(b),inspect:inspectBooleanBody};
}

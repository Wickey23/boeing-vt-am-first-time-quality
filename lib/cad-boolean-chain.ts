import {assertActiveFeature} from "./cad-feature-history";
import {readBox,checkBooleanEvidence,type Box,type BooleanKind,type BooleanPlan,type BooleanKernel} from "./cad-precision-boolean";
import {primitiveForBody,readAxialCylinder,readRotatedBox,readOrientedBox,type OrientedBox,type RotatedBox,type AxialCylinder} from "./cad-boolean-primitives";
import {analyzeOrientedStages} from "./cad-oriented-boolean";
import {analyzeRotatedStages} from "./cad-rotated-boolean";
import {analyzeMixedStages} from "./cad-mixed-boolean";
import {analyzeCrossingStages,hasNonparallelAxes} from "./cad-crossing-cylinder-boolean";
import {analyzeParallelStages,isCoaxial} from "./cad-parallel-cylinder-boolean";
import {analyzeCoaxialStages} from "./cad-coaxial-boolean";
import type {Point3} from "./cad-precision-kernel";
import type {MultiStudio} from "./cad-multi-studio";
type Node={id:string;kind:"box";box:Box}|{id:string;kind:"oriented-box";box:OrientedBox}|{id:string;kind:"rotated-box";box:RotatedBox}|{id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
export type ChainPlan=Evidence&{nodes:Node[];root:string;stages:Record<string,Evidence>;operationCount:number;curved?:boolean};
const ROOT="@result";
export function planStudioChain(doc:MultiStudio,kind:BooleanKind,target:string,tool:string,editingId=""){
 if(editingId)assertActiveFeature(doc,editingId);
 const nodes:Node[]=[],visiting=new Set<string>(),done=new Set<string>();
 function visit(id:string){
  if(id===editingId||visiting.has(id))throw Error("Boolean dependency cycle.");
  if(done.has(id))return;
  assertActiveFeature(doc,id);
  if(id===ROOT)throw Error("Reserved operand ID.");
  const b=doc.bodies.find(b=>b.id===id);
  if(b){const p=primitiveForBody(doc,b);nodes.push(p.kind==="box"?{id,kind:"box",box:p}:p.kind==="rotated-box"?{id,kind:"rotated-box",box:p}:p.kind==="oriented-box"?{id,kind:"oriented-box",box:p}:{id,kind:"cylinder",cylinder:p});}
  else{
   const f=doc.booleans?.find(f=>f.id===id);if(!f)throw Error("Choose existing operands.");
   visiting.add(id);visit(f.target);visit(f.tool);visiting.delete(id);
   nodes.push({id,kind:f.kind,target:f.target,tool:f.tool});
  }
  done.add(id);
 }
 if(target===tool)throw Error("Choose distinct operands.");
 visit(target);visit(tool);nodes.push({id:ROOT,kind,target,tool});
 return analyzeBooleanChain(nodes,ROOT);
}
/** Axis-aligned coordinate decomposition computes exact cell membership and
 * analytical volume/bounds independently of the CAD kernel. No voxel approximation. */
export function analyzeBooleanChain(raw:unknown,root:string):ChainPlan{
 if(!Array.isArray(raw)||raw.length<3||raw.length>25||typeof root!=="string")throw Error("Boolean chain exceeds the 25-node limit.");
 const nodes:Node[]=[],seen=new Set<string>();
 for(const n of raw){
  if(!n||typeof n.id!=="string"||!n.id||n.id.length>100||seen.has(n.id))throw Error("Invalid chain node ID.");
  if(n.kind==="box")nodes.push({id:n.id,kind:"box",box:readBox(n.box)});
  else if(n.kind==="oriented-box")nodes.push({id:n.id,kind:"oriented-box",box:readOrientedBox(n.box)});
  else if(n.kind==="rotated-box")nodes.push({id:n.id,kind:"rotated-box",box:readRotatedBox(n.box)});
  else if(n.kind==="cylinder")nodes.push({id:n.id,kind:"cylinder",cylinder:readAxialCylinder(n.cylinder)});
  else{if(!["union","subtract","intersect"].includes(n.kind)||n.target===n.tool||!seen.has(n.target)||!seen.has(n.tool))throw Error("Chain operands must precede their operation.");nodes.push({id:n.id,kind:n.kind,target:n.target,tool:n.tool});}
  seen.add(n.id);
 }
 if(nodes.at(-1)?.id!==root||["box","cylinder","rotated-box","oriented-box"].includes(nodes.at(-1)?.kind??""))throw Error("Invalid chain root.");
 if(nodes.some(n=>n.kind==="oriented-box")){
  if(nodes.some(n=>n.kind==="cylinder"))throw Error("Fully oriented rectangular/cylindrical mixtures are not yet qualified.");
  const stages=analyzeOrientedStages(nodes.filter((n):n is Exclude<Node,{kind:"cylinder"}>=>n.kind!=="cylinder"));
  return {nodes,root,stages,...stages[root],operationCount:nodes.filter(n=>n.kind!=="box"&&n.kind!=="rotated-box"&&n.kind!=="oriented-box").length};
 }
 const planar=nodes.filter((n):n is Exclude<Node,{kind:"oriented-box"}>=>n.kind!=="oriented-box");
 if(planar.some(n=>n.kind==="rotated-box")){
  if(nodes.some(n=>n.kind==="cylinder"))throw Error("Oblique rectangular/cylindrical mixtures are not yet qualified.");
  const stages=analyzeRotatedStages(planar.filter((n):n is Exclude<typeof n,{kind:"cylinder"}>=>n.kind!=="cylinder"));
  return {nodes,root,stages,...stages[root],operationCount:nodes.filter(n=>n.kind!=="box"&&n.kind!=="rotated-box").length};
 }
 const ordinary=planar.filter((n):n is Exclude<typeof n,{kind:"rotated-box"}>=>n.kind!=="rotated-box");
 const cylinders=ordinary.filter(n=>n.kind==="cylinder");
 if(cylinders.length){
  const boxCount=nodes.filter(n=>n.kind==="box").length;
  if(boxCount&&cylinders.some(n=>n.kind==="cylinder"&&!n.cylinder.direction.includes(1)))throw Error("Mixed rectangular/cylindrical chains require principal-axis cylinders.");
  const radial=ordinary.filter((n):n is Exclude<typeof n,{kind:"box"}>=>n.kind!=="box");
  const stages=boxCount?analyzeMixedStages(ordinary):isCoaxial(radial)?analyzeCoaxialStages(radial):hasNonparallelAxes(radial)?analyzeCrossingStages(radial):analyzeParallelStages(radial);
  return {nodes,root,stages,...stages[root],operationCount:nodes.length-cylinders.length-boxCount,curved:true};
 }
 const boxes=nodes.filter((n):n is Extract<Node,{kind:"box"}>=>n.kind==="box");
 if(boxes.length>12)throw Error("At most 12 source boxes.");
 const coords=[0,1,2].map(axis=>[...new Set(boxes.flatMap(n=>[n.box.min[axis],n.box.max[axis]]))].sort((a,b)=>a-b));
 const dims=coords.map(a=>a.length-1),[nx,ny,nz]=dims,total=nx*ny*nz;
 if(total>15000||total<1)throw Error("Cell decomposition exceeds budget.");
 const idx=(i:number,j:number,k:number)=>(i*ny+j)*nz+k;
 const masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null);
 function measure(mask:Uint8Array):Evidence{
  let volume=0,first=-1,count=0;const min:Point3=[Infinity,Infinity,Infinity],max:Point3=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
   const index=idx(i,j,k);if(!mask[index])continue;
   if(first<0)first=index;count++;const q=[i,j,k];volume+=q.reduce((v,n,a)=>v*(coords[a][n+1]-coords[a][n]),1);
   for(let a=0;a<3;a++){min[a]=Math.min(min[a],coords[a][q[a]]);max[a]=Math.max(max[a],coords[a][q[a]+1]);}
  }
  if(first<0||volume<=1e-6)throw Error("Boolean result is empty.");
  const visited=new Uint8Array(total),queue=[first];visited[first]=1;
  for(let p=0;p<queue.length;p++){const n=queue[p],i=Math.floor(n/(ny*nz)),j=Math.floor(n/nz)%ny,k=n%nz;
   for(const [x,y,z] of [[i-1,j,k],[i+1,j,k],[i,j-1,k],[i,j+1,k],[i,j,k-1],[i,j,k+1]]){
    if(x<0||x>=nx||y<0||y>=ny||z<0||z>=nz)continue;const v=idx(x,y,z);if(mask[v]&&!visited[v]){visited[v]=1;queue.push(v);}
   }
  }
  if(queue.length!==count)throw Error("Boolean would create disconnected solids.");
  return {expectedVolumeMm3:volume,expectedBounds:[min,max]};
 }
 for(const n of ordinary){
  const mask=new Uint8Array(total);
  if(n.kind==="box"){
   for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++)if([i,j,k].every((v,a)=>coords[a][v]>=n.box.min[a]&&coords[a][v+1]<=n.box.max[a]))mask[idx(i,j,k)]=1;
  }else if(n.kind!=="cylinder"){
   const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=false;
   for(let i=0;i<total;i++){if(a[i]&&b[i])overlap=true;mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));}
   if(!overlap)throw Error("Operands must have positive volumetric overlap.");
  }
  masks.set(n.id,mask);stages[n.id]=measure(mask);
 }
 return {nodes,root,stages,...stages[root],operationCount:nodes.length-boxes.length};
}
export function buildBooleanChain<S>(input:ChainPlan,kernel:BooleanKernel<S>){
 const plan=analyzeBooleanChain(input.nodes,input.root),owned:S[]=[],shapes=new Map<string,S>();
 const inspect=(id:string,s:S)=>{const evidence={volumeMm3:kernel.volume(s),...kernel.inspect(s)};checkBooleanEvidence(plan.stages[id],evidence);return evidence;};
 try{
  for(const n of plan.nodes){
   let shape:S;
   if(n.kind==="box"||n.kind==="rotated-box"||n.kind==="oriented-box")shape=kernel.create(n.box);
   else if(n.kind==="cylinder")shape=kernel.create(n.cylinder);
   else{const a=shapes.get(n.target)!,b=shapes.get(n.tool)!;shape=n.kind==="union"?kernel.fuse(a,b):n.kind==="subtract"?kernel.cut(a,b):kernel.intersect(a,b);}
   if(owned.includes(shape))throw Error("Boolean returned an already owned handle.");
   owned.push(shape);shapes.set(n.id,shape);inspect(n.id,shape);
   if(n.kind!=="box"&&n.kind!=="rotated-box"&&n.kind!=="oriented-box"&&n.kind!=="cylinder"){inspect(n.target,shapes.get(n.target)!);inspect(n.tool,shapes.get(n.tool)!);}
  }
  const final=shapes.get(plan.root)!,evidence=inspect(plan.root,final),step=kernel.step(final);
  if(!(step instanceof Blob)||!step.size)throw Error("Missing Boolean STEP.");
  return {step,...evidence};
 }finally{const errors:unknown[]=[];for(const s of owned.reverse())try{kernel.dispose(s);}catch(e){errors.push(e);}if(errors.length)throw new AggregateError(errors,"Boolean chain cleanup failed.");}
}

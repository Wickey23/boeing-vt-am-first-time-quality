import type {AxialCylinder} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
import type {BooleanKind,BooleanPlan} from "./cad-precision-boolean";
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
type RadialNode={id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
const dot=(a:Point3,b:Point3)=>a.reduce((v,n,i)=>v+n*b[i],0);
/** Integrate exact annular volumes in a shared axial frame. World bounds are
 * computed from each occupied annulus/slab, not an enclosing cylinder. */
export function analyzeCoaxialStages(nodes:RadialNode[]):Record<string,Evidence>{
 const cylinders=nodes.filter((n):n is Extract<RadialNode,{kind:"cylinder"}>=>n.kind==="cylinder");
 if(!cylinders.length||cylinders.length>12)throw Error("At most 12 coaxial source cylinders.");
 const first=cylinders[0].cylinder,d=first.direction,o=first.origin;
 const axial=new Map<string,[number,number]>();
 for(const {id,cylinder:p} of cylinders){
  const delta=p.origin.map((v,i)=>v-o[i]) as Point3,t=dot(delta,d);
  const offset=Math.hypot(...delta.map((v,i)=>v-t*d[i]));
  if(Math.hypot(...p.direction.map((v,i)=>v-d[i]))>1e-9||offset>1e-8)throw Error("Cylindrical chains currently require coaxial cylinders.");
  axial.set(id,[t,t+p.heightMm]);
 }
 const rs=[...new Set([0,...cylinders.map(n=>n.cylinder.radiusMm)])].sort((a,b)=>a-b);
 const raw=[...axial.values()].flat().sort((a,b)=>a-b);
 const zs:number[]=[];for(const z of raw)if(!zs.length||Math.abs(z-zs.at(-1)!)>1e-9)zs.push(z);
 const nr=rs.length-1,nz=zs.length-1,total=nr*nz,idx=(i:number,j:number)=>i*nz+j;
 const masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null);
 for(const n of nodes){
  const mask=new Uint8Array(total);
  if(n.kind==="cylinder"){
   const [lo,hi]=axial.get(n.id)!;
   for(let i=0;i<nr;i++)for(let j=0;j<nz;j++)if(rs[i+1]<=n.cylinder.radiusMm&&zs[j]>=lo-1e-9&&zs[j+1]<=hi+1e-9)mask[idx(i,j)]=1;
  }else{
   const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=0;
   for(let i=0;i<total;i++){
    if(a[i]&&b[i]){const r=Math.floor(i/nz),z=i%nz;overlap+=Math.PI*(rs[r+1]**2-rs[r]**2)*(zs[z+1]-zs[z]);}
    mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));
   }
   if(overlap<=1e-6)throw Error("Operands must have positive volumetric overlap.");
  }
  let volume=0,count=0,start=-1;
  const min:Point3=[Infinity,Infinity,Infinity],max:Point3=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<nr;i++)for(let j=0;j<nz;j++)if(mask[idx(i,j)]){
   count++;start=idx(i,j);volume+=Math.PI*(rs[i+1]**2-rs[i]**2)*(zs[j+1]-zs[j]);
   for(let k=0;k<3;k++){
    const a=o[k]+zs[j]*d[k],b=o[k]+zs[j+1]*d[k],r=rs[i+1]*Math.sqrt(Math.max(0,1-d[k]*d[k]));
    min[k]=Math.min(min[k],Math.min(a,b)-r);max[k]=Math.max(max[k],Math.max(a,b)+r);
   }
  }
  if(start<0||volume<=1e-6||!Number.isFinite(volume))throw Error("Boolean result is empty.");
  const seen=new Set([start]),q=[start];
  for(let k=0;k<q.length;k++){const i=Math.floor(q[k]/nz),j=q[k]%nz;for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(x>=0&&x<nr&&y>=0&&y<nz&&mask[idx(x,y)]&&!seen.has(idx(x,y))){seen.add(idx(x,y));q.push(idx(x,y));}}
  if(seen.size!==count)throw Error("Boolean would create disconnected solids.");
  if(n.kind==="cylinder"){const nominal=Math.PI*n.cylinder.radiusMm**2*n.cylinder.heightMm;if(Math.abs(volume-nominal)/nominal>1e-8)throw Error("Axial partition failed source volume conservation.");}
  masks.set(n.id,mask);stages[n.id]={expectedVolumeMm3:volume,expectedBounds:[min,max]};
 }
 return stages;
}

import type {Box,BooleanKind,BooleanPlan} from "./cad-precision-boolean";
import type {RotatedBox} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
type P=[number,number];
type Node={id:string;kind:"box";box:Box}|{id:string;kind:"rotated-box";box:RotatedBox}|{id:string;kind:BooleanKind;target:string;tool:string};
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
const EPS=1e-9;
const area=(p:P[])=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-a[1]*b[0];},0))/2;
function corners(b:Box|RotatedBox):P[]{
 const cx=(b.min[0]+b.max[0])/2,cy=(b.min[1]+b.max[1])/2,angle=b.kind==="rotated-box"?b.angleDeg*Math.PI/180:0,c=Math.cos(angle),s=Math.sin(angle);
 return ([[b.min[0],b.min[1]],[b.max[0],b.min[1]],[b.max[0],b.max[1]],[b.min[0],b.max[1]]] as P[]).map(([x,y])=>[cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c]);
}
type Line={a:P;b:P};
function distance(l:Line,p:P){return ((l.b[0]-l.a[0])*(p[1]-l.a[1])-(l.b[1]-l.a[1])*(p[0]-l.a[0]))/Math.hypot(l.b[0]-l.a[0],l.b[1]-l.a[1]);}
function clip(poly:P[],l:Line,sign:number):P[]{
 const out:P[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=sign*distance(l,a),db=sign*distance(l,b);
  if(da>=-EPS)out.push(a);
  if((da>EPS&&db< -EPS)||(da< -EPS&&db>EPS)){const t=da/(da-db);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
 }
 return out;
}
/** Partition XY into convex cells along actual rotated rectangle edge lines, then
 * integrate exact polygon areas over the common Z intervals. No rasterization. */
export function analyzeRotatedStages(nodes:Node[]):Record<string,Evidence>{
 const leaves=nodes.filter((n):n is Extract<Node,{kind:"box"|"rotated-box"}>=>n.kind==="box"||n.kind==="rotated-box");
 if(leaves.length<2||leaves.length>8)throw Error("Rotated chains support 2–8 rectangular source solids.");
 const profiles=leaves.map(n=>{const p=corners(n.box);return {id:n.id,box:n.box,p,lines:p.map((a,i)=>({a,b:p[(i+1)%p.length]}))};});
 const all=profiles.flatMap(p=>p.p),minX=Math.min(...all.map(p=>p[0])),maxX=Math.max(...all.map(p=>p[0])),minY=Math.min(...all.map(p=>p[1])),maxY=Math.max(...all.map(p=>p[1]));
 let cells:P[][]=[[[minX,minY],[maxX,minY],[maxX,maxY],[minX,maxY]]];
 for(const l of profiles.flatMap(p=>p.lines)){
  const next:P[][]=[];
  for(const p of cells){
   const ds=p.map(q=>distance(l,q));
   if(ds.every(v=>v>=-EPS)||ds.every(v=>v<=EPS)){next.push(p);continue;}
   for(const sign of [-1,1]){const q=clip(p,l,sign);if(q.length>=3&&area(q)>1e-10)next.push(q);}
  }
  if(next.length>1500)throw Error("Rotated planar partition exceeds budget.");cells=next;
 }
 const geometry=cells.map(p=>({p,area:area(p),center:p.reduce((s,q)=>[s[0]+q[0]/p.length,s[1]+q[1]/p.length],[0,0] as P)}));
 const zs=[...new Set(leaves.flatMap(n=>[n.box.min[2],n.box.max[2]]))].sort((a,b)=>a-b),nz=zs.length-1,total=geometry.length*nz;
 if(total>20000||total<1)throw Error("Rotated solid partition exceeds budget.");
 const masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null),idx=(i:number,j:number)=>i*nz+j;
 for(const n of nodes){
  const mask=new Uint8Array(total);
  if(n.kind==="box"||n.kind==="rotated-box"){
   const profile=profiles.find(p=>p.id===n.id)!;
   for(let i=0;i<geometry.length;i++)if(profile.lines.every(l=>distance(l,geometry[i].center)>=-EPS))for(let j=0;j<nz;j++)if(zs[j]>=n.box.min[2]&&zs[j+1]<=n.box.max[2])mask[idx(i,j)]=1;
  }else{
   const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=0;
   for(let i=0;i<total;i++){if(a[i]&&b[i])overlap+=geometry[Math.floor(i/nz)].area*(zs[i%nz+1]-zs[i%nz]);mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));}
   if(overlap<=1e-6)throw Error("Operands must have positive volumetric overlap.");
  }
  let volume=0;const min:Point3=[Infinity,Infinity,Infinity],max:Point3=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<geometry.length;i++)for(let j=0;j<nz;j++)if(mask[idx(i,j)]){
   volume+=geometry[i].area*(zs[j+1]-zs[j]);min[2]=Math.min(min[2],zs[j]);max[2]=Math.max(max[2],zs[j+1]);
   for(const p of geometry[i].p)for(let k=0;k<2;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  }
  if(volume<=1e-6||!Number.isFinite(volume))throw Error("Boolean result is empty or numerically unresolved.");
  if(n.kind==="box"||n.kind==="rotated-box"){const nominal=n.box.max.reduce((a,v,i)=>a*(v-n.box.min[i]),1);if(Math.abs(volume-nominal)/nominal>1e-8)throw Error("Rotated source partition failed volume conservation.");}
  masks.set(n.id,mask);stages[n.id]={expectedVolumeMm3:volume,expectedBounds:[min,max]};
 }
 return stages;
}

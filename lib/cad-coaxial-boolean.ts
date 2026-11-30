import type {AxialCylinder} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
import type {BooleanKind,BooleanPlan} from "./cad-precision-boolean";
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
type RadialNode={id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
/** Exact annular-sector (full revolution) volume integration over radius/axis breakpoints. */
export function analyzeCoaxialStages(nodes:RadialNode[]):Record<string,Evidence>{
 const cylinders=nodes.filter((n):n is Extract<RadialNode,{kind:"cylinder"}>=>n.kind==="cylinder");
 if(!cylinders.length||cylinders.length>12)throw Error("At most 12 coaxial source cylinders.");
 const first=cylinders[0].cylinder,axis=first.direction.indexOf(1),cross=[0,1,2].filter(i=>i!==axis);
 for(const {cylinder:p} of cylinders)if(p.direction.indexOf(1)!==axis||cross.some(i=>p.origin[i]!==first.origin[i]))throw Error("Cylindrical chains currently require exactly coaxial cylinders.");
 const rs=[...new Set([0,...cylinders.map(n=>n.cylinder.radiusMm)])].sort((a,b)=>a-b),zs=[...new Set(cylinders.flatMap(n=>[n.cylinder.origin[axis],n.cylinder.origin[axis]+n.cylinder.heightMm]))].sort((a,b)=>a-b);
 const nr=rs.length-1,nz=zs.length-1,total=nr*nz,idx=(i:number,j:number)=>i*nz+j;
 const masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null);
 for(const n of nodes){
  const mask=new Uint8Array(total);
  if(n.kind==="cylinder"){const p=n.cylinder;for(let i=0;i<nr;i++)for(let j=0;j<nz;j++)if(rs[i+1]<=p.radiusMm&&zs[j]>=p.origin[axis]&&zs[j+1]<=p.origin[axis]+p.heightMm)mask[idx(i,j)]=1;}
  else{const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=false;for(let i=0;i<total;i++){if(a[i]&&b[i])overlap=true;mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));}if(!overlap)throw Error("Operands must have positive volumetric overlap.");}
  let v=0,r=0,zmin=Infinity,zmax=-Infinity,count=0,start=-1;
  for(let i=0;i<nr;i++)for(let j=0;j<nz;j++)if(mask[idx(i,j)]){count++;start=idx(i,j);v+=Math.PI*(rs[i+1]**2-rs[i]**2)*(zs[j+1]-zs[j]);r=Math.max(r,rs[i+1]);zmin=Math.min(zmin,zs[j]);zmax=Math.max(zmax,zs[j+1]);}
  if(start<0||v<=1e-6)throw Error("Boolean result is empty.");
  const seen=new Set([start]),q=[start];
  for(let k=0;k<q.length;k++){const i=Math.floor(q[k]/nz),j=q[k]%nz;for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(x>=0&&x<nr&&y>=0&&y<nz&&mask[idx(x,y)]&&!seen.has(idx(x,y))){seen.add(idx(x,y));q.push(idx(x,y));}}
  if(seen.size!==count)throw Error("Boolean would create disconnected solids.");
  const min=first.origin.slice() as Point3,max=first.origin.slice() as Point3;
  min[axis]=zmin;max[axis]=zmax;for(const i of cross){min[i]-=r;max[i]+=r;}
  masks.set(n.id,mask);stages[n.id]={expectedVolumeMm3:v,expectedBounds:[min,max]};
 }
 return stages;
}

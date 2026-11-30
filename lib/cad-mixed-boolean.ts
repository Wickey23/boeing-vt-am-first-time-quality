import type {Box,BooleanKind,BooleanPlan} from "./cad-precision-boolean";
import type {AxialCylinder} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
type Node={id:string;kind:"box";box:Box}|{id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
type Cell={area:number;min:[number,number];max:[number,number];neighbors:number[];rect:[number,number];ring?:{center:[number,number];outer:number}};
const GAP=.001;
/** Exact planar rectangular cells with strictly internal disjoint or concentric disk groups,
 * integrated over axial slabs. No rasterization or kernel-dependent volume estimate. */
export function analyzeMixedStages(nodes:Node[]):Record<string,Evidence>{
 const boxes=nodes.filter((n):n is Extract<Node,{kind:"box"}>=>n.kind==="box"),cyls=nodes.filter((n):n is Extract<Node,{kind:"cylinder"}>=>n.kind==="cylinder");
 if(!boxes.length||!cyls.length||boxes.length+cyls.length>12)throw Error("Mixed chains require 1–12 total source primitives.");
 const axis=cyls[0].cylinder.direction.indexOf(1),[u,v]=[0,1,2].filter(i=>i!==axis);
 if(cyls.some(n=>n.cylinder.direction.indexOf(1)!==axis))throw Error("Mixed chains require parallel principal-axis cylinders.");
 const cuts=(a:number)=>[...new Set(boxes.flatMap(n=>[n.box.min[a],n.box.max[a]]))].sort((a,b)=>a-b);
 const xs=cuts(u),ys=cuts(v),zs=[...new Set([...cuts(axis),...cyls.flatMap(n=>[n.cylinder.origin[axis],n.cylinder.origin[axis]+n.cylinder.heightMm])])].sort((a,b)=>a-b);
 const nx=xs.length-1,ny=ys.length-1,nz=zs.length-1;
 type DiskGroup={center:[number,number];radii:number[];rect:[number,number]};
 const groups=new Map<string,DiskGroup>();
 for(const {cylinder:c} of cyls){
  const center:[number,number]=[c.origin[u],c.origin[v]],key=JSON.stringify(center),r=c.radiusMm;
  const i=xs.findIndex((x,k)=>k<nx&&center[0]-r>x+GAP&&center[0]+r<xs[k+1]-GAP);
  const j=ys.findIndex((y,k)=>k<ny&&center[1]-r>y+GAP&&center[1]+r<ys[k+1]-GAP);
  if(i<0||j<0)throw Error("Cylinder footprint must be strictly inside one rectangular partition cell.");
  const g=groups.get(key)??{center,radii:[],rect:[i,j]};
  if(g.rect[0]!==i||g.rect[1]!==j)throw Error("Concentric disks span different partition cells.");
  if(!g.radii.includes(r))g.radii.push(r);groups.set(key,g);
 }
 const disks=[...groups.values()];
 for(const g of disks)g.radii.sort((a,b)=>a-b);
 for(let i=0;i<disks.length;i++)for(let j=i+1;j<disks.length;j++){
  const a=disks[i],b=disks[j];if(Math.hypot(a.center[0]-b.center[0],a.center[1]-b.center[1])<=a.radii.at(-1)!+b.radii.at(-1)!+GAP)throw Error("Distinct cylinder footprints must be disjoint with positive clearance or exactly concentric.");
 }
 const cells:Cell[]=[],rectIndex=(i:number,j:number)=>i*ny+j;
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const area=(xs[i+1]-xs[i])*(ys[j+1]-ys[j])-disks.filter(g=>g.rect[0]===i&&g.rect[1]===j).reduce((n,g)=>n+Math.PI*g.radii.at(-1)!**2,0);
  if(!(area>0))throw Error("Invalid mixed planar cell area.");
  const neighbors:number[]=[];for(const [x,y] of [[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(x>=0&&x<nx&&y>=0&&y<ny)neighbors.push(rectIndex(x,y));
  cells.push({area,min:[xs[i],ys[j]],max:[xs[i+1],ys[j+1]],neighbors,rect:[i,j]});
 }
 for(const g of disks){
  let inner=0,previous=-1;
  for(const outer of g.radii){
   const id=cells.length,neighbors=previous<0?[]:[previous];
   cells.push({area:Math.PI*(outer**2-inner**2),min:[g.center[0]-outer,g.center[1]-outer],max:[g.center[0]+outer,g.center[1]+outer],neighbors,rect:g.rect,ring:{center:g.center,outer}});
   if(previous>=0)cells[previous].neighbors.push(id);previous=id;inner=outer;
  }
  const outerRect=rectIndex(...g.rect);cells[previous].neighbors.push(outerRect);cells[outerRect].neighbors.push(previous);
 }
 const total=cells.length*nz;if(total<1||total>15000)throw Error("Mixed cell decomposition exceeds budget.");
 const idx=(c:number,z:number)=>c*nz+z,masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null);
 for(const n of nodes){
  const mask=new Uint8Array(total);
  if(n.kind==="box"||n.kind==="cylinder"){
   for(let i=0;i<cells.length;i++){
    const cell=cells[i],[x,y]=cell.rect;
    const inside=n.kind==="box"?xs[x]>=n.box.min[u]&&xs[x+1]<=n.box.max[u]&&ys[y]>=n.box.min[v]&&ys[y+1]<=n.box.max[v]:!!cell.ring&&cell.ring.center[0]===n.cylinder.origin[u]&&cell.ring.center[1]===n.cylinder.origin[v]&&cell.ring.outer<=n.cylinder.radiusMm;
    if(!inside)continue;
    const low=n.kind==="box"?n.box.min[axis]:n.cylinder.origin[axis],high=n.kind==="box"?n.box.max[axis]:n.cylinder.origin[axis]+n.cylinder.heightMm;
    for(let k=0;k<nz;k++)if(zs[k]>=low&&zs[k+1]<=high)mask[idx(i,k)]=1;
   }
  }else{
   const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=false;
   for(let i=0;i<total;i++){if(a[i]&&b[i])overlap=true;mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));}
   if(!overlap)throw Error("Operands must have positive volumetric overlap.");
  }
  let volume=0,count=0,start=-1;
  const min:Point3=[Infinity,Infinity,Infinity],max:Point3=[-Infinity,-Infinity,-Infinity];
  for(let c=0;c<cells.length;c++)for(let z=0;z<nz;z++){
   if(!mask[idx(c,z)])continue;const cell=cells[c];start=idx(c,z);count++;volume+=cell.area*(zs[z+1]-zs[z]);
   min[u]=Math.min(min[u],cell.min[0]);min[v]=Math.min(min[v],cell.min[1]);min[axis]=Math.min(min[axis],zs[z]);
   max[u]=Math.max(max[u],cell.max[0]);max[v]=Math.max(max[v],cell.max[1]);max[axis]=Math.max(max[axis],zs[z+1]);
  }
  if(start<0||volume<=1e-6)throw Error("Boolean result is empty.");
  const seen=new Uint8Array(total),queue=[start];seen[start]=1;
  for(let k=0;k<queue.length;k++){
   const c=Math.floor(queue[k]/nz),z=queue[k]%nz;
   const neighbors=cells[c].neighbors.map(i=>idx(i,z));if(z>0)neighbors.push(idx(c,z-1));if(z+1<nz)neighbors.push(idx(c,z+1));
   for(const i of neighbors)if(mask[i]&&!seen[i]){seen[i]=1;queue.push(i);}
  }
  if(queue.length!==count)throw Error("Boolean would create disconnected solids.");
  masks.set(n.id,mask);stages[n.id]={expectedVolumeMm3:volume,expectedBounds:[min,max]};
 }
 return stages;
}

import type {Box,BooleanKind,BooleanPlan} from "./cad-precision-boolean";
import type {RotatedBox,OrientedBox} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
import {placePoint} from "./assembly-placement";
type P=Point3;
type Solid=Box|RotatedBox|OrientedBox;
type Node={id:string;kind:"box";box:Box}|{id:string;kind:"rotated-box";box:RotatedBox}|{id:string;kind:"oriented-box";box:OrientedBox}|{id:string;kind:BooleanKind;target:string;tool:string};
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
type Plane={n:P;d:number};
type Cell=P[][];
const EPS=1e-8;
const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:P,b:P)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:P,b:P):P=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(p:P):P=>{const n=Math.hypot(...p);if(n<EPS)throw Error("Degenerate clipping plane.");return p.map(v=>v/n) as P;};
const average=(p:P[]):P=>[0,1,2].map(i=>p.reduce((n,q)=>n+q[i]/p.length,0)) as P;
function unique(points:P[]){const out:P[]=[];for(const p of points)if(!out.some(q=>Math.hypot(...sub(p,q))<EPS))out.push(p);return out;}
const distance=(p:P,l:Plane)=>dot(p,l.n)-l.d;
function faces(min:P,max:P):Cell{
 const [x,y,z]=min,[a,b,c]=max;
 const p:P[]=[[x,y,z],[a,y,z],[a,b,z],[x,b,z],[x,y,c],[a,y,c],[a,b,c],[x,b,c]];
 return [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].map(f=>f.map(i=>p[i]));
}
function worldFaces(b:Solid):Cell{
 const f=faces(b.min,b.max);
 if(b.kind==="box")return f;
 if(b.kind==="oriented-box")return f.map(p=>p.map(q=>placePoint(q,{translationMm:b.origin,rotationDeg:b.rotationDeg})));
 const cx=(b.min[0]+b.max[0])/2,cy=(b.min[1]+b.max[1])/2,a=b.angleDeg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 return f.map(p=>p.map(([x,y,z]):P=>[cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c,z]));
}
function planes(f:Cell):Plane[]{return f.map(p=>{const n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));return {n,d:dot(n,p[0])};});}
function clip(cell:Cell,l:Plane,sign:number):Cell{
 const out:Cell=[],cap:P[]=[];
 for(const f of cell){
  const q:P[]=[];
  for(let i=0;i<f.length;i++){
   const a=f[i],b=f[(i+1)%f.length],da=sign*distance(a,l),db=sign*distance(b,l);
   if(da>=-EPS){q.push(a);if(Math.abs(da)<=EPS)cap.push(a);}
   if((da>EPS&&db< -EPS)||(da< -EPS&&db>EPS)){
    const t=da/(da-db),p=a.map((v,k)=>v+t*(b[k]-v)) as P;q.push(p);cap.push(p);
   }
  }
  const u=unique(q);if(u.length>=3)out.push(u);
 }
 const ring=unique(cap);
 if(ring.length>=3){
  const center=average(ring),u=unit(sub(ring[0],center)),v=cross(l.n,u);
  ring.sort((a,b)=>Math.atan2(dot(sub(a,center),v),dot(sub(a,center),u))-Math.atan2(dot(sub(b,center),v),dot(sub(b,center),u)));
  out.push(ring);
 }
 return out;
}
function measure(cell:Cell){
 const points=unique(cell.flat()),center=average(points);
 let volume=0;
 for(const f of cell)for(let i=1;i<f.length-1;i++)volume+=Math.abs(dot(sub(f[0],center),cross(sub(f[i],center),sub(f[i+1],center))))/6;
 return {points,center,volume};
}
/** Independent convex polyhedron arrangement, not a mesh Boolean or voxel approximation.
 * Clip an enclosing cell by each actual source face plane, then classify each cell. */
export function analyzeOrientedStages(nodes:Node[]):Record<string,Evidence>{
 const leaves=nodes.filter((n):n is Extract<Node,{kind:"box"|"rotated-box"|"oriented-box"}>=>n.kind==="box"||n.kind==="rotated-box"||n.kind==="oriented-box");
 if(leaves.length<2||leaves.length>4)throw Error("Full 3D orientation currently supports 2–4 rectangular source solids.");
 const profiles=leaves.map(n=>{const f=worldFaces(n.box);return {id:n.id,box:n.box,faces:f,planes:planes(f)};});
 const points=profiles.flatMap(p=>p.faces.flat()),min=[0,1,2].map(i=>Math.min(...points.map(p=>p[i]))) as P,max=[0,1,2].map(i=>Math.max(...points.map(p=>p[i]))) as P;
 let cells:Cell[]=[faces(min,max)];
 for(const l of profiles.flatMap(p=>p.planes)){
  const next:Cell[]=[];
  for(const c of cells){
   const ds=c.flat().map(p=>distance(p,l));
   if(ds.every(v=>v>=-EPS)||ds.every(v=>v<=EPS)){next.push(c);continue;}
   for(const sign of [-1,1]){const q=clip(c,l,sign);if(q.length>=4&&measure(q).volume>1e-10)next.push(q);}
  }
  if(next.length>4000)throw Error("Full 3D convex partition exceeds cell budget.");cells=next;
 }
 const geometry=cells.map(measure),masks=new Map<string,Uint8Array>(),stages:Record<string,Evidence>=Object.create(null);
 for(const n of nodes){
  const mask=new Uint8Array(geometry.length);
  if(n.kind==="box"||n.kind==="rotated-box"||n.kind==="oriented-box"){
   const p=profiles.find(p=>p.id===n.id)!;
   geometry.forEach((g,i)=>{if(p.planes.every(l=>distance(g.center,l)<=EPS))mask[i]=1;});
  }else{
   const a=masks.get(n.target)!,b=masks.get(n.tool)!;let overlap=0;
   geometry.forEach((g,i)=>{if(a[i]&&b[i])overlap+=g.volume;mask[i]=Number(n.kind==="union"?!!(a[i]||b[i]):n.kind==="subtract"?!!(a[i]&&!b[i]):!!(a[i]&&b[i]));});
   if(overlap<=1e-6)throw Error("Operands must have positive volumetric overlap.");
  }
  let volume=0;const min:P=[Infinity,Infinity,Infinity],max:P=[-Infinity,-Infinity,-Infinity];
  geometry.forEach((g,i)=>{if(!mask[i])return;volume+=g.volume;for(const p of g.points)for(let j=0;j<3;j++){min[j]=Math.min(min[j],p[j]);max[j]=Math.max(max[j],p[j]);}});
  if(!Number.isFinite(volume)||volume<=1e-6)throw Error("Boolean result is empty or numerically unresolved.");
  if(n.kind==="box"||n.kind==="rotated-box"||n.kind==="oriented-box"){const nominal=n.box.max.reduce((v,x,i)=>v*(x-n.box.min[i]),1);if(Math.abs(volume-nominal)/nominal>1e-8)throw Error("3D partition failed source volume conservation.");}
  masks.set(n.id,mask);stages[n.id]={expectedVolumeMm3:volume,expectedBounds:[min,max]};
 }
 return stages;
}

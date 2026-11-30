import type {AxialCylinder} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
import type {BooleanKind,BooleanPlan} from "./cad-precision-boolean";
type Node={id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
type Disk={x:number;y:number;r:number};
const TAU=2*Math.PI,EPS=1e-8;
const dot=(a:Point3,b:Point3)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a:Point3,b:Point3):Point3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:number)=>((a%TAU)+TAU)%TAU;
const sub=(a:Point3,b:Point3)=>a.map((v,i)=>v-b[i]) as Point3;
export function isCoaxial(nodes:Node[]){
 const cs=nodes.filter((n):n is Extract<Node,{kind:"cylinder"}>=>n.kind==="cylinder").map(n=>n.cylinder);
 if(!cs.length)return false;
 const d=cs[0].direction,o=cs[0].origin;
 return cs.every(c=>{const v=sub(c.origin,o),t=dot(v,d);return Math.hypot(...sub(c.direction,d))<=1e-9&&Math.hypot(...v.map((x,i)=>x-t*d[i]))<=EPS;});
}
/** Analytic circular arc arrangement. Each open arc has constant membership
 * in all other disks. Green's theorem integrates oriented result boundaries. */
export function analyzeParallelStages(nodes:Node[]):Record<string,Evidence>{
 const leaves=nodes.filter((n):n is Extract<Node,{kind:"cylinder"}>=>n.kind==="cylinder");
 if(leaves.length<2||leaves.length>8)throw Error("Offset parallel cylinders support 2–8 source solids.");
 const o=leaves[0].cylinder.origin,d=leaves[0].cylinder.direction;
 const helper:Point3=Math.abs(d[0])<.8?[1,0,0]:[0,1,0],raw=cross(helper,d),u=raw.map(x=>x/Math.hypot(...raw)) as Point3,v=cross(d,u);
 const disks:Disk[]=[],sources=new Map<string,{disk:number;lo:number;hi:number}>();
 for(const n of leaves){
  const c=n.cylinder;if(Math.hypot(...sub(c.direction,d))>1e-9)throw Error("Offset cylindrical chains require parallel axes.");
  const q=sub(c.origin,o),x=dot(q,u),y=dot(q,v),lo=dot(q,d);
  let disk=disks.findIndex(p=>Math.hypot(p.x-x,p.y-y)<EPS&&Math.abs(p.r-c.radiusMm)<EPS);
  if(disk<0){disk=disks.length;disks.push({x,y,r:c.radiusMm});}
  sources.set(n.id,{disk,lo,hi:lo+c.heightMm});
 }
 const cuts=disks.map(()=>[0,TAU]);
 for(let i=0;i<disks.length;i++)for(let j=i+1;j<disks.length;j++){
  const a=disks[i],b=disks[j],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy),sum=a.r+b.r,diff=Math.abs(a.r-b.r);
  if(l<EPS)continue;
  if(Math.abs(l-sum)<EPS||Math.abs(l-diff)<EPS)throw Error("Tangent circular footprints are not qualified.");
  if(l>=sum||l<=diff)continue;
  const theta=Math.atan2(dy,dx),alpha=Math.acos(Math.max(-1,Math.min(1,(a.r*a.r+l*l-b.r*b.r)/(2*a.r*l)))),beta=Math.acos(Math.max(-1,Math.min(1,(b.r*b.r+l*l-a.r*a.r)/(2*b.r*l))));
  cuts[i].push(norm(theta-alpha),norm(theta+alpha));cuts[j].push(norm(theta+Math.PI-beta),norm(theta+Math.PI+beta));
 }
 type Arc={disk:number;a:number;b:number;inside:number;outside:number;area:number};
 const arcs:Arc[]=[];
 for(let i=0;i<disks.length;i++){
  const p=disks[i],angles=cuts[i].sort((a,b)=>a-b).filter((x,j,a)=>j===0||x-a[j-1]>1e-12);
  if(angles.at(-1)!<TAU-1e-12)angles.push(TAU);
  for(let j=0;j<angles.length-1;j++){
   const a=angles[j],b=angles[j+1],t=(a+b)/2,x=p.x+p.r*Math.cos(t),y=p.y+p.r*Math.sin(t);let outside=0;
   for(let k=0;k<disks.length;k++)if(k!==i){
    const q=disks[k],delta=Math.hypot(x-q.x,y-q.y)-q.r;
    if(Math.abs(delta)<EPS)throw Error("Circular boundary classification is numerically unresolved.");
    if(delta<0)outside|=1<<k;
   }
   const area=(p.r*p.r*(b-a)+p.r*p.x*(Math.sin(b)-Math.sin(a))+p.r*p.y*(Math.cos(a)-Math.cos(b)))/2;
   arcs.push({disk:i,a,b,inside:outside|(1<<i),outside,area});
  }
 }
 const zRaw=[...sources.values()].flatMap(s=>[s.lo,s.hi]).sort((a,b)=>a-b),zs=zRaw.filter((z,i)=>i===0||z-zRaw[i-1]>1e-9);
 const stats=nodes.map(()=>({volume:0,overlap:0,min:[Infinity,Infinity,Infinity] as Point3,max:[-Infinity,-Infinity,-Infinity] as Point3})),indices=new Map(nodes.map((n,i)=>[n.id,i]));
 function memberships(mask:number,z:number){
  const values:boolean[]=[];
  for(const n of nodes){
   if(n.kind==="cylinder"){const s=sources.get(n.id)!;values.push(z>s.lo&&z<s.hi&&!!(mask&(1<<s.disk)));}
   else{const a=values[indices.get(n.target)!],b=values[indices.get(n.tool)!];values.push(n.kind==="union"?a||b:n.kind==="subtract"?a&&!b:a&&b);}
  }
  return values;
 }
 for(let z=0;z<zs.length-1;z++){
  const lo=zs[z],hi=zs[z+1],h=hi-lo,mid=(lo+hi)/2,areas=nodes.map(()=>0);
  for(const arc of arcs){
   const p=disks[arc.disk],inside=memberships(arc.inside,mid),outside=memberships(arc.outside,mid);
   for(let n=0;n<nodes.length;n++){
    if(inside[n]===outside[n])continue;
    areas[n]+=(inside[n]?1:-1)*arc.area;
    for(let k=0;k<3;k++){
     const base=o[k]+u[k]*p.x+v[k]*p.y,A=p.r*u[k],B=p.r*v[k];
     const t=norm(Math.atan2(B,A)),candidates=[arc.a,arc.b];
     for(const q of [t,norm(t+Math.PI)])if(q>arc.a&&q<arc.b)candidates.push(q);
     for(const theta of candidates){const x=base+A*Math.cos(theta)+B*Math.sin(theta);stats[n].min[k]=Math.min(stats[n].min[k],x+Math.min(lo*d[k],hi*d[k]));stats[n].max[k]=Math.max(stats[n].max[k],x+Math.max(lo*d[k],hi*d[k]));}
    }
   }
  }
  for(let i=0;i<nodes.length;i++){
   if(areas[i]< -1e-7||!Number.isFinite(areas[i]))throw Error("Invalid circular boundary integration.");
   const area=Math.max(0,areas[i]);stats[i].volume+=area*h;
   const n=nodes[i];if(n.kind!=="cylinder"){
    const a=areas[indices.get(n.target)!],b=areas[indices.get(n.tool)!];
    stats[i].overlap+=Math.max(0,n.kind==="union"?a+b-area:n.kind==="subtract"?a-area:area)*h;
   }
  }
 }
 const stages:Record<string,Evidence>=Object.create(null);
 for(let i=0;i<nodes.length;i++){
  const n=nodes[i],s=stats[i];
  if(n.kind!=="cylinder"&&s.overlap<=1e-6)throw Error("Operands must have positive volumetric overlap.");
  if(!Number.isFinite(s.volume)||s.volume<=1e-6||[...s.min,...s.max].some(x=>!Number.isFinite(x)))throw Error("Boolean result is empty or numerically unresolved.");
  if(n.kind==="cylinder"){const expected=Math.PI*n.cylinder.radiusMm**2*n.cylinder.heightMm;if(Math.abs(s.volume-expected)/expected>1e-8)throw Error("Circular partition failed source volume conservation.");}
  stages[n.id]={expectedVolumeMm3:s.volume,expectedBounds:[s.min,s.max]};
 }
 return stages;
}

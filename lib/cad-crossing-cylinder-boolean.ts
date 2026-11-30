import type {AxialCylinder} from "./cad-boolean-primitives";
import type {Point3} from "./cad-precision-kernel";
import type {BooleanKind,BooleanPlan} from "./cad-precision-boolean";
type Node={id:string;kind:"cylinder";cylinder:AxialCylinder}|{id:string;kind:BooleanKind;target:string;tool:string};
type Evidence=Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">;
const dot=(a:Point3,b:Point3)=>a.reduce((n,v,i)=>n+v*b[i],0);
const sub=(a:Point3,b:Point3)=>a.map((v,i)=>v-b[i]) as Point3;
const add=(a:Point3,b:Point3,t:number)=>a.map((v,i)=>v+t*b[i]) as Point3;
const cross=(a:Point3,b:Point3):Point3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function hasNonparallelAxes(nodes:Node[]){
 const cs=nodes.filter((n):n is Extract<Node,{kind:"cylinder"}>=>n.kind==="cylinder");
 return cs.some(n=>Math.hypot(...cross(cs[0].cylinder.direction,n.cylinder.direction))>1e-9);
}
function cylinderEvidence(c:AxialCylinder):Evidence{
 const min:Point3=[0,0,0],max:Point3=[0,0,0];
 for(let i=0;i<3;i++){
  const end=c.origin[i]+c.direction[i]*c.heightMm,r=c.radiusMm*Math.sqrt(Math.max(0,1-c.direction[i]**2));
  min[i]=Math.min(c.origin[i],end)-r;max[i]=Math.max(c.origin[i],end)+r;
 }
 return {expectedVolumeMm3:Math.PI*c.radiusMm**2*c.heightMm,expectedBounds:[min,max]};
}
/** Integrate a perpendicular principal-axis intersection with finite cap clipping.
 * The two axial coordinates have independent clipped intervals in each normal slice.
 * Cap breakpoints are included explicitly, then each smooth interval is refined. */
function clippedPerpendicular(a:AxialCylinder,b:AxialCylinder,ta:number,tb:number,center:Point3):Evidence{
 const ia=a.direction.indexOf(1),ib=b.direction.indexOf(1);
 if(ia<0||ib<0||ia===ib)throw Error("Nonparallel intersection is clipped by an end cap; only perpendicular principal-axis clipping is qualified.");
 const iw=[0,1,2].find(i=>i!==ia&&i!==ib)!;
 const at:[number,number]=[-ta,a.heightMm-ta],bt:[number,number]=[-tb,b.heightMm-tb];
 const closest=(q:[number,number])=>Math.max(0,q[0],-q[1]);
 const wa=a.radiusMm**2-closest(bt)**2,wb=b.radiusMm**2-closest(at)**2;
 if(wa<=0||wb<=0)throw Error("Operands must have positive volumetric overlap.");
 const wmax=Math.sqrt(Math.min(wa,wb)),width=(q:[number,number],r:number)=>Math.max(0,Math.min(q[1],r)-Math.max(q[0],-r));
 const area=(w:number)=>width(at,Math.sqrt(Math.max(0,b.radiusMm**2-w*w)))*width(bt,Math.sqrt(Math.max(0,a.radiusMm**2-w*w)));
 const cuts=[0,Math.PI/2];
 for(const [q,r] of [[at,b.radiusMm],[bt,a.radiusMm]] as const)for(const cap of q){
  const k=r*r-cap*cap;if(k>0&&k<wmax*wmax)cuts.push(Math.asin(Math.sqrt(k)/wmax));
 }
 const angles=[...new Set(cuts)].sort((x,y)=>x-y);
 function integrate(count:number){
  let result=0;
  for(let j=0;j<angles.length-1;j++){
   const lo=angles[j],hi=angles[j+1],h=(hi-lo)/count;let sum=0;
   for(let i=0;i<=count;i++){const t=lo+h*i;sum+=(i===0||i===count?1:i%2?4:2)*area(wmax*Math.sin(t))*wmax*Math.cos(t);}
   result+=sum*h/3;
  }
  return 2*result;
 }
 const low=integrate(1024),high=integrate(2048);
 if(!Number.isFinite(high)||high<=1e-6||Math.abs(high-low)/high>1e-9)throw Error("Clipped cylinder quadrature did not converge or overlap is too small.");
 const min=center.slice() as Point3,max=center.slice() as Point3;
 min[ia]+=Math.max(at[0],-b.radiusMm);max[ia]+=Math.min(at[1],b.radiusMm);
 min[ib]+=Math.max(bt[0],-a.radiusMm);max[ib]+=Math.min(bt[1],a.radiusMm);
 min[iw]-=wmax;max[iw]+=wmax;
 return {expectedVolumeMm3:high,expectedBounds:[min,max]};
}
/** Two intersecting infinite cylinders yield a parallelogram
 * cross-section at each coordinate normal to their axes' plane.
 * Perpendicular principal-axis cases additionally allow finite cap clipping. */
export function analyzeCrossingStages(nodes:Node[]):Record<string,Evidence>{
 if(nodes.length!==3||nodes[0].kind!=="cylinder"||nodes[1].kind!=="cylinder"||nodes[2].kind==="cylinder")throw Error("Nonparallel operations currently require two original cylinders and one operation.");
 const a=nodes[0].cylinder,b=nodes[1].cylinder,op=nodes[2];
 const target=op.target===nodes[0].id?a:b,tool=op.tool===nodes[0].id?a:b;
 if(op.kind==="subtract"&&tool.radiusMm>=target.radiusMm-.001)throw Error("Nonparallel subtraction splits the target or leaves insufficient clearance; tool must be smaller.");
 const da=a.direction,db=b.direction,c=dot(da,db),raw=cross(da,db),s=Math.hypot(...raw);
 if(s<.2)throw Error("Nonparallel cylinder angle is too shallow for this qualification.");
 const delta=sub(b.origin,a.origin),ta=(dot(delta,da)-c*dot(delta,db))/(s*s),tb=(c*dot(delta,da)-dot(delta,db))/(s*s);
 const ca=add(a.origin,da,ta),cb=add(b.origin,db,tb);
 if(Math.hypot(...sub(ca,cb))>1e-8)throw Error("Nonparallel centerlines must intersect, not be skew.");
 const ra=a.radiusMm,rb=b.radiusMm,reachA=(rb+Math.abs(c)*ra)/s,reachB=(ra+Math.abs(c)*rb)/s;
 const clipped=ta<=reachA+.001||a.heightMm-ta<=reachA+.001||tb<=reachB+.001||b.heightMm-tb<=reachB+.001;
 const center=ca.map((x,i)=>(x+cb[i])/2) as Point3,n=raw.map(x=>x/s) as Point3;
 if(clipped){
  if(op.kind==="subtract")throw Error("Nonparallel subtraction clipped by an end cap is not yet qualified.");
  const e=clippedPerpendicular(a,b,ta,tb,center),ea=cylinderEvidence(a),eb=cylinderEvidence(b);
  if(e.expectedVolumeMm3>Math.min(ea.expectedVolumeMm3,eb.expectedVolumeMm3)*(1+1e-9))throw Error("Clipped intersection volume exceeds operand volume.");
  const stages:Record<string,Evidence>=Object.create(null);stages[nodes[0].id]=ea;stages[nodes[1].id]=eb;
  stages[op.id]=op.kind==="intersect"?e:{expectedVolumeMm3:ea.expectedVolumeMm3+eb.expectedVolumeMm3-e.expectedVolumeMm3,expectedBounds:[ea.expectedBounds[0].map((x,i)=>Math.min(x,eb.expectedBounds[0][i])) as Point3,ea.expectedBounds[1].map((x,i)=>Math.max(x,eb.expectedBounds[1][i])) as Point3]};
  return stages;
 }
 const small=Math.min(ra,rb),large=Math.max(ra,rb);
 // w=small*sin(theta) removes the endpoint square-root singularity.
 // Composite Simpson on a dimensionless smooth integral, with refinement check.
 function integral(count:number){
  const h=Math.PI/(2*count),ratio=small/large;
  let sum=0;
  for(let i=0;i<=count;i++){
   const t=i*h,f=Math.cos(t)**2*Math.sqrt(Math.max(0,1-(ratio*Math.sin(t))**2));
   sum+=(i===0||i===count?1:i%2?4:2)*f;
  }
  return sum*h/3;
 }
 let overlap:number;
 if(ra===rb)overlap=16*ra**3/(3*s);
 else{
  const low=integral(1024),high=integral(2048);
  if(!Number.isFinite(high)||high<=0||Math.abs(high-low)/high>1e-9)throw Error("Crossing-cylinder quadrature did not converge.");
  overlap=8*small**2*large*high/s;
 }
 const min:Point3=[0,0,0],max:Point3=[0,0,0];
 for(let i=0;i<3;i++){
  // Concave support of each parallelogram slice plus its normal coordinate.
  const A=Math.abs(db[i])/s,B=Math.abs(da[i])/s,C=Math.abs(n[i]);
  const support=(w:number)=>A*Math.sqrt(Math.max(0,ra*ra-w*w))+B*Math.sqrt(Math.max(0,rb*rb-w*w))+C*w;
  let lo=0,hi=small;
  for(let j=0;j<96;j++){
   const x=lo+(hi-lo)/3,y=hi-(hi-lo)/3;
   if(support(x)<support(y))lo=x;else hi=y;
  }
  const h=Math.max(support(0),support(small),support((lo+hi)/2));
  min[i]=center[i]-h;max[i]=center[i]+h;
 }
 const ea=cylinderEvidence(a),eb=cylinderEvidence(b);
 const et=op.target===nodes[0].id?ea:eb;
 const bounds:[Point3,Point3]=op.kind==="subtract"?et.expectedBounds:op.kind==="intersect"?[min,max]:[ea.expectedBounds[0].map((x,i)=>Math.min(x,eb.expectedBounds[0][i])) as Point3,ea.expectedBounds[1].map((x,i)=>Math.max(x,eb.expectedBounds[1][i])) as Point3];
 if(overlap<=1e-6||overlap>=Math.min(ea.expectedVolumeMm3,eb.expectedVolumeMm3))throw Error("Nonparallel overlap is numerically unresolved.");
 const stages:Record<string,Evidence>=Object.create(null);
 stages[nodes[0].id]=ea;stages[nodes[1].id]=eb;
 stages[op.id]={expectedVolumeMm3:op.kind==="subtract"?et.expectedVolumeMm3-overlap:op.kind==="intersect"?overlap:ea.expectedVolumeMm3+eb.expectedVolumeMm3-overlap,expectedBounds:bounds};
 return stages;
}

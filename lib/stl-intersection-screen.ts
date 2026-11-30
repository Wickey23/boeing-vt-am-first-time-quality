/** Bounded nonadjacent triangle intersection screen. Coordinates in mm.
 * Shared-vertex pairs are excluded: this is not an exact self-intersection certificate.
 */
export type Point3=readonly [number,number,number];
export type AuditTriangle={ids:readonly number[];points:readonly Point3[]};
export type IntersectionScreen={status:"clear-screen"|"intersection"|"budget-exceeded";testedPairs:number;sweepPairs:number;pair?:[number,number];toleranceMm:number};
const sub=(a:Point3,b:Point3):Point3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:Point3,b:Point3):Point3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:Point3,b:Point3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const edges=(p:readonly Point3[])=>[sub(p[1],p[0]),sub(p[2],p[1]),sub(p[0],p[2])];
/** Triangle separating-axis test, including in-plane edge normals for coplanar pairs. */
export function trianglesIntersect(a:readonly Point3[],b:readonly Point3[],toleranceMm=1e-7){
 const origin=a[0],aa=a.map(p=>sub(p,origin)),bb=b.map(p=>sub(p,origin));
 const ea=edges(aa),eb=edges(bb),na=cross(ea[0],ea[1]),nb=cross(eb[0],eb[1]);
 const axes=[na,nb,...ea.flatMap(x=>eb.map(y=>cross(x,y))),...ea.map(e=>cross(na,e)),...eb.map(e=>cross(nb,e))];
 for(const axis of axes){
  const length=Math.hypot(...axis);
  if(length===0||!Number.isFinite(length))continue;
  const unit:Point3=[axis[0]/length,axis[1]/length,axis[2]/length];
  const x=aa.map(p=>dot(p,unit)),y=bb.map(p=>dot(p,unit));
  if(Math.max(...x)<Math.min(...y)-toleranceMm||Math.max(...y)<Math.min(...x)-toleranceMm)return false;
 }
 return true;
}
export function screenTriangleIntersections(triangles:readonly AuditTriangle[],maxSweepPairs=2000000,toleranceMm=1e-7):IntersectionScreen{
 if(!Number.isInteger(maxSweepPairs)||maxSweepPairs<1||!Number.isFinite(toleranceMm)||toleranceMm<=0)throw Error("Invalid intersection screening budget or tolerance.");
 let testedPairs=0,sweepPairs=0;
 const result=(status:IntersectionScreen["status"],pair?:[number,number]):IntersectionScreen=>({status,testedPairs,sweepPairs,pair,toleranceMm});
 if(triangles.length>100000)return result("budget-exceeded");
 const bounds=triangles.map((t,i)=>({i,lo:[0,1,2].map(d=>Math.min(...t.points.map(p=>p[d]))),hi:[0,1,2].map(d=>Math.max(...t.points.map(p=>p[d])))}));
 // Median-split bounding volume hierarchy. Disjoint node pairs cannot contain
 // intersecting triangles. Traverse each unordered pair once, retaining the SAT
 // narrow phase, tolerance, and fail-closed work budget.
 type Bounds=typeof bounds[number];
 type Node={lo:number[];hi:number[];count:number;items?:Bounds[];left?:Node;right?:Node};
 const build=(items:Bounds[]):Node=>{
  const lo=[0,1,2].map(d=>items.reduce((n,b)=>Math.min(n,b.lo[d]),Infinity));
  const hi=[0,1,2].map(d=>items.reduce((n,b)=>Math.max(n,b.hi[d]),-Infinity));
  if(items.length<=8)return {lo,hi,count:items.length,items};
  const centerSpan=[0,1,2].map(d=>items.reduce((n,b)=>Math.max(n,(b.lo[d]+b.hi[d])/2),-Infinity)-items.reduce((n,b)=>Math.min(n,(b.lo[d]+b.hi[d])/2),Infinity));
  const axis=centerSpan.indexOf(Math.max(...centerSpan));
  items.sort((a,b)=>(a.lo[axis]+a.hi[axis])-(b.lo[axis]+b.hi[axis])||a.i-b.i);
  const mid=Math.floor(items.length/2);
  return {lo,hi,count:items.length,left:build(items.slice(0,mid)),right:build(items.slice(mid))};
 };
 const overlap=(a:{lo:number[];hi:number[]},b:{lo:number[];hi:number[]})=>[0,1,2].every(d=>a.hi[d]>=b.lo[d]-toleranceMm&&b.hi[d]>=a.lo[d]-toleranceMm);
 if(bounds.length<2)return result("clear-screen");
 const root=build(bounds);
 const stack:Array<[Node,Node]>=[[root,root]];
 // Bound hierarchy traversal independently of the triangle pair budget.
 let nodeVisits=0;
 while(stack.length){
  if(nodeVisits++>=maxSweepPairs)return result("budget-exceeded");
  const [a,b]=stack.pop()!;
  if(!overlap(a,b))continue;
  if(a.items&&b.items){
   for(let i=0;i<a.items.length;i++)for(let j=a===b?i+1:0;j<b.items.length;j++){
    if(sweepPairs>=maxSweepPairs)return result("budget-exceeded");
    sweepPairs++;
    const x=a.items[i],y=b.items[j];
    if(!overlap(x,y))continue;
    const t=triangles[x.i],u=triangles[y.i];
    if(t.ids.some(id=>u.ids.includes(id)))continue;
    testedPairs++;
    if(trianglesIntersect(t.points,u.points,toleranceMm))return result("intersection",[Math.min(x.i,y.i),Math.max(x.i,y.i)]);
   }
  }else if(a===b){
   stack.push([a.left!,a.left!],[a.left!,a.right!],[a.right!,a.right!]);
  }else if(!a.items&&(b.items||a.count>=b.count)){
   stack.push([a.left!,b],[a.right!,b]);
  }else{
   stack.push([a,b.left!],[a,b.right!]);
  }
 }
 return result("clear-screen");
}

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
 // Count overlapping interval pairs on each axis with sorted endpoints. Choose
 // the smallest candidate set; the same pair budget and full 3D narrow phase remain.
 const cost=[0,1,2].map(d=>{
  const starts=bounds.map(b=>b.lo[d]).sort((a,b)=>a-b),ends=bounds.map(b=>b.hi[d]).sort((a,b)=>a-b);
  let expired=0,total=0;
  for(let i=0;i<starts.length;i++){
   while(expired<ends.length&&ends[expired]+toleranceMm<starts[i])expired++;
   total+=i-expired;
  }
  return total;
 });
 const axis=cost.indexOf(Math.min(...cost));
 bounds.sort((a,b)=>a.lo[axis]-b.lo[axis]||a.i-b.i);
 for(let i=0;i<bounds.length;i++){
  const a=bounds[i];
  for(let j=i+1;j<bounds.length;j++){
   const b=bounds[j];if(b.lo[axis]>a.hi[axis]+toleranceMm)break;
   if(sweepPairs>=maxSweepPairs)return result("budget-exceeded");
   sweepPairs++;
   if([0,1,2].some(d=>a.hi[d]<b.lo[d]-toleranceMm||b.hi[d]<a.lo[d]-toleranceMm))continue;
   const x=triangles[a.i],y=triangles[b.i];
   if(x.ids.some(id=>y.ids.includes(id)))continue;
   testedPairs++;
   if(trianglesIntersect(x.points,y.points,toleranceMm))return result("intersection",[a.i,b.i]);
  }
 }
 return result("clear-screen");
}

export type CadVertex={xMm:number;yMm:number};
const EPS=1e-7;
const cross=(a:CadVertex,b:CadVertex,c:CadVertex)=>(b.xMm-a.xMm)*(c.yMm-a.yMm)-(b.yMm-a.yMm)*(c.xMm-a.xMm);
const distance=(a:CadVertex,b:CadVertex)=>Math.hypot(a.xMm-b.xMm,a.yMm-b.yMm);
export function polygonArea(points:CadVertex[]){
 return Math.abs(points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p.xMm*q.yMm-q.xMm*p.yMm;},0))/2;
}
function onSegment(a:CadVertex,b:CadVertex,p:CadVertex){
 return Math.abs(cross(a,b,p))<=EPS&&p.xMm>=Math.min(a.xMm,b.xMm)-EPS&&p.xMm<=Math.max(a.xMm,b.xMm)+EPS&&p.yMm>=Math.min(a.yMm,b.yMm)-EPS&&p.yMm<=Math.max(a.yMm,b.yMm)+EPS;
}
function intersects(a:CadVertex,b:CadVertex,c:CadVertex,d:CadVertex){
 const u=cross(a,b,c),v=cross(a,b,d),w=cross(c,d,a),z=cross(c,d,b);
 return ((u>EPS&&v< -EPS||u< -EPS&&v>EPS)&&(w>EPS&&z< -EPS||w< -EPS&&z>EPS))||onSegment(a,b,c)||onSegment(a,b,d)||onSegment(c,d,a)||onSegment(c,d,b);
}
export function validatePolygon(value:unknown):CadVertex[]{
 if(!Array.isArray(value)||value.length<3||value.length>64)throw Error("A closed polygon needs 3–64 vertices.");
 const points=value.map(p=>{
  if(!p||![p.xMm,p.yMm].every(n=>Number.isFinite(n)&&Math.abs(n)<=1000))throw Error("Polygon coordinates must be within ±1000 mm.");
  return {xMm:p.xMm as number,yMm:p.yMm as number};
 });
 const n=points.length;
 for(let i=0;i<n;i++){
  const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n];
  if(distance(a,b)<.05)throw Error("Polygon edges must be at least 0.05 mm.");
  if(Math.abs(cross(a,b,c))<=EPS)throw Error("Remove redundant collinear polygon vertices.");
  for(let j=i+1;j<n;j++){
   if(j===i+1||(i===0&&j===n-1))continue;
   if(intersects(a,b,points[j],points[(j+1)%n]))throw Error("Polygon edges intersect or touch.");
  }
 }
 if(polygonArea(points)<.01)throw Error("Polygon area is too small.");
 return points;
}
export function polygonContainsCircle(points:CadVertex[],center:CadVertex,radius:number){
 let inside=false,min=Infinity;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],dx=b.xMm-a.xMm,dy=b.yMm-a.yMm;
  if((a.yMm>center.yMm)!==(b.yMm>center.yMm)&&center.xMm<(b.xMm-a.xMm)*(center.yMm-a.yMm)/(b.yMm-a.yMm)+a.xMm)inside=!inside;
  const t=Math.max(0,Math.min(1,((center.xMm-a.xMm)*dx+(center.yMm-a.yMm)*dy)/(dx*dx+dy*dy)));
  min=Math.min(min,Math.hypot(center.xMm-a.xMm-t*dx,center.yMm-a.yMm-t*dy));
 }
 return inside&&min>radius+.025;
}

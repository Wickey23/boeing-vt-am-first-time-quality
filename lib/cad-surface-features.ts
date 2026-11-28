import {BufferGeometry,Float32BufferAttribute,ShapeUtils,Vector2} from "three";
export type SurfaceFeature={id:string;kind:"boss"|"pocket";xMm:number;yMm:number;diameterMm:number;heightMm:number};
type Ring=Vector2[];
const circle=(x:number,y:number,r:number):Ring=>Array.from({length:64},(_,i)=>{const a=i*Math.PI*2/64;return new Vector2(x+r*Math.cos(a),y+r*Math.sin(a));});
function oriented(ring:Ring,ccw:boolean):Ring{
 const result=ring.map(p=>p.clone());
 if(ShapeUtils.isClockWise(result)===ccw)result.reverse();
 return result;
}
/** Explicit boundary construction for non-overlapping circular bosses and blind pockets
 * on one planar top face. No intersecting shells or hidden internal faces are emitted.
 */
export function surfaceFeatureGeometry(outer:Ring,through:Ring[],depth:number,features:SurfaceFeature[]):BufferGeometry{
 const triangles:number[]=[];
 const vertex=(p:Vector2,z:number)=>triangles.push(p.x,p.y,z);
 const tri=(a:Vector2,za:number,b:Vector2,zb:number,c:Vector2,zc:number)=>{vertex(a,za);vertex(b,zb);vertex(c,zc);};
 function cap(outline:Ring,holes:Ring[],z:number,up:boolean){
  const boundary=oriented(outline,true),inner=holes.map(h=>oriented(h,false));
  const faces=ShapeUtils.triangulateShape(boundary,inner),points=[...boundary,...inner.flat()];
  for(const [i,j,k] of faces){
   const a=points[i],b=points[j],c=points[k],positive=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>0;
   if(positive===up)tri(a,z,b,z,c,z);else tri(a,z,c,z,b,z);
  }
 }
 function wall(ring:Ring,low:number,high:number,outerWall:boolean){
  const pts=oriented(ring,outerWall);
  for(let i=0;i<pts.length;i++){
   const a=pts[i],b=pts[(i+1)%pts.length];
   tri(a,low,b,low,b,high);tri(a,low,b,high,a,high);
  }
 }
 const clean=(ring:Ring)=>ring.filter((p,i)=>i===0||i!==ring.length-1||p.distanceTo(ring[0])>1e-7);
 outer=clean(outer);through=through.map(clean);
 const rings=features.map(f=>circle(f.xMm,f.yMm,f.diameterMm/2));
 cap(outer,through,0,false);cap(outer,[...through,...rings],depth,true);
 wall(outer,0,depth,true);
 for(const h of through)wall(h,0,depth,false);
 features.forEach((f,i)=>{
  const ring=rings[i];
  if(f.kind==="boss"){wall(ring,depth,depth+f.heightMm,true);cap(ring,[],depth+f.heightMm,true);}
  else{wall(ring,depth-f.heightMm,depth,false);cap(ring,[],depth-f.heightMm,true);}
 });
 const geometry=new BufferGeometry();
 geometry.setAttribute("position",new Float32BufferAttribute(triangles,3));geometry.computeVertexNormals();return geometry;
}

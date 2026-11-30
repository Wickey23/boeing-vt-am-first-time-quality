import {BufferGeometry,Float32BufferAttribute} from "three";
import {validatePolygon,type CadVertex} from "./cad-polygon";
const STEPS=128;
/** Closed radial/axial section. xMm is radius, yMm is global Z. */
export function validateRevolveProfile(value:unknown):CadVertex[]{
 // Report incompatible radial-axis contact before generic polygon intersection validation.
 if(Array.isArray(value)&&value.every(p=>p&&Number.isFinite(p.xMm)&&Number.isFinite(p.yMm))){
  const onAxis=value.flatMap((p,i)=>p.xMm===0?[i]:[]);
  if(onAxis.length>2||(onAxis.length===2&&onAxis[1]-onAxis[0]!==1&&onAxis[1]-onAxis[0]!==value.length-1))throw Error("Revolve profile may touch the axis at one vertex or one continuous edge.");
 }
 const points=validatePolygon(value);
 if(points.some(p=>p.xMm<0||p.yMm<0))throw Error("Revolve radius and axial coordinates must be nonnegative.");
 const axis=points.flatMap((p,i)=>p.xMm===0?[i]:[]);
 if(axis.length>2||(axis.length===2&&axis[1]-axis[0]!==1&&axis[1]-axis[0]!==points.length-1))
  throw Error("Revolve profile may touch the axis at one vertex or one continuous edge.");
 if(Math.max(...points.map(p=>p.xMm))<.05)throw Error("Revolve radius is too small.");
 return points;
}
function signedMoments(points:CadVertex[]){
 let twiceArea=0,sixMoment=0;
 points.forEach((a,i)=>{const b=points[(i+1)%points.length],cross=a.xMm*b.yMm-b.xMm*a.yMm;twiceArea+=cross;sixMoment+=(a.xMm+b.xMm)*cross;});
 return {twiceArea,sixMoment};
}
export function revolveMetrics(value:unknown){
 const points=validateRevolveProfile(value),m=signedMoments(points);
 return {areaMm2:Math.abs(m.twiceArea)/2,volumeMm3:Math.abs(Math.PI*m.sixMoment/3)};
}
export function revolveGeometry(value:unknown){
 let points=validateRevolveProfile(value);
 if(signedMoments(points).twiceArea<0)points=[...points].reverse();
 const positions:number[]=[];
 function vertex(p:CadVertex,j:number):[number,number,number]{
  const angle=(j%STEPS)*2*Math.PI/STEPS;
  return [p.xMm*Math.cos(angle),p.xMm*Math.sin(angle),p.yMm];
 }
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  if(a.xMm===0&&b.xMm===0)continue;
  for(let j=0;j<STEPS;j++){
   const a0=vertex(a,j),a1=vertex(a,j+1),b0=vertex(b,j),b1=vertex(b,j+1);
   if(a.xMm>0)positions.push(...a0,...a1,...b1);
   if(b.xMm>0)positions.push(...a0,...b1,...b0);
  }
 }
 const geometry=new BufferGeometry();
 geometry.setAttribute("position",new Float32BufferAttribute(positions,3));geometry.computeVertexNormals();return geometry;
}
export const REVOLVE_EXAMPLE:CadVertex[]=[{xMm:0,yMm:0},{xMm:12,yMm:0},{xMm:12,yMm:8},{xMm:6,yMm:8},{xMm:6,yMm:30},{xMm:0,yMm:30}];

import {BufferGeometry,Float32BufferAttribute} from "three";
export type CadSweep={kind:"straight"|"arc";diameterMm:number;boreMm:number;lengthMm:number;bendRadiusMm:number;angleDeg:number};
export const SWEEP_EXAMPLE:CadSweep={kind:"arc",diameterMm:10,boreMm:6,lengthMm:40,bendRadiusMm:30,angleDeg:90};
export function validateSweep(value:unknown):CadSweep{
 if(!value||typeof value!=="object")throw Error("A sweep definition is required.");
 const p=value as CadSweep;
 if(!["straight","arc"].includes(p.kind)||![p.diameterMm,p.boreMm,p.lengthMm,p.bendRadiusMm,p.angleDeg].every(Number.isFinite))throw Error("Invalid sweep parameters.");
 if(p.diameterMm<.1||p.diameterMm>1000||p.boreMm<0||p.boreMm>=p.diameterMm-.1||(p.boreMm>0&&p.boreMm<.1))throw Error("Sweep bore must leave a positive wall thickness.");
 if(p.lengthMm<.1||p.lengthMm>2000||p.bendRadiusMm<.1||p.bendRadiusMm>1000||p.angleDeg<1||p.angleDeg>180)throw Error("Sweep length, bend radius or angle is outside the supported range.");
 if(p.kind==="arc"&&p.bendRadiusMm<=p.diameterMm/2+.05)throw Error("Bend radius must exceed the outer section radius to avoid self-intersection.");
 return {kind:p.kind,diameterMm:p.diameterMm,boreMm:p.boreMm,lengthMm:p.lengthMm,bendRadiusMm:p.bendRadiusMm,angleDeg:p.angleDeg};
}
export function sweepMetrics(value:unknown){
 const p=validateSweep(value),areaMm2=Math.PI*(p.diameterMm**2-p.boreMm**2)/4;
 const pathLengthMm=p.kind==="arc"?p.bendRadiusMm*p.angleDeg*Math.PI/180:p.lengthMm;
 return {areaMm2,volumeMm3:areaMm2*pathLengthMm,pathLengthMm};
}
type Point=[number,number,number];
export function sweepGeometry(value:unknown){
 const p=validateSweep(value),positions:number[]=[],n=64,steps=p.kind==="arc"?Math.ceil(p.angleDeg/2):1;
 const ring=(k:number,r:number):Point[]=>{
  const t=k/steps,a=p.kind==="arc"?t*p.angleDeg*Math.PI/180:0;
  const x=p.kind==="arc"?p.bendRadiusMm*(1-Math.cos(a)):0;
  const z=p.kind==="arc"?p.bendRadiusMm*Math.sin(a):t*p.lengthMm;
  return Array.from({length:n},(_,i)=>{
   const phi=i*2*Math.PI/n,u=r*Math.cos(phi);
   return [x+u*Math.cos(a),r*Math.sin(phi),z-u*Math.sin(a)];
  });
 };
 const outer=Array.from({length:steps+1},(_,k)=>ring(k,p.diameterMm/2));
 const inner=p.boreMm>0?Array.from({length:steps+1},(_,k)=>ring(k,p.boreMm/2)):null;
 const tri=(a:Point,b:Point,c:Point)=>positions.push(...a,...b,...c);
 for(let k=1;k<=steps;k++)for(let i=0;i<n;i++){
  const j=(i+1)%n,a=outer[k-1],b=outer[k];
  tri(a[i],a[j],b[j]);tri(a[i],b[j],b[i]);
  if(inner){const c=inner[k-1],d=inner[k];tri(c[i],d[j],c[j]);tri(c[i],d[i],d[j]);}
 }
 for(const k of [0,steps]){
  const a=outer[k],b=inner?.[k],up=k===steps;
  const cap=(u:Point,v:Point,w:Point)=>up?tri(u,v,w):tri(u,w,v);
  if(b){for(let i=0;i<n;i++){const j=(i+1)%n;cap(a[i],a[j],b[j]);cap(a[i],b[j],b[i]);}}
  else for(let i=1;i<n-1;i++)cap(a[0],a[i],a[i+1]);
 }
 const geometry=new BufferGeometry();geometry.setAttribute("position",new Float32BufferAttribute(positions,3));geometry.computeVertexNormals();return geometry;
}

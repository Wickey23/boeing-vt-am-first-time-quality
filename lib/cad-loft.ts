import {BufferGeometry,Float32BufferAttribute} from "three";
export type LoftSection={zMm:number;centerXMm:number;centerYMm:number;widthMm:number;lengthMm:number};
export type CadLoft={kind:"rectangle"|"circle";sections:LoftSection[]};
export const LOFT_EXAMPLE:CadLoft={kind:"rectangle",sections:[{zMm:0,centerXMm:0,centerYMm:0,widthMm:40,lengthMm:30},{zMm:25,centerXMm:0,centerYMm:0,widthMm:20,lengthMm:15}]};
export function validateLoft(value:unknown):CadLoft{
 if(!value||typeof value!=="object")throw Error("A loft definition is required.");
 const p=value as CadLoft;
 if(!["rectangle","circle"].includes(p.kind)||!Array.isArray(p.sections)||p.sections.length<2||p.sections.length>8)throw Error("Loft requires 2–8 sections of the same profile family.");
 const sections=p.sections.map((s,i)=>{
  if(!s||![s.zMm,s.centerXMm,s.centerYMm,s.widthMm,s.lengthMm].every(Number.isFinite)||s.zMm<0||s.zMm>2000||Math.abs(s.centerXMm)>1000||Math.abs(s.centerYMm)>1000||s.widthMm<.1||s.widthMm>2000||s.lengthMm<.1||s.lengthMm>2000)throw Error("Invalid loft section dimensions.");
  if(i===0&&s.zMm!==0||i>0&&s.zMm-p.sections[i-1].zMm<.05)throw Error("Loft sections must start at Z=0 and increase by at least 0.05 mm.");
  if(p.kind==="circle"&&s.widthMm!==s.lengthMm)throw Error("Circular section width and length must equal its diameter.");
  return {zMm:s.zMm,centerXMm:s.centerXMm,centerYMm:s.centerYMm,widthMm:s.widthMm,lengthMm:s.lengthMm};
 });
 return {kind:p.kind,sections};
}
export function loftMetrics(value:unknown){
 const p=validateLoft(value),factor=p.kind==="circle"?Math.PI/4:1;
 let volumeMm3=0;
 for(let i=1;i<p.sections.length;i++){
  const a=p.sections[i-1],b=p.sections[i],mid=(a.widthMm+b.widthMm)*(a.lengthMm+b.lengthMm)/4;
  volumeMm3+=factor*(b.zMm-a.zMm)*(a.widthMm*a.lengthMm+4*mid+b.widthMm*b.lengthMm)/6;
 }
 return {areaMm2:factor*p.sections[0].widthMm*p.sections[0].lengthMm,volumeMm3};
}
type Point=[number,number,number];
export function loftGeometry(value:unknown){
 const p=validateLoft(value),positions:number[]=[];
 const ring=(s:LoftSection):Point[]=>{
  const coords=p.kind==="rectangle"?[[-1,-1],[1,-1],[1,1],[-1,1]]:Array.from({length:128},(_,i)=>[Math.cos(i*Math.PI/64),Math.sin(i*Math.PI/64)]);
  return coords.map(([x,y])=>[s.centerXMm+x*s.widthMm/2,s.centerYMm+y*s.lengthMm/2,s.zMm]);
 };
 const rings=p.sections.map(ring),n=rings[0].length;
 const tri=(a:Point,b:Point,c:Point)=>positions.push(...a,...b,...c);
 for(let k=1;k<rings.length;k++)for(let i=0;i<n;i++){
  const j=(i+1)%n,a=rings[k-1],b=rings[k];
  tri(a[i],a[j],b[j]);tri(a[i],b[j],b[i]);
 }
 const bottom=rings[0],top=rings[rings.length-1];
 for(let i=1;i<n-1;i++){tri(bottom[0],bottom[i+1],bottom[i]);tri(top[0],top[i],top[i+1]);}
 const geometry=new BufferGeometry();
 geometry.setAttribute("position",new Float32BufferAttribute(positions,3));geometry.computeVertexNormals();return geometry;
}

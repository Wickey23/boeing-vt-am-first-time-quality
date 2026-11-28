import type {CadPart,CadHole} from "./native-cad-part";
import type {SurfaceFeature} from "./cad-surface-features";
export type CadPattern={id:string;sourceId:string;kind:"linear"|"circular";count:number;dxMm:number;dyMm:number;centerXMm:number;centerYMm:number;angleDeg:number};
/** Count includes the original. Circular patterns rotate about the specified XY point.
 * Only explicit seed features can be patterned; generated copies cannot seed another pattern.
 */
export function expandCadPatterns(p:CadPart):{holes:CadHole[];surfaceFeatures:SurfaceFeature[]}{
 const holes=[...(p.holes??[])],surfaceFeatures=[...(p.surfaceFeatures??[])];
 const seeds=new Map<string,CadHole|SurfaceFeature>([...holes,...surfaceFeatures].map(h=>[h.id,h]));
 if(p.holeDiameterMm>0)seeds.set("center",{id:"center",xMm:0,yMm:0,diameterMm:p.holeDiameterMm});
 const patterns=p.patterns??[];
 if(!Array.isArray(patterns)||patterns.length>8)throw Error("At most eight feature patterns are supported.");
 const ids=new Set(seeds.keys());
 for(const pattern of patterns){
  if(!pattern||typeof pattern.id!=="string"||!pattern.id||pattern.id.length>60||ids.has(pattern.id)||
    !["linear","circular"].includes(pattern.kind)||!Number.isInteger(pattern.count)||pattern.count<2||pattern.count>16||
    ![pattern.dxMm,pattern.dyMm,pattern.centerXMm,pattern.centerYMm,pattern.angleDeg].every(n=>Number.isFinite(n)&&Math.abs(n)<=2000))throw Error("Invalid feature pattern.");
  const source=seeds.get(pattern.sourceId);
  if(!source)throw Error("Pattern source is missing: "+pattern.sourceId);
  if(pattern.kind==="linear"&&Math.hypot(pattern.dxMm,pattern.dyMm)<.05)throw Error("Linear pattern spacing is too small.");
  if(pattern.kind==="circular"&&(Math.abs(pattern.angleDeg)<.01||Math.abs(pattern.angleDeg)*(pattern.count-1)>=360-1e-8))throw Error("Circular pattern must have distinct angles within one revolution.");
  ids.add(pattern.id);
  for(let i=1;i<pattern.count;i++){
   let xMm=source.xMm+i*pattern.dxMm,yMm=source.yMm+i*pattern.dyMm;
   if(pattern.kind==="circular"){
    const angle=i*pattern.angleDeg*Math.PI/180,x=source.xMm-pattern.centerXMm,y=source.yMm-pattern.centerYMm;
    xMm=pattern.centerXMm+x*Math.cos(angle)-y*Math.sin(angle);
    yMm=pattern.centerYMm+x*Math.sin(angle)+y*Math.cos(angle);
   }
   const id=pattern.id+"-copy-"+i;
   if(ids.has(id))throw Error("Duplicate generated feature identity.");
   ids.add(id);
   if("kind" in source)surfaceFeatures.push({...source,id,xMm,yMm});
   else holes.push({...source,id,xMm,yMm});
  }
  if(holes.length>32||surfaceFeatures.length>16)throw Error("Pattern exceeds total feature limits.");
 }
 return {holes,surfaceFeatures};
}

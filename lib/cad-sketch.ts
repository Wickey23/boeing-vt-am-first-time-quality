import type {CadPart} from "./native-cad-part";
export type SketchPoint={x:number;y:number};
export type SketchTool="rectangle"|"circle"|"hole";
export function snapSketchPoint(p:SketchPoint,gridMm:number):SketchPoint{
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(gridMm)||gridMm<=0)throw Error("Invalid sketch grid or point.");
 return {x:Math.round(p.x/gridMm)*gridMm,y:Math.round(p.y/gridMm)*gridMm};
}
/** Center-constrained profiles. A click sets a half-width/half-length or radius. */
export function sketchDimensionPatch(tool:SketchTool,p:SketchPoint):Partial<CadPart>{
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error("Invalid sketch point.");
 const round=(n:number)=>Math.round(n*1000)/1000;
 if(tool==="rectangle"){
  const widthMm=round(2*Math.abs(p.x)),lengthMm=round(2*Math.abs(p.y));
  if(widthMm<.1||lengthMm<.1||widthMm>2000||lengthMm>2000)throw Error("Rectangle dimensions must be 0.1–2000 mm.");
  return {profile:"rectangle",widthMm,lengthMm};
 }
 const diameter=round(2*Math.hypot(p.x,p.y));
 if(diameter<.1||diameter>2000)throw Error("Diameter must be 0.1–2000 mm.");
 return tool==="circle"?{profile:"circle",diameterMm:diameter}:{holeDiameterMm:diameter};
}

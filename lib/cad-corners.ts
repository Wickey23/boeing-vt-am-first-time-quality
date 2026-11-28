import type {CadVertex} from "./cad-polygon";
export type CadCorner={kind:"none"|"fillet"|"chamfer";sizeMm:number};
export function validateCorner(value:unknown,width:number,length:number):CadCorner{
 if(value===undefined)return {kind:"none",sizeMm:0};
 if(!value||typeof value!=="object")throw Error("Invalid corner treatment.");
 const c=value as CadCorner;
 if(!["none","fillet","chamfer"].includes(c.kind)||!Number.isFinite(c.sizeMm))throw Error("Invalid corner treatment.");
 if(c.kind==="none"){if(c.sizeMm!==0)throw Error("Disabled corner treatment must have zero size.");}
 else if(c.sizeMm<.1||c.sizeMm>=Math.min(width,length)/2-.025)throw Error("Corner size must be at least 0.1 mm and less than half the smaller side.");
 return {kind:c.kind,sizeMm:c.sizeMm};
}
/** XY outline, counterclockwise. Fillets are sampled as 16 segments per quarter arc. */
export function rectangleCornerOutline(width:number,length:number,value?:CadCorner):CadVertex[]{
 const c=validateCorner(value,width,length),x=width/2,y=length/2,s=c.sizeMm;
 if(c.kind==="none")return [{xMm:-x,yMm:-y},{xMm:x,yMm:-y},{xMm:x,yMm:y},{xMm:-x,yMm:y}];
 const centers=[[x-s,-y+s],[x-s,y-s],[-x+s,y-s],[-x+s,-y+s]];
 const steps=c.kind==="fillet"?16:1;
 return centers.flatMap(([cx,cy],i)=>Array.from({length:steps+1},(_,j)=>{
  const a=(i-1+j/steps)*Math.PI/2;
  return {xMm:cx+s*Math.cos(a),yMm:cy+s*Math.sin(a)};
 }));
}
export function rectangleCornerArea(width:number,length:number,value?:CadCorner){
 const c=validateCorner(value,width,length),s=c.sizeMm;
 return width*length-(c.kind==="fillet"?(4-Math.PI)*s*s:c.kind==="chamfer"?2*s*s:0);
}

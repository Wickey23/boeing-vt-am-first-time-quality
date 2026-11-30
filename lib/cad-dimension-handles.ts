import type {CadPart} from "./native-cad-part";
export type DimensionKey="widthMm"|"lengthMm"|"diameterMm"|"depthMm";
export type DimensionHandle={key:DimensionKey;label:string;value:number;anchor:[number,number,number];axis:[number,number,number];factor:number};
export function dimensionHandles(part:CadPart):DimensionHandle[]{
 if(part.profile!=="rectangle"&&part.profile!=="circle")return [];
 const w=part.profile==="rectangle"?part.widthMm:part.diameterMm,l=part.profile==="rectangle"?part.lengthMm:part.diameterMm,z=part.depthMm;
 const handles:DimensionHandle[]=[
  {key:part.profile==="rectangle"?"widthMm":"diameterMm",label:part.profile==="rectangle"?"Width":"Diameter",value:w,anchor:[w/2,0,z/2],axis:[1,0,0],factor:2},
  {key:"depthMm",label:"Depth",value:z,anchor:[0,0,z],axis:[0,0,1],factor:1}
 ];
 if(part.profile==="rectangle")handles.push({key:"lengthMm",label:"Length",value:l,anchor:[0,-l/2,z/2],axis:[0,-1,0],factor:2});
 return handles;
}
export function dragDimension(handle:DimensionHandle,dx:number,dy:number,screenAxis:{x:number;y:number},snapMm=.1):number{
 const n=screenAxis.x**2+screenAxis.y**2;
 if(![dx,dy,n,snapMm,handle.value,handle.factor].every(Number.isFinite)||n<.01||snapMm<=0)throw Error("Dimension axis is not visible in this camera view.");
 const raw=handle.value+handle.factor*(dx*screenAxis.x+dy*screenAxis.y)/n;
 return Math.min(2000,Math.max(.1,Math.round(raw/snapMm)*snapMm));
}
export function dimensionDraft(part:CadPart,key:DimensionKey,value:number):CadPart{
 if(!dimensionHandles(part).some(h=>h.key===key)||!Number.isFinite(value)||value<.1||value>2000)throw Error("Unsupported dimension or value.");
 return {...part,[key]:value};
}

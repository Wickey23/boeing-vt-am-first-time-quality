import {Shape,Path,ExtrudeGeometry,Mesh,MeshBasicMaterial} from "three";
import {STLExporter} from "three/examples/jsm/exporters/STLExporter.js";

import {validatePolygon,polygonArea,polygonContainsCircle,type CadVertex} from "./cad-polygon";
export type CadHole={id:string;xMm:number;yMm:number;diameterMm:number};
export type CadPart={schema:1;name:string;profile:"rectangle"|"circle"|"polygon";vertices?:CadVertex[];widthMm:number;lengthMm:number;diameterMm:number;depthMm:number;holeDiameterMm:number;holes?:CadHole[]};
export const DEFAULT_CAD_PART:CadPart={schema:1,name:"Untitled part",profile:"rectangle",widthMm:40,lengthMm:30,diameterMm:40,depthMm:8,holeDiameterMm:0};
export function validateCadPart(value:unknown):CadPart{
 if(!value||typeof value!=="object")throw Error("Invalid part document.");
 const p=value as CadPart;
 if(p.schema!==1||typeof p.name!=="string"||!p.name.trim()||p.name.length>80||!["rectangle","circle","polygon"].includes(p.profile))throw Error("Invalid part document.");
 for(const n of [p.widthMm,p.lengthMm,p.diameterMm,p.depthMm])if(!Number.isFinite(n)||n<.1||n>2000)throw Error("Dimensions must be 0.1–2000 mm.");
 const vertices=p.profile==="polygon"?validatePolygon(p.vertices):undefined;
 const span=p.profile==="rectangle"?Math.min(p.widthMm,p.lengthMm):p.diameterMm;
 if(!Number.isFinite(p.holeDiameterMm)||p.holeDiameterMm<0||(vertices?p.holeDiameterMm>0&&!polygonContainsCircle(vertices,{xMm:0,yMm:0},p.holeDiameterMm/2):p.holeDiameterMm>=span-.05))throw Error("The centered through-hole must fit inside the profile.");
 const holes=p.holes??[];
 if(!Array.isArray(holes)||holes.length>32)throw Error("At most 32 additional holes are supported.");
 const ids=new Set<string>(),all:CadHole[]=[];
 if(p.holeDiameterMm>0)all.push({id:"center",xMm:0,yMm:0,diameterMm:p.holeDiameterMm});
 for(const h of holes){
  if(!h||typeof h.id!=="string"||!h.id||h.id.length>80||h.id==="center"||ids.has(h.id)||
     ![h.xMm,h.yMm,h.diameterMm].every(Number.isFinite)||h.diameterMm<.1)throw Error("Invalid or duplicate hole feature.");
  ids.add(h.id);
  const radius=h.diameterMm/2,margin=.025;
  const fits=vertices?polygonContainsCircle(vertices,h,radius):p.profile==="rectangle"?
   Math.abs(h.xMm)+radius+margin<p.widthMm/2&&Math.abs(h.yMm)+radius+margin<p.lengthMm/2:
   Math.hypot(h.xMm,h.yMm)+radius+margin<p.diameterMm/2;
  if(!fits)throw Error("Hole "+h.id+" must lie inside the profile.");
  if(all.some(a=>Math.hypot(a.xMm-h.xMm,a.yMm-h.yMm)<=(a.diameterMm+h.diameterMm)/2+margin))throw Error("Hole "+h.id+" overlaps or touches another hole.");
  all.push(h);
 }
 return {...p,...(vertices?{vertices}:{}),...(p.holes!==undefined?{holes:holes.map(h=>({id:h.id,xMm:h.xMm,yMm:h.yMm,diameterMm:h.diameterMm}))}:{})};
}
export function cadPartStl(value:CadPart):string{
 const p=validateCadPart(value),shape=new Shape();
 if(p.profile==="rectangle"){
  const x=p.widthMm/2,y=p.lengthMm/2;
  shape.moveTo(-x,-y);shape.lineTo(x,-y);shape.lineTo(x,y);shape.lineTo(-x,y);shape.closePath();
 }else if(p.profile==="polygon"){
  const points=p.vertices!;shape.moveTo(points[0].xMm,points[0].yMm);for(const point of points.slice(1))shape.lineTo(point.xMm,point.yMm);shape.closePath();
 }else{shape.absarc(0,0,p.diameterMm/2,0,Math.PI*2,false);shape.closePath();}
 if(p.holeDiameterMm>0){
  const hole=new Path();hole.absarc(0,0,p.holeDiameterMm/2,0,Math.PI*2,true);hole.closePath();shape.holes.push(hole);
 }
 for(const feature of p.holes??[]){
  const hole=new Path();hole.absarc(feature.xMm,feature.yMm,feature.diameterMm/2,0,Math.PI*2,true);hole.closePath();shape.holes.push(hole);
 }
 const geometry=new ExtrudeGeometry(shape,{depth:p.depthMm,steps:1,bevelEnabled:false,curveSegments:32});
 const material=new MeshBasicMaterial(),mesh=new Mesh(geometry,material);
 try{
  mesh.updateMatrixWorld(true);
  const stl=new STLExporter().parse(mesh,{binary:false});
  if(typeof stl!=="string")throw Error("STL export failed.");
  return stl;
 }finally{geometry.dispose();material.dispose();}
}
export function cadPartFileName(p:CadPart):string{
 return (p.name.trim().replace(/[^a-zA-Z0-9_-]+/g,"-").slice(0,70)||"part")+".stl";
}

export type CadDocument={schema:2;history:CadPart[];index:number};
export function readCadDocument(value:unknown):CadDocument{
 if(!value||typeof value!=="object")throw Error("Invalid CAD document.");
 const d=value as CadDocument;
 if(d.schema!==2)return {schema:2,history:[validateCadPart(value)],index:0};
 if(!Array.isArray(d.history)||!d.history.length||d.history.length>100||
    !Number.isInteger(d.index)||d.index<0||d.index>=d.history.length)throw Error("Invalid CAD revision history.");
 return {schema:2,history:d.history.map(validateCadPart),index:d.index};
}
export function cadDocument(history:CadPart[],index:number):CadDocument{
 return readCadDocument({schema:2,history,index});
}
export function cadPartMetrics(value:CadPart){
 const p=validateCadPart(value);
 const profileAreaMm2=p.profile==="polygon"?polygonArea(p.vertices!):p.profile==="circle"?Math.PI*p.diameterMm**2/4:p.widthMm*p.lengthMm;
 const areaMm2=profileAreaMm2-Math.PI*(p.holeDiameterMm**2+(p.holes??[]).reduce((sum,h)=>sum+h.diameterMm**2,0))/4;
 return {areaMm2,volumeMm3:areaMm2*p.depthMm};
}

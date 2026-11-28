import {Shape,Path,ExtrudeGeometry,Mesh,MeshBasicMaterial} from "three";
import {STLExporter} from "three/examples/jsm/exporters/STLExporter.js";

import {sweepGeometry,sweepMetrics,validateSweep,type CadSweep} from "./cad-sweep";
import {loftGeometry,loftMetrics,validateLoft,type CadLoft} from "./cad-loft";
import {rectangleCornerOutline,rectangleCornerArea,validateCorner,type CadCorner} from "./cad-corners";
import {validateRevolveProfile,revolveGeometry,revolveMetrics} from "./cad-revolve";
import {activeCadDefinition} from "./cad-feature-state";
import {expandCadPatterns,type CadPattern} from "./cad-patterns";
import {surfaceFeatureGeometry,type SurfaceFeature} from "./cad-surface-features";
import {validatePolygon,polygonArea,polygonContainsCircle,type CadVertex} from "./cad-polygon";
export type CadHole={id:string;xMm:number;yMm:number;diameterMm:number};
export type CadPart={schema:1;name:string;profile:"rectangle"|"circle"|"polygon"|"revolve"|"loft"|"sweep";sweep?:CadSweep|null;loft?:CadLoft|null;vertices?:CadVertex[];widthMm:number;lengthMm:number;diameterMm:number;depthMm:number;holeDiameterMm:number;holes?:CadHole[];surfaceFeatures?:SurfaceFeature[];patterns?:CadPattern[];suppressedIds?:string[];corner?:CadCorner};
export const DEFAULT_CAD_PART:CadPart={schema:1,name:"Untitled part",profile:"rectangle",widthMm:40,lengthMm:30,diameterMm:40,depthMm:8,holeDiameterMm:0};
export function validateCadPart(value:unknown):CadPart{
 if(!value||typeof value!=="object")throw Error("Invalid part document.");
 const p=value as CadPart;
 if(p.schema!==1||typeof p.name!=="string"||!p.name.trim()||p.name.length>80||!["rectangle","circle","polygon","revolve","loft","sweep"].includes(p.profile))throw Error("Invalid part document.");
 for(const n of [p.widthMm,p.lengthMm,p.diameterMm,p.depthMm])if(!Number.isFinite(n)||n<.1||n>2000)throw Error("Dimensions must be 0.1–2000 mm.");
 const corner=validateCorner(p.corner,p.widthMm,p.lengthMm);
 if(p.profile!=="rectangle"&&corner.kind!=="none")throw Error("Corner treatment requires a rectangular profile.");
 if(p.profile==="sweep"){
  if(p.loft!=null||p.holeDiameterMm!==0||[p.holes,p.surfaceFeatures,p.patterns,p.suppressedIds].some(x=>x!==undefined&&(!Array.isArray(x)||x.length)))throw Error("Sweep mode uses a circular section along a path; other modeling features are not supported.");
  return {...p,sweep:validateSweep(p.sweep)};
 }
 if(p.sweep!=null)throw Error("Sweep definition requires sweep profile mode.");
 if(p.profile==="loft"){
  if(p.holeDiameterMm!==0||[p.holes,p.surfaceFeatures,p.patterns,p.suppressedIds].some(x=>x!==undefined&&(!Array.isArray(x)||x.length)))throw Error("Loft mode uses only parallel sections; extrusion features are not supported.");
  return {...p,loft:validateLoft(p.loft)};
 }
 if(p.loft!=null)throw Error("Loft sections require loft profile mode.");
 if(p.profile==="revolve"){
  if(p.holeDiameterMm!==0||[p.holes,p.surfaceFeatures,p.patterns,p.suppressedIds].some(x=>x!==undefined&&(!Array.isArray(x)||x.length)))throw Error("Revolve mode uses only the radial section; extrusion features are not supported.");
  return {...p,vertices:validateRevolveProfile(p.vertices)};
 }
 const vertices=p.profile==="polygon"?validatePolygon(p.vertices):undefined;
 const boundary=vertices??(corner.kind!=="none"?rectangleCornerOutline(p.widthMm,p.lengthMm,corner):undefined);
 const span=p.profile==="rectangle"?Math.min(p.widthMm,p.lengthMm):p.diameterMm;
 const suppression=p.suppressedIds??[];
 if(!Array.isArray(suppression)||suppression.some(id=>typeof id!=="string"))throw Error("Invalid suppression list.");
 if(!Number.isFinite(p.holeDiameterMm)||p.holeDiameterMm<0||!suppression.includes("center")&&(boundary?p.holeDiameterMm>0&&!polygonContainsCircle(boundary,{xMm:0,yMm:0},p.holeDiameterMm/2):p.holeDiameterMm>=span-.05))throw Error("The centered through-hole must fit inside the profile.");
 const holes=p.holes??[];
 if(!Array.isArray(holes)||holes.length>32)throw Error("At most 32 additional holes are supported.");
 const ids=new Set<string>(),all:CadHole[]=[];
 if(p.holeDiameterMm>0&&!suppression.includes("center"))all.push({id:"center",xMm:0,yMm:0,diameterMm:p.holeDiameterMm});
 for(const h of holes){
  if(!h||typeof h.id!=="string"||!h.id||h.id.length>80||h.id==="center"||ids.has(h.id)||
     ![h.xMm,h.yMm,h.diameterMm].every(Number.isFinite)||h.diameterMm<.1)throw Error("Invalid or duplicate hole feature.");
  ids.add(h.id);
  if(suppression.includes(h.id))continue;
  const radius=h.diameterMm/2,margin=.025;
  const fits=boundary?polygonContainsCircle(boundary,h,radius):p.profile==="rectangle"?
   Math.abs(h.xMm)+radius+margin<p.widthMm/2&&Math.abs(h.yMm)+radius+margin<p.lengthMm/2:
   Math.hypot(h.xMm,h.yMm)+radius+margin<p.diameterMm/2;
  if(!fits)throw Error("Hole "+h.id+" must lie inside the profile.");
  if(all.some(a=>Math.hypot(a.xMm-h.xMm,a.yMm-h.yMm)<=(a.diameterMm+h.diameterMm)/2+margin))throw Error("Hole "+h.id+" overlaps or touches another hole.");
  all.push(h);
 }
 const features=p.surfaceFeatures??[];
 if(!Array.isArray(features)||features.length>16)throw Error("At most 16 surface features are supported.");
 for(const feature of features){
  if(!feature||typeof feature.id!=="string"||!feature.id||feature.id.length>80||feature.id==="center"||ids.has(feature.id)||
     !["boss","pocket"].includes(feature.kind)||![feature.xMm,feature.yMm,feature.diameterMm,feature.heightMm].every(Number.isFinite)||
     feature.diameterMm<.1||feature.heightMm<.1||feature.heightMm>2000)throw Error("Invalid surface feature.");
  if(suppression.includes(feature.id)){ids.add(feature.id);continue;}
  if(feature.kind==="pocket"&&feature.heightMm>=p.depthMm-.05)throw Error("Blind pocket must leave a solid floor.");
  if(feature.kind==="boss"&&p.depthMm+feature.heightMm>2000)throw Error("Boss exceeds overall height limit.");
  const radius=feature.diameterMm/2,margin=.025;
  const fits=boundary?polygonContainsCircle(boundary,feature,radius):p.profile==="rectangle"?
   Math.abs(feature.xMm)+radius+margin<p.widthMm/2&&Math.abs(feature.yMm)+radius+margin<p.lengthMm/2:
   Math.hypot(feature.xMm,feature.yMm)+radius+margin<p.diameterMm/2;
  if(!fits)throw Error("Surface feature "+feature.id+" must lie inside the profile.");
  if(all.some(a=>Math.hypot(a.xMm-feature.xMm,a.yMm-feature.yMm)<=(a.diameterMm+feature.diameterMm)/2+margin))throw Error("Surface feature overlaps or touches another feature.");
  ids.add(feature.id);all.push(feature);
 }
 if(p.patterns!==undefined||p.suppressedIds!==undefined){
  // Check declaration structure and dependency identities before filtering suppressed geometry.
  expandCadPatterns(p);
  const active=activeCadDefinition(p),expanded=expandCadPatterns(active);
  const {patterns,suppressedIds,...base}=active;
  validateCadPart({...base,...expanded});
 }
 return {...p,...(p.corner!==undefined?{corner}:{}),...(p.suppressedIds!==undefined?{suppressedIds:[...suppression]}:{}),...(p.patterns!==undefined?{patterns:p.patterns.map(x=>({...x}))}:{}),...(p.surfaceFeatures!==undefined?{surfaceFeatures:features.map(f=>({...f}))}:{}),...(vertices?{vertices}:{}),...(p.holes!==undefined?{holes:holes.map(h=>({id:h.id,xMm:h.xMm,yMm:h.yMm,diameterMm:h.diameterMm}))}:{})};
}
export function cadPartStl(value:CadPart):string{
 const original=activeCadDefinition(validateCadPart(value)),p={...original,...expandCadPatterns(original)},shape=new Shape();
 if(p.profile==="rectangle"){
  const points=rectangleCornerOutline(p.widthMm,p.lengthMm,p.corner);
  shape.moveTo(points[0].xMm,points[0].yMm);for(const point of points.slice(1))shape.lineTo(point.xMm,point.yMm);shape.closePath();
 }else if(p.profile==="polygon"){
  const points=p.vertices!;shape.moveTo(points[0].xMm,points[0].yMm);for(const point of points.slice(1))shape.lineTo(point.xMm,point.yMm);shape.closePath();
 }else{shape.absarc(0,0,p.diameterMm/2,0,Math.PI*2,false);shape.closePath();}
 if(p.holeDiameterMm>0){
  const hole=new Path();hole.absarc(0,0,p.holeDiameterMm/2,0,Math.PI*2,true);hole.closePath();shape.holes.push(hole);
 }
 for(const feature of p.holes??[]){
  const hole=new Path();hole.absarc(feature.xMm,feature.yMm,feature.diameterMm/2,0,Math.PI*2,true);hole.closePath();shape.holes.push(hole);
 }
 const rings=shape.extractPoints(32);
 const geometry=p.profile==="sweep"?sweepGeometry(p.sweep):p.profile==="loft"?loftGeometry(p.loft):p.profile==="revolve"?revolveGeometry(p.vertices):p.surfaceFeatures?.length?surfaceFeatureGeometry(rings.shape,rings.holes,p.depthMm,p.surfaceFeatures):new ExtrudeGeometry(shape,{depth:p.depthMm,steps:1,bevelEnabled:false,curveSegments:32});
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
 const original=activeCadDefinition(validateCadPart(value)),p={...original,...expandCadPatterns(original)};
 if(p.profile==="sweep")return sweepMetrics(p.sweep);
 if(p.profile==="loft")return loftMetrics(p.loft);
 if(p.profile==="revolve")return revolveMetrics(p.vertices);
 const profileAreaMm2=p.profile==="polygon"?polygonArea(p.vertices!):p.profile==="circle"?Math.PI*p.diameterMm**2/4:rectangleCornerArea(p.widthMm,p.lengthMm,p.corner);
 const areaMm2=profileAreaMm2-Math.PI*(p.holeDiameterMm**2+(p.holes??[]).reduce((sum,h)=>sum+h.diameterMm**2,0))/4;
 const delta=(p.surfaceFeatures??[]).reduce((sum,f)=>sum+(f.kind==="boss"?1:-1)*Math.PI*f.diameterMm**2/4*f.heightMm,0);
 return {areaMm2,volumeMm3:areaMm2*p.depthMm+delta};
}

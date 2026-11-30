import {validatePolygon,type CadVertex} from "./cad-polygon";
import {DEFAULT_CAD_PART,validateCadPart,type CadPart} from "./native-cad-part";

export type SketchPoint2={x:number;y:number};
type EntityBase={id:string;construction:boolean};
export type SketchEntity=EntityBase&(
 {kind:"line";a:SketchPoint2;b:SketchPoint2}|
 {kind:"circle";center:SketchPoint2;radius:number}|
 {kind:"arc";center:SketchPoint2;radius:number;startDeg:number;sweepDeg:number}|
 {kind:"ellipse";center:SketchPoint2;major:number;minor:number;rotationDeg:number}|
 {kind:"spline";a:SketchPoint2;c1:SketchPoint2;c2:SketchPoint2;b:SketchPoint2}|
 {kind:"point";point:SketchPoint2}
);
export type SketchDocument={schema:1;plane:"XY";entities:SketchEntity[]};
export type EntityTool=SketchEntity["kind"]|"rectangle"|"three-point arc";
export const EMPTY_SKETCH:SketchDocument={schema:1,plane:"XY",entities:[]};
const validPoint=(p:SketchPoint2)=>!!p&&[p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=1000);
const distance=(a:SketchPoint2,b:SketchPoint2)=>Math.hypot(a.x-b.x,a.y-b.y);
const polar=(center:SketchPoint2,radius:number,deg:number)=>({x:center.x+radius*Math.cos(deg*Math.PI/180),y:center.y+radius*Math.sin(deg*Math.PI/180)});
export function validateSketch(value:unknown):SketchDocument{
 const s=value as SketchDocument;
 if(!s||s.schema!==1||s.plane!=="XY"||!Array.isArray(s.entities)||s.entities.length>256)throw Error("Invalid XY sketch or entity limit exceeded.");
 const ids=new Set<string>();
 for(const e of s.entities){
  if(!e||typeof e.id!=="string"||!e.id||e.id.length>100||ids.has(e.id)||typeof e.construction!=="boolean")throw Error("Invalid or duplicate sketch entity ID.");
  ids.add(e.id);
  switch(e.kind){
   case "line":if(!validPoint(e.a)||!validPoint(e.b)||distance(e.a,e.b)<.05)throw Error("Line endpoints must be valid and at least 0.05 mm apart.");break;
   case "point":if(!validPoint(e.point))throw Error("Invalid point.");break;
   case "ellipse":{
    if(!validPoint(e.center)||![e.major,e.minor,e.rotationDeg].every(Number.isFinite)||e.minor<.05||e.major<e.minor||e.major>1000)throw Error("Invalid ellipse axes.");
    const a=e.rotationDeg*Math.PI/180,rx=Math.hypot(e.major*Math.cos(a),e.minor*Math.sin(a)),ry=Math.hypot(e.major*Math.sin(a),e.minor*Math.cos(a));
    if(Math.abs(e.center.x)+rx>1000||Math.abs(e.center.y)+ry>1000)throw Error("Ellipse exceeds sketch bounds.");
    break;
   }
   case "spline":if(![e.a,e.c1,e.c2,e.b].every(validPoint)||distance(e.a,e.b)<.05)throw Error("Cubic spline requires valid control points and distinct endpoints.");break;
   case "circle":case "arc":
    if(!validPoint(e.center)||!Number.isFinite(e.radius)||e.radius<.05||e.radius>1000||Math.abs(e.center.x)+e.radius>1000||Math.abs(e.center.y)+e.radius>1000)throw Error("Invalid curve radius or sketch bounds.");
    if(e.kind==="arc"&&(!Number.isFinite(e.startDeg)||!Number.isFinite(e.sweepDeg)||e.sweepDeg<=0||e.sweepDeg>=360))throw Error("Arc sweep must be between 0 and 360 degrees.");
    break;
   default:throw Error("Unknown sketch entity.");
  }
 }
 return structuredClone(s);
}
export function addSketchEntities(s:SketchDocument,entities:SketchEntity[]):SketchDocument{return validateSketch({...s,entities:[...s.entities,...entities]});}
export function updateSketchEntity(s:SketchDocument,id:string,replacement:SketchEntity):SketchDocument{
 if(replacement.id!==id||!s.entities.some(e=>e.id===id))throw Error("Invalid entity replacement.");
 return validateSketch({...s,entities:s.entities.map(e=>e.id===id?replacement:e)});
}
export function deleteSketchEntity(s:SketchDocument,id:string):SketchDocument{return validateSketch({...s,entities:s.entities.filter(e=>e.id!==id)});}
export function sketchToolPointCount(tool:EntityTool){return tool==="point"?1:tool==="spline"?4:tool==="arc"||tool==="ellipse"||tool==="three-point arc"?3:2;}
export function createSketchEntities(tool:EntityTool,points:SketchPoint2[],construction:boolean,newId:()=>string):SketchEntity[]{
 const needed=sketchToolPointCount(tool);
 if(points.length!==needed||!points.every(validPoint))throw Error("Invalid sketch tool points.");
 const [a,b,c]=points;
 const line=(a:SketchPoint2,b:SketchPoint2):SketchEntity=>({id:newId(),construction,kind:"line",a,b});
 let entities:SketchEntity[];
 if(tool==="point")entities=[{id:newId(),construction,kind:"point",point:a}];
 else if(tool==="line")entities=[line(a,b)];
 else if(tool==="rectangle"){const q={x:b.x,y:a.y},t={x:a.x,y:b.y};entities=[line(a,q),line(q,b),line(b,t),line(t,a)];}
 else if(tool==="circle")entities=[{id:newId(),construction,kind:"circle",center:a,radius:distance(a,b)}];
 else if(tool==="ellipse"){
  const major=distance(a,b),rotationDeg=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,theta=rotationDeg*Math.PI/180;
  const minor=Math.abs(-(c.x-a.x)*Math.sin(theta)+(c.y-a.y)*Math.cos(theta));
  entities=[{id:newId(),construction,kind:"ellipse",center:a,major,minor,rotationDeg}];
 }
 else if(tool==="spline")entities=[{id:newId(),construction,kind:"spline",a,c1:b,c2:c,b:points[3]}];
 else if(tool==="three-point arc"){
  const u={x:b.x-a.x,y:b.y-a.y},v={x:c.x-a.x,y:c.y-a.y},det=2*(u.x*v.y-u.y*v.x);
  if(Math.abs(det)<1e-8)throw Error("Three-point arc needs non-collinear points.");
  const uu=u.x*u.x+u.y*u.y,vv=v.x*v.x+v.y*v.y;
  const center={x:a.x+(uu*v.y-vv*u.y)/det,y:a.y+(u.x*vv-v.x*uu)/det};
  const angle=(p:SketchPoint2)=>Math.atan2(p.y-center.y,p.x-center.x)*180/Math.PI;
  const norm=(a:number)=>((a%360)+360)%360;
  const start=angle(a),middle=angle(b),end=angle(c),sweep=norm(end-start),ccw=norm(middle-start)<sweep;
  entities=[{id:newId(),construction,kind:"arc",center,radius:distance(a,center),startDeg:ccw?start:end,sweepDeg:ccw?sweep:360-sweep}];
 }
 else {
  const start=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,end=Math.atan2(c.y-a.y,c.x-a.x)*180/Math.PI;
  if(distance(a,c)<.05)throw Error("Arc end direction must differ from center.");
  entities=[{id:newId(),construction,kind:"arc",center:a,radius:distance(a,b),startDeg:start,sweepDeg:(end-start+360)%360}];
 }
 return validateSketch({...EMPTY_SKETCH,entities}).entities;
}
export function arcEndpoints(e:Extract<SketchEntity,{kind:"arc"}>){return {a:polar(e.center,e.radius,e.startDeg),b:polar(e.center,e.radius,e.startDeg+e.sweepDeg)};}
/** Existing simple loop conversion, also used by the nested-region bridge. */
function simpleSketchProfile(s:SketchDocument):Partial<CadPart>{
 const entities=validateSketch(s).entities.filter(e=>!e.construction&&e.kind!=="point");
 if(entities.length===1&&entities[0].kind==="circle"){
  const c=entities[0];
  if(distance(c.center,{x:0,y:0})>1e-7)throw Error("The current solid engine supports only an origin-centered circle.");
  return {profile:"circle",diameterMm:2*c.radius,vertices:undefined};
 }
 if(!entities.every(e=>e.kind==="line")||entities.length<3||entities.length>64)throw Error("Solid conversion requires one closed line loop (3–64 edges) or a centered circle. Arcs and multiple regions are not supported yet.");
 const lines=entities as Extract<SketchEntity,{kind:"line"}>[];
 const nodes=new Map<string,{p:SketchPoint2;edges:number[]}>();
 const key=(p:SketchPoint2)=>JSON.stringify([p.x,p.y]);
 for(let i=0;i<lines.length;i++)for(const p of [lines[i].a,lines[i].b]){
  const k=key(p),node=nodes.get(k)??{p,edges:[]};node.edges.push(i);nodes.set(k,node);
 }
 if([...nodes.values()].some(n=>n.edges.length!==2))throw Error("Open or branching profile: every endpoint must meet exactly two edges.");
 const first=key(lines[0].a),visited=new Set<number>(),points:CadVertex[]=[];
 let at=first;
 do{
  const node=nodes.get(at)!;points.push({xMm:node.p.x,yMm:node.p.y});
  const next=node.edges.find(i=>!visited.has(i));
  if(next===undefined)throw Error("Profile does not form a closed loop.");
  visited.add(next);
  const line=lines[next];at=key(line.a)===at?key(line.b):key(line.a);
 }while(at!==first&&visited.size<=lines.length);
 if(at!==first||visited.size!==lines.length)throw Error("Multiple disconnected profiles are not supported by the current solid engine.");
 return {profile:"polygon",vertices:validatePolygon(points)};
}

/** One outer line loop or centered circle with disjoint internal circular cutouts.
 * Circles are classified as voids, never silently discarded or tessellated into polygons. */
export function sketchToProfile(source:SketchDocument):Partial<CadPart>{
 const s=validateSketch(source),entities=s.entities.filter(e=>!e.construction&&e.kind!=="point");
 if(entities.some(e=>e.kind==="ellipse"||e.kind==="spline"))throw Error("Ellipse and cubic spline profiles require a precision curve kernel or explicit polygon approximation.");
 if(entities.some(e=>e.kind==="arc"))throw Error("Arcs cannot yet bound a solid profile. Use a closed line loop or circle.");
 const circles=entities.filter((e):e is Extract<SketchEntity,{kind:"circle"}>=>e.kind==="circle");
 const lines=entities.filter(e=>e.kind==="line");
 if(!circles.length||entities.length===1)return simpleSketchProfile(s);
 let outer:Partial<CadPart>,inner=circles;
 if(lines.length){
  outer=simpleSketchProfile({...s,entities:lines});
 }else{
  const candidates=circles.filter(c=>distance(c.center,{x:0,y:0})<=1e-7).sort((a,b)=>b.radius-a.radius);
  if(!candidates.length)throw Error("Multiple circular regions require an origin-centered outer circle.");
  const boundary=candidates[0];
  outer=simpleSketchProfile({...s,entities:[boundary]});inner=circles.filter(c=>c.id!==boundary.id);
 }
 if(inner.length>32)throw Error("At most 32 circular internal regions are supported.");
 const holes=inner.map(c=>{
  const id="sketch-"+c.id;
  if(id.length>80)throw Error("Circular sketch entity ID exceeds the solid feature limit.");
  return {id,xMm:c.center.x,yMm:c.center.y,diameterMm:c.radius*2};
 });
 const patch={...outer,holeDiameterMm:0,holes};
 // Applies the actual solid's containment, clearance and overlap rules.
 validateCadPart({...DEFAULT_CAD_PART,...patch});
 return patch;
}
/** A sketch-derived base is a replacement, not an implicit merge with old features. */
export function sketchExtrusionDraft(part:CadPart,patch:Partial<CadPart>):CadPart{
 return validateCadPart({...DEFAULT_CAD_PART,name:part.name,depthMm:part.depthMm,...patch,
  corner:undefined,sweep:undefined,loft:undefined,holeDiameterMm:patch.holeDiameterMm??0,
  holes:patch.holes??[],surfaceFeatures:[],patterns:[],suppressedIds:[]});
}

export type AdvancedSketchCurve=Extract<SketchEntity,{kind:"ellipse"|"spline"}>;
export function evaluateSketchCurve(e:AdvancedSketchCurve,t:number):SketchPoint2{
 if(!Number.isFinite(t)||t<0||t>1)throw Error("Curve parameter must be in [0,1].");
 if(e.kind==="ellipse"){
  const q=t*2*Math.PI,a=e.rotationDeg*Math.PI/180,x=e.major*Math.cos(q),y=e.minor*Math.sin(q);
  return {x:e.center.x+x*Math.cos(a)-y*Math.sin(a),y:e.center.y+x*Math.sin(a)+y*Math.cos(a)};
 }
 const u=1-t;return {x:u*u*u*e.a.x+3*u*u*t*e.c1.x+3*u*t*t*e.c2.x+t*t*t*e.b.x,y:u*u*u*e.a.y+3*u*u*t*e.c1.y+3*u*t*t*e.c2.y+t*t*t*e.b.y};
}
/** Explicitly replace an ellipse by a bounded inscribed polygon; never implicit. */
export function approximateSketchEllipse(s:SketchDocument,id:string,segments:number,newId:()=>string):SketchDocument{
 const e=s.entities.find(e=>e.id===id);
 if(!e||e.kind!=="ellipse")throw Error("Select an ellipse.");
 if(!Number.isInteger(segments)||segments<12||segments>64)throw Error("Choose 12–64 polygon segments.");
 const points=Array.from({length:segments},(_,i)=>evaluateSketchCurve(e,i/segments));
 validatePolygon(points.map(p=>({xMm:p.x,yMm:p.y})));
 const lines:SketchEntity[]=points.map((a,i)=>({id:newId(),kind:"line",construction:e.construction,a,b:points[(i+1)%segments]}));
 return validateSketch({...s,entities:s.entities.flatMap(x=>x.id===id?lines:[x])});
}

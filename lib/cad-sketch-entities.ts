import {validatePolygon,type CadVertex} from "./cad-polygon";
import type {CadPart} from "./native-cad-part";

export type SketchPoint2={x:number;y:number};
type EntityBase={id:string;construction:boolean};
export type SketchEntity=EntityBase&(
 {kind:"line";a:SketchPoint2;b:SketchPoint2}|
 {kind:"circle";center:SketchPoint2;radius:number}|
 {kind:"arc";center:SketchPoint2;radius:number;startDeg:number;sweepDeg:number}|
 {kind:"point";point:SketchPoint2}
);
export type SketchDocument={schema:1;plane:"XY";entities:SketchEntity[]};
export type EntityTool=SketchEntity["kind"]|"rectangle";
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
export function createSketchEntities(tool:EntityTool,points:SketchPoint2[],construction:boolean,newId:()=>string):SketchEntity[]{
 const needed=tool==="point"?1:tool==="arc"?3:2;
 if(points.length!==needed||!points.every(validPoint))throw Error("Invalid sketch tool points.");
 const [a,b,c]=points;
 const line=(a:SketchPoint2,b:SketchPoint2):SketchEntity=>({id:newId(),construction,kind:"line",a,b});
 let entities:SketchEntity[];
 if(tool==="point")entities=[{id:newId(),construction,kind:"point",point:a}];
 else if(tool==="line")entities=[line(a,b)];
 else if(tool==="rectangle"){const q={x:b.x,y:a.y},t={x:a.x,y:b.y};entities=[line(a,q),line(q,b),line(b,t),line(t,a)];}
 else if(tool==="circle")entities=[{id:newId(),construction,kind:"circle",center:a,radius:distance(a,b)}];
 else {
  const start=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,end=Math.atan2(c.y-a.y,c.x-a.x)*180/Math.PI;
  if(distance(a,c)<.05)throw Error("Arc end direction must differ from center.");
  entities=[{id:newId(),construction,kind:"arc",center:a,radius:distance(a,b),startDeg:start,sweepDeg:(end-start+360)%360}];
 }
 return validateSketch({...EMPTY_SKETCH,entities}).entities;
}
export function arcEndpoints(e:Extract<SketchEntity,{kind:"arc"}>){return {a:polar(e.center,e.radius,e.startDeg),b:polar(e.center,e.radius,e.startDeg+e.sweepDeg)};}
/** Conservative bridge: exactly one simple line loop or origin-centered circle; no silent approximations. */
export function sketchToProfile(s:SketchDocument):Partial<CadPart>{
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

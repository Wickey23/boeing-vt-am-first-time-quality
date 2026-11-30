import {validateSketch,type SketchDocument,type SketchEntity,type SketchPoint2} from "./cad-sketch-entities";
import {validatePolygon,polygonArea} from "./cad-polygon";
import {requireUnconstrained} from "./cad-sketch-edit";
import type {Constraint} from "./cad-sketch-constraints";
type Line=Extract<SketchEntity,{kind:"line"}>;
const sub=(a:SketchPoint2,b:SketchPoint2)=>({x:a.x-b.x,y:a.y-b.y});
const add=(a:SketchPoint2,b:SketchPoint2)=>({x:a.x+b.x,y:a.y+b.y});
const mul=(a:SketchPoint2,k:number)=>({x:a.x*k,y:a.y*k});
const cross=(a:SketchPoint2,b:SketchPoint2)=>a.x*b.y-a.y*b.x;
const dot=(a:SketchPoint2,b:SketchPoint2)=>a.x*b.x+a.y*b.y;
const key=(p:SketchPoint2)=>JSON.stringify([p.x,p.y]);
const vtx=(p:SketchPoint2)=>({xMm:p.x,yMm:p.y});
function selected(s:SketchDocument,ids:readonly string[]){
 const source=validateSketch(s);
 if(!ids.length||new Set(ids).size!==ids.length)throw Error("Select one or more distinct entities.");
 const entities=source.entities.filter(e=>ids.includes(e.id));
 if(entities.length!==ids.length)throw Error("A selected entity is missing.");
 return {source,entities};
}
function transform(e:SketchEntity,id:string,point:(p:SketchPoint2)=>SketchPoint2,angle:number):SketchEntity{
 switch(e.kind){
 case "line":return {...e,id,a:point(e.a),b:point(e.b)};
 case "point":return {...e,id,point:point(e.point)};
 case "spline":return {...e,id,a:point(e.a),b:point(e.b),c1:point(e.c1),c2:point(e.c2)};
 case "circle":return {...e,id,center:point(e.center)};
 case "arc":return {...e,id,center:point(e.center),startDeg:e.startDeg+angle};
 case "ellipse":return {...e,id,center:point(e.center),rotationDeg:e.rotationDeg+angle};
 }
}
export type SketchPattern={kind:"linear";count:number;dx:number;dy:number}|{kind:"circular";count:number;center:SketchPoint2;sweepDeg:number};
export function patternSketch(s:SketchDocument,ids:readonly string[],p:SketchPattern,newId:()=>string):SketchDocument{
 const {source,entities}=selected(s,ids);
 if(!Number.isInteger(p.count)||p.count<2||p.count>32||source.entities.length+entities.length*(p.count-1)>256)throw Error("Pattern exceeds the instance or sketch entity limit.");
 if(p.kind==="linear"&&(![p.dx,p.dy].every(Number.isFinite)||Math.hypot(p.dx,p.dy)<.05))throw Error("Linear pattern spacing must be at least 0.05 mm.");
 if(p.kind==="circular"&&(![p.center.x,p.center.y,p.sweepDeg].every(Number.isFinite)||Math.abs(p.sweepDeg)<.01||Math.abs(p.sweepDeg)>360))throw Error("Circular pattern sweep must be between 0.01 and 360 degrees.");
 const copies:SketchEntity[]=[];
 for(let i=1;i<p.count;i++){
  if(p.kind==="linear")for(const e of entities)copies.push(transform(e,newId(),q=>add(q,{x:p.dx*i,y:p.dy*i}),0));
  else {
   const angle=p.sweepDeg*i/(Math.abs(p.sweepDeg)===360?p.count:p.count-1),a=angle*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);
   const rotate=(q:SketchPoint2)=>{const v=sub(q,p.center);return add(p.center,{x:c*v.x-sn*v.y,y:sn*v.x+c*v.y});};
   for(const e of entities)copies.push(transform(e,newId(),rotate,angle));
  }
 }
 return validateSketch({...source,entities:[...source.entities,...copies]});
}
/** Extract one exactly connected, nonbranching selected line cycle in traversal order. */
function loopPoints(lines:Line[]){
 if(lines.length<3||lines.length>64)throw Error("Select a closed loop of 3–64 lines.");
 const nodes=new Map<string,{point:SketchPoint2;edges:number[]}>();
 lines.forEach((e,i)=>{for(const p of [e.a,e.b]){const k=key(p),n=nodes.get(k)??{point:p,edges:[]};n.edges.push(i);nodes.set(k,n);}});
 if([...nodes.values()].some(n=>n.edges.length!==2))throw Error("Selected loop is open or branching.");
 const start=key(lines[0].a),used=new Set<number>(),points:SketchPoint2[]=[];let at=start;
 do{const node=nodes.get(at)!;points.push(node.point);const next=node.edges.find(i=>!used.has(i));if(next===undefined)throw Error("Invalid loop.");used.add(next);const e=lines[next];at=key(e.a)===at?key(e.b):key(e.a);}while(at!==start&&used.size<=lines.length);
 if(at!==start||used.size!==lines.length)throw Error("Select exactly one connected loop.");
 validatePolygon(points.map(vtx));
 return points;
}
/** Positive offset is outward for either orientation. Convex only; reject collapse. */
export function offsetSketchLoop(s:SketchDocument,ids:readonly string[],offset:number,mode:"copy"|"replace",newId:()=>string,constraints:readonly Constraint[]=[]):SketchDocument{
 const {source,entities}=selected(s,ids);
 if(!Number.isFinite(offset)||Math.abs(offset)<.05||Math.abs(offset)>1000)throw Error("Offset magnitude must be 0.05–1000 mm.");
 if(!entities.every(e=>e.kind==="line")||entities.some(e=>e.construction!==entities[0].construction))throw Error("Select straight lines of one construction type.");
 if(mode==="replace")requireUnconstrained(ids,constraints);
 const points=loopPoints(entities as Line[]),n=points.length;
 const signed=points.reduce((sum,p,i)=>sum+cross(p,points[(i+1)%n]),0),orientation=Math.sign(signed);
 const directions=points.map((p,i)=>{const v=sub(points[(i+1)%n],p);return mul(v,1/Math.hypot(v.x,v.y));});
 if(directions.some((d,i)=>orientation*cross(d,directions[(i+1)%n])<=1e-8))throw Error("Connected offset currently requires a strictly convex polygon.");
 const bases=points.map((p,i)=>add(p,mul({x:directions[i].y,y:-directions[i].x},orientation*offset)));
 const output=points.map((_,i)=>{const j=(i+n-1)%n,u=directions[j],v=directions[i],t=cross(sub(bases[i],bases[j]),v)/cross(u,v);return add(bases[j],mul(u,t));});
 // Ensure every output vertex satisfies every offset half-plane. Reject inverted/collapsed loops.
 for(const p of output)for(let i=0;i<n;i++)if(orientation*cross(directions[i],sub(p,bases[i]))< -1e-6)throw Error("Offset collapses or inverts the polygon.");
 for(let i=0;i<n;i++)if(dot(sub(output[(i+1)%n],output[i]),directions[i])<.05)throw Error("Offset collapses a polygon edge.");
 validatePolygon(output.map(vtx));
 const oldArea=polygonArea(points.map(vtx)),area=polygonArea(output.map(vtx));
 if(offset>0?area<=oldArea:area>=oldArea)throw Error("Offset did not change area in the requested direction.");
 const newLines:SketchEntity[]=output.map((a,i)=>({id:newId(),kind:"line",construction:entities[0].construction,a,b:output[(i+1)%n]}));
 return validateSketch({...source,entities:[...(mode==="replace"?source.entities.filter(e=>!ids.includes(e.id)):source.entities),...newLines]});
}

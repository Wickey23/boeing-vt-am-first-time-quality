import {validateSketch,type SketchDocument,type SketchEntity,type SketchPoint2} from "./cad-sketch-entities";
import {constraintsSatisfied,type Constraint} from "./cad-sketch-constraints";
import {pickSketchEntity} from "./cad-sketch-edit";
import {snapSketchPoint} from "./cad-sketch";
export type DragTarget={id:string;kind:"entity"|"a"|"b"|"center"|"point"|"radius"|"c1"|"c2"};
const distance=(a:SketchPoint2,b:SketchPoint2)=>Math.hypot(a.x-b.x,a.y-b.y);
const same=(a:SketchPoint2,b:SketchPoint2)=>a.x===b.x&&a.y===b.y;
export function sketchHandles(e:SketchEntity):{kind:DragTarget["kind"];point:SketchPoint2}[]{
 if(e.kind==="line")return [{kind:"a",point:e.a},{kind:"b",point:e.b}];
 if(e.kind==="spline")return [{kind:"a",point:e.a},{kind:"b",point:e.b},{kind:"c1",point:e.c1},{kind:"c2",point:e.c2}];
 if(e.kind==="ellipse")return [{kind:"center",point:e.center}];
 if(e.kind==="point")return [{kind:"point",point:e.point}];
 return [{kind:"center",point:e.center}, {kind:"radius",point:{x:e.center.x+e.radius*Math.cos((e.kind==="arc"?e.startDeg:0)*Math.PI/180),y:e.center.y+e.radius*Math.sin((e.kind==="arc"?e.startDeg:0)*Math.PI/180)}}];
}
export function pickSketchDragTarget(s:SketchDocument,p:SketchPoint2,tolerance:number,selected:string):DragTarget|null{
 if(!Number.isFinite(tolerance)||tolerance<=0||![p.x,p.y].every(Number.isFinite))throw Error("Invalid drag pick.");
 const e=s.entities.find(e=>e.id===selected);
 if(e){let nearest:DragTarget|null=null,d=tolerance;for(const h of sketchHandles(e)){const v=distance(h.point,p);if(v<=d){d=v;nearest={id:e.id,kind:h.kind};}}if(nearest)return nearest;}
 const id=pickSketchEntity(s,p,tolerance);return id?{id,kind:"entity"}:null;
}
/** Compute from the unchanged gesture source, never from the previous preview. */
export function sketchDragPreview(source:SketchDocument,target:DragTarget,delta:SketchPoint2,grid:number,constraints:readonly Constraint[]):SketchDocument{
 const s=validateSketch(source),e=s.entities.find(x=>x.id===target.id);
 if(!e)throw Error("Drag target no longer exists.");
 if(![delta.x,delta.y,grid].every(Number.isFinite)||grid<=0)throw Error("Invalid drag displacement.");
 const d=snapSketchPoint(delta,grid),shift=(p:SketchPoint2)=>({x:p.x+d.x,y:p.y+d.y});
 const movedEndpoints:SketchPoint2[]=e.kind==="line"?(target.kind==="entity"?[e.a,e.b]:target.kind==="a"?[e.a]:target.kind==="b"?[e.b]:[]):[];
 if(target.kind!=="entity"&&!sketchHandles(e).some(h=>h.kind===target.kind))throw Error("Unsupported drag handle.");
 const next=s.entities.map((item):SketchEntity=>{
  if(item.kind==="line"){
   // Exact shared endpoints are moved together, including those on adjacent lines.
   const move=(p:SketchPoint2)=>movedEndpoints.some(q=>same(p,q))?shift(p):p;
   return {...item,a:move(item.a),b:move(item.b)};
  }
  if(item.id!==target.id)return item;
  if(item.kind==="point")return {...item,point:shift(item.point)};
  if(item.kind==="spline"){if(target.kind==="entity")return {...item,a:shift(item.a),b:shift(item.b),c1:shift(item.c1),c2:shift(item.c2)};if(target.kind==="a"||target.kind==="b"||target.kind==="c1"||target.kind==="c2")return {...item,[target.kind]:shift(item[target.kind])};throw Error("Invalid spline handle.");}
  if(item.kind==="ellipse")return {...item,center:shift(item.center)};
  if(target.kind==="radius"){
   const h=sketchHandles(item).find(h=>h.kind==="radius")!;
   return {...item,radius:distance(item.center,shift(h.point))};
  }
  return {...item,center:shift(item.center)};
 });
 const result=validateSketch({...s,entities:next});
 if(constraints.length&&!constraintsSatisfied(result,constraints))throw Error("Drag would violate active constraints. Original geometry retained.");
 return result;
}

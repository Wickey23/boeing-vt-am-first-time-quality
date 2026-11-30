import {evaluateSketchCurve,validateSketch,type SketchDocument,type SketchEntity,type SketchPoint2} from "./cad-sketch-entities";
import type {Constraint} from "./cad-sketch-constraints";
type Line=Extract<SketchEntity,{kind:"line"}>;
const EPS=1e-9;
const sub=(a:SketchPoint2,b:SketchPoint2)=>({x:a.x-b.x,y:a.y-b.y});
const add=(a:SketchPoint2,b:SketchPoint2)=>({x:a.x+b.x,y:a.y+b.y});
const mul=(p:SketchPoint2,k:number)=>({x:p.x*k,y:p.y*k});
const dot=(a:SketchPoint2,b:SketchPoint2)=>a.x*b.x+a.y*b.y;
const cross=(a:SketchPoint2,b:SketchPoint2)=>a.x*b.y-a.y*b.x;
const dist=(a:SketchPoint2,b:SketchPoint2)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(p:SketchPoint2)=>Math.atan2(p.y,p.x)*180/Math.PI;
const norm=(a:number)=>((a%360)+360)%360;
const polar=(c:SketchPoint2,r:number,a:number)=>add(c,{x:r*Math.cos(a*Math.PI/180),y:r*Math.sin(a*Math.PI/180)});
const get=(s:SketchDocument,id:string)=>{const e=s.entities.find(e=>e.id===id);if(!e)throw Error("Select an existing sketch entity.");return e;};
function line(s:SketchDocument,id:string):Line{const e=get(s,id);if(e.kind!=="line")throw Error("This operation requires a line.");return e;}
export function constraintEntityIds(c:Constraint):string[]{
 switch(c.kind){
  case "horizontal":case "vertical":case "length":return [c.line];
  case "radius":return [c.entity];
  case "fixed":return [c.a.id];
  case "coincident":case "distance":return [c.a.id,c.b.id];
  case "parallel":case "perpendicular":case "equal":case "concentric":case "equal-radius":case "tangent":case "angle":return [c.a,c.b];
 }
}
export function requireUnconstrained(ids:readonly string[],constraints:readonly Constraint[]){
 if(constraints.some(c=>constraintEntityIds(c).some(id=>ids.includes(id))))throw Error("This entity has constraints. Remove or edit its constraints before changing its geometry.");
}
export function sketchEntityDistance(e:SketchEntity,p:SketchPoint2):number{
 if(e.kind==="point")return dist(e.point,p);
 if(e.kind==="line"){const v=sub(e.b,e.a),t=Math.max(0,Math.min(1,dot(sub(p,e.a),v)/dot(v,v)));return dist(p,add(e.a,mul(v,t)));}
 if(e.kind==="ellipse"||e.kind==="spline"){let best=Infinity,a=evaluateSketchCurve(e,0);for(let i=1;i<=128;i++){const b=evaluateSketchCurve(e,i/128),v=sub(b,a),len=dot(v,v),t=len?Math.max(0,Math.min(1,dot(sub(p,a),v)/len)):0;best=Math.min(best,dist(p,add(a,mul(v,t))));a=b;}return best;}
 const radial=Math.abs(dist(e.center,p)-e.radius);
 if(e.kind==="circle")return radial;
 return norm(angle(sub(p,e.center))-e.startDeg)<=e.sweepDeg+EPS?radial:Math.min(dist(p,polar(e.center,e.radius,e.startDeg)),dist(p,polar(e.center,e.radius,e.startDeg+e.sweepDeg)));
}
export function pickSketchEntity(s:SketchDocument,p:SketchPoint2,tolerance:number):string|null{
 if(!Number.isFinite(tolerance)||tolerance<=0||![p.x,p.y].every(Number.isFinite))throw Error("Invalid selection point.");
 let best=tolerance,id:string|null=null;
 for(const e of s.entities){const d=sketchEntityDistance(e,p);if(d<=best){best=d;id=e.id;}}
 return id;
}
function replace(s:SketchDocument,id:string,replacements:SketchEntity[]){return validateSketch({...s,entities:s.entities.flatMap(e=>e.id===id?replacements:[e])});}
export function moveSketchEntity(s:SketchDocument,id:string,delta:SketchPoint2,constraints:readonly Constraint[]=[]){
 requireUnconstrained([id],constraints);const e=get(s,id);
 if(![delta.x,delta.y].every(Number.isFinite))throw Error("Invalid move distance.");
 const moved=e.kind==="spline"?{...e,a:add(e.a,delta),b:add(e.b,delta),c1:add(e.c1,delta),c2:add(e.c2,delta)}:e.kind==="line"?{...e,a:add(e.a,delta),b:add(e.b,delta)}:e.kind==="point"?{...e,point:add(e.point,delta)}:{...e,center:add(e.center,delta)};
 return replace(s,id,[moved]);
}
export function splitSketchLine(s:SketchDocument,id:string,p:SketchPoint2,newId:string,constraints:readonly Constraint[]=[]){
 requireUnconstrained([id],constraints);const e=line(s,id),v=sub(e.b,e.a),t=dot(sub(p,e.a),v)/dot(v,v);
 if(!Number.isFinite(t)||t<=EPS||t>=1-EPS)throw Error("Split point must lie inside the line.");
 const q=add(e.a,mul(v,t));return replace(s,id,[{...e,b:q},{...e,id:newId,a:q}]);
}
/** Trim/extend a selected line endpoint to the finite boundary segment. */
export function editLineToBoundary(s:SketchDocument,id:string,boundaryId:string,endpoint:"a"|"b",mode:"trim"|"extend",constraints:readonly Constraint[]=[]){
 requireUnconstrained([id],constraints);
 if(id===boundaryId)throw Error("Choose a different boundary line.");
 const e=line(s,id),b=line(s,boundaryId),v=sub(e.b,e.a),w=sub(b.b,b.a),d=cross(v,w);
 if(Math.abs(d)<=EPS*Math.hypot(v.x,v.y)*Math.hypot(w.x,w.y))throw Error("Parallel lines have no unique intersection.");
 const t=cross(sub(b.a,e.a),w)/d,u=cross(sub(b.a,e.a),v)/d;
 if(u< -EPS||u>1+EPS)throw Error("Intersection is outside the boundary segment.");
 const valid=mode==="trim"?t>EPS&&t<1-EPS:endpoint==="a"?t< -EPS:t>1+EPS;
 if(!valid)throw Error("Intersection does not support this endpoint operation.");
 return replace(s,id,[{...e,[endpoint]:add(e.a,mul(v,t))}]);
}
export function offsetSketchEntity(s:SketchDocument,id:string,offset:number,newId:string){
 if(!Number.isFinite(offset)||Math.abs(offset)<.05)throw Error("Offset magnitude must be at least 0.05 mm.");
 const e=get(s,id);let copy:SketchEntity;
 if(e.kind==="line"){const v=sub(e.b,e.a),n=Math.hypot(v.x,v.y),delta={x:-v.y*offset/n,y:v.x*offset/n};copy={...e,id:newId,a:add(e.a,delta),b:add(e.b,delta)};}
 else if(e.kind==="circle"||e.kind==="arc")copy={...e,id:newId,radius:e.radius+offset};
 else throw Error("Offset currently supports lines, circles and circular arcs.");
 return validateSketch({...s,entities:[...s.entities,copy]});
}
export function mirrorSketchEntity(s:SketchDocument,id:string,axisId:string,newId:string){
 if(id===axisId)throw Error("Choose a separate mirror axis.");
 const e=get(s,id),axis=line(s,axisId),v=sub(axis.b,axis.a);
 const reflect=(p:SketchPoint2)=>sub(mul(add(axis.a,mul(v,dot(sub(p,axis.a),v)/dot(v,v))),2),p);
 let copy:SketchEntity;
 if(e.kind==="line")copy={...e,id:newId,a:reflect(e.a),b:reflect(e.b)};
 else if(e.kind==="point")copy={...e,id:newId,point:reflect(e.point)};
 else if(e.kind==="circle")copy={...e,id:newId,center:reflect(e.center)};
 else if(e.kind==="spline")copy={...e,id:newId,a:reflect(e.a),b:reflect(e.b),c1:reflect(e.c1),c2:reflect(e.c2)};
 else if(e.kind==="ellipse"){const center=reflect(e.center),majorPoint=reflect(evaluateSketchCurve(e,0));copy={...e,id:newId,center,rotationDeg:angle(sub(majorPoint,center))};}
 else{const center=reflect(e.center),end=reflect(polar(e.center,e.radius,e.startDeg+e.sweepDeg));copy={...e,id:newId,center,startDeg:norm(angle(sub(end,center)))};}
 return validateSketch({...s,entities:[...s.entities,copy]});
}

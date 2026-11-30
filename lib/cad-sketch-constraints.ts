import {validateSketch,type SketchDocument,type SketchEntity,type SketchPoint2} from "./cad-sketch-entities";
export type PointRef={id:string;slot:"a"|"b"|"point"|"center"};
export type Constraint=
 {id:string;kind:"horizontal"|"vertical";line:string}|
 {id:string;kind:"length";line:string;value:number}|
 {id:string;kind:"radius";entity:string;value:number}|
 {id:string;kind:"coincident";a:PointRef;b:PointRef}|
 {id:string;kind:"fixed";a:PointRef;value:SketchPoint2}|
 {id:string;kind:"parallel"|"perpendicular"|"equal"|"concentric"|"equal-radius"|"tangent";a:string;b:string}|
 {id:string;kind:"angle";a:string;b:string;value:number}|
 {id:string;kind:"distance";a:PointRef;b:PointRef;value:number};
export const MAX_CONSTRAINTS=64;
const TOL=1e-6;
type Line=Extract<SketchEntity,{kind:"line"}>;
type Curve=Extract<SketchEntity,{kind:"circle"|"arc"}>;
export type SolveResult={ok:true;sketch:SketchDocument;iterations:number;residual:number}|{ok:false;message:string;residual?:number;constraintId?:string};
const mag=(a:SketchPoint2,b:SketchPoint2)=>Math.hypot(a.x-b.x,a.y-b.y);
const assign=(a:SketchPoint2,b:SketchPoint2)=>{a.x=b.x;a.y=b.y;};
export function solveSketchConstraints(source:SketchDocument,constraints:readonly Constraint[]):SolveResult{
 try{
  const sketch=validateSketch(source);
  if(constraints.length>MAX_CONSTRAINTS||new Set(constraints.map(c=>c.id)).size!==constraints.length)throw Error("Too many or duplicate constraints.");
  const entities=new Map(sketch.entities.map(e=>[e.id,e]));
  const entity=(id:string)=>{const e=entities.get(id);if(!e)throw Error("Constraint references a missing entity.");return e;};
  const line=(id:string):Line=>{const e=entity(id);if(e.kind!=="line")throw Error("Constraint requires a line.");return e;};
  const curve=(id:string):Curve=>{const e=entity(id);if(e.kind!=="arc"&&e.kind!=="circle")throw Error("Constraint requires a circle or arc.");return e;};
  const point=(ref:PointRef):SketchPoint2=>{
   const e=entity(ref.id);
   if((e.kind==="line"||e.kind==="spline")&&(ref.slot==="a"||ref.slot==="b"))return e[ref.slot];
   if(e.kind==="point"&&ref.slot==="point")return e.point;
   if((e.kind==="circle"||e.kind==="arc"||e.kind==="ellipse")&&ref.slot==="center")return e.center;
   throw Error("Constraint references an invalid point.");
  };
  const direction=(l:Line)=>{const length=mag(l.a,l.b);if(length<1e-12)throw Error("Solver encountered a degenerate line.");return {x:(l.b.x-l.a.x)/length,y:(l.b.y-l.a.y)/length,length};};
  const setVector=(l:Line,x:number,y:number)=>{
   const cx=(l.a.x+l.b.x)/2,cy=(l.a.y+l.b.y)/2;
   assign(l.a,{x:cx-x/2,y:cy-y/2});assign(l.b,{x:cx+x/2,y:cy+y/2});
  };
  const numeric=(v:number)=>{if(!Number.isFinite(v)||v<.05||v>2000)throw Error("Invalid dimensional constraint.");return v;};
  const angleValue=(v:number)=>{if(!Number.isFinite(v)||v<=-180||v>180)throw Error("Directed angle must be greater than -180 and at most 180 degrees.");return v*Math.PI/180;};
  const angularError=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  const distinct=(a:string,b:string)=>{if(a===b)throw Error("Choose two distinct entities.");};
  const tangentData=(a:string,b:string)=>{
   distinct(a,b);
   const l=line(a),q=curve(b);if(q.kind!=="circle")throw Error("Tangency currently requires a line and a full circle.");
   const d=direction(l),dx=q.center.x-l.a.x,dy=q.center.y-l.a.y;
   return {l,q,d,along:dx*d.x+dy*d.y,signed:-dx*d.y+dy*d.x};
  };
  const residual=(c:Constraint):number=>{
   switch(c.kind){
    case "horizontal":{const l=line(c.line);return Math.abs(l.b.y-l.a.y);}
    case "vertical":{const l=line(c.line);return Math.abs(l.b.x-l.a.x);}
    case "length":{const l=line(c.line);return Math.abs(mag(l.a,l.b)-numeric(c.value));}
    case "radius":return Math.abs(curve(c.entity).radius-numeric(c.value));
    case "coincident":return mag(point(c.a),point(c.b));
    case "fixed":if(!Number.isFinite(c.value.x)||!Number.isFinite(c.value.y))throw Error("Invalid fixed point.");return mag(point(c.a),c.value);
    case "concentric":case "equal-radius":{
     distinct(c.a,c.b);const a=curve(c.a),b=curve(c.b);
     return c.kind==="concentric"?mag(a.center,b.center):Math.abs(a.radius-b.radius);
    }
    case "distance":{const a=point(c.a),b=point(c.b);if(a===b)throw Error("Distance requires distinct points.");return Math.abs(mag(a,b)-numeric(c.value));}
    case "angle":{distinct(c.a,c.b);const a=direction(line(c.a)),b=direction(line(c.b));return angularError(Math.atan2(b.y,b.x)-Math.atan2(a.y,a.x),angleValue(c.value));}
    case "tangent":{const t=tangentData(c.a,c.b);return Math.max(Math.abs(Math.abs(t.signed)-t.q.radius),Math.max(0,-t.along,t.along-t.d.length));}
    case "equal":case "parallel":case "perpendicular":{
     if(c.a===c.b)throw Error("Select two distinct lines.");
     const a=direction(line(c.a)),b=direction(line(c.b));
     return c.kind==="equal"?Math.abs(a.length-b.length):c.kind==="parallel"?Math.abs(a.x*b.y-a.y*b.x):Math.abs(a.x*b.x+a.y*b.y);
    }
   }
  };
  const project=(c:Constraint)=>{
   switch(c.kind){
    case "horizontal":{const l=line(c.line);l.a.y=l.b.y=(l.a.y+l.b.y)/2;break;}
    case "vertical":{const l=line(c.line);l.a.x=l.b.x=(l.a.x+l.b.x)/2;break;}
    case "length":{const l=line(c.line),d=direction(l),v=numeric(c.value);setVector(l,d.x*v,d.y*v);break;}
    case "radius":curve(c.entity).radius=numeric(c.value);break;
    case "coincident":{const a=point(c.a),b=point(c.b),p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};assign(a,p);assign(b,p);break;}
    case "fixed":assign(point(c.a),c.value);break;
    case "concentric":{const a=curve(c.a),b=curve(c.b),p={x:(a.center.x+b.center.x)/2,y:(a.center.y+b.center.y)/2};assign(a.center,p);assign(b.center,p);break;}
    case "equal-radius":{const a=curve(c.a),b=curve(c.b),radius=(a.radius+b.radius)/2;a.radius=b.radius=radius;break;}
    case "distance":{
     const a=point(c.a),b=point(c.b),n=mag(a,b),v=numeric(c.value),dx=n>1e-12?(b.x-a.x)/n:1,dy=n>1e-12?(b.y-a.y)/n:0,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
     assign(a,{x:mx-dx*v/2,y:my-dy*v/2});assign(b,{x:mx+dx*v/2,y:my+dy*v/2});break;
    }
    case "angle":{const a=direction(line(c.a)),b=line(c.b),v=direction(b),theta=Math.atan2(a.y,a.x)+angleValue(c.value);setVector(b,Math.cos(theta)*v.length,Math.sin(theta)*v.length);break;}
    case "tangent":{const {l,q,d,along,signed}=tangentData(c.a,c.b),t=Math.max(0,Math.min(d.length,along)),side=signed<0?-1:1;
     assign(q.center,{x:l.a.x+d.x*t-d.y*q.radius*side,y:l.a.y+d.y*t+d.x*q.radius*side});break;}
    case "equal":{const a=line(c.a),b=line(c.b),u=direction(a),v=direction(b),n=(u.length+v.length)/2;setVector(a,u.x*n,u.y*n);setVector(b,v.x*n,v.y*n);break;}
    case "parallel":case "perpendicular":{
     const u=direction(line(c.a)),b=line(c.b),v=direction(b);
     const x=c.kind==="parallel"?u.x:-u.y,y=c.kind==="parallel"?u.y:u.x;
     const sign=x*v.x+y*v.y<0?-1:1;setVector(b,x*sign*v.length,y*sign*v.length);break;
    }
   }
  };
  const worst=()=>constraints.reduce((acc,c)=>{const value=residual(c);if(!Number.isFinite(value))throw Error("Nonfinite solver residual.");return value>acc.value?{value,id:c.id}:acc;},{value:0,id:""});
  let error=worst();
  for(let iteration=0;iteration<=400;iteration++){
   if(error.value<=TOL){
    // Exact endpoint identity is needed by the legacy polygon bridge. Snap only explicitly coincident points.
    // Recheck every constraint after the exact snap, and validate all geometry before publication.
    const groups:SketchPoint2[][]=[];
    for(const c of constraints)if(c.kind==="coincident"||c.kind==="concentric"){
     const a=c.kind==="coincident"?point(c.a):curve(c.a).center,b=c.kind==="coincident"?point(c.b):curve(c.b).center,joined=groups.filter(g=>g.includes(a)||g.includes(b));
     for(const g of joined)groups.splice(groups.indexOf(g),1);
     groups.push([...new Set([a,b,...joined.flat()])]);
    }
    for(const g of groups){
     const fixed=constraints.find(c=>c.kind==="fixed"&&g.includes(point(c.a)));
     const p=fixed&&fixed.kind==="fixed"?fixed.value:{x:g.reduce((s,q)=>s+q.x,0)/g.length,y:g.reduce((s,q)=>s+q.y,0)/g.length};
     for(const q of g)assign(q,p);
    }
    error=worst();
    if(error.value<=TOL)return {ok:true,sketch:validateSketch(sketch),iterations:iteration,residual:error.value};
   }
   if(iteration===400)break;
   for(const c of constraints)project(c);
   error=worst();
  }
  return {ok:false,message:"Constraints did not converge within the iteration limit. Review conflicts or the starting geometry.",residual:error.value,constraintId:error.id};
 }catch(e){return {ok:false,message:e instanceof Error?e.message:"Invalid constraint system."};}
}
/** Check without solving: used to prevent a stale solved sketch being passed to the solid engine. */
export function constraintsSatisfied(sketch:SketchDocument,constraints:readonly Constraint[]):boolean{
 const result=solveSketchConstraints(sketch,constraints);
 return result.ok&&result.iterations===0&&JSON.stringify(result.sketch)===JSON.stringify(sketch);
}

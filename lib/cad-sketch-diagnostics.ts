import {validateSketch,type SketchDocument,type SketchPoint2} from "./cad-sketch-entities";
import {solveSketchConstraints,type Constraint,type PointRef} from "./cad-sketch-constraints";
export type SketchDiagnostic={status:"solved"|"unsolved"|"nonconvergent"|"invalid";parameters:number;rank?:number;freedom?:number;dependent:string[];partial:string[];conflicts:string[][];message:string;worstId?:string};
const rad=Math.PI/180;
function variables(s:SketchDocument){
 const out:{get:()=>number;set:(v:number)=>void}[]=[];
 const add=(get:()=>number,set:(v:number)=>void)=>out.push({get,set});
 const point=(p:SketchPoint2)=>{add(()=>p.x,v=>p.x=v);add(()=>p.y,v=>p.y=v);};
 for(const e of s.entities){
  if(e.kind==="point")point(e.point);
  else if(e.kind==="line"||e.kind==="spline"){point(e.a);point(e.b);if(e.kind==="spline"){point(e.c1);point(e.c2);}}
  else{point(e.center);if(e.kind==="ellipse"){add(()=>e.major,v=>e.major=v);add(()=>e.minor,v=>e.minor=v);add(()=>e.rotationDeg,v=>e.rotationDeg=v);}
   else{add(()=>e.radius,v=>e.radius=v);if(e.kind==="arc"){add(()=>e.startDeg,v=>e.startDeg=v);add(()=>e.sweepDeg,v=>e.sweepDeg=v);}}}
 }
 return out;
}
function equationEvaluator(s:SketchDocument){
 const entities=new Map(s.entities.map(e=>[e.id,e]));
 const entity=(id:string)=>{const e=entities.get(id);if(!e)throw Error("Missing referenced entity.");return e;};
 const line=(id:string)=>{const e=entity(id);if(e.kind!=="line")throw Error("Expected line.");return e;};
 const curve=(id:string)=>{const e=entity(id);if(e.kind!=="circle"&&e.kind!=="arc")throw Error("Expected circular curve.");return e;};
 const point=(ref:PointRef)=>{const e=entity(ref.id);if((e.kind==="line"||e.kind==="spline")&&(ref.slot==="a"||ref.slot==="b"))return e[ref.slot];if(e.kind==="point"&&ref.slot==="point")return e.point;if("center" in e&&ref.slot==="center")return e.center;throw Error("Invalid point reference.");};
 const diff=(a:SketchPoint2,b:SketchPoint2)=>[a.x-b.x,a.y-b.y];
 const dist=(a:SketchPoint2,b:SketchPoint2)=>Math.hypot(...diff(a,b));
 const dir=(id:string)=>{const e=line(id),length=dist(e.a,e.b);if(length<1e-12)throw Error("Degenerate line.");return {x:(e.b.x-e.a.x)/length,y:(e.b.y-e.a.y)/length,length};};
 return (c:Constraint):number[]=>{
 switch(c.kind){
  case "horizontal":{const e=line(c.line);return [e.b.y-e.a.y];}
  case "vertical":{const e=line(c.line);return [e.b.x-e.a.x];}
  case "length":return [dir(c.line).length-c.value];
  case "radius":return [curve(c.entity).radius-c.value];
  case "fixed":return diff(point(c.a),c.value);
  case "coincident":return diff(point(c.a),point(c.b));
  case "distance":return [dist(point(c.a),point(c.b))-c.value];
  case "concentric":return diff(curve(c.a).center,curve(c.b).center);
  case "equal-radius":return [curve(c.a).radius-curve(c.b).radius];
  case "equal":return [dir(c.a).length-dir(c.b).length];
  case "parallel":{const a=dir(c.a),b=dir(c.b);return [a.x*b.y-a.y*b.x];}
  case "perpendicular":{const a=dir(c.a),b=dir(c.b);return [a.x*b.x+a.y*b.y];}
  case "angle":{const a=dir(c.a),b=dir(c.b),d=Math.atan2(b.y,b.x)-Math.atan2(a.y,a.x)-c.value*rad;return [Math.atan2(Math.sin(d),Math.cos(d))];}
  case "tangent":{const l=line(c.a),q=curve(c.b),d=dir(c.a);return [Math.abs(-d.y*(q.center.x-l.a.x)+d.x*(q.center.y-l.a.y))-q.radius];}
 }
 };
}
const refKey=(p:PointRef)=>JSON.stringify([p.id,p.slot]);
function directConflicts(cs:readonly Constraint[]):string[][]{
 const groups=new Map<string,{id:string;value:number[]}[]>();
 for(const c of cs){
  let key:string|undefined,value:number[]=[];
  if(c.kind==="length"){key=JSON.stringify([c.kind,c.line]);value=[c.value];}
  if(c.kind==="radius"){key=JSON.stringify([c.kind,c.entity]);value=[c.value];}
  if(c.kind==="fixed"){key=JSON.stringify([c.kind,refKey(c.a)]);value=[c.value.x,c.value.y];}
  if(c.kind==="distance"){key=JSON.stringify([c.kind,...[refKey(c.a),refKey(c.b)].sort()]);value=[c.value];}
  if(c.kind==="angle"){key=JSON.stringify([c.kind,c.a,c.b]);value=[Math.cos(c.value*rad),Math.sin(c.value*rad)];}
  if(key!==undefined){const a=groups.get(key)??[];a.push({id:c.id,value});groups.set(key,a);}
 }
 const out:string[][]=[];
 for(const g of groups.values())for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)if(Math.hypot(...g[i].value.map((v,k)=>v-g[j].value[k]))>2e-6)out.push([g[i].id,g[j].id]);
 return out;
}
/** Local equality rank only, not global rigidity or inequality analysis. */
export function diagnoseSketchConstraints(source:SketchDocument,cs:readonly Constraint[]):SketchDiagnostic{
 const base:SketchDiagnostic={status:"invalid",parameters:0,dependent:[],partial:[],conflicts:[],message:"Invalid sketch."};
 try{
  const s=validateSketch(source),vars=variables(s);base.parameters=vars.length;
  const solved=solveSketchConstraints(s,cs);
  if(!solved.ok){
   if(solved.residual===undefined)return {...base,message:solved.message};
   return {...base,status:"nonconvergent",conflicts:directConflicts(cs),message:solved.message,worstId:solved.constraintId};
  }
  if(solved.iterations!==0||JSON.stringify(solved.sketch)!==JSON.stringify(s))return {...base,status:"unsolved",message:"Current geometry is not solved. Solve constraints before estimating local freedom."};
  const evaluate=equationEvaluator(s),groups=cs.map(c=>evaluate(c).length),m=groups.reduce((a,b)=>a+b,0);
  const rows=Array.from({length:m},()=>new Float64Array(vars.length));
  const values=()=>cs.flatMap(evaluate);
  for(let j=0;j<vars.length&&m;j++){
   const v=vars[j],old=v.get(),h=1e-5;
   v.set(old+h);const plus=values();v.set(old-h);const minus=values();v.set(old);
   for(let i=0;i<m;i++){const d=(plus[i]-minus[i])/(2*h);if(!Number.isFinite(d))throw Error("Nonfinite Jacobian derivative.");rows[i][j]=d;}
  }
  const basis:Float64Array[]=[],dependent:string[]=[],partial:string[]=[];
  const norm=(v:Float64Array)=>Math.sqrt(v.reduce((a,b)=>a+b*b,0));
  let at=0;
  for(let i=0;i<cs.length;i++){
   let added=0;
   for(let j=0;j<groups[i];j++){
    const row=rows[at++],n=norm(row);if(n<1e-10)continue;
    for(let k=0;k<row.length;k++)row[k]/=n;
    for(let pass=0;pass<2;pass++)for(const q of basis){let d=0;for(let k=0;k<row.length;k++)d+=row[k]*q[k];for(let k=0;k<row.length;k++)row[k]-=d*q[k];}
    const remaining=norm(row);if(remaining<=1e-6)continue;
    for(let k=0;k<row.length;k++)row[k]/=remaining;basis.push(row);added++;
   }
   if(!added)dependent.push(cs[i].id);else if(added<groups[i])partial.push(cs[i].id);
  }
  return {...base,status:"solved",rank:basis.length,freedom:vars.length-basis.length,dependent,partial,message:"Local equality rank estimated at current solved geometry. Dependency attribution follows constraint order."};
 }catch(e){return {...base,message:e instanceof Error?e.message:"Diagnostics unavailable."};}
}

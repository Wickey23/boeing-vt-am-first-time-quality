"use client";
import {useState} from "react";
import {diagnoseSketchConstraints} from "@/lib/cad-sketch-diagnostics";
import {MAX_CONSTRAINTS,solveSketchConstraints,type Constraint,type PointRef} from "@/lib/cad-sketch-constraints";
import type {SketchDocument,SketchPoint2} from "@/lib/cad-sketch-entities";
type Kind=Constraint["kind"];
const kinds:Kind[]=["horizontal","vertical","length","radius","coincident","fixed","parallel","perpendicular","equal","concentric","equal-radius","tangent","angle","distance"];
export default function CadSketchConstraints({sketch,constraints,onConstraints,onSolve}:{sketch:SketchDocument;constraints:Constraint[];onConstraints:(c:Constraint[])=>void;onSolve:(s:SketchDocument)=>void}){
 const [kind,setKind]=useState<Kind>("horizontal"),[a,setA]=useState(""),[b,setB]=useState(""),[slotA,setSlotA]=useState<PointRef["slot"]>("a"),[slotB,setSlotB]=useState<PointRef["slot"]>("a"),[value,setValue]=useState("10"),[status,setStatus]=useState("");
 const [diagnosis,setDiagnosis]=useState<{signature:string;result:ReturnType<typeof diagnoseSketchConstraints>}|null>(null);
 const signature=JSON.stringify([sketch,constraints]),diagnostic=diagnosis?.signature===signature?diagnosis.result:null;
 const numberFor=(id:string)=>String(constraints.findIndex(c=>c.id===id)+1);
 const pointMode=kind==="fixed"||kind==="coincident"||kind==="distance",pair=["coincident","parallel","perpendicular","equal","concentric","equal-radius","tangent","angle","distance"].includes(kind);
 const curveMode=["radius","concentric","equal-radius"].includes(kind);
 const options=sketch.entities.filter(e=>pointMode?true:curveMode?e.kind==="circle"||e.kind==="arc":e.kind==="line");
 const secondOptions=kind==="tangent"?sketch.entities.filter(e=>e.kind==="circle"):options;
 const dimensional=["length","radius","angle","distance"].includes(kind);
 function slots(id:string):PointRef["slot"][]{const e=sketch.entities.find(e=>e.id===id);return e?.kind==="line"||e?.kind==="spline"?["a","b"]:e?.kind==="point"?["point"]:e?["center"]:[];}
 function ref(id:string,slot:PointRef["slot"]):PointRef{const choices=slots(id);return {id,slot:choices.includes(slot)?slot:choices[0]??"a"};}
 function pointValue(p:PointRef):SketchPoint2{const e=sketch.entities.find(e=>e.id===p.id);if(!e)throw Error("Select a point.");if(e.kind==="line"||e.kind==="spline")return p.slot==="b"?e.b:e.a;if(e.kind==="point")return e.point;return e.center;}
 function add(){
  if(!options.some(e=>e.id===a)||(pair&&!secondOptions.some(e=>e.id===b)))return;
  const id=crypto.randomUUID();let c:Constraint;
  if(kind==="fixed"){const p=ref(a,slotA);c={id,kind,a:p,value:{...pointValue(p)}};}
  else if(kind==="coincident")c={id,kind,a:ref(a,slotA),b:ref(b,slotB)};
  else if(kind==="distance")c={id,kind,a:ref(a,slotA),b:ref(b,slotB),value:Number(value)};
  else if(kind==="angle")c={id,kind,a,b,value:Number(value)};
  else if(kind==="radius")c={id,kind,entity:a,value:Number(value)};
  else if(kind==="length")c={id,kind,line:a,value:Number(value)};
  else if(kind==="parallel"||kind==="perpendicular"||kind==="equal"||kind==="concentric"||kind==="equal-radius"||kind==="tangent")c={id,kind,a,b};
  else c={id,kind,line:a};
  onConstraints([...constraints,c]);setStatus("Constraint added. Solve to apply.");
 }
 return <details className="cadEvidence">
  <summary>Sketch constraints ({constraints.length})</summary>
  <div className="cadSelectionBar">
   <label>Constraint type<select aria-label="Constraint type" value={kind} onChange={e=>{setKind(e.target.value as Kind);setA("");setB("");}}>{kinds.map(k=><option key={k} value={k}>{k}</option>)}</select></label>
   <label>First entity<select aria-label="First entity" value={a} onChange={e=>setA(e.target.value)}><option value="">Choose…</option>{options.map(e=><option key={e.id} value={e.id}>{sketch.entities.indexOf(e)+1}. {e.kind}</option>)}</select></label>
   {pointMode&&<label>First point<select aria-label="First point" value={ref(a,slotA).slot} onChange={e=>setSlotA(e.target.value as PointRef["slot"])}>{slots(a).map(s=><option key={s}>{s}</option>)}</select></label>}
   {pair&&<label>Second entity<select aria-label="Second entity" value={b} onChange={e=>setB(e.target.value)}><option value="">Choose…</option>{secondOptions.map(e=><option key={e.id} value={e.id}>{sketch.entities.indexOf(e)+1}. {e.kind}</option>)}</select></label>}
   {(kind==="coincident"||kind==="distance")&&<label>Second point<select aria-label="Second point" value={ref(b,slotB).slot} onChange={e=>setSlotB(e.target.value as PointRef["slot"])}>{slots(b).map(s=><option key={s}>{s}</option>)}</select></label>}
   {dimensional&&<label>{kind==="angle"?"Directed angle (°)":"Dimension (mm)"}<input type="number" step="any" min={kind==="angle"?-179.999:.05} max={kind==="angle"?180:2000} value={value} onChange={e=>setValue(e.target.value)}/></label>}
   <button type="button" disabled={!options.some(e=>e.id===a)||(pair&&!secondOptions.some(e=>e.id===b))||constraints.length>=MAX_CONSTRAINTS||(dimensional&&(!value.trim()||!Number.isFinite(Number(value))||(kind==="angle"?Number(value)<=-180||Number(value)>180:Number(value)<.05||Number(value)>2000)))} onClick={add}>Add constraint</button>
   <button type="button" disabled={!constraints.length} onClick={()=>{const result=solveSketchConstraints(sketch,constraints);if(result.ok){onSolve(result.sketch);setStatus("Solved in "+result.iterations+" iterations. Maximum residual "+result.residual.toExponential(2)+".");}else setStatus(result.message+(result.constraintId?" Constraint "+(constraints.findIndex(c=>c.id===result.constraintId)+1)+".":"")+" Original geometry retained.");}}>Solve constraints</button>
  </div>
  {constraints.map((c,i)=><div className="cadSelectionBar" key={c.id}><span>{i+1}. {c.kind} {"value" in c&&typeof c.value==="number"?c.value+(c.kind==="angle"?" °":" mm"):""}</span><button type="button" aria-label={"Remove constraint "+(i+1)} onClick={()=>{onConstraints(constraints.filter(x=>x.id!==c.id));setStatus("Constraint removed.");}}>Remove</button></div>)}
  <button type="button" onClick={()=>setDiagnosis({signature,result:diagnoseSketchConstraints(sketch,constraints)})}>Analyze constraints</button>
  {diagnosis&&!diagnostic&&<p role="status">Sketch changed. Run constraint diagnostics again.</p>}
  {diagnostic&&<section aria-label="Constraint diagnostics">
   <h3>Constraint diagnostics</h3><p>{diagnostic.message}</p>
   {diagnostic.status==="solved"&&<><p>Local parameter freedom: <strong>{diagnostic.freedom}</strong> · rank {diagnostic.rank} of {diagnostic.parameters}</p><p>{diagnostic.freedom===0?"No first-order parameter freedom detected.":"Remaining first-order parameter freedom detected."}</p></>}
   {diagnostic.dependent.length>0&&<p>Potentially redundant or singular constraints: {diagnostic.dependent.map(numberFor).join(", ")}.</p>}
   {diagnostic.partial.length>0&&<p>Partially dependent constraints: {diagnostic.partial.map(numberFor).join(", ")}.</p>}
   {diagnostic.conflicts.length>0&&<p>Directly conflicting prescribed dimensions: {diagnostic.conflicts.map(pair=>pair.map(numberFor).join(" and ")).join("; ")}.</p>}
   {diagnostic.worstId&&<p>Largest residual at solver termination: constraint {numberFor(diagnostic.worstId)}. This does not prove it caused the conflict.</p>}
   <small>Numerical local estimate only. Shared endpoints without explicit coincidence, finite tangent contact inequalities, and geometric bounds are not counted. Dependent rows may reflect singularities; no constraints are removed.</small>
  </section>}
  <small>Manual solve only. This bounded projection solver does not certify full constraint rank or global feasibility. Tangent uses a finite line and a full circle; angle is directed from the first line to the second. Existing constraints may need adjustment when the bounded solver cannot converge.</small>
  {status&&<p role="status" aria-label="Constraint solve status">{status}</p>}
 </details>;
}

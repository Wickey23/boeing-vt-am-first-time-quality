"use client";
import {useState} from "react";
import {MAX_CONSTRAINTS,solveSketchConstraints,type Constraint,type PointRef} from "@/lib/cad-sketch-constraints";
import type {SketchDocument,SketchPoint2} from "@/lib/cad-sketch-entities";
type Kind=Constraint["kind"];
const kinds:Kind[]=["horizontal","vertical","length","radius","coincident","fixed","parallel","perpendicular","equal"];
export default function CadSketchConstraints({sketch,constraints,onConstraints,onSolve}:{sketch:SketchDocument;constraints:Constraint[];onConstraints:(c:Constraint[])=>void;onSolve:(s:SketchDocument)=>void}){
 const [kind,setKind]=useState<Kind>("horizontal"),[a,setA]=useState(""),[b,setB]=useState(""),[slotA,setSlotA]=useState<PointRef["slot"]>("a"),[slotB,setSlotB]=useState<PointRef["slot"]>("a"),[value,setValue]=useState("10"),[status,setStatus]=useState("");
 const pointMode=kind==="fixed"||kind==="coincident",pair=kind==="coincident"||kind==="parallel"||kind==="perpendicular"||kind==="equal";
 const options=sketch.entities.filter(e=>pointMode||kind==="radius"?(pointMode||e.kind==="circle"||e.kind==="arc"):e.kind==="line");
 function slots(id:string):PointRef["slot"][]{const e=sketch.entities.find(e=>e.id===id);return e?.kind==="line"?["a","b"]:e?.kind==="point"?["point"]:e?["center"]:[];}
 function ref(id:string,slot:PointRef["slot"]):PointRef{const choices=slots(id);return {id,slot:choices.includes(slot)?slot:choices[0]??"a"};}
 function pointValue(p:PointRef):SketchPoint2{const e=sketch.entities.find(e=>e.id===p.id);if(!e)throw Error("Select a point.");if(e.kind==="line")return p.slot==="b"?e.b:e.a;if(e.kind==="point")return e.point;return e.center;}
 function add(){
  if(!options.some(e=>e.id===a)||(pair&&!options.some(e=>e.id===b)))return;
  const id=crypto.randomUUID();let c:Constraint;
  if(kind==="fixed"){const p=ref(a,slotA);c={id,kind,a:p,value:{...pointValue(p)}};}
  else if(kind==="coincident")c={id,kind,a:ref(a,slotA),b:ref(b,slotB)};
  else if(kind==="radius")c={id,kind,entity:a,value:Number(value)};
  else if(kind==="length")c={id,kind,line:a,value:Number(value)};
  else if(kind==="parallel"||kind==="perpendicular"||kind==="equal")c={id,kind,a,b};
  else c={id,kind,line:a};
  onConstraints([...constraints,c]);setStatus("Constraint added. Solve to apply.");
 }
 return <details className="cadEvidence">
  <summary>Sketch constraints ({constraints.length})</summary>
  <div className="cadSelectionBar">
   <label>Constraint type<select value={kind} onChange={e=>{setKind(e.target.value as Kind);setA("");setB("");}}>{kinds.map(k=><option key={k} value={k}>{k}</option>)}</select></label>
   <label>First entity<select value={a} onChange={e=>setA(e.target.value)}><option value="">Choose…</option>{options.map(e=><option key={e.id} value={e.id}>{sketch.entities.indexOf(e)+1}. {e.kind}</option>)}</select></label>
   {pointMode&&<label>First point<select value={ref(a,slotA).slot} onChange={e=>setSlotA(e.target.value as PointRef["slot"])}>{slots(a).map(s=><option key={s}>{s}</option>)}</select></label>}
   {pair&&<label>Second entity<select value={b} onChange={e=>setB(e.target.value)}><option value="">Choose…</option>{options.map(e=><option key={e.id} value={e.id}>{sketch.entities.indexOf(e)+1}. {e.kind}</option>)}</select></label>}
   {kind==="coincident"&&<label>Second point<select value={ref(b,slotB).slot} onChange={e=>setSlotB(e.target.value as PointRef["slot"])}>{slots(b).map(s=><option key={s}>{s}</option>)}</select></label>}
   {(kind==="length"||kind==="radius")&&<label>Dimension (mm)<input type="number" step="any" min=".05" value={value} onChange={e=>setValue(e.target.value)}/></label>}
   <button type="button" disabled={!a||(pair&&!b)||constraints.length>=MAX_CONSTRAINTS} onClick={add}>Add constraint</button>
   <button type="button" disabled={!constraints.length} onClick={()=>{const result=solveSketchConstraints(sketch,constraints);if(result.ok){onSolve(result.sketch);setStatus("Solved in "+result.iterations+" iterations. Maximum residual "+result.residual.toExponential(2)+".");}else setStatus(result.message+(result.constraintId?" Constraint "+(constraints.findIndex(c=>c.id===result.constraintId)+1)+".":"")+" Original geometry retained.");}}>Solve constraints</button>
  </div>
  {constraints.map((c,i)=><div className="cadSelectionBar" key={c.id}><span>{i+1}. {c.kind} {"value" in c&&typeof c.value==="number"?c.value+" mm":""}</span><button type="button" aria-label={"Remove constraint "+(i+1)} onClick={()=>{onConstraints(constraints.filter(x=>x.id!==c.id));setStatus("Constraint removed.");}}>Remove</button></div>)}
  <small>Manual solve only. This bounded projection solver does not certify full constraint rank or global feasibility. Deleted entities leave invalid references until their constraints are removed.</small>
  {status&&<p role="status" aria-label="Constraint solve status">{status}</p>}
 </details>;
}

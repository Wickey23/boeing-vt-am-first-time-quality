"use client";
import type {CadSweep} from "@/lib/cad-sweep";
import {SWEEP_EXAMPLE,sweepMetrics} from "@/lib/cad-sweep";
export default function CadSweepEditor({sweep,onChange}:{sweep:CadSweep;onChange:(next:CadSweep)=>void}){
 let metrics:ReturnType<typeof sweepMetrics>|undefined;
 try{metrics=sweepMetrics(sweep);}catch{}
 const fields:[keyof Omit<CadSweep,"kind">,string][]=[["diameterMm","Outside diameter (mm)"],["boreMm","Bore diameter (mm; zero for solid)"],...(sweep.kind==="straight"?[["lengthMm","Path length (mm)"] as const]:[["bendRadiusMm","Centerline bend radius (mm)"] as const,["angleDeg","Bend angle (degrees)"] as const])].map(([key,label])=>[key,label] as [keyof Omit<CadSweep,"kind">,string]);
 return <fieldset style={{display:"grid",gap:8,border:"1px solid #aebdca"}}><legend>Circular section sweep</legend>
  <label>Path<select value={sweep.kind} onChange={e=>onChange({...sweep,kind:e.target.value as CadSweep["kind"]})}><option value="straight">Straight</option><option value="arc">Circular bend</option></select></label>
  {fields.map(([key,label])=><label key={key}>{label}<input type="number" step="any" aria-label={label} style={{width:"100%"}} value={sweep[key]} onChange={e=>onChange({...sweep,[key]:Number(e.target.value)})}/></label>)}
  {metrics&&<p>Path length: {metrics.pathLengthMm.toFixed(2)} mm · Nominal volume: {metrics.volumeMm3.toFixed(2)} mm³</p>}
  <button type="button" onClick={()=>onChange({...SWEEP_EXAMPLE})}>Reset to pipe elbow example</button>
  <small>Supports straight or single circular-arc paths in the XZ plane, solid or constant-bore sections. Bend angle is 1–180°. Compound paths and downstream features are not supported.</small>
 </fieldset>;
}

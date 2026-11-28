"use client";
import {useEffect,useRef,useState} from "react";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPreflightSettings} from "@/lib/cad-preflight-comparison";
import {editableVariantDimensions,type VariantDimension,type evaluateCadVariants} from "@/lib/cad-variant-experiment";
type Result=Awaited<ReturnType<typeof evaluateCadVariants>>;
const labels:Record<VariantDimension,string>={widthMm:"Width",lengthMm:"Length",diameterMm:"Diameter",depthMm:"Extrusion depth"};
export default function CadVariantExperiment({part,settings,onLoadDraft}:{part:CadPart;settings:CadPreflightSettings;onLoadDraft:(next:CadPart,source:CadPart)=>void}){
 const dimensions=editableVariantDimensions(part);
 const [dimension,setDimension]=useState<VariantDimension>("depthMm");
 const [min,setMin]=useState(""),[max,setMax]=useState(""),[steps,setSteps]=useState(3),[approved,setApproved]=useState(false);
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setResult(null);setBusy(false);setError("");setApproved(false);setMin("");setMax("");return stop;},[part]);
 useEffect(()=>{stop();setResult(null);setBusy(false);setError("");setApproved(false);return stop;},[settings,dimension,min,max,steps]);
 const valid=dimensions.includes(dimension)&&min.trim()!==""&&max.trim()!==""&&Number(min)>=.1&&Number(max)<=2000&&Number(min)<=Number(max);
 function run(){
  if(!approved||!valid)return;
  stop();setResult(null);setBusy(true);setError("");
  try{
   const w=new Worker(new URL("../lib/cad-variant-experiment.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;stop();setBusy(false);if(e.data.ok===true)setResult(e.data.result);else setError(e.data.error??"Design experiment failed.");};
   w.onerror=()=>fail("Design experiment worker failed.");
   timer.current=setTimeout(()=>fail("Design experiment exceeded the 60-second calculation limit."),60000);
   w.postMessage({part,settings,bounds:{dimension,minMm:Number(min),maxMm:Number(max),steps}});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Unable to start experiment.");}
 }
 function save(){if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="orientai-design-variant-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(!dimensions.length)return <small>Design dimension experiments currently support rectangular, circular and polygonal extrusions only.</small>;
 return <section aria-label="Controlled design experiment" style={{display:"grid",gap:7,borderTop:"1px solid #aebdca",paddingTop:10}}>
  <strong>Controlled design experiment</strong><small>Specify a permitted range for one dimension. No other feature values are changed. Top-anchored features move if the extrusion depth changes.</small>
  <label>Dimension<select value={dimension} disabled={busy} onChange={e=>setDimension(e.target.value as VariantDimension)}>{dimensions.map(d=><option key={d} value={d}>{labels[d]}</option>)}</select></label>
  <small>Committed value: {part[dimension]} mm</small>
  <label>Minimum permitted value (mm)<input type="number" step="any" min=".1" max="2000" value={min} disabled={busy} onChange={e=>setMin(e.target.value)}/></label>
  <label>Maximum permitted value (mm)<input type="number" step="any" min=".1" max="2000" value={max} disabled={busy} onChange={e=>setMax(e.target.value)}/></label>
  <label>Sample count<select value={steps} disabled={busy} onChange={e=>setSteps(Number(e.target.value))}>{[2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
  <label><input type="checkbox" checked={approved} disabled={busy||!valid} onChange={e=>setApproved(e.target.checked)}/> Permit exploration of this dimension range. I will review functional requirements before committing a change.</label>
  <button type="button" disabled={busy||!valid||!approved} onClick={run}>{busy?"Evaluating geometry variants…":"Evaluate permitted variants"}</button>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setError("Experiment cancelled.");}}>Cancel experiment</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<>
   <small>{result.limitation}</small>
   {result.candidates.length===0&&<small>No distinct valid alternatives screened.</small>}
   {result.candidates.map(c=><div key={c.value} style={{border:"1px solid #aebdca",padding:6,fontSize:12}}>
    <strong>{labels[result.bounds.dimension]} {c.value.toFixed(3)} mm</strong>
    <div>{c.blockers.length?"Blocked: "+c.blockers.join(", "):c.paretoCandidate?"Non-dominated candidate":"Dominated on screened objectives"}</div>
    <div>Nominal volume change {((c.volumeMm3/result.baseline.volumeMm3-1)*100).toFixed(2)}%</div>
    <div>Build height change {c.comparison.delta.buildHeightMm.toFixed(2)} mm</div>
    <div>Down-facing area change {c.comparison.delta.elevatedDownFacingAreaMm2.toFixed(2)} mm²</div>
    <div>Support proxy change {c.comparison.delta.elevatedSupportProxyMm3.toFixed(2)} mm³</div>
    <button type="button" disabled={c.blockers.length>0} onClick={()=>onLoadDraft(c.part,part)}>Review variant in CAD draft</button>
   </div>)}
   {result.rejected.map(c=><div key={c.value} role="status">{c.value.toFixed(3)} mm rejected: {c.reason}</div>)}
   <button type="button" onClick={save}>Export variant experiment evidence</button>
  </>}
 </section>;
}

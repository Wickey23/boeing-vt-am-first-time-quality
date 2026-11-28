"use client";
import {useEffect,useRef,useState} from "react";
import {LPBF_DEMO_INPUTS} from "@/lib/lpbf-transient";
import {validateProcessComparison,type compareCadProcessThermal} from "@/lib/cad-process-thermal-comparison";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPreflightSettings} from "@/lib/cad-preflight-comparison";
import CadProcessThermalFields from "./CadProcessThermalFields";
type Result=Awaited<ReturnType<typeof compareCadProcessThermal>>;
export default function CadProcessThermalComparison({baseline,candidate,settings,baselineIndex,candidateIndex}:{baseline:CadPart;candidate:CadPart;settings:CadPreflightSettings;baselineIndex:number;candidateIndex:number}){
 const [inputs,setInputs]=useState({...LPBF_DEMO_INPUTS,layerThicknessMm:settings.layerHeightMm??LPBF_DEMO_INPUTS.layerThicknessMm});
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(""),[progress,setProgress]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setBusy(false);setApproved(false);setResult(null);setError("");setProgress("");return stop;},[baseline,candidate,settings,inputs]);
 let invalid="";try{validateProcessComparison(inputs,settings);}catch(e){invalid=e instanceof Error?e.message:"Invalid assumptions.";}
 function run(){
  if(!approved||invalid||baselineIndex===candidateIndex)return;
  stop();setBusy(true);setError("");setResult(null);setProgress("Starting baseline");
  try{
   const w=new Worker(new URL("../lib/cad-process-thermal-comparison.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setApproved(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;if(e.data.type==="progress"){setProgress(e.data.stage+" slab "+e.data.done+" / "+e.data.total);return;}if(e.data.type==="result"){stop();setBusy(false);setResult(e.data.result);}else fail(e.data.error??"Process comparison failed.");};
   w.onerror=()=>fail("Process worker failed.");w.onmessageerror=()=>fail("Process worker response could not be decoded.");
   timer.current=setTimeout(()=>fail("Process comparison exceeded the 240-second limit; results withheld."),240000);
   w.postMessage({baseline,candidate,inputs,settings});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Could not start process comparison.");}
 }
 function save(){if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify({baselineRevision:baselineIndex+1,candidateRevision:candidateIndex+1,...result},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="orientai-lpbf-process-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <details style={{borderTop:"1px solid #aebdca",paddingTop:10}}><summary><strong>Matched process thermal research</strong></summary>
  <CadProcessThermalFields value={inputs} onChange={setInputs} disabled={busy}/>
  {invalid&&<p role="alert">{invalid}</p>}
  <label><input type="checkbox" checked={approved} disabled={busy||!!invalid} onChange={e=>setApproved(e.target.checked)}/> I reviewed the process assumptions for both revisions and understand the model limits.</label>
  <button type="button" disabled={!approved||!!invalid||busy||baselineIndex===candidateIndex} onClick={run}>{busy?"Running slab research comparison…":"Compare process heat flow"}</button>
  {busy&&<><p role="status">{progress}</p><button type="button" onClick={()=>{stop();setBusy(false);setApproved(false);setError("Comparison cancelled; results withheld.");}}>Cancel process comparison</button></>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status" style={{display:"grid",gap:6,fontSize:12}}>
   <strong>{result.withinModelRange?"Both runs within supplied solid-state temperature range":"Temperature comparison withheld: model validity or numerical flag"}</strong>
   {([["Baseline",result.before],["Candidate",result.after]] as const).map(([label,row])=><div key={label}><b>{label}</b><div>Nominal layers / virtual slabs: {row.mesh.nominalLayers} / {row.mesh.virtualSlabs}</div><div>Voxel volume error: {row.voxelVolumeErrorPercent.toFixed(2)}%</div><div>Peak numerical temperature: {row.summary.peakSolidTemperatureC.toFixed(2)} °C {row.summary.exceedsSolidus?"(outside model validity)":""}</div><div>Energy imbalance: {(row.summary.relativeEnergyImbalance*100).toFixed(4)}%</div><div>{row.blockers.join(", ")}</div></div>)}
   <div>Modeled duration change: {result.delta.modeledDurationSeconds.toFixed(2)} s</div><div>Absorbed energy change: {result.delta.absorbedEnergyJ.toFixed(2)} J</div><div>Peak temperature change: {result.delta.peakTemperatureC===null?"Withheld":result.delta.peakTemperatureC.toFixed(2)+" °C"}</div>
   <small>{result.limitation}</small><button type="button" onClick={save}>Export process comparison evidence</button>
  </div>}
 </details>;
}

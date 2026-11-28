"use client";
import {useEffect,useRef,useState} from "react";
import {MOVING_DEMO_INPUTS,validateMovingInputs,type MovingInputs} from "@/lib/lpbf-moving-source";
import {validateProcessComparison} from "@/lib/cad-process-thermal-comparison";
import type {compareCadMovingThermal} from "@/lib/cad-moving-thermal-comparison";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPreflightSettings} from "@/lib/cad-preflight-comparison";
import CadProcessThermalFields from "./CadProcessThermalFields";
type Result=Awaited<ReturnType<typeof compareCadMovingThermal>>;
export default function CadMovingThermalComparison({baseline,candidate,settings,baselineIndex,candidateIndex}:{baseline:CadPart;candidate:CadPart;settings:CadPreflightSettings;baselineIndex:number;candidateIndex:number}){
 const [inputs,setInputs]=useState<MovingInputs>({...MOVING_DEMO_INPUTS,layerThicknessMm:settings.layerHeightMm??MOVING_DEMO_INPUTS.layerThicknessMm});
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(""),[progress,setProgress]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setApproved(false);setBusy(false);setResult(null);setError("");setProgress("");return stop;},[baseline,candidate,settings,inputs]);
 let invalid="";try{validateMovingInputs(inputs);validateProcessComparison(inputs,settings);if(inputs.laserPowerW<=0)throw Error("Generated scan requires positive laser power.");}catch(e){invalid=e instanceof Error?e.message:"Invalid inputs.";}
 function run(){
  if(!approved||invalid||baselineIndex===candidateIndex)return;
  stop();setBusy(true);setResult(null);setError("");setProgress("Generating occupied voxel paths.");
  try{const w=new Worker(new URL("../lib/cad-moving-thermal-comparison.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setApproved(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;if(e.data.type==="progress"){setProgress(e.data.stage+" slab "+e.data.done+" / "+e.data.total);return;}if(e.data.type==="result"){stop();setBusy(false);setResult(e.data.result);}else fail(e.data.error??"Comparison failed.");};
   w.onerror=()=>fail("Moving-source worker failed.");w.onmessageerror=()=>fail("Could not decode worker response.");
   timer.current=setTimeout(()=>fail("Moving-source comparison exceeded the calculation limit; no results published."),240000);
   w.postMessage({baseline,candidate,settings,inputs});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Could not start study.");}
 }
 function save(){if(!result)return;const u=URL.createObjectURL(new Blob([JSON.stringify({baselineRevision:baselineIndex+1,candidateRevision:candidateIndex+1,...result},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="orientai-generated-moving-source-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 return <details style={{borderTop:"1px solid #aebdca",paddingTop:10}}><summary><strong>Geometry-specific moving-source research</strong></summary>
  <p style={{fontSize:12}}>Generates one scan per occupied voxel row and slab, with explicit laser-off travel across gaps. Voxel row spacing is not actual physical hatch spacing. The enthalpy solver broadens unresolved beams. Not a physical machine program or melt-pool prediction.</p>
  <CadProcessThermalFields value={inputs} onChange={v=>setInputs(p=>({...p,...v}))} disabled={busy}/>
  {([["beamRadiusMm","Beam radius (mm)"],["liquidusC","Nominal liquidus (°C)"],["latentHeatJKg","Latent heat (J/kg)"]] as const).map(([k,label])=><label key={k} style={{display:"block"}}>{label}<input type="number" step="any" style={{width:"100%"}} disabled={busy} value={inputs[k]} onChange={e=>setInputs(p=>({...p,[k]:Number(e.target.value)}))}/></label>)}
  {invalid&&<p role="alert">{invalid}</p>}
  <label><input type="checkbox" checked={approved} disabled={busy||!!invalid} onChange={e=>setApproved(e.target.checked)}/> I reviewed the assumed material properties, voxel raster and phase-change approximation.</label>
  <button type="button" disabled={!approved||!!invalid||busy||baselineIndex===candidateIndex} onClick={run}>{busy?"Running moving-source research…":"Compare generated scan paths"}</button>
  {busy&&<><p role="status">{progress}</p><button type="button" onClick={()=>{stop();setBusy(false);setApproved(false);setError("Comparison cancelled.");}}>Cancel</button></>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status" style={{fontSize:12,display:"grid",gap:6}}>
   {([["Baseline",result.before],["Candidate",result.after]] as const).map(([label,row])=><div key={label}><strong>{label}</strong><div>Powered / travel segments: {row.scan.poweredSegmentCount} / {row.scan.travelSegmentCount}</div><div>Voxel pitch: {row.scan.voxelPitchMm.toFixed(3)} mm</div><div>Modeled scan + dwell: {row.summary.elapsedSeconds.toFixed(3)} s</div><div>Peak numerical temperature: {row.summary.peakSolidTemperatureC.toFixed(2)} °C (diagnostic only)</div><div>Energy imbalance: {(row.summary.relativeEnergyImbalance*100).toFixed(4)}%</div></div>)}
   <div>Powered path difference: {result.delta.poweredDistanceMm.toFixed(2)} mm</div><div>Modeled duration difference: {result.delta.elapsedSeconds.toFixed(3)} s</div><div>Absorbed energy difference: {result.delta.absorbedEnergyJ.toFixed(3)} J</div><small>{result.limitation}</small>
   <button type="button" onClick={save}>Export scan and thermal evidence</button>
  </div>}
 </details>;
}

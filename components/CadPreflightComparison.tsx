"use client";
import {useEffect,useRef,useState} from "react";
import CadDesignRecommendations from "./CadDesignRecommendations";
import CadVariantExperiment from "./CadVariantExperiment";
import CadProcessThermalComparison from "./CadProcessThermalComparison";
import CadMovingThermalComparison from "./CadMovingThermalComparison";
import type {CadPart} from "@/lib/native-cad-part";
import {DEFAULT_CAD_PREFLIGHT,type CadPreflightSettings,type compareCadPreflight} from "@/lib/cad-preflight-comparison";
type Result=Awaited<ReturnType<typeof compareCadPreflight>>;
export default function CadPreflightComparison({baseline,candidate,baselineIndex,candidateIndex,onLoadDraft}:{baseline:CadPart;candidate:CadPart;baselineIndex:number;candidateIndex:number;onLoadDraft:(next:CadPart,source:CadPart)=>void}){
 const [settings,setSettings]=useState<CadPreflightSettings>(DEFAULT_CAD_PREFLIGHT),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setBusy(false);setResult(null);setError("");return stop;},[baseline,candidate,settings]);
 function run(){
  stop();setBusy(true);setError("");setResult(null);
  try{
   const w=new Worker(new URL("../lib/cad-preflight-comparison.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;stop();setBusy(false);if(e.data.ok===true)setResult(e.data.result);else setError(e.data.error??"Comparison failed.");};
   w.onerror=()=>fail("Preflight worker failed.");
   timer.current=setTimeout(()=>fail("Comparison exceeded the 45-second calculation limit."),45000);
   w.postMessage({baseline,candidate,settings});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Could not start comparison.");}
 }
 const format=(n:number|null)=>n===null?"Not comparable":n.toFixed(2);
 function save(){if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify({baselineRevision:baselineIndex+1,candidateRevision:candidateIndex+1,...result},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="orientai-lpbf-revision-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section aria-label="LPBF revision screening" style={{display:"grid",gap:6,borderTop:"1px solid #aebdca",paddingTop:10}}>
  <strong>LPBF geometry comparison</strong>
  <small>Both committed revisions use the same assumed settings. Confirm against the intended machine; these are not qualified process limits.</small>
  {(["rotationDeg","envelopeMm"] as const).map(group=><fieldset key={group} style={{padding:6,minWidth:0}}><legend>{group==="rotationDeg"?"Rotation (degrees)":"Envelope (mm)"}</legend>{(["x","y","z"] as const).map(axis=><label key={axis} style={{display:"block"}}>{axis.toUpperCase()}<input type="number" step="any" style={{width:"100%"}} value={settings[group][axis]} disabled={busy} onChange={e=>setSettings(s=>({...s,[group]:{...s[group],[axis]:Number(e.target.value)}}))}/></label>)}</fieldset>)}
  <label>Down-facing angle (degrees)<input type="number" min={0} max={89} step="any" style={{width:"100%"}} value={settings.overhangThresholdDeg} disabled={busy} onChange={e=>setSettings(s=>({...s,overhangThresholdDeg:Number(e.target.value)}))}/></label>
  <label>Requested layer pitch (mm)<input type="number" min={.001} max={1} step=".001" style={{width:"100%"}} value={settings.layerHeightMm??.04} disabled={busy} onChange={e=>setSettings(s=>({...s,layerHeightMm:Number(e.target.value)}))}/></label>
  <button type="button" disabled={busy||baselineIndex===candidateIndex} onClick={run}>{busy?"Screening both revisions…":"Run matched LPBF screening"}</button>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setError("Comparison cancelled.");}}>Cancel screening</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status" style={{fontSize:12,display:"grid",gap:5}}>
   <div>Build height change: {format(result.delta.buildHeightMm)} mm</div>
   <div>Elevated down-facing area change: {format(result.delta.elevatedDownFacingAreaMm2)} mm²</div>
   <div>Bed-contact proxy change: {format(result.delta.bedContactAreaProxyMm2)} mm²</div>
   <div>Support proxy change: {format(result.delta.elevatedSupportProxyMm3)} mm³</div>
   <div>Peak section area change: {format(result.delta.peakSectionAreaMm2)} {result.delta.peakSectionAreaMm2!==null?"mm²":""}</div>
   <div>Section modes: {result.before.sections?.mode??"Unavailable"} → {result.after.sections?.mode??"Unavailable"}</div>
   <div>New findings: {result.addedFindingCodes.join(", ")||"None"}</div><div>Removed findings: {result.removedFindingCodes.join(", ")||"None"}</div>
   <small>{result.limitation}</small>
   <button type="button" onClick={save}>Export LPBF comparison evidence</button>
  </div>}
  <CadDesignRecommendations part={candidate} settings={settings} onSelectOrientation={rotationDeg=>setSettings(s=>({...s,rotationDeg}))}/>
  <CadProcessThermalComparison baseline={baseline} candidate={candidate} settings={settings} baselineIndex={baselineIndex} candidateIndex={candidateIndex}/>
  <CadMovingThermalComparison baseline={baseline} candidate={candidate} settings={settings} baselineIndex={baselineIndex} candidateIndex={candidateIndex}/>
  <CadVariantExperiment part={candidate} settings={settings} onLoadDraft={onLoadDraft}/>
 </section>;
}

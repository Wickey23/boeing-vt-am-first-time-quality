"use client";
import {useEffect,useRef,useState} from "react";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPreflightSettings} from "@/lib/cad-preflight-comparison";
import type {screenCadOrientations} from "@/lib/cad-design-recommendations";
type Result=Awaited<ReturnType<typeof screenCadOrientations>>;
export default function CadDesignRecommendations({part,settings,onSelectOrientation}:{part:CadPart;settings:CadPreflightSettings;onSelectOrientation:(rotation:CadPreflightSettings["rotationDeg"])=>void}){
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setResult(null);setBusy(false);setError("");return stop;},[part,settings]);
 function run(){
  stop();setResult(null);setBusy(true);setError("");
  try{
   const w=new Worker(new URL("../lib/cad-design-recommendations.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;stop();setBusy(false);if(e.data.ok===true)setResult(e.data.result);else setError(e.data.error??"Screening failed.");};
   w.onerror=()=>fail("Orientation worker failed.");
   timer.current=setTimeout(()=>fail("Orientation screening exceeded the 45-second calculation limit."),45000);
   w.postMessage({part,settings});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Unable to start screening.");}
 }
 function save(){if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="orientai-orientation-review.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 return <section aria-label="Design review and orientation alternatives" style={{display:"grid",gap:7,borderTop:"1px solid #aebdca",paddingTop:10}}>
  <strong>Design improvement review</strong><small>Evaluate the committed candidate without modifying its geometry. Uses the screening envelope and angle above.</small>
  <button type="button" disabled={busy} onClick={run}>{busy?"Screening alternatives…":"Evaluate orientation alternatives"}</button>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setError("Screening cancelled.");}}>Cancel orientation screening</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<>
   <small>{result.limitation}</small>
   <strong>Review actions</strong>
   {result.reviewActions.length===0&&<small>No targeted geometry review action triggered. This is not approval.</small>}
   {result.reviewActions.map(a=><div key={a.code} style={{borderBottom:"1px solid #cbd5df",paddingBottom:8,fontSize:12}}><strong>{a.title}</strong><p>{a.measuredEvidence}</p><p>{a.action}</p><p>Confirm: {a.requiresReview}</p></div>)}
   <strong>Screened orientations</strong>
   {result.candidates.map((c,i)=><div key={i} style={{border:"1px solid #aebdca",padding:6,fontSize:12}}>
    <strong>{i===0?"Current · ":""}X {c.rotationDeg.x}°, Y {c.rotationDeg.y}°, Z {c.rotationDeg.z}°</strong>
    <div>{c.blockerCodes.length?"Blocked: "+c.blockerCodes.join(", "):c.paretoCandidate?"Non-dominated candidate":"Dominated on screened proxies"}</div>
    <div>Height {c.buildHeightMm.toFixed(2)} mm</div>
    <div>Elevated down-facing area {c.elevatedDownFacingAreaMm2.toFixed(2)} mm²</div>
    <div>Plate contact proxy {c.bedContactAreaProxyMm2.toFixed(2)} mm²</div>
    <div>Support proxy {c.elevatedSupportProxyMm3.toFixed(2)} mm³</div>
    <button type="button" disabled={i===0||c.blockerCodes.length>0} onClick={()=>onSelectOrientation(c.rotationDeg)}>Use for next comparison</button>
   </div>)}
   <button type="button" onClick={save}>Export orientation review</button>
  </>}
 </section>;
}

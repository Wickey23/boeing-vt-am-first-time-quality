"use client";
import {useEffect,useRef,useState} from "react";
import {precisionPlan} from "@/lib/cad-precision-kernel";
import {validateBrowserPrecisionEvidence,type BrowserPrecisionEvidence} from "@/lib/cad-precision-browser-evidence";
import type {CadPart} from "@/lib/native-cad-part";
export default function CadPrecisionLab({part,disabled}:{part:CadPart;disabled:boolean}){
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [state,setState]=useState<"idle"|"running"|"passed"|"failed">("idle"),[message,setMessage]=useState(""),[result,setResult]=useState<BrowserPrecisionEvidence|null>(null);
 const stop=()=>{worker.current?.terminate();worker.current=null;if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}};
 useEffect(()=>()=>{worker.current?.terminate();if(timer.current!==null)clearTimeout(timer.current);},[]);
 let plan:ReturnType<typeof precisionPlan>|null=null,reason="";
 try{plan=precisionPlan(part);}catch(e){reason=e instanceof Error?e.message:"Unsupported geometry.";}
 const start=()=>{
  if(disabled||!plan)return;
  stop();setState("running");setResult(null);setMessage("Initializing local precision worker…");
  const expected=plan,id=crypto.randomUUID();
  try{
   const instance=new Worker("/precision-experimental/worker.mjs",{type:"module"});worker.current=instance;
   const fail=(reason:string)=>{if(worker.current!==instance)return;stop();setState("failed");setMessage(reason);};
   instance.onerror=()=>fail("Precision worker could not load or execute.");
   instance.onmessageerror=()=>fail("Precision worker response could not be decoded.");
   instance.onmessage=e=>{
    if(worker.current!==instance||e.data?.id!==id)return;
    if(e.data.type==="error"){fail(String(e.data.message));return;}
    if(e.data.type!=="result"){fail("Unexpected precision worker response.");return;}
    try{const evidence=validateBrowserPrecisionEvidence(e.data,expected.nominalVolumeMm3,expected.operations.length);stop();setResult(evidence);setState("passed");setMessage("Browser precision check passed.");}
    catch(error){fail(error instanceof Error?error.message:"Precision evidence rejected.");}
   };
   timer.current=setTimeout(()=>fail("Precision worker exceeded its 60-second limit."),60000);
   instance.postMessage({id,type:"qualify",part});
  }catch(e){stop();setState("failed");setMessage(e instanceof Error?e.message:"Precision worker unavailable.");}
 };
 return <details className="cadEvidence">
  <summary>Experimental precision kernel</summary>
  <p>Local browser B-rep qualification for supported committed parts. No STEP download or production engineering handoff.</p>
  {reason&&<p>{reason}</p>}{disabled&&<p>Regenerate and verify the committed geometry first.</p>}
  <button type="button" disabled={disabled||!plan||state==="running"} onClick={start}>Run precision check</button>
  {state==="running"&&<button type="button" onClick={()=>{stop();setState("idle");setMessage("Precision check cancelled.");}}>Cancel precision check</button>}
  {message&&<p role="status" aria-label="Precision check status">{message}</p>}
  {result&&<dl><dt>Kernel volume</dt><dd>{result.volumeMm3.toFixed(4)} mm³</dd><dt>Reimported volume</dt><dd>{result.reimportedVolumeMm3.toFixed(4)} mm³</dd><dt>Solid count</dt><dd>{result.solidCount}</dd><dt>Boolean operations</dt><dd>{result.operationCount}</dd></dl>}
 </details>;
}

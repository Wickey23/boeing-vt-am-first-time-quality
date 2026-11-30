"use client";
import {useEffect,useRef,useState} from "react";
import {precisionPlan} from "@/lib/cad-precision-kernel";
import {validateBrowserPrecisionEvidence,type BrowserPrecisionEvidence} from "@/lib/cad-precision-browser-evidence";
import {cadPartFileName,type CadPart} from "@/lib/native-cad-part";
import {validateStepDownload} from "@/lib/cad-step-download";
const EXPORT_ENABLED=process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT==="1";
export default function CadPrecisionLab({part,disabled}:{part:CadPart;disabled:boolean}){
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [state,setState]=useState<"idle"|"running"|"passed"|"failed">("idle"),[message,setMessage]=useState(""),[result,setResult]=useState<BrowserPrecisionEvidence|null>(null);
 const [step,setStep]=useState<ArrayBuffer|null>(null);
 const stop=()=>{worker.current?.terminate();worker.current=null;if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}};
 useEffect(()=>()=>{worker.current?.terminate();if(timer.current!==null)clearTimeout(timer.current);},[]);
 let plan:ReturnType<typeof precisionPlan>|null=null,reason="";
 try{plan=precisionPlan(part);}catch(e){reason=e instanceof Error?e.message:"Unsupported geometry.";}
 const start=()=>{
  if(disabled||!plan)return;
  stop();setState("running");setResult(null);setStep(null);setMessage("Initializing local precision worker…");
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
    try{const evidence=validateBrowserPrecisionEvidence(e.data,expected.nominalVolumeMm3,expected.operations.length);const bytes=EXPORT_ENABLED?validateStepDownload(e.data.bytes,evidence.stepBytes):null;stop();setStep(bytes);setResult(evidence);setState("passed");setMessage("Browser precision check passed.");}
    catch(error){fail(error instanceof Error?error.message:"Precision evidence rejected.");}
   };
   timer.current=setTimeout(()=>fail("Precision worker exceeded its 60-second limit."),60000);
   instance.postMessage({id,type:"qualify",part,includeStep:EXPORT_ENABLED});
  }catch(e){stop();setState("failed");setMessage(e instanceof Error?e.message:"Precision worker unavailable.");}
 };
 return <details className="cadEvidence">
  <summary>Experimental precision kernel</summary>
  <p>Local browser B-rep qualification for supported committed parts. {EXPORT_ENABLED?"Experimental STEP download after successful qualification; not production or manufacturing approval.":"No STEP download or production engineering handoff."}</p>
  {reason&&<p>{reason}</p>}{disabled&&<p>Regenerate and verify the committed geometry first.</p>}
  <button type="button" disabled={disabled||!plan||state==="running"} onClick={start}>Run precision check</button>
  {state==="running"&&<button type="button" onClick={()=>{stop();setState("idle");setMessage("Precision check cancelled.");}}>Cancel precision check</button>}
  {message&&<p role="status" aria-label="Precision check status">{message}</p>}
  {EXPORT_ENABLED&&<button type="button" disabled={disabled||state!=="passed"||!step} onClick={()=>{if(disabled||state!=="passed"||!step)return;const url=URL.createObjectURL(new Blob([step],{type:"application/step"}));const a=document.createElement("a");a.href=url;a.download=cadPartFileName(part).replace(/\.stl$/,".step");a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Download experimental STEP</button>}
  {result&&<dl><dt>Kernel volume</dt><dd>{result.volumeMm3.toFixed(4)} mm³</dd><dt>Reimported volume</dt><dd>{result.reimportedVolumeMm3.toFixed(4)} mm³</dd><dt>Solid count</dt><dd>{result.solidCount}</dd><dt>Boolean operations</dt><dd>{result.operationCount}</dd></dl>}
 </details>;
}

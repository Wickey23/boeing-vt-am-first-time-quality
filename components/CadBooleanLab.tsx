"use client";
import {useEffect,useRef,useState} from "react";
import {planStudioBoolean,checkBooleanEvidence,type BooleanKind} from "@/lib/cad-precision-boolean";
import type {MultiStudio} from "@/lib/cad-multi-studio";
import {validateStepDownload} from "@/lib/cad-step-download";
const enabled=process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION==="1"&&process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT==="1";
export default function CadBooleanLab({doc}:{doc:MultiStudio}){
 const [target,setTarget]=useState(""),[tool,setTool]=useState(""),[kind,setKind]=useState<BooleanKind>("union"),[message,setMessage]=useState(""),[running,setRunning]=useState(false),[result,setResult]=useState<{signature:string;bytes:ArrayBuffer;volume:number}|null>(null);
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const signature=JSON.stringify([doc,target,tool,kind]),current=result?.signature===signature?result:null;
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>()=>stop(),[]);
 useEffect(()=>{stop();setRunning(false);setResult(null);setMessage("");},[signature]);
 let plan:ReturnType<typeof planStudioBoolean>|null=null,reason="";
 try{plan=planStudioBoolean(doc,kind,target,tool);}catch(e){reason=e instanceof Error?e.message:"Invalid operands.";}
 function start(){
  if(!enabled||!plan||running)return;
  const expected=plan,id=crypto.randomUUID();stop();setRunning(true);setResult(null);setMessage("Running local precision Boolean…");
  try{
   const w=new Worker("/precision-experimental/worker.mjs",{type:"module"});worker.current=w;
   const fail=(s:string)=>{if(worker.current!==w)return;stop();setRunning(false);setMessage(s);};
   w.onerror=()=>fail("Precision worker failed.");w.onmessageerror=()=>fail("Invalid worker response.");
   w.onmessage=e=>{if(worker.current!==w||e.data?.id!==id)return;if(e.data.type==="error"){fail(String(e.data.message));return;}
    try{if(e.data.type!=="boolean-result")throw Error("Unexpected worker response.");checkBooleanEvidence(expected,e.data);checkBooleanEvidence(expected,e.data.roundTrip);const bytes=validateStepDownload(e.data.bytes,e.data.stepBytes);stop();setRunning(false);setResult({signature,bytes,volume:e.data.volumeMm3});setMessage("Precision Boolean verified. Source bodies unchanged.");}catch(err){fail(err instanceof Error?err.message:"Boolean verification failed.");}
   };
   timer.current=setTimeout(()=>fail("Boolean exceeded 60-second limit."),60000);w.postMessage({id,type:"boolean",plan:expected});
  }catch(e){stop();setRunning(false);setMessage(e instanceof Error?e.message:"Worker unavailable.");}
 }
 return <details className="cadEvidence"><summary>Experimental precision Boolean</summary>
 <p>Two translated, unrotated rectangular bodies, positive overlap and one solid result. Sources remain unchanged. Result is a separate STEP, not an editable document feature.</p>
 {!enabled?<p>Precision Boolean runtime is disabled in this build.</p>:<>
 <div className="cadSelectionBar"><label>Boolean operation<select aria-label="Boolean operation" value={kind} onChange={e=>setKind(e.target.value as BooleanKind)}>{["union","subtract","intersect"].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Target body<select aria-label="Target body" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose target</option>{doc.bodies.map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}</select></label>
 <label>Tool body<select aria-label="Tool body" value={tool} onChange={e=>setTool(e.target.value)}><option value="">Choose tool</option>{doc.bodies.map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}</select></label></div>
 {plan?<p>Expected result volume: {plan.expectedVolumeMm3.toFixed(4)} mm³</p>:<p>{reason}</p>}
 <button type="button" disabled={!plan||running} onClick={start}>Run precision Boolean</button>
 {running&&<button type="button" onClick={()=>{stop();setRunning(false);setMessage("Cancelled.");}}>Cancel Boolean</button>}
 {message&&<p role="status" aria-label="Boolean status">{message}</p>}
 {current&&<><p>Verified result volume: {current.volume.toFixed(4)} mm³</p><button type="button" onClick={()=>{const u=URL.createObjectURL(new Blob([current.bytes],{type:"application/step"}));const a=document.createElement("a");a.href=u;a.download="orientai-"+kind+".step";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}}>Download Boolean STEP</button></>}
 </>}</details>;
}

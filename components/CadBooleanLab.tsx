"use client";
import {useEffect,useRef,useState} from "react";
import dynamic from "next/dynamic";
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import {savedBooleanSignature,type SceneBooleanResult} from "@/lib/cad-multi-scene";
import {validateBooleanPreview} from "@/lib/cad-boolean-preview";
import {saveBooleanFeature,removeBooleanFeature} from "@/lib/cad-multi-studio";
const ResultViewport=dynamic(()=>import("./AssemblyViewport"),{ssr:false});
import {planStudioChain} from "@/lib/cad-boolean-chain";
import {checkBooleanEvidence,type BooleanKind} from "@/lib/cad-precision-boolean";
import type {MultiStudio} from "@/lib/cad-multi-studio";
import {validateStepDownload} from "@/lib/cad-step-download";
const enabled=process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION==="1"&&process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT==="1";
export default function CadBooleanLab({doc,onChange,requestedFeature,requestRevision=0,onVerified}:{doc:MultiStudio;onChange:(doc:MultiStudio)=>void;requestedFeature?:string|null;requestRevision?:number;onVerified?:(result:SceneBooleanResult)=>void}){
 const [featureId,setFeatureId]=useState(""),[featureName,setFeatureName]=useState("Boolean 1"),[definitionStatus,setDefinitionStatus]=useState("");
 const [target,setTarget]=useState(""),[tool,setTool]=useState(""),[kind,setKind]=useState<BooleanKind>("union"),[message,setMessage]=useState(""),[running,setRunning]=useState(false),[result,setResult]=useState<{signature:string;bytes:ArrayBuffer;volume:number;preview:ReturnType<typeof validateBooleanPreview>}|null>(null);
 const details=useRef<HTMLDetailsElement|null>(null),autoRun=useRef<string|null>(null),handled=useRef<string|null>(null);
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 let plan:ReturnType<typeof planStudioChain>|null=null,reason="";
 try{plan=planStudioChain(doc,kind,target,tool,featureId);}catch(e){reason=e instanceof Error?e.message:"Invalid operands.";}
 const signature=JSON.stringify([target,tool,kind,plan?.nodes??null]),current=plan&&result?.signature===signature?result:null;
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>()=>stop(),[]);
 useEffect(()=>{stop();setRunning(false);setResult(null);setMessage("");},[signature]);
 useEffect(()=>{if(!requestedFeature){handled.current=null;autoRun.current=null;return;}const key=requestedFeature+":"+requestRevision;if(handled.current===key)return;const f=doc.booleans?.find(f=>f.id===requestedFeature);if(!f)return;handled.current=key;autoRun.current=f.id;setFeatureId(f.id);setFeatureName(f.name);setKind(f.kind);setTarget(f.target);setTool(f.tool);setDefinitionStatus("Extrusion operation definition saved. Save document to retain it.");if(details.current)details.current.open=true;},[requestedFeature,requestRevision,doc]);
 useEffect(()=>{if(featureId&&!doc.booleans?.some(f=>f.id===featureId)){setFeatureId("");setTarget("");setTool("");setDefinitionStatus("");autoRun.current=null;}},[doc,featureId]);

 function start(){
  if(!enabled||!plan||running)return;
  const expected=plan,id=crypto.randomUUID(),savedId=featureId&&savedBooleanSignature(doc,featureId)===signature?featureId:null;stop();setRunning(true);setResult(null);setMessage("Running local precision Boolean…");
  try{
   const w=new Worker("/precision-experimental/worker.mjs",{type:"module"});worker.current=w;
   const fail=(s:string)=>{if(worker.current!==w)return;stop();setRunning(false);setMessage(s);};
   w.onerror=()=>fail("Precision worker failed.");w.onmessageerror=()=>fail("Invalid worker response.");
   w.onmessage=e=>{if(worker.current!==w||e.data?.id!==id)return;if(e.data.type==="error"){fail(String(e.data.message));return;}
    try{if(e.data.type!=="boolean-result")throw Error("Unexpected worker response.");checkBooleanEvidence(expected,e.data);checkBooleanEvidence(expected,e.data.roundTrip);const bytes=validateStepDownload(e.data.bytes,e.data.stepBytes),preview=validateBooleanPreview(expected,e.data.vertices,e.data.triangles);stop();setRunning(false);setResult({signature,bytes,volume:e.data.volumeMm3,preview});if(savedId)onVerified?.({featureId:savedId,signature,preview});setMessage("Precision Boolean verified. Source bodies unchanged.");}catch(err){fail(err instanceof Error?err.message:"Boolean verification failed.");}
   };
   timer.current=setTimeout(()=>fail("Boolean exceeded 60-second limit."),60000);w.postMessage({id,type:"boolean-chain",plan:expected});
  }catch(e){stop();setRunning(false);setMessage(e instanceof Error?e.message:"Worker unavailable.");}
 }
 // The explicit Apply extrusion operation click queues one run once its saved
 // definition has been selected. Subsequent document edits never auto-run.
 useEffect(()=>{if(autoRun.current!==featureId||!plan||!enabled||running||savedBooleanSignature(doc,featureId)!==signature)return;autoRun.current=null;start();},[featureId,signature,running,requestRevision]);
 return <details ref={details} className="cadEvidence"><summary>Experimental precision Boolean</summary>
 <p>Chain earlier Boolean results from translated and fully XYZ-rotated rectangular bodies, or coaxial or offset parallel cylinders along arbitrary axes. Mixed rectangular/cylindrical chains support parallel principal-axis cylinders with strictly internal disjoint or concentric circular footprints. Boundary-crossing circular footprints and oblique rectangular/cylindrical mixtures are not supported. Full 3D box rotations support up to four source bodies. Offset cylindrical chains support up to eight sources; tangent footprints are not supported. Nonparallel union/intersection supports two cylinders with crossing centerlines and unclipped overlap; subtraction requires a strictly smaller tool radius. Perpendicular principal-axis union/intersection also supports clipped end caps. Skew axes, oblique cap clipping, clipped subtraction and nonparallel chains remain unsupported. Every operation requires positive overlap and one solid result. Sources remain unchanged. Operation definitions can be saved and edited. Saved verified results also appear in the main viewport; source bodies remain available for editing.</p>
 {!enabled?<p>Precision Boolean runtime is disabled in this build.</p>:<>
 <div className="cadSelectionBar"><label>Saved Boolean feature<select aria-label="Saved Boolean feature" value={featureId} onChange={e=>{autoRun.current=null;const f=doc.booleans?.find(f=>f.id===e.target.value);setFeatureId(f?.id??"");if(f){setFeatureName(f.name);setKind(f.kind);setTarget(f.target);setTool(f.tool);}else{setFeatureName("Boolean "+((doc.booleans?.length??0)+1));setTarget("");setTool("");}setDefinitionStatus("");}}><option value="">New feature</option>{doc.booleans?.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
 <label>Boolean feature name<input aria-label="Boolean feature name" maxLength={80} value={featureName} onChange={e=>setFeatureName(e.target.value)}/></label>
 <button type="button" disabled={!plan||!featureName.trim()} onClick={()=>{try{const id=featureId||crypto.randomUUID();onChange(saveBooleanFeature(doc,{id,name:featureName.trim(),kind,target,tool}));setFeatureId(id);setDefinitionStatus("Boolean definition saved. Save document to retain it.");}catch(e){setDefinitionStatus(e instanceof Error?e.message:"Save failed.");}}}>Save Boolean feature</button>
 <button type="button" disabled={!featureId} onClick={()=>{if(!window.confirm("Delete this Boolean definition? Source bodies remain."))return;try{onChange(removeBooleanFeature(doc,featureId));setFeatureId("");setDefinitionStatus("Boolean definition removed.");}catch(e){setDefinitionStatus(e instanceof Error?e.message:"Delete failed.");}}}>Delete Boolean feature</button></div>
 {definitionStatus&&<p role="status" aria-label="Boolean definition status">{definitionStatus}</p>}
 <div className="cadSelectionBar"><label>Boolean operation<select aria-label="Boolean operation" value={kind} onChange={e=>setKind(e.target.value as BooleanKind)}>{["union","subtract","intersect"].map(k=><option key={k}>{k}</option>)}</select></label>
 <label>Target body<select aria-label="Target body" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose target</option>{doc.bodies.map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}{doc.booleans?.filter(f=>f.id!==featureId).map(f=><option key={f.id} value={f.id}>{f.name} (Boolean result)</option>)}</select></label>
 <label>Tool body<select aria-label="Tool body" value={tool} onChange={e=>setTool(e.target.value)}><option value="">Choose tool</option>{doc.bodies.map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}{doc.booleans?.filter(f=>f.id!==featureId).map(f=><option key={f.id} value={f.id}>{f.name} (Boolean result)</option>)}</select></label></div>
 {plan?<p>Expected result volume: {plan.expectedVolumeMm3.toFixed(4)} mm³ · {plan.operationCount} operation(s)</p>:<p>{reason}</p>}
 <button type="button" disabled={!plan||running} onClick={start}>Run precision Boolean</button>
 {running&&<button type="button" onClick={()=>{stop();setRunning(false);setMessage("Cancelled.");}}>Cancel Boolean</button>}
 {message&&<p role="status" aria-label="Boolean status">{message}</p>}
 {current&&<><section aria-label="Verified Boolean result preview"><div style={{height:320,border:"1px solid #c5d4df"}}><ViewerErrorBoundary fallback={<p>3D preview unavailable.</p>}><ResultViewport prepared={{bounds:current.preview.bounds,components:[{id:"boolean-result",positions:current.preview.positions}]}} selected={null} onSelect={()=>{}}/></ViewerErrorBoundary></div><p>{current.preview.triangles} verified preview triangles. Verified result. Original source definitions are retained.</p></section><p>Verified result volume: {current.volume.toFixed(4)} mm³</p><button type="button" onClick={()=>{const u=URL.createObjectURL(new Blob([current.bytes],{type:"application/step"}));const a=document.createElement("a");a.href=u;a.download="orientai-"+kind+".step";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}}>Download Boolean STEP</button></>}
 </>}</details>;
}

"use client";
import {useEffect,useRef,useState} from "react";
import {AlertTriangle,CheckCircle2,ShieldAlert,Eye,Download} from "lucide-react";
import type {Axis3,LpbfPreflight} from "@/lib/lpbf-risk-preflight";

type WorkerReply={type:"result";result:LpbfPreflight}|{type:"error";error:string};
export default function RiskPreflight({file,partHash,unitScale,confirmed,rotationDeg,
 envelopeMm,overhangThresholdDeg,onFocus,onSummary,onEnvelopeChange,onAngleChange}:{
 file:File|null;partHash:string|null;unitScale:number;confirmed:boolean;
 rotationDeg:Axis3;envelopeMm:Axis3;overhangThresholdDeg:number;
 onFocus:(triangles:number[])=>void;onSummary?:(result:LpbfPreflight|null)=>void;
 onEnvelopeChange?:(axis:"x"|"y"|"z",value:number)=>void;onAngleChange?:(degrees:number)=>void;
}){
 const [state,setState]=useState<{result:LpbfPreflight|null;error:string;status:"idle"|"running"|"done"|"failed"}>({
  result:null,error:"",status:"idle"});
 const [useConfiguredLayer,setUseConfiguredLayer]=useState(false);
 const [layerHeightMm,setLayerHeightMm]=useState(.04);
 const [sectionPage,setSectionPage]=useState(0);
 const job=useRef(0),worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const summary=useRef(onSummary);summary.current=onSummary;
 useEffect(()=>{
  const id=++job.current;
  worker.current?.terminate();worker.current=null;
  if(timer.current)clearTimeout(timer.current);
  onFocus([]);
  setSectionPage(0);
  summary.current?.(null);
  setState({result:null,error:"",status:file&&confirmed&&partHash?"running":"idle"});
  if(!file||!partHash||!confirmed)return;
  let active=true;
  (async()=>{
   try{
    const bytes=await file.arrayBuffer();
    if(!active||id!==job.current)return;
    const w=new Worker(new URL("../../workers/lpbf-risk-preflight.worker.ts",import.meta.url));
    worker.current=w;
    timer.current=setTimeout(()=>{
     if(!active||id!==job.current)return;
     w.terminate();worker.current=null;
     setState({result:null,status:"failed",error:"Preflight timed out; simplify STL or reduce mesh size."});
     summary.current?.(null);
    },60000);
    w.onmessage=(e:MessageEvent<WorkerReply>)=>{
     if(!active||id!==job.current)return;
     if(timer.current)clearTimeout(timer.current);
     w.terminate();worker.current=null;
     const response=e.data;
     if(response.type==="error"){
      setState({result:null,status:"failed",error:response.error});
      summary.current?.(null);return;
     }
     if(response.result.sourceSha256!==partHash)return;
     setState({result:response.result,status:"done",error:""});
     summary.current?.(response.result);
    };
    w.onerror=()=>{
     if(!active||id!==job.current)return;
     if(timer.current)clearTimeout(timer.current);w.terminate();worker.current=null;
     setState({result:null,status:"failed",error:"Local STL preflight worker failed."});
     summary.current?.(null);
    };
    w.postMessage({source:bytes,sourceSha256:partHash,unitScaleToMm:unitScale,
     rotationDeg,envelopeMm,overhangThresholdDeg,layerHeightMm:useConfiguredLayer?layerHeightMm:undefined},[bytes]);
   }catch{
    if(active&&id===job.current)setState({result:null,status:"failed",error:"Unable to read STL for risk screening."});
   }
  })();
  return()=>{active=false;job.current++;worker.current?.terminate();worker.current=null;
   if(timer.current)clearTimeout(timer.current);};
 },[file,partHash,unitScale,confirmed,rotationDeg.x,rotationDeg.y,rotationDeg.z,
   envelopeMm.x,envelopeMm.y,envelopeMm.z,overhangThresholdDeg,useConfiguredLayer,layerHeightMm]);
 const result=state.result;
 const samples=result?.sections?.samples??[];
 const peak=Math.max(1e-12,...samples.map(s=>s.areaMm2));
 const stride=Math.max(1,Math.ceil(samples.length/128));
 const chartSamples=Array.from({length:Math.ceil(samples.length/stride)},(_,i)=>Math.max(...samples.slice(i*stride,(i+1)*stride).map(s=>s.areaMm2)));
 const pageCount=Math.max(1,Math.ceil(samples.length/100));
 const blockers=result?.findings.filter(f=>f.severity==="blocker")??[];
 const alerts=result?.findings.filter(f=>f.severity==="attention")??[];
 const unknowns=result?.findings.filter(f=>f.severity==="unassessed")??[];
 const exportReport=()=>{
  if(!result)return;
  const data={...result,exportedAt:new Date().toISOString(),
   caution:"STL-based geometric screening only. This is not a validated LPBF defect forecast, machine job or part qualification."};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="orientai-geometric-risk-"+result.sourceSha256.slice(0,12)+".json";
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 return <section aria-label="Automatic LPBF failure-risk preflight" className="oaAutoPreflight">
  <header><span><ShieldAlert size={18}/> Automatic part risk preflight</span>
   <small>{!confirmed?"Awaiting confirmed STL units":state.status==="running"?"Inspecting triangles…":state.status==="done"?
    blockers.length+" blockers · "+alerts.length+" review items":"Research geometry screen"}</small></header>
  <details className="oaPreflightAssumptions"><summary>Review configured machine envelope and geometric screening angle</summary>
   <p className="oaSubtle">These are study inputs, not qualified machine capabilities. Confirm against the actual machine build dimensions and material/process limits.</p>
   <div className="oaPreflightAssumptionsGrid">
    {(["x","y","z"] as const).map(axis=><label key={axis}>Envelope {axis.toUpperCase()} (mm)
     <input type="number" aria-label={"Risk preflight envelope "+axis.toUpperCase()} min="1" max="20000" step="1" value={envelopeMm[axis]}
      onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=1&&n<=20000)onEnvelopeChange?.(axis,n);}}/></label>)}
    <label>Down-facing screening angle (°)
     <input type="number" aria-label="Risk preflight overhang angle" min="0" max="89" step="1" value={overhangThresholdDeg}
      onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=0&&n<=89)onAngleChange?.(n);}}/></label>
   </div>
   <label><input type="checkbox" checked={useConfiguredLayer} onChange={e=>setUseConfiguredLayer(e.target.checked)}/> Use configured machine layer height for section sampling</label>
   {useConfiguredLayer&&<label>Layer height (mm, assumed)<input type="number" aria-label="Risk preflight layer height" min=".001" max="1" step=".001" value={layerHeightMm} onChange={e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=.001&&n<=1)setLayerHeightMm(n);}}/></label>}
   <p className="oaSubtle">Changing a value invalidates the prior geometry screen and runs a fresh source-hashed preflight. The angle is a review threshold, not a universal support rule.</p>
  </details>
  {!confirmed&&<p className="oaSubtle">Mesh topology is inspected automatically. Confirm the STL units and dimensions above to calculate location-specific down-facing regions and build-frame constraints. No external AI call is made.</p>}
  {state.status==="running"&&<p role="status" className="oaSubtle">Analyzing real STL triangle normals, topology, build envelope and potential support regions locally…</p>}
  {state.error&&<p role="alert" className="oaStudyError">{state.error}</p>}
  {result&&<>
   <div className="oaPreflightSummary" role="status">
    <div><strong>{blockers.length}</strong><small>Geometric blockers</small></div>
    <div><strong>{alerts.length}</strong><small>Needs engineering review</small></div>
    <div><strong>{unknowns.length}</strong><small>Still unassessed</small></div>
   </div>
   {(blockers.length>0||alerts.length>0)&&<div className={"ocRiskOutcome "+(blockers.length?"blocked":"review")}><ShieldAlert size={23}/><div><strong>{blockers.length?"Blocked by geometric screening":"Engineering review required"}</strong><p>{blockers.length} geometric blockers · {alerts.length} review items. Examine each finding and its supporting evidence before making manufacturing decisions.</p></div></div>}
   {blockers.length===0&&alerts.length===0&&<p className="oaSubtle"><CheckCircle2 size={14} style={{verticalAlign:"middle"}}/> No issues triggered these limited geometric screening rules. Printability and part quality remain unverified.</p>}
   {[...blockers,...alerts].map(f=><article className="oaPreflightIssue" key={f.code}>
    <div className="oaPreflightIssueHead"><AlertTriangle size={16} className={f.severity==="blocker"?"oaStepWarn":undefined}/>
     <strong>{f.title}</strong><span>{f.severity==="blocker"?"Geometry blocker":"Needs review"}</span></div>
    <p>{f.observation}</p>
    <small><b>Evidence:</b> {f.evidence}</small>
    <small><b>Next action:</b> {f.nextAction}</small>
    {!!f.triangleIds.length&&<button type="button" className="oaSecondaryRun" onClick={()=>onFocus(f.triangleIds)}>
      <Eye size={14}/> Highlight {f.triangleIds.length.toLocaleString()} relevant STL triangles in 3D</button>}
   </article>)}
   {result.sections?<details className="oaPreflightAssumptions">
    <summary>Physical build cross-sections ({result.sections.samples.length} sample planes)</summary>
    <p className="oaSubtle">Measured STL plane intersections at {result.sections.spacingMm.toPrecision(4)} mm spacing. {result.sections.mode==="configured-layer"?"Configured layer midpoint geometry; final layer may be partial.":"Coarse sampled geometry; not machine-layer resolution."} Not a toolpath or thermal prediction.</p>
    {result.sections.fallbackReason&&<p role="status" className="oaSubtle">{result.sections.fallbackReason} Showing a coarse profile instead.</p>}
    <p className="oaSubtle">Chart groups use maximum section area when more than 128 planes are present.</p>
    <div style={{display:"flex",alignItems:"flex-end",gap:1,height:100,borderBottom:"1px solid currentColor"}} role="img" aria-label="Cross-sectional area profile from bottom to top of build">
     {chartSamples.map((area,i)=><div key={i} title={area.toFixed(3)+" mm²"} style={{flex:1,minWidth:0,height:(100*area/peak)+"%",background:"#4784a8"}}/>)}
    </div>
    <p className="oaSubtle">Bottom → top of build · area range {Math.min(...result.sections.samples.map(s=>s.areaMm2)).toPrecision(4)}–{Math.max(...result.sections.samples.map(s=>s.areaMm2)).toPrecision(4)} mm².</p>
    <div style={{maxHeight:200,overflow:"auto"}}><table style={{width:"100%",fontSize:12,textAlign:"right"}}>
     <thead><tr><th>Height (mm)</th><th>Area (mm²)</th><th>Contour (mm)</th></tr></thead>
     <tbody>{samples.slice(sectionPage*100,(sectionPage+1)*100).map((s,i)=><tr key={i}><td>{s.heightMm.toFixed(3)}</td><td>{s.areaMm2.toFixed(3)}</td><td>{s.contourLengthMm.toFixed(3)}</td></tr>)}</tbody>
    </table></div>
    {pageCount>1&&<div><button type="button" disabled={sectionPage===0} onClick={()=>setSectionPage(p=>p-1)}>Previous</button> Page {sectionPage+1} of {pageCount} <button type="button" disabled={sectionPage>=pageCount-1} onClick={()=>setSectionPage(p=>p+1)}>Next</button></div>}
    <p className="oaSubtle">The source-hashed JSON includes all sample values. Small features between sample planes may be missed; no unsupported-island, recoater or distortion prediction is implied.</p>
   </details>:<p className="oaSubtle">Physical section profile unavailable: a single closed, consistently oriented solid STL is required.</p>}
   <details className="oaPreflightUnassessed">
    <summary>Not predicted — show missing manufacturing and model evidence ({unknowns.length})</summary>
    {unknowns.map(f=><p key={f.code}><b>{f.title}:</b> {f.observation} {f.nextAction}</p>)}
   </details>
   <div className="oaRunActions">
    <button className="oaSecondaryRun" type="button" onClick={()=>onFocus([])}>Clear 3D highlight</button>
    <button className="oaSecondaryRun" type="button" onClick={exportReport}><Download size={14}/> Export source-hashed evidence JSON</button>
   </div>
   <p className="oaSubtle">Current orientation: X {result.rotationDeg.x.toFixed(1)}°, Y {result.rotationDeg.y.toFixed(1)}°, Z {result.rotationDeg.z.toFixed(1)}°. Triangle-level geometric measurements only; no proof that surfaces require supports or that any physical defect will occur.</p>
  </>}
 </section>;
}

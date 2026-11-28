"use client";
import {useEffect,useState} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useAnalysis} from "@/components/AnalysisProvider";
import {DEFAULT_CAD_PART,validateCadPart,cadPartStl,cadPartFileName,type CadPart} from "@/lib/native-cad-part";
import CadAssistant from "./CadAssistant";
import ViewerErrorBoundary from "@/components/ViewerErrorBoundary";
const ModelViewer=dynamic(()=>import("@/components/ModelViewer"),{ssr:false});
const KEY="orientai-native-part-v1";
export default function NativePartStudio(){
 const a=useAnalysis(),router=useRouter();
 const [history,setHistory]=useState<CadPart[]>([DEFAULT_CAD_PART]),[index,setIndex]=useState(0);
 const [draft,setDraft]=useState<CadPart>(DEFAULT_CAD_PART),[url,setUrl]=useState<string>();
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const current=history[index];
 const dirty=JSON.stringify(current)!==JSON.stringify(draft);
 useEffect(()=>{
  try{const raw=localStorage.getItem(KEY);if(raw){const p=validateCadPart(JSON.parse(raw));setHistory([p]);setDraft(p);}}
  catch{setError("Saved part could not be restored.");}
 },[]);
 useEffect(()=>{
  try{const next=URL.createObjectURL(new Blob([cadPartStl(current)],{type:"model/stl"}));setUrl(next);return()=>URL.revokeObjectURL(next);}
  catch(e){setUrl(undefined);setError(e instanceof Error?e.message:"Cannot render part.");}
 },[current]);
 function apply(){
  try{const p=validateCadPart(draft);setHistory(items=>[...items.slice(0,index+1),p]);setIndex(index+1);setError("");setNotice("Feature regenerated.");}
  catch(e){setError(e instanceof Error?e.message:"Invalid feature.");}
 }
 function move(i:number){setIndex(i);setDraft(history[i]);setError("");setNotice("");}
 function download(name:string,data:string,type:string){
  const u=URL.createObjectURL(new Blob([data],{type})),el=document.createElement("a");
  el.href=u;el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 function analyze(){
  if(!a.ready||dirty)return;
  if(a.file&&!window.confirm("Replace the current analysis part with this CAD revision? Export any existing engineering results first."))return;
  try{
   const file=new File([cadPartStl(current)],cadPartFileName(current),{type:"model/stl"});
   a.upload(file);a.update("unitScale",1);a.setProjectName(current.name);router.push("/copilot/workbench");
  }catch(e){setError(e instanceof Error?e.message:"Could not send part to analysis.");}
 }
 const buttonStyle={padding:"7px 12px",border:"1px solid #aebdca",borderRadius:4,background:"#f4f7fa",color:"#29475d"};
 return <main style={{minHeight:"100dvh",background:"#e6edf3",color:"#29475d",display:"flex",flexDirection:"column"}}>
  <header style={{background:"#233b50",color:"white",padding:"12px 18px",display:"flex",gap:16,alignItems:"center",flexWrap:"wrap"}}>
   <strong>ORIENTAI · Part Studio</strong><Link href="/copilot/workbench" style={{color:"#e1ecf6"}}>Engineering workspace</Link><span>{current.name}</span>
  </header>
  <nav aria-label="Part Studio commands" style={{display:"flex",flexWrap:"wrap",gap:6,padding:8,borderBottom:"1px solid #aebdca"}}>
   <button style={buttonStyle} disabled={dirty||index===0} onClick={()=>move(index-1)}>Undo</button>
   <button style={buttonStyle} disabled={dirty||index===history.length-1} onClick={()=>move(index+1)}>Redo</button>
   <button style={buttonStyle} disabled={dirty} onClick={()=>{try{localStorage.setItem(KEY,JSON.stringify(current));setNotice("Part saved in this browser.");}catch{setError("Browser save failed.");}}}>Save part</button>
   <button style={buttonStyle} disabled={dirty} onClick={()=>download(cadPartFileName(current),cadPartStl(current),"model/stl")}>Export STL</button>
   <button style={buttonStyle} disabled={dirty} onClick={()=>download(cadPartFileName(current).replace(/\.stl$/,".orientai-cad.json"),JSON.stringify(current,null,2),"application/json")}>Export editable part</button>
   <button style={buttonStyle} disabled={dirty||!a.ready} onClick={analyze}>Analyze current revision</button>
  </nav>
  <div style={{display:"flex",flexWrap:"wrap",flex:1,gap:1}}>
   <aside aria-label="Feature tree" style={{background:"#f6f8fb",padding:14,flex:"0 1 180px",minWidth:160}}>
    <strong>Feature tree</strong><p>Origin · XY plane</p><p>Sketch 1 · {current.profile}</p><p>Extrude 1 · {current.depthMm} mm</p>{current.holeDiameterMm>0&&<p>Hole 1 · Ø {current.holeDiameterMm} mm</p>}
    <small>Revision {index+1} of {history.length}</small>
   </aside>
   <section aria-label="CAD graphics viewport" style={{flex:"1 1 420px",minWidth:0,height:"max(420px,70vh)"}}>
    {url&&<ViewerErrorBoundary fallback={<p>3D preview unavailable. The editable part and STL export remain available.</p>}><ModelViewer url={url} unitScale={1} cadStyle/></ViewerErrorBoundary>}
   </section>
   <section aria-label="Feature properties" style={{background:"#f6f8fb",padding:16,flex:"0 1 280px",minWidth:220}}>
    <h2 style={{fontSize:17}}>Sketch & extrusion</h2>
    <form onSubmit={e=>{e.preventDefault();apply();}} style={{display:"grid",gap:12}}>
     <label>Part name<input style={{width:"100%"}} value={draft.name} maxLength={80} onChange={e=>setDraft(p=>({...p,name:e.target.value}))}/></label>
     <label>Sketch profile<select style={{width:"100%"}} value={draft.profile} onChange={e=>setDraft(p=>({...p,profile:e.target.value as CadPart["profile"]}))}><option value="rectangle">Rectangle</option><option value="circle">Circle</option></select></label>
     {([...(draft.profile==="rectangle"?[["widthMm","Width (mm)"],["lengthMm","Length (mm)"]]:[["diameterMm","Diameter (mm)"]]),["depthMm","Extrusion depth (mm)"],["holeDiameterMm","Centered hole diameter (mm)"]] as const).map(([key,label])=><label key={key}>{label}<input style={{width:"100%"}} type="number" step="any" min={key==="holeDiameterMm"?0:.1} max={2000} value={draft[key as "widthMm"|"lengthMm"|"diameterMm"|"depthMm"|"holeDiameterMm"]} onChange={e=>setDraft(p=>({...p,[key]:Number(e.target.value)}))}/></label>)}
     <button style={buttonStyle} disabled={!dirty} type="submit">Regenerate part</button>
     {dirty&&<button type="button" style={buttonStyle} onClick={()=>setDraft(current)}>Discard edits</button>}
    </form>
    <p style={{fontSize:12}}>Zero hole diameter disables the hole. All dimensions are millimeters. This first CAD implementation generates tessellated solid geometry, not a precise B-rep or STEP model.</p>
    {dirty&&<p role="status">Unapplied changes. Regenerate before export or analysis.</p>}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    <CadAssistant current={draft} onDraft={part=>{setDraft(part);setNotice("Proposal loaded. Review and regenerate to apply.");setError("");}}/>
   </section>
  </div>
 </main>;
}

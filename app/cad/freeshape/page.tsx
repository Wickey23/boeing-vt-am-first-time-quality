"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useState} from "react";
import {useAnalysis} from "@/components/AnalysisProvider";
export default function FreeShapeWorkspace(){
 const a=useAnalysis(),router=useRouter();
 const [file,setFile]=useState<File|null>(null),[error,setError]=useState(""),[confirmed,setConfirmed]=useState(false);
 const [local,setLocal]=useState(false),[embedded,setEmbedded]=useState(false);
 const hostedSession=process.env.NEXT_PUBLIC_FREESHAPE_ORIGIN;
 let hostedUrl:string|null=null;
 try{if(hostedSession){const u=new URL(hostedSession);if(u.protocol==="https:"&&!u.username&&!u.password&&u.pathname==="/"&&!u.search&&!u.hash)hostedUrl=new URL("/vnc.html?autoconnect=1&resize=scale",u).href;}}catch{}
 const localSession="http://127.0.0.1:6080/vnc.html?autoconnect=1&resize=scale";
 useEffect(()=>{setLocal(window.location.protocol==="http:"&&["localhost","127.0.0.1"].includes(window.location.hostname));},[]);
 function transfer(){
  if(!a.ready||!file||!confirmed)return;
  if(!file.name.toLowerCase().endsWith(".stl")||!file.size||file.size>20*1024*1024){setError("Select a nonempty STL up to 20 MB.");return;}
  if(a.file&&!window.confirm("Replace the current analysis part? Export any existing engineering results first."))return;
  a.upload(file);a.update("unitScale",1);a.setProjectName(file.name.replace(/\.stl$/i,""));router.push("/copilot/workbench");
 }
 return <main className="cadFreeShapeLaunch">
  <header><Link href="/">ORIENTAI</Link><span> / CAD workspace</span><Link href="/cad">Classic editor</Link><Link href="/cad/multi">Experimental browser editor</Link></header>
  <section><h1>FreeShape CAD</h1><p>Use the complete FreeShape desktop application for parametric modeling, then bring the exported manufacturing part into ORIENTAI.</p><p>FreeShape 2.7.0 · OpenCascade · independent GPL-3.0-or-later application</p><a href="https://github.com/richiewillmott/FreeShape/releases/latest" target="_blank" rel="noreferrer">Get FreeShape for your computer</a> · <a href="https://github.com/richiewillmott/FreeShape/tree/dfa6ff88e3ff24eb82bc81364c92de28992dbc27" target="_blank" rel="noreferrer">Pinned source code</a><h2>Browser CAD runtime</h2>{hostedUrl?<p><a href={hostedUrl} target="_blank" rel="noreferrer">Open private FreeShape CAD session</a> · Authentication required.</p>:<p role="status">Hosted CAD session is not configured. Use a local runtime or the desktop release.</p>}<p>The full FreeShape desktop can run in a dedicated local container and stream its actual GUI through noVNC. Start the runtime using the setup instructions first. It is not hosted on Vercel.</p><a href={localSession} target="_blank" rel="noreferrer">Open local FreeShape browser session</a>{local&&<button type="button" onClick={()=>setEmbedded(v=>!v)}>{embedded?"Close embedded CAD":"Embed local CAD session"}</button>}{embedded&&local&&<iframe title="Local FreeShape desktop" src={localSession} style={{width:"100%",height:"72vh",border:"1px solid #bfcbd7"}} allow="clipboard-read; clipboard-write"/>}<h2>Design and analyze</h2><ol><li>Create and edit the model in FreeShape. Save the editable .fshape project locally.</li><li>Export the intended solid as an STL in millimetres. Keep STEP separately for exact CAD exchange.</li><li>Select the STL below. ORIENTAI will open its existing part verification workflow.</li></ol></section>
  <section><h2>Send FreeShape part to analysis</h2><label>FreeShape STL<input type="file" accept=".stl,model/stl" onChange={e=>{const f=e.target.files?.[0]??null;setConfirmed(false);setError("");if(f&&(!f.name.toLowerCase().endsWith(".stl")||!f.size||f.size>20*1024*1024)){setFile(null);setError("Select a nonempty STL up to 20 MB.");return;}setFile(f);}}/></label>{file&&<p role="status">{file.name} · {file.size.toLocaleString()} bytes</p>}<label><input type="checkbox" checked={confirmed} disabled={!file} onChange={e=>setConfirmed(e.target.checked)}/>I exported the intended part in millimetres.</label><button type="button" disabled={!a.ready||!file||!confirmed} onClick={transfer}>Open in ORIENTAI analysis</button>{error&&<p role="alert">{error}</p>}<small>STL transfers tessellated geometry only. The native FreeShape document, feature history, assemblies, and exact STEP geometry stay in FreeShape. Mesh validity and manufacturing suitability must be checked in the engineering workflow.</small></section>
 </main>;
}

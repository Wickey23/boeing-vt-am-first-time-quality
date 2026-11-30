"use client";
import WorkspaceTour from "./WorkspaceTour";
import {useEffect,useState} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import CadEntitySketchEditor from "./CadEntitySketchEditor";
import CadReferencePlane from "./CadReferencePlane";
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import {EMPTY_MULTI,readMultiStudio,addNamedSketch,updateNamedSketch,setNamedSketchReference,renameNamedSketch,addStudioBody,regenerateStudioBody,removeStudioItem,linkedBodyStatus,verifyStudioBody,type MultiStudio} from "@/lib/cad-multi-studio";
import {cadPartFileName,cadPartMetrics} from "@/lib/native-cad-part";
const Viewer=dynamic(()=>import("./ModelViewer"),{ssr:false});
const KEY="orientai-multi-studio-v1";
export default function CadMultiStudio(){
 const [doc,setDoc]=useState<MultiStudio>(EMPTY_MULTI),[selected,setSelected]=useState(""),[saved,setSaved]=useState(JSON.stringify(EMPTY_MULTI)),[error,setError]=useState(""),[notice,setNotice]=useState(""),[url,setUrl]=useState("");
 const [name,setName]=useState(""),[depth,setDepth]=useState("8");
 const dirty=JSON.stringify(doc)!==saved;
 const sketch=doc.sketches.find(s=>s.id===selected),body=doc.bodies.find(b=>b.id===selected);
 const stale=!!body&&linkedBodyStatus(doc,body)==="stale";
 function transact(fn:()=>MultiStudio){try{setDoc(fn());setError("");return true;}catch(e){setError(e instanceof Error?e.message:"Document operation failed.");return false;}}
 function select(id:string,d=doc){setSelected(id);const b=d.bodies.find(x=>x.id===id);setName(b?.part.name??"");setDepth(String(b?.part.depthMm??8));setError("");}
 useEffect(()=>{try{const raw=localStorage.getItem(KEY);if(raw){const d=readMultiStudio(JSON.parse(raw));setDoc(d);setSaved(JSON.stringify(d));}}catch(e){setError("Saved multi-body document could not be opened.");}},[]);
 useEffect(()=>{if(!dirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty]);
 useEffect(()=>{setUrl("");if(!body||stale)return;try{const u=URL.createObjectURL(new Blob([verifyStudioBody(doc,body.id).stl],{type:"model/stl"}));setUrl(u);return()=>URL.revokeObjectURL(u);}catch(e){setError(e instanceof Error?e.message:"Body verification failed.");}},[body,stale,doc]);
 function addSketch(){const id=crypto.randomUUID();if(transact(()=>addNamedSketch(doc,id,"Sketch "+(doc.sketches.length+1))))select(id);}
 function addBody(sketchId?:string){const id=crypto.randomUUID();try{const next=addStudioBody(doc,id,"Body "+(doc.bodies.length+1),8,sketchId);setDoc(next);select(id,next);}catch(e){setError(e instanceof Error?e.message:"Body creation failed.");}}
 function download(name:string,text:string,mime:string){const u=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 return <main className="cadMultiStudio">
  <header className="cadMultiHeader"><div><Link href="/cad" onClick={e=>{if(dirty&&!window.confirm("Leave without saving the multi-body document?"))e.preventDefault();}}>← Part Studio</Link><h1>Multi-body workspace</h1><WorkspaceTour workspace="multi"/><p>Independent bodies and persistent reference-plane sketches · experimental</p></div>
   <div><button type="button" onClick={()=>{try{const snapshot=JSON.stringify(readMultiStudio(doc));if(snapshot.length>900000)throw Error("Document exceeds local save size limit.");localStorage.setItem(KEY,snapshot);setSaved(snapshot);setNotice("Multi-body document saved locally.");setError("");}catch(e){setError(e instanceof Error?e.message:"Save failed.");}}}>Save document</button> <button type="button" onClick={()=>download("orientai-multi-studio.json",JSON.stringify(doc,null,2),"application/json")}>Export document JSON</button>
   <label>Open multi-body JSON <input type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f||!window.confirm("Replace this multi-body document?"))return;try{if(f.size>1024*1024)throw Error("Document exceeds 1 MB.");const next=readMultiStudio(JSON.parse(await f.text()));setDoc(next);select("",next);setNotice("Multi-body document opened. Save locally to retain it.");}catch(e){setError(e instanceof Error?e.message:"Open failed.");}}}/></label></div>
  </header>
  <div className="cadMultiBody">
   <aside aria-label="Multi-body document tree"><h2>Sketches ({doc.sketches.length})</h2><button type="button" disabled={doc.sketches.length>=16} onClick={addSketch}>New sketch</button>
   {doc.sketches.map(s=><button className="cadFeatureRow" key={s.id} aria-pressed={selected===s.id} onClick={()=>select(s.id)}>{s.name} · rev {s.revision} · {s.reference?.kind??"XY"}</button>)}
   <h2>Bodies ({doc.bodies.length})</h2><button type="button" disabled={doc.bodies.length>=12} onClick={()=>addBody()}>New block body</button>
   {doc.bodies.map(b=><button className="cadFeatureRow" key={b.id} aria-pressed={selected===b.id} onClick={()=>select(b.id)}>{b.part.name} · {linkedBodyStatus(doc,b)}</button>)}
   {selected&&<button type="button" onClick={()=>{if(window.confirm("Delete selected document item?")&&transact(()=>removeStudioItem(doc,selected)))select("");}}>Delete selected item</button>}
   <p>{dirty?"Unsaved document changes":"Document unchanged"}</p></aside>
   <section aria-label="Multi-body editor">
    {sketch?<><h2>{sketch.name}</h2><button type="button" onClick={()=>{const next=window.prompt("Sketch name",sketch.name);if(next!==null)transact(()=>renameNamedSketch(doc,sketch.id,next));}}>Rename sketch</button><CadReferencePlane key={sketch.id+":"+(sketch.reference?JSON.stringify(sketch.reference):"XY")} reference={sketch.reference} onApply={reference=>{if(transact(()=>setNamedSketchReference(doc,sketch.id,reference)))setNotice("Reference plane applied.");}}/><CadEntitySketchEditor planeLabel={sketch.reference?.kind??"XY"} key={sketch.id} sketch={sketch.geometry} constraints={sketch.constraints} onSketch={geometry=>{transact(()=>updateNamedSketch(doc,sketch.id,geometry,sketch.constraints));}} onConstraints={constraints=>{transact(()=>updateNamedSketch(doc,sketch.id,sketch.geometry,constraints));}} onApply={()=>addBody(sketch.id)} applyLabel="Create linked body" persistenceNote="Sketch, constraints and reference frame are saved in the multi-body document. Changes mark linked bodies stale until explicit regeneration."/></>:
     body?<><h2>{body.part.name}</h2><p role="status">Body source: {linkedBodyStatus(doc,body)}{body.source?" · "+doc.sketches.find(s=>s.id===body.source!.sketchId)?.name:""}</p>
      <div className="cadSelectionBar"><label>Body name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><label>Extrusion depth (mm)<input type="number" min=".1" max="2000" step="any" value={depth} onChange={e=>setDepth(e.target.value)}/></label><button type="button" onClick={()=>{if(transact(()=>regenerateStudioBody(doc,body.id,name,Number(depth))))setNotice("Body regenerated and verified.");}}>Regenerate body</button><button type="button" disabled={stale||!url} onClick={()=>{try{download(cadPartFileName(body.part),verifyStudioBody(doc,body.id).stl,"model/stl");}catch(e){setError(e instanceof Error?e.message:"Export blocked.");}}}>Export selected STL</button></div>
      {stale?<p>Linked sketch changed. Regenerate before preview or export. Prior solid remains retained.</p>:<><p>Body reference: {body.reference?.kind??"XY"} · exported in document coordinates.</p><p>Committed nominal volume: {cadPartMetrics(body.part).volumeMm3.toFixed(3)} mm³</p>{url&&<div style={{height:420}}><ViewerErrorBoundary fallback={<p>3D preview unavailable.</p>}><Viewer url={url} cadStyle/></ViewerErrorBoundary></div>}</>}
     </>:<p>Create a sketch or block body, or select an existing document item.</p>}
   </section>
  </div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <footer>Each solid is checked and exported independently. No combined solid, shared multi-body viewport, inter-body Boolean operation or engineering approval is implied.</footer>
 </main>;
}

"use client";
import WorkspaceTour from "./WorkspaceTour";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import CadEntitySketchEditor from "./CadEntitySketchEditor";
import CadReferencePlane from "./CadReferencePlane";
import CadBooleanLab from "./CadBooleanLab";
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import {EMPTY_MULTI,readMultiStudio,addNamedSketch,updateNamedSketch,setNamedSketchReference,renameNamedSketch,addStudioBody,regenerateStudioBody,setIndependentBodyReference,removeStudioItem,linkedBodyStatus,verifyStudioBody,type MultiStudio} from "@/lib/cad-multi-studio";
import {extrusionInterval,type ExtrusionEnd} from "@/lib/cad-extrusion-end";
import {prepareMultiScene,visibleMultiScene} from "@/lib/cad-multi-scene";
import {cadPartFileName,cadPartMetrics} from "@/lib/native-cad-part";
const SharedViewport=dynamic(()=>import("./AssemblyViewport"),{ssr:false});
const KEY="orientai-multi-studio-v1";
export default function CadMultiStudio(){
 const [doc,setDoc]=useState<MultiStudio>(EMPTY_MULTI),[selected,setSelected]=useState(""),[saved,setSaved]=useState(JSON.stringify(EMPTY_MULTI)),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [hidden,setHidden]=useState<string[]>([]),[isolated,setIsolated]=useState<string|null>(null),[fit,setFit]=useState(0);
 const [name,setName]=useState(""),[depth,setDepth]=useState("8"),[endKind,setEndKind]=useState<ExtrusionEnd["kind"]>("forward"),[negative,setNegative]=useState("4");
 const dirty=JSON.stringify(doc)!==saved;
 const sketch=doc.sketches.find(s=>s.id===selected),body=doc.bodies.find(b=>b.id===selected);
 const stale=!!body&&linkedBodyStatus(doc,body)==="stale";
 const scene=useMemo(()=>prepareMultiScene(doc),[doc]);
 const activeIsolation=isolated&&scene.components.some(c=>c.id===isolated)?isolated:null;
 const visible=useMemo(()=>visibleMultiScene(scene,hidden,activeIsolation),[scene,hidden,activeIsolation]);
 function transact(fn:()=>MultiStudio){try{setDoc(fn());setError("");return true;}catch(e){setError(e instanceof Error?e.message:"Document operation failed.");return false;}}
 function select(id:string,d=doc){setSelected(id);const b=d.bodies.find(x=>x.id===id);setName(b?.part.name??"");setDepth(String(b?.part.depthMm??8));setEndKind(b?.extrusionEnd?.kind??"forward");setNegative(String(b?.extrusionEnd?.kind==="two-sided"?b.extrusionEnd.negativeMm:(b?.part.depthMm??8)/2));setError("");}
 useEffect(()=>{try{const raw=localStorage.getItem(KEY);if(raw){const d=readMultiStudio(JSON.parse(raw));setDoc(d);setSaved(JSON.stringify(d));}}catch(e){setError("Saved multi-body document could not be opened.");}},[]);
 useEffect(()=>{if(!dirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty]);

 function addSketch(){const id=crypto.randomUUID();if(transact(()=>addNamedSketch(doc,id,"Sketch "+(doc.sketches.length+1))))select(id);}
 function addBody(sketchId?:string){const id=crypto.randomUUID();try{const next=addStudioBody(doc,id,"Body "+(doc.bodies.length+1),8,sketchId);setDoc(next);select(id,next);}catch(e){setError(e instanceof Error?e.message:"Body creation failed.");}}
 function download(name:string,text:string,mime:string){const u=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 return <main className="cadMultiStudio">
  <header className="cadMultiHeader"><div><Link href="/cad" onClick={e=>{if(dirty&&!window.confirm("Leave without saving the multi-body document?"))e.preventDefault();}}>← Part Studio</Link><h1>Multi-body workspace</h1><WorkspaceTour workspace="multi"/><p>Independent bodies and persistent reference-plane sketches · experimental</p></div>
   <div><button type="button" onClick={()=>{try{const snapshot=JSON.stringify(readMultiStudio(doc));if(snapshot.length>900000)throw Error("Document exceeds local save size limit.");localStorage.setItem(KEY,snapshot);setSaved(snapshot);setNotice("Multi-body document saved locally.");setError("");}catch(e){setError(e instanceof Error?e.message:"Save failed.");}}}>Save document</button> <button type="button" onClick={()=>download("orientai-multi-studio.json",JSON.stringify(doc,null,2),"application/json")}>Export document JSON</button>
   <label>Open multi-body JSON <input type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f||!window.confirm("Replace this multi-body document?"))return;try{if(f.size>1024*1024)throw Error("Document exceeds 1 MB.");const next=readMultiStudio(JSON.parse(await f.text()));setDoc(next);setHidden([]);setIsolated(null);select("",next);setNotice("Multi-body document opened. Save locally to retain it.");}catch(e){setError(e instanceof Error?e.message:"Open failed.");}}}/></label></div>
  </header>
  <div className="cadMultiBody">
   <aside aria-label="Multi-body document tree"><h2>Sketches ({doc.sketches.length})</h2><button type="button" disabled={doc.sketches.length>=16} onClick={addSketch}>New sketch</button>
   {doc.sketches.map(s=><button className="cadFeatureRow" key={s.id} aria-pressed={selected===s.id} onClick={()=>select(s.id)}>{s.name} · rev {s.revision} · {s.reference?.kind??"XY"}</button>)}
   <h2>Bodies ({doc.bodies.length})</h2><button type="button" disabled={doc.bodies.length>=12} onClick={()=>addBody()}>New block body</button>
   {doc.bodies.map(b=><div key={b.id} className="cadMultiBodyRow"><button className="cadFeatureRow" aria-pressed={selected===b.id} onClick={()=>select(b.id)}>{b.part.name} · {linkedBodyStatus(doc,b)}</button><button type="button" aria-label={(hidden.includes(b.id)?"Show ":"Hide ")+b.part.name} aria-pressed={hidden.includes(b.id)} onClick={()=>{setIsolated(null);setHidden(old=>old.includes(b.id)?old.filter(id=>id!==b.id):[...old,b.id]);}}>{hidden.includes(b.id)?"Show":"Hide"}</button></div>)}
   <h2>Boolean features ({doc.booleans?.length??0})</h2>{doc.booleans?.map(f=><p key={f.id}>{f.name} · {f.kind} (regenerate in Boolean editor)</p>)}
   {selected&&<button type="button" onClick={()=>{if(window.confirm("Delete selected document item?")&&transact(()=>removeStudioItem(doc,selected)))select("");}}>Delete selected item</button>}
   <p>{dirty?"Unsaved document changes":"Document unchanged"}</p></aside>
   <section aria-label="Multi-body editor">
    <section aria-label="Shared body viewport" className="cadSharedScene"><h2>Document geometry</h2><div className="cadSelectionBar"><button type="button" disabled={!body||stale||!scene.components.some(c=>c.id===body.id)} onClick={()=>setIsolated(body!.id)}>Isolate selected body</button><button type="button" onClick={()=>{setHidden([]);setIsolated(null);}}>Show all bodies</button><button type="button" disabled={!visible.components.length} onClick={()=>setFit(v=>v+1)}>Fit visible bodies</button></div><p role="status" aria-label="Visible body count">{visible.components.length} of {doc.bodies.length} bodies visible · {visible.totalTriangles} triangles{activeIsolation?" · Isolated":""}</p>{scene.withheld.length>0&&<div role="status" aria-label="Withheld bodies">{scene.withheld.map(w=><p key={w.id}>{w.name}: {w.reason}</p>)}</div>}<div className="cadSharedSceneCanvas">{visible.components.length?<ViewerErrorBoundary fallback={<p>3D preview unavailable.</p>}><SharedViewport key={fit} prepared={visible} selected={body?.id??null} onSelect={id=>select(id)}/></ViewerErrorBoundary>:<p>No verified visible bodies. Create or show a body to begin.</p>}</div><small>All visible solids share document coordinates. Selection and visibility do not modify geometry. Overlapping bodies are not merged.</small></section>
    <CadBooleanLab doc={doc} onChange={setDoc}/>
    {sketch?<><h2>{sketch.name}</h2><button type="button" onClick={()=>{const next=window.prompt("Sketch name",sketch.name);if(next!==null)transact(()=>renameNamedSketch(doc,sketch.id,next));}}>Rename sketch</button><CadReferencePlane key={sketch.id+":"+(sketch.reference?JSON.stringify(sketch.reference):"XY")} reference={sketch.reference} onApply={reference=>{if(transact(()=>setNamedSketchReference(doc,sketch.id,reference)))setNotice("Reference plane applied.");}}/><CadEntitySketchEditor planeLabel={sketch.reference?.kind??"XY"} key={sketch.id} sketch={sketch.geometry} constraints={sketch.constraints} onSketch={geometry=>{transact(()=>updateNamedSketch(doc,sketch.id,geometry,sketch.constraints));}} onConstraints={constraints=>{transact(()=>updateNamedSketch(doc,sketch.id,sketch.geometry,constraints));}} onApply={()=>addBody(sketch.id)} applyLabel="Create linked body" persistenceNote="Sketch, constraints and reference frame are saved in the multi-body document. Changes mark linked bodies stale until explicit regeneration."/></>:
     body?<><h2>{body.part.name}</h2><p role="status">Body source: {linkedBodyStatus(doc,body)}{body.source?" · "+doc.sketches.find(s=>s.id===body.source!.sketchId)?.name:""}</p>
      <div className="cadSelectionBar"><label>Body name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><label>Extrusion depth (mm)<input type="number" min=".1" max="2000" step="any" value={depth} onChange={e=>setDepth(e.target.value)}/></label><label>Extrusion end condition<select aria-label="Extrusion end condition" value={endKind} onChange={e=>setEndKind(e.target.value as ExtrusionEnd["kind"])}><option value="forward">Blind (forward)</option><option value="reverse">Blind (reverse)</option><option value="symmetric">Symmetric (total depth)</option><option value="two-sided">Two-sided (total depth)</option></select></label>{endKind==="two-sided"&&<label>Negative side depth (mm)<input type="number" min=".05" step="any" value={negative} onChange={e=>setNegative(e.target.value)}/></label>}<button type="button" onClick={()=>{const end:ExtrusionEnd=endKind==="two-sided"?{kind:endKind,negativeMm:Number(negative)}:{kind:endKind};if(transact(()=>regenerateStudioBody(doc,body.id,name,Number(depth),end)))setNotice("Body regenerated and verified.");}}>Regenerate body</button><button type="button" disabled={stale} onClick={()=>{try{download(cadPartFileName(body.part),verifyStudioBody(doc,body.id).stl,"model/stl");}catch(e){setError(e instanceof Error?e.message:"Export blocked.");}}}>Export selected STL</button></div>
      {!body.source&&<CadReferencePlane key={body.id+":"+JSON.stringify(body.reference??null)} reference={body.reference} onApply={reference=>{if(transact(()=>setIndependentBodyReference(doc,body.id,reference)))setNotice("Independent body placement verified.");}}/>}
      {stale?<p>Linked sketch changed. Regenerate before preview or export. Prior solid remains retained.</p>:<><p>Body reference: {body.reference?.kind??"XY"} · exported in document coordinates.</p><p>Committed extrusion interval: {extrusionInterval(body.part.depthMm,body.extrusionEnd).map(v=>v.toFixed(3)).join(" to ")} mm along sketch normal.</p><p>Committed nominal volume: {cadPartMetrics(body.part).volumeMm3.toFixed(3)} mm³</p></>}
     </>:<p>Create a sketch or block body, or select an existing document item.</p>}
   </section>
  </div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <footer>Each solid is checked and exported independently. Experimental Boolean results are separate from source bodies. No combined production solid or engineering approval is implied.</footer>
 </main>;
}

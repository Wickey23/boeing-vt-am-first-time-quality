"use client";
import WorkspaceTour from "./WorkspaceTour";
import {useCallback,useEffect,useMemo,useState} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import CadEntitySketchEditor from "./CadEntitySketchEditor";
import CadReferencePlane from "./CadReferencePlane";
import CadBooleanLab from "./CadBooleanLab";
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import {EMPTY_MULTI,readMultiStudio,addNamedSketch,addFaceSketch,attachedSketchStatus,refreshFaceSketch,updateNamedSketch,setNamedSketchReference,renameNamedSketch,addStudioBody,regenerateStudioBody,setIndependentBodyReference,removeStudioItem,linkedBodyStatus,verifyStudioBody,type MultiStudio} from "@/lib/cad-multi-studio";
import {orderedFeatures,moveStudioFeature,featureStates,setFeatureSuppression} from "@/lib/cad-feature-history";
import {pickPrism,currentGeometricPick,type GeometricPick,type PickMode} from "@/lib/cad-prism-selection";
import type {SketchFaceKey} from "@/lib/cad-sketch-attachment";
import type {Axis3} from "@/lib/assembly-placement";
import {depthHandle,type DepthHandle} from "@/lib/cad-depth-handle";
import {prepareExtrusionPreview} from "@/lib/cad-extrusion-preview";
import {applyStudioExtrusion,createStudioExtrusion,type ExtrusionOperation,type ExtrusionCommand} from "@/lib/cad-extrusion-operation";
import {extrusionGeometryPart} from "@/lib/cad-extrusion-draft";
import type {FaceTermination} from "@/lib/cad-extrusion-target";
import {extrusionInterval,type ExtrusionEnd} from "@/lib/cad-extrusion-end";
import {prepareMultiScene,visibleMultiScene,withBooleanResults,currentBooleanResults,rollbackMultiScene,withExtrusionPreview,type SceneBooleanResult} from "@/lib/cad-multi-scene";
import {cadPartFileName,cadPartMetrics} from "@/lib/native-cad-part";
const SharedViewport=dynamic(()=>import("./AssemblyViewport"),{ssr:false});
const KEY="orientai-multi-studio-v1";
const precisionEnabled=process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION==="1"&&process.env.NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT==="1";
export default function CadMultiStudio(){
 const [doc,setDoc]=useState<MultiStudio>(EMPTY_MULTI),[selected,setSelected]=useState(""),[saved,setSaved]=useState(JSON.stringify(EMPTY_MULTI)),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [hidden,setHidden]=useState<string[]>([]),[isolated,setIsolated]=useState<string|null>(null),[fit,setFit]=useState(0),[editorOpen,setEditorOpen]=useState(false),[pickMode,setPickMode]=useState<PickMode>("body"),[geometryPick,setGeometryPick]=useState<GeometricPick|null>(null),[pickNotice,setPickNotice]=useState("");
 const [name,setName]=useState(""),[depth,setDepth]=useState("8"),[endKind,setEndKind]=useState<ExtrusionEnd["kind"]|"up-to-face"|"up-to-next"|"through-all">("forward"),[negative,setNegative]=useState("4"),[targetId,setTargetId]=useState(""),[targetFace,setTargetFace]=useState<"start"|"end">("start"),[faceOffset,setFaceOffset]=useState("0"),[startOffset,setStartOffset]=useState("0"),[draftAngle,setDraftAngle]=useState("0"),[operation,setOperation]=useState<ExtrusionOperation>("new"),[operationTarget,setOperationTarget]=useState(""),[operationRequest,setOperationRequest]=useState<string|null>(null),[requestRevision,setRequestRevision]=useState(0),[documentEpoch,setDocumentEpoch]=useState(0),[booleanResults,setBooleanResults]=useState<SceneBooleanResult[]>([]),[rollback,setRollback]=useState<number|null>(null),[previewEnabled,setPreviewEnabled]=useState(true),[previewResult,setPreviewResult]=useState<{key:string;source:MultiStudio;value?:ReturnType<typeof prepareExtrusionPreview>;error?:string}|null>(null);
 const targetMode=endKind==="up-to-face"||endKind==="up-to-next"||endKind==="through-all";
 const dirty=JSON.stringify(doc)!==saved;
 const sketch=doc.sketches.find(s=>s.id===selected),body=doc.bodies.find(b=>b.id===selected);
 const sketchStale=!!sketch&&attachedSketchStatus(doc,sketch)==="stale";
 const stale=!!body&&linkedBodyStatus(doc,body)==="stale";
 const baseScene=useMemo(()=>prepareMultiScene(doc),[doc]);
 const scene=useMemo(()=>withBooleanResults(doc,baseScene,booleanResults),[doc,baseScene,booleanResults]);
 const verifiedIds=new Set(scene.components.filter(c=>doc.booleans?.some(f=>f.id===c.id)).map(c=>c.id));
 const selectedFeature=doc.booleans?.find(f=>f.id===selected);
 // Render-time signature checks hide stale meshes immediately; prune them
 // afterwards so undoing a placement does not resurrect unregenerated results.
 useEffect(()=>{setBooleanResults(old=>{const next=currentBooleanResults(doc,old);return next.length===old.length?old:next;});},[doc]);
 const acceptVerified=useCallback((r:SceneBooleanResult)=>{
  setBooleanResults(old=>[...old.filter(x=>x.featureId!==r.featureId),r].slice(-24));
  setIsolated(r.featureId);setGeometryPick(null);setPickNotice("");setSelected(r.featureId);setEditorOpen(true);setFit(v=>v+1);
 },[]);
 const historyItems=orderedFeatures(doc),historyStates=featureStates(doc,rollback);
 const historyScene=useMemo(()=>rollbackMultiScene(doc,scene,rollback),[doc,scene,rollback]);
 const activeIsolation=isolated&&historyScene.components.some(c=>c.id===isolated)?isolated:null;
 const visible=useMemo(()=>visibleMultiScene(historyScene,hidden,activeIsolation),[historyScene,hidden,activeIsolation]);
 const inspectOnly=rollback!==null||!!selected&&historyStates.get(selected)!=="active";
 function rollTo(position:number|null){setRollback(position);setGeometryPick(null);setPickNotice("");setIsolated(null);setSelected("");setEditorOpen(false);setOperationRequest(null);setDocumentEpoch(v=>v+1);setError("");}
 function transact(fn:()=>MultiStudio){try{setDoc(fn());setError("");return true;}catch(e){setError(e instanceof Error?e.message:"Document operation failed.");return false;}}
 function select(id:string,d=doc){setGeometryPick(null);setPickNotice("");setSelected(id);setEditorOpen(!!id);setOperation("new");setOperationTarget("");const b=d.bodies.find(x=>x.id===id);setName(b?.part.name??(d.sketches.some(s=>s.id===id)?"Body "+(d.bodies.length+1):""));setDepth(String(b?.part.depthMm??8));setEndKind(b?.faceTermination?(b.faceTermination.mode??"up-to-face"):b?.extrusionEnd?.kind??"forward");setTargetId(b?.faceTermination?.targetId??"");setTargetFace(b?.faceTermination?.face??"start");setFaceOffset(String(b?.faceTermination?.offsetMm??0));setStartOffset(String(b?.extrusionOptions?.startOffsetMm??0));setDraftAngle(String(b?.extrusionOptions?.draftDeg??0));setNegative(String(b?.extrusionEnd?.kind==="two-sided"?b.extrusionEnd.negativeMm:(b?.part.depthMm??8)/2));setError("");}
 useEffect(()=>{try{const raw=localStorage.getItem(KEY);if(raw){const d=readMultiStudio(JSON.parse(raw));setDoc(d);setSaved(JSON.stringify(d));}}catch(e){setError("Saved multi-body document could not be opened.");}},[]);
 useEffect(()=>{if(!dirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty]);

 function addSketch(){const id=crypto.randomUUID();try{const next=addNamedSketch(doc,id,"Sketch "+(doc.sketches.length+1));setDoc(next);select(id,next);}catch(e){setError(e instanceof Error?e.message:"Sketch creation failed.");}}
 function closeEditor(){select(selected);setEditorOpen(false);}
 useEffect(()=>{if(!editorOpen)return;const close=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!e.defaultPrevented&&!(e.target instanceof HTMLElement&&["INPUT","SELECT","TEXTAREA"].includes(e.target.tagName))){setEditorOpen(false);}};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close);},[editorOpen]);
 function addBody(sketchId?:string){const id=crypto.randomUUID();try{const next=addStudioBody(doc,id,"Body "+(doc.bodies.length+1),8,sketchId);setDoc(next);select(id,next);}catch(e){setError(e instanceof Error?e.message:"Body creation failed.");}}
 function download(name:string,text:string,mime:string){const u=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function makeCommand(bodyId:string,featureId?:string):ExtrusionCommand{
  const number=(value:string,label:string)=>{if(!value.trim()||!Number.isFinite(Number(value)))throw Error("Enter a valid "+label+".");return Number(value);};
  const end:ExtrusionEnd=endKind==="two-sided"?{kind:endKind,negativeMm:number(negative,"negative-side depth")}:endKind==="reverse"?{kind:"reverse"}:endKind==="symmetric"?{kind:"symmetric"}:{kind:"forward"};
  const face:FaceTermination|null=targetMode?{targetId,face:targetFace,offsetMm:endKind==="up-to-next"?0:number(faceOffset,"face offset"),...(endKind==="up-to-next"||endKind==="through-all"?{mode:endKind}:{})}:null;
  if(operation!=="new"&&!precisionEnabled)throw Error("Precision runtime unavailable.");
  return {bodyId,name,depthMm:targetMode?8:number(depth,"extrusion depth"),end,face,options:{startOffsetMm:targetMode?0:number(startOffset,"start offset"),draftDeg:endKind==="forward"?number(draftAngle,"draft angle"):0},operation,targetId:operationTarget,featureId};
 }
 function commitExtrusion(bodyId:string,sketchId?:string){
  try{
   const command=makeCommand(bodyId,operation==="new"?undefined:crypto.randomUUID());
   const applied=sketchId?createStudioExtrusion(doc,sketchId,command):applyStudioExtrusion(doc,command);
   setDoc(applied.doc);select(bodyId,applied.doc);
   if(applied.feature){setOperationRequest(applied.feature.id);setRequestRevision(v=>v+1);setNotice("Extrusion operation definition created. Precision result requires verification.");}
   else setNotice(sketchId?"Linked body created and verified.":"Body regenerated and verified.");
  }catch(e){setError(e instanceof Error?e.message:"Extrusion failed.");}
 }
 const previewKey=JSON.stringify([selected,name,depth,endKind,negative,targetId,targetFace,faceOffset,startOffset,draftAngle,operation,operationTarget]);
 const geometryChanged=!!sketch||!!body&&(stale||name!==body.part.name||Number(depth)!==body.part.depthMm||endKind!==(body.faceTermination?(body.faceTermination.mode??"up-to-face"):body.extrusionEnd?.kind??"forward")||Number(startOffset)!==(body.extrusionOptions?.startOffsetMm??0)||Number(draftAngle)!==(body.extrusionOptions?.draftDeg??0)||endKind==="two-sided"&&Number(negative)!==(body.extrusionEnd?.kind==="two-sided"?body.extrusionEnd.negativeMm:body.part.depthMm/2)||targetMode&&(targetId!==body.faceTermination?.targetId||targetFace!==body.faceTermination?.face||Number(faceOffset)!==body.faceTermination?.offsetMm)||operation!=="new"||!depth.trim());
 const previewActive=editorOpen&&previewEnabled&&!inspectOnly&&!sketchStale&&geometryChanged;
 useEffect(()=>{
  if(!previewActive){setPreviewResult(null);return;}
  const timer=setTimeout(()=>{
   try{
    const ids=new Set(historyItems.map(i=>i.id));let id="@draft-body",feature="@draft-operation";while(ids.has(id))id+="_";while(ids.has(feature))feature+="_";
    const command=makeCommand(body?.id??id,operation==="new"?undefined:feature);
    setPreviewResult({key:previewKey,source:doc,value:prepareExtrusionPreview(doc,command,sketch?.id)});
   }catch(e){setPreviewResult({key:previewKey,source:doc,error:e instanceof Error?e.message:"Preview unavailable."});}
  },180);
  return()=>clearTimeout(timer);
 },[doc,previewKey,previewActive]);
 const live=previewActive&&previewResult?.key===previewKey&&previewResult.source===doc?previewResult:null;
 let renderScene=visible,previewError=live?.error??"";
 if(live?.value)try{renderScene=withExtrusionPreview(visible,live.value.mesh,body?.id);}catch(e){previewError=e instanceof Error?e.message:"Preview unavailable.";}
 const previewShown=renderScene!==visible;
 let depthControl:DepthHandle|undefined;
 // Keep the handle mounted while the debounced mesh updates; the camera is
 // anchored to the committed visible scene, not the changing draft bounds.
 if(pickMode==="body"&&editorOpen&&previewEnabled&&!inspectOnly&&!stale&&body&&visible.components.some(c=>c.id===body.id)&&!targetMode&&["rectangle","circle"].includes(body.part.profile)&&depth.trim()&&startOffset.trim()){
  try{const end:ExtrusionEnd=endKind==="two-sided"?{kind:"two-sided",negativeMm:Number(negative)}:endKind==="reverse"?{kind:"reverse"}:endKind==="symmetric"?{kind:"symmetric"}:{kind:"forward"};depthControl=depthHandle(body.reference,Number(depth),end,Number(startOffset));}catch{}
 }
 const activePick=currentGeometricPick(doc,geometryPick);
 const visiblePick=activePick&&renderScene.components.some(c=>c.id===activePick.bodyId&&!c.preview)?activePick:null;
 useEffect(()=>{if(geometryPick&&!visiblePick){setGeometryPick(null);setPickNotice("Selection cleared because its geometry changed or is no longer visible.");}},[doc,visiblePick,geometryPick]);
 function handleGeometryPick(id:string,point:Axis3){
  if(pickMode==="body")return;
  const next=pickPrism(doc,id,point,pickMode);
  setGeometryPick(next);setPickNotice(next?"":"No supported geometric "+pickMode+" here. Select a plain prism"+(pickMode==="edge"?" near a real boundary edge.":"."));
 }
 const canUseCap=!!visiblePick?.cap&&editorOpen&&!inspectOnly&&!!(sketch||body)&&visiblePick.bodyId!==selected;
 const canSketchFace=!!visiblePick&&visiblePick.kind==="face"&&visiblePick.key!=="cylindrical-side"&&rollback===null&&doc.sketches.length<16;
 function createFaceSketch(){
  if(!visiblePick||!canSketchFace)return;
  try{const id=crypto.randomUUID(),next=addFaceSketch(doc,id,"Sketch "+(doc.sketches.length+1),visiblePick.bodyId,visiblePick.key as SketchFaceKey,visiblePick.signature);
   setDoc(next);select(id,next);setPickMode("body");setNotice("Sketch attached to selected face.");
  }catch(e){setError(e instanceof Error?e.message:"Face sketch creation failed.");}
 }
 function useCap(){if(!visiblePick?.cap||!canUseCap)return;setEndKind("up-to-face");setTargetId(visiblePick.bodyId);setTargetFace(visiblePick.cap);setFaceOffset("0");setPickMode("body");setGeometryPick(null);setPickNotice("Termination face selected. Verify preview and apply.");}
 const extrusionFields=<div className="cadSelectionBar"><label><input type="checkbox" checked={previewEnabled} onChange={e=>setPreviewEnabled(e.target.checked)}/>Live extrusion preview</label><label>Extrusion operation<select aria-label="Extrusion operation" value={operation} onChange={e=>setOperation(e.target.value as ExtrusionOperation)}><option value="new">New (standalone)</option><option value="add" disabled={!precisionEnabled}>Add</option><option value="remove" disabled={!precisionEnabled}>Remove</option><option value="intersect" disabled={!precisionEnabled}>Intersect</option></select></label>{operation!=="new"&&<><label>Extrusion operation target<select aria-label="Extrusion operation target" value={operationTarget} onChange={e=>setOperationTarget(e.target.value)}><option value="">Choose target</option>{doc.bodies.filter(b=>b.id!==selected).map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}{doc.booleans?.map(f=><option key={f.id} value={f.id}>{f.name} (Boolean result)</option>)}</select></label><small>Creates a separate editable Boolean definition and runs precision verification. Both source bodies remain in the document.</small></>}{!precisionEnabled&&<small>Add, Remove and Intersect require the experimental precision runtime.</small>}<label>Body name<input value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label><label>Extrusion depth (mm)<input type="number" min=".1" max="2000" step="any" disabled={targetMode} value={depth} onChange={e=>setDepth(e.target.value)}/></label><label>Extrusion end condition<select aria-label="Extrusion end condition" value={endKind} onChange={e=>{const kind=e.target.value as ExtrusionEnd["kind"]|"up-to-face"|"up-to-next"|"through-all";setEndKind(kind);if(kind==="through-all")setFaceOffset("0.1");else if(kind==="up-to-next"||kind==="up-to-face")setFaceOffset("0");}}><option value="forward">Blind (forward)</option><option value="reverse">Blind (reverse)</option><option value="symmetric">Symmetric (total depth)</option><option value="two-sided">Two-sided (total depth)</option><option value="up-to-face">Up to face</option><option value="up-to-next">Up to next (selected body)</option><option value="through-all">Through all (selected body)</option></select></label>{endKind==="two-sided"&&<label>Negative side depth (mm)<input type="number" min=".05" step="any" value={negative} onChange={e=>setNegative(e.target.value)}/></label>}{!targetMode&&<><label>Start offset (mm)<input type="number" min="-1000" max="1000" step="any" value={startOffset} onChange={e=>setStartOffset(e.target.value)}/></label>{endKind==="forward"&&<label>Draft angle (deg)<input type="number" min="-30" max="30" step="any" value={draftAngle} onChange={e=>setDraftAngle(e.target.value)}/></label>}</>}{targetMode&&<><label>Termination target<select aria-label="Termination target" value={targetId} onChange={e=>setTargetId(e.target.value)}><option value="">Choose body</option>{doc.bodies.filter(b=>b.id!==selected).map(b=><option key={b.id} value={b.id}>{b.part.name}</option>)}</select></label>{endKind==="up-to-face"&&<label>Termination face<select aria-label="Termination face" value={targetFace} onChange={e=>setTargetFace(e.target.value as "start"|"end")}><option value="start">Start face</option><option value="end">End face</option></select></label>}{endKind!=="up-to-next"&&<label>{endKind==="through-all"?"Through clearance (mm)":"Face offset (mm)"}<input type="number" min={endKind==="through-all"?".001":undefined} step="any" value={faceOffset} onChange={e=>setFaceOffset(e.target.value)}/></label>}<small>{endKind==="through-all"?"Extends beyond the far face of the selected body; does not cut it automatically.":endKind==="up-to-next"?"Stops at the near face of the selected body.":"Terminates at the selected planar face."}</small></>}</div>;
 return <main className="cadMultiStudio cadInteractiveStudio">
  <header className="cadMultiHeader"><div><Link href="/cad" onClick={e=>{if(dirty&&!window.confirm("Leave without saving the multi-body document?"))e.preventDefault();}}>← Part Studio</Link><h1>Multi-body workspace</h1><WorkspaceTour workspace="multi"/><p>Independent bodies and persistent reference-plane sketches · experimental</p></div>
   <div><button type="button" onClick={()=>{try{const snapshot=JSON.stringify(readMultiStudio(doc));if(snapshot.length>900000)throw Error("Document exceeds local save size limit.");localStorage.setItem(KEY,snapshot);setSaved(snapshot);setNotice("Multi-body document saved locally.");setError("");}catch(e){setError(e instanceof Error?e.message:"Save failed.");}}}>Save document</button> <button type="button" onClick={()=>download("orientai-multi-studio.json",JSON.stringify(doc,null,2),"application/json")}>Export document JSON</button>
   <label>Open multi-body JSON <input type="file" accept=".json,application/json" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(!f||!window.confirm("Replace this multi-body document?"))return;try{if(f.size>1024*1024)throw Error("Document exceeds 1 MB.");const next=readMultiStudio(JSON.parse(await f.text()));setDoc(next);setHidden([]);setIsolated(null);setBooleanResults([]);setRollback(null);setOperationRequest(null);setDocumentEpoch(v=>v+1);select("",next);setNotice("Multi-body document opened. Save locally to retain it.");}catch(e){setError(e instanceof Error?e.message:"Open failed.");}}}/></label></div>
  </header>
  <nav aria-label="Part Studio commands" className="cadStudioCommandBar">
   <button type="button" disabled={rollback!==null||doc.sketches.length>=16} onClick={addSketch}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M5 16l3-7 9-5 3 3-5 9-7 3zM8 9l7 7" /></svg><span>New sketch</span></button>
   <button type="button" disabled={rollback!==null||doc.bodies.length>=12} onClick={()=>addBody()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></svg><span>New block body</span></button>
   <button type="button" disabled={!selected||inspectOnly} aria-pressed={editorOpen&&!!(sketch||body)} onClick={()=>select(selected)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 12 9-4 9 4-9 4zM3 12v5l9 4 9-4v-5M12 16v5M12 2v6M9 5l3-3 3 3"/></svg><span>{selectedFeature?"Edit result":"Extrude / Edit"}</span></button>
   <span className="cadStudioToolSeparator"/>
   <button type="button" disabled={!selected||!historyScene.components.some(c=>c.id===selected)} onClick={()=>setIsolated(selected)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5m5-4 4-3 4 3-4 3z"/></svg><span>Isolate selected body</span></button>
   <button type="button" onClick={()=>{setHidden([]);setIsolated(null);}}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg><span>Show all bodies</span></button>
   <button type="button" disabled={!renderScene.components.length} onClick={()=>setFit(v=>v+1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M8 12h8M12 8v8"/></svg><span>Fit visible bodies</span></button>
   <span className="cadStudioToolSeparator"/>
   <button type="button" disabled={!selected} aria-pressed={editorOpen} onClick={()=>editorOpen?closeEditor():select(selected)}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M15 4v16M17 8h2M17 12h2"/></svg><span>{editorOpen?"Close editor":"Open editor"}</span></button>
  </nav>
  <div className="cadMultiBody">
   <aside aria-label="Multi-body document tree"><h2>Feature history ({doc.sketches.length+doc.bodies.length+(doc.booleans?.length??0)})</h2>
   <div className="cadSelectionBar"><button type="button" onClick={()=>rollTo(0)} disabled={rollback===0}>Roll to start</button><button type="button" onClick={()=>rollTo(null)} disabled={rollback===null}>Roll to end</button></div>
   <label>Rollback position<input aria-label="Rollback position" type="range" min={0} max={historyItems.length} value={rollback??historyItems.length} onChange={e=>{const n=Number(e.target.value);rollTo(n===historyItems.length?null:n);}}/></label>
   {rollback!==null&&<p role="status">Rollback inspection · {rollback} of {historyItems.length} features. Roll to end to edit.</p>}
   <ol aria-label="Ordered feature history" style={{listStyle:"none",padding:0}}>
   {historyItems.map((item,i)=>{
    const s=doc.sketches.find(s=>s.id===item.id),b=doc.bodies.find(b=>b.id===item.id),f=doc.booleans?.find(f=>f.id===item.id);
    const state=historyStates.get(item.id);const canMove=(direction:-1|1)=>{if(rollback!==null)return false;try{moveStudioFeature(doc,item.id,direction);return true;}catch{return false;}};
    return <li key={item.id} data-feature-kind={item.kind} className="cadMultiBodyRow" style={{display:"block",marginBottom:8,opacity:state==="active"?1:.6,borderTop:rollback===i?"3px solid #4684bf":undefined}}>
     <small>{i+1}. {item.kind==="sketch"?"Sketch":item.kind==="extrusion"?"Extrude":"Boolean"}</small>
     <button type="button" className="cadFeatureRow" style={{textDecoration:state==="suppressed"?"line-through":undefined}} aria-pressed={selected===item.id} onClick={()=>select(item.id)}>{s?s.name+" · rev "+s.revision+" · "+(s.attachment?"face "+(attachedSketchStatus(doc,s)==="stale"?"stale":s.attachment.face):s.reference?.kind??"XY"):b?b.part.name+" · "+linkedBodyStatus(doc,b):f?f.name+" · "+f.kind+" (regenerate in Boolean editor)":item.name}</button>
     {state!=="active"&&<small style={{display:"block"}}>{state==="suppressed"?"Suppressed":state==="blocked"?"Blocked by dependency":"Rolled back"}</small>}
     {item.dependencies.length>0&&<small style={{display:"block"}}>Depends on: {item.dependencies.map(id=>doc.sketches.find(x=>x.id===id)?.name??doc.bodies.find(x=>x.id===id)?.part.name??doc.booleans?.find(x=>x.id===id)?.name??id).join(", ")}</small>}
     {f&&<small>{verifiedIds.has(f.id)?"Verified in scene":"Needs verification"}</small>}
     <div className="cadSelectionBar"><button type="button" disabled={rollback!==null} onClick={()=>{if(transact(()=>setFeatureSuppression(doc,item.id,state!=="suppressed"))){setIsolated(null);setOperationRequest(null);setDocumentEpoch(v=>v+1);}}}>{state==="suppressed"?"Unsuppress":"Suppress"} {item.name}</button><button type="button" onClick={()=>rollTo(i+1===historyItems.length?null:i+1)}>Roll to {item.name}</button><button type="button" aria-label={"Move "+item.name+" earlier"} disabled={!canMove(-1)} onClick={()=>transact(()=>moveStudioFeature(doc,item.id,-1))}>↑</button><button type="button" aria-label={"Move "+item.name+" later"} disabled={!canMove(1)} onClick={()=>transact(()=>moveStudioFeature(doc,item.id,1))}>↓</button>
     {(b||f&&verifiedIds.has(f.id))&&<button type="button" aria-label={(hidden.includes(item.id)?"Show ":"Hide ")+item.name} aria-pressed={hidden.includes(item.id)} onClick={()=>{setIsolated(null);setHidden(old=>old.includes(item.id)?old.filter(id=>id!==item.id):[...old,item.id]);}}>{hidden.includes(item.id)?"Show":"Hide"}</button>}</div>
    </li>;
   })}
   </ol>
   <small>Features may move only when their dependencies remain earlier in history.</small>
   {selected&&!selectedFeature&&rollback===null&&<button type="button" onClick={()=>{if(window.confirm("Delete selected document item?")&&transact(()=>removeStudioItem(doc,selected)))select("");}}>Delete selected item</button>}
   <p>{dirty?"Unsaved document changes":"Document unchanged"}</p></aside>
   <section aria-label="Multi-body editor" className={"cadStudioModelArea"+(editorOpen&&selected?" hasFeatureEditor":"")}>
    <section aria-label="Shared body viewport" className="cadSharedScene"><h2>Document geometry</h2><div className="cadSelectionBar"><label>Geometry selection<select aria-label="Geometry selection" value={pickMode} onChange={e=>{setPickMode(e.target.value as PickMode);setGeometryPick(null);setPickNotice("");}}><option value="body">Bodies</option><option value="face">Faces</option><option value="edge">Edges</option></select></label><button type="button" disabled={!visiblePick} onClick={()=>{setGeometryPick(null);setPickNotice("");}}>Clear geometry selection</button>{canSketchFace&&<button type="button" onClick={createFaceSketch}>Sketch on selected face</button>}{canUseCap&&<button type="button" onClick={useCap}>Use as termination face</button>}</div>{(pickMode!=="body"||pickNotice)&&<p role="status" aria-label="Geometry selection status">{visiblePick?(doc.bodies.find(b=>b.id===visiblePick.bodyId)?.part.name??"Body")+" · "+visiblePick.label:pickNotice||"Click a supported "+pickMode+" on a verified body."}</p>}<p role="status" aria-label="Visible body count">{visible.components.filter(c=>doc.bodies.some(b=>b.id===c.id)).length} of {doc.bodies.length} bodies visible · {visible.totalTriangles} triangles{activeIsolation?" · Isolated":""}</p>{(doc.booleans?.length??0)>0&&<p role="status" aria-label="Visible Boolean result count">{visible.components.filter(c=>verifiedIds.has(c.id)).length} of {doc.booleans?.length??0} Boolean results visible</p>}{scene.withheld.length>0&&<div role="status" aria-label="Withheld bodies">{scene.withheld.map(w=><p key={w.id}>{w.name}: {w.reason}</p>)}</div>}{previewActive&&<p role="status" aria-label="Extrusion preview status" className="cadStudioPreviewStatus">{previewError?"Preview unavailable: "+previewError:previewShown&&live?.value?"Draft preview · "+live.value.interval.map(v=>v.toFixed(3)).join(" to ")+" mm · "+live.value.volumeMm3.toFixed(3)+" mm³"+(live.value.expectedResultVolumeMm3===null?"":" · tool only; expected Boolean result "+live.value.expectedResultVolumeMm3.toFixed(3)+" mm³; kernel verification requires Apply"):"Updating draft preview…"}</p>}
    {depthControl&&<small>Drag the amber extrusion arrow to adjust depth, or focus its dimension and use arrow keys. Apply to commit.</small>}<div className="cadSharedSceneCanvas">{renderScene.components.length?<ViewerErrorBoundary fallback={<p>3D preview unavailable.</p>}><SharedViewport key={fit} prepared={renderScene} frameBounds={depthControl?visible.bounds:previewShown?visible.bounds??renderScene.bounds:undefined} depthControl={depthControl} onDepth={v=>setDepth(String(v))} pickMode={pickMode} geometryPick={visiblePick} onGeometryPick={handleGeometryPick} selected={selected||null} onSelect={id=>select(id)}/></ViewerErrorBoundary>:<p>No verified visible bodies. Create or show a body to begin.</p>}</div><small>All visible solids share document coordinates. Selection and visibility do not modify geometry. Overlapping bodies are not merged.</small></section>
    <div className="cadStudioPrecisionDock">{rollback===null&&<CadBooleanLab key={documentEpoch} doc={doc} onChange={setDoc} requestedFeature={operationRequest} requestRevision={requestRevision} onVerified={acceptVerified}/>}</div>
    {editorOpen&&selected&&<section className="cadStudioFeatureDialog" role="region" aria-label="Feature editor"><header className="cadStudioDialogHeader"><div><strong>{sketch?"Sketch / Extrude":body?"Extrude":selectedFeature?"Boolean feature":"Feature"}</strong><small>{sketch?.name??body?.part.name??selectedFeature?.name}</small></div><button type="button" aria-label="Close feature editor" onClick={closeEditor}>×</button></header><div className="cadStudioDialogContent">{inspectOnly?<p>{rollback!==null?"Roll to end to resume modeling.":"Unsuppress this feature and its dependencies to edit."}</p>:sketch?<><h2>{sketch.name}</h2><button type="button" onClick={()=>{const next=window.prompt("Sketch name",sketch.name);if(next!==null)transact(()=>renameNamedSketch(doc,sketch.id,next));}}>Rename sketch</button>{sketch.attachment?<div><p role="status" aria-label="Sketch face attachment">Attached to {doc.bodies.find(b=>b.id===sketch.attachment!.bodyId)?.part.name} · {sketch.attachment.face} · {sketchStale?"Stale reference":"Current reference"}</p><button type="button" onClick={()=>{try{const next=refreshFaceSketch(doc,sketch.id);setDoc(next);select(sketch.id,next);setNotice("Face reference refreshed. Regenerate dependent bodies.");}catch(e){setError(e instanceof Error?e.message:"Refresh failed.");}}}>Refresh face attachment</button></div>:<CadReferencePlane key={sketch.id+":"+(sketch.reference?JSON.stringify(sketch.reference):"XY")} reference={sketch.reference} onApply={reference=>{if(transact(()=>setNamedSketchReference(doc,sketch.id,reference)))setNotice("Reference plane applied.");}}/>}{sketchStale?<p>Refresh the parent face before editing or extruding this sketch.</p>:<><section aria-label="Sketch extrusion settings"><h3>Extrusion settings</h3>{extrusionFields}<small>Choose a solid operation and end condition, then apply the completed sketch below.</small></section><CadEntitySketchEditor planeLabel={sketch.reference?.kind??"XY"} key={sketch.id} sketch={sketch.geometry} constraints={sketch.constraints} onSketch={geometry=>{transact(()=>updateNamedSketch(doc,sketch.id,geometry,sketch.constraints));}} onConstraints={constraints=>{transact(()=>updateNamedSketch(doc,sketch.id,sketch.geometry,constraints));}} onApply={()=>commitExtrusion(crypto.randomUUID(),sketch.id)} applyLabel={operation==="new"?"Create linked body":"Apply sketch extrusion operation"} persistenceNote="Sketch, constraints and reference frame are saved in the multi-body document. Changes mark linked bodies stale until explicit regeneration."/></>}</>:
     body?<><h2>{body.part.name}</h2><p role="status">Body source: {linkedBodyStatus(doc,body)}{body.source?" · "+doc.sketches.find(s=>s.id===body.source!.sketchId)?.name:""}</p>
      {extrusionFields}<div className="cadSelectionBar"><button className="cadStudioApply" type="button" onClick={()=>commitExtrusion(body.id)}>{operation==="new"?"Regenerate body":"Apply extrusion operation"}</button><button type="button" disabled={stale} onClick={()=>{try{download(cadPartFileName(body.part),verifyStudioBody(doc,body.id).stl,"model/stl");}catch(e){setError(e instanceof Error?e.message:"Export blocked.");}}}>Export selected STL</button></div>
      {!body.source&&!body.faceTermination&&<CadReferencePlane key={body.id+":"+JSON.stringify(body.reference??null)} reference={body.reference} onApply={reference=>{if(transact(()=>setIndependentBodyReference(doc,body.id,reference)))setNotice("Independent body placement verified.");}}/>}
      {stale?<p>{body.faceTermination?"Sketch or termination target changed.":"Linked sketch changed."} Regenerate before preview or export. Prior solid remains retained.</p>:<><p>Body reference: {body.reference?.kind??"XY"} · exported in document coordinates.</p><p>Committed extrusion interval: {extrusionInterval(body.part.depthMm,body.extrusionEnd,body.extrusionOptions?.startOffsetMm).map(v=>v.toFixed(3)).join(" to ")} mm along sketch normal.</p>{!!body.extrusionOptions?.draftDeg&&<p>Draft: {body.extrusionOptions.draftDeg}° · STL geometry verified; precision Boolean unavailable.</p>}<p>Committed nominal volume: {cadPartMetrics(extrusionGeometryPart(body.part,body.extrusionEnd,body.extrusionOptions)).volumeMm3.toFixed(3)} mm³</p></>}
     </>:selectedFeature?<section aria-label="Selected Boolean feature"><h2>{selectedFeature.name}</h2><p>{verifiedIds.has(selectedFeature.id)?"Verified result available in the document viewport.":"No current verified result. Regenerate to display it."}</p><button type="button" disabled={!precisionEnabled} onClick={()=>{setOperationRequest(selectedFeature.id);setRequestRevision(v=>v+1);}}>Regenerate selected Boolean result</button></section>:<p>Select a feature to edit.</p>}</div><footer className="cadStudioDialogFooter"><button type="button" onClick={closeEditor}>{sketch?"Close sketch editor":"Cancel parameter changes"}</button><small>{sketch?"Sketch edits are saved in the document as you draw.":"Only applied parameter changes modify the document."}</small></footer></section>}
   </section>
  </div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <footer>Each solid is checked and exported independently. Verified Boolean results share the viewport; original source bodies are retained. No combined production solid or engineering approval is implied.</footer>
 </main>;
}

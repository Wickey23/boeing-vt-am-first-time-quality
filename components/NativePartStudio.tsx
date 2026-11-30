"use client";
import {useEffect,useRef,useState,type MouseEvent,type KeyboardEvent} from "react";
import CadContextMenu,{menuPosition,keyboardMenuPosition,type ContextPosition} from "./CadContextMenu";
import {commandContextActions,featureContextActions,WORKSPACE_CONTEXT_COMMANDS,type FeatureMenuKind} from "@/lib/cad-context-menu";
import {runPartCommand,type PartCommandBindings} from "@/lib/cad-command-registry";
import {matchCadShortcut,isCadCommandAction} from "@/lib/cad-shortcuts";
import CadShortcutReference from "./CadShortcutReference";
import {Box,SquarePen,ArrowUpFromLine,RotateCw,CircleDot,Layers,CornerUpRight,Undo2,Redo2,Save,FolderOpen,Download,Boxes,Activity,ListTree} from "lucide-react";
import CadPartCommandBar from "./CadPartCommandBar";
import CadFeatureActions from "./CadFeatureActions";
import {FEATURE_TITLES as featureTitles,beginFeatureSession,featureSessionChanged,cancelFeatureSession,commitFeatureDraft,hasDraftChanges,type FeatureFocus,type FeatureSession} from "@/lib/cad-feature-session";
import {CadDocumentHeader,CadDocumentTabs} from "./CadDocumentChrome";
import {useRouter} from "next/navigation";
import {COLLAB_HANDOFF,readCloudSnapshot} from "@/lib/cad-collaboration";
import {DRAWING_HANDOFF,drawingGeometry} from "@/lib/cad-drawing";
import Link from "next/link";
import {useAnalysis} from "@/components/AnalysisProvider";
import {DEFAULT_CAD_PART,validateCadPart,cadPartFileName,readCadDocument,cadDocument,type CadPart} from "@/lib/native-cad-part";
import {verifiedCadExport,type CadMeshVerification} from "@/lib/cad-mesh-verification";
import CadRevisionComparison from "./CadRevisionComparison";
import CadAssistant from "./CadAssistant";
import CadSketchEditor from "./CadSketchEditor";
import CadEntitySketchEditor from "./CadEntitySketchEditor";
import {EMPTY_SKETCH,sketchExtrusionDraft,type SketchDocument} from "@/lib/cad-sketch-entities";
import type {Constraint} from "@/lib/cad-sketch-constraints";
import CadPatternEditor from "./CadPatternEditor";
import type {CadCorner} from "@/lib/cad-corners";
import CadSweepEditor from "./CadSweepEditor";
import {SWEEP_EXAMPLE} from "@/lib/cad-sweep";
import CadLoftEditor from "./CadLoftEditor";
import {LOFT_EXAMPLE} from "@/lib/cad-loft";
import {REVOLVE_EXAMPLE} from "@/lib/cad-revolve";
import {cadFeatureStates,removeCadFeature,type FeatureState} from "@/lib/cad-feature-state";
import CadSelectionViewport from "./CadSelectionViewport";
import {dimensionHandles,dimensionDraft} from "@/lib/cad-dimension-handles";
import CadReferenceInspector from "./CadReferenceInspector";
import CadPrecisionLab from "./CadPrecisionLab";
import CadFeatureGraph from "./CadFeatureGraph";
const KEY="orientai-native-part-v1";
export default function NativePartStudio(){
 const a=useAnalysis(),router=useRouter();
 const [documentScope,setDocumentScope]=useState(0);
 const [context,setContext]=useState<{position:ContextPosition;kind:"workspace"|FeatureMenuKind;id?:string;source:CadPart;scope:number}|null>(null);
 const [history,setHistory]=useState<CadPart[]>([DEFAULT_CAD_PART]),[index,setIndex]=useState(0);
 const [draft,setDraft]=useState<CadPart>(DEFAULT_CAD_PART),[url,setUrl]=useState<string>();
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [previewDraft,setPreviewDraft]=useState(false);
 const [sketchOpen,setSketchOpen]=useState(false);
 const [showDimensionHandles,setShowDimensionHandles]=useState(false);
 const [entityMode,setEntityMode]=useState(false);
 const [entitySketch,setEntitySketch]=useState<SketchDocument>(EMPTY_SKETCH);
 const [sketchConstraints,setSketchConstraints]=useState<Constraint[]>([]);
 const [leftOpen,setLeftOpen]=useState(true),[rightOpen,setRightOpen]=useState(true);
 const [savedSnapshot,setSavedSnapshot]=useState(JSON.stringify(cadDocument([DEFAULT_CAD_PART],0)));
 const [featureSession,setFeatureSession]=useState<FeatureSession|null>(null);
 const focus=featureSession?.id??null;
 function focusFeature(id:FeatureFocus,profile?:CadPart["profile"]){
  const switching=focus!==id||(profile!==undefined&&profile!==draft.profile);
  if(switching&&featureSessionChanged(featureSession,draft)&&!window.confirm("Keep the current feature edits in the draft and switch tools? They will remain uncommitted."))return;
  const baseline={draft,preview:previewDraft,sketch:sketchOpen};
  if(profile!==undefined&&!changeProfile(profile))return;
  if(switching||!featureSession)setFeatureSession(beginFeatureSession(id,baseline));
  setRightOpen(true);setPreviewDraft(true);setError("");
  requestAnimationFrame(()=>document.getElementById("cad-feature-inspector")?.scrollTo({top:0}));
 }
 function closeFocus(){setFeatureSession(null);}
 function cancelFocus(){
  if(featureSession){const baseline=cancelFeatureSession(featureSession);setDraft(baseline.draft);setPreviewDraft(baseline.preview);setSketchOpen(baseline.sketch);}
  closeFocus();setError("");setNotice("Focused edits cancelled. Earlier draft changes retained.");
 }
 const show=(id:FeatureFocus)=>focus===null||focus===id;
 const importInput=useRef<HTMLInputElement>(null);
 const [previewError,setPreviewError]=useState("");
 const [meshResult,setMeshResult]=useState<{part:CadPart;verification:CadMeshVerification}|null>(null);
 const current=history[index];
 const dirty=hasDraftChanges(current,draft);
 const unsaved=dirty||JSON.stringify(cadDocument(history,index))!==savedSnapshot;
 const previewing=dirty&&previewDraft;
 const displayedPart=previewing?draft:current;
 useEffect(()=>{if(!unsaved)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[unsaved]);
 let featureStates:Record<string,FeatureState>={};
 try{featureStates=cadFeatureStates(draft);}catch{}
 function toggleFeature(id:string){setDraft(p=>({...p,suppressedIds:(p.suppressedIds??[]).includes(id)?(p.suppressedIds??[]).filter(x=>x!==id):[...(p.suppressedIds??[]),id]}));setPreviewDraft(true);}
 function deleteFeature(id:string){const dependent=(draft.patterns??[]).filter(p=>p.sourceId===id);if(dependent.length&&!window.confirm("Remove this feature and its "+dependent.length+" linked pattern(s) from the draft?"))return;setDraft(p=>removeCadFeature(p,id));setPreviewDraft(true);}
 const featureToggle=(id:string)=><button type="button" aria-label={(draft.suppressedIds??[]).includes(id)?"Restore "+id:"Suppress "+id} onClick={()=>toggleFeature(id)}>{(draft.suppressedIds??[]).includes(id)?"Restore":"Suppress"}</button>;
 useEffect(()=>{
  try{const raw=localStorage.getItem(KEY);if(raw){const d=readCadDocument(JSON.parse(raw));setHistory(d.history);setIndex(d.index);setDraft(d.history[d.index]);setSavedSnapshot(JSON.stringify(d));}}
  catch{setError("Saved part could not be restored.");}
 },[]);
 useEffect(()=>{
  try{const result=verifiedCadExport(displayedPart);const next=URL.createObjectURL(new Blob([result.stl],{type:"model/stl"}));setUrl(next);setMeshResult({part:displayedPart,verification:result.verification});setPreviewError("");return()=>URL.revokeObjectURL(next); }
  catch(e){setUrl(undefined);setMeshResult(null);setPreviewError(e instanceof Error?e.message:"Cannot render part.");}
 },[displayedPart]);
 function changeProfile(profile:CadPart["profile"]):boolean{
  if(profile===draft.profile)return true;
  if(["revolve","loft","sweep"].includes(draft.profile)&&!window.confirm("Replace the current base feature with a different modeling method? The committed revision remains unchanged until regeneration."))return false;
  if(profile==="sweep"){
   if((draft.holeDiameterMm>0||(draft.holes??[]).length||(draft.surfaceFeatures??[]).length||(draft.patterns??[]).length)&&!window.confirm("Sweep uses a circular section along a path. Replace planar features in the draft?"))return false;
   setDraft(p=>({...p,profile,sweep:{...SWEEP_EXAMPLE},loft:undefined,corner:undefined,vertices:undefined,holeDiameterMm:0,holes:[],surfaceFeatures:[],patterns:[],suppressedIds:[]}));
   setSketchOpen(false);setPreviewDraft(true);return true;
  }
  if(profile==="loft"){
   if((draft.holeDiameterMm>0||(draft.holes??[]).length||(draft.surfaceFeatures??[]).length||(draft.patterns??[]).length)&&!window.confirm("Loft uses parallel sections rather than planar features. Replace these features in the draft?"))return false;
   setDraft(p=>({...p,profile,sweep:undefined,loft:{kind:LOFT_EXAMPLE.kind,sections:LOFT_EXAMPLE.sections.map(v=>({...v}))},corner:undefined,vertices:undefined,holeDiameterMm:0,holes:[],surfaceFeatures:[],patterns:[],suppressedIds:[]}));
   setSketchOpen(false);setPreviewDraft(true);return true;
  }
  if(profile==="revolve"){
   if((draft.holeDiameterMm>0||(draft.holes??[]).length||(draft.surfaceFeatures??[]).length||(draft.patterns??[]).length)&&!window.confirm("Revolve uses a radial section rather than planar features. Replace these features in the draft?"))return false;
   setDraft(p=>({...p,profile,sweep:undefined,loft:undefined,corner:undefined,vertices:REVOLVE_EXAMPLE.map(v=>({...v})),holeDiameterMm:0,holes:[],surfaceFeatures:[],patterns:[],suppressedIds:[]}));
   setSketchOpen(false);setPreviewDraft(true);
  }else{
   setDraft(p=>({...p,profile,sweep:undefined,loft:undefined,...(profile!=="rectangle"?{corner:undefined}:{}),...(p.profile==="revolve"?{vertices:undefined}:{})}));
   setPreviewDraft(true);
  }
  return true;
 }
 function apply(){
  if(!dirty)return;
  try{const result=commitFeatureDraft(history,index,draft,validateCadPart,verifiedCadExport);if(!result)return;setHistory(result.history);setIndex(result.index);setDraft(result.part);setPreviewDraft(false);closeFocus();setError("");setNotice("Feature regenerated.");}
  catch(e){setError(e instanceof Error?e.message:"Invalid feature.");}
 }
 function move(i:number){closeFocus();setIndex(i);setDraft(history[i]);setPreviewDraft(false);setError("");setNotice("");}
 async function openDocument(file:File){
  if(!window.confirm("Open this editable part and replace the current Part Studio document?"))return;
  try{if(file.size>1024*1024)throw Error("CAD document exceeds 1 MB.");const d=readCadDocument(JSON.parse(await file.text()));setDocumentScope(s=>s+1);setEntitySketch(EMPTY_SKETCH);setSketchConstraints([]);setEntityMode(false);setHistory(d.history);setIndex(d.index);setDraft(d.history[d.index]);setPreviewDraft(false);closeFocus();setError("");setNotice("Editable CAD document opened.");}
  catch(e){setError(e instanceof Error?e.message:"Cannot open CAD document.");}
 }
 function download(name:string,data:string,type:string){
  const u=URL.createObjectURL(new Blob([data],{type})),el=document.createElement("a");
  el.href=u;el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 function analyze(){
  if(!a.ready||dirty)return;
  if(unsaved&&!window.confirm("Continue to engineering analysis without saving the committed Part Studio document?"))return;
  if(a.file&&!window.confirm("Replace the current analysis part with this CAD revision? Export any existing engineering results first."))return;
  try{
   const file=new File([verifiedCadExport(current).stl],cadPartFileName(current),{type:"model/stl"});
   a.upload(file);a.update("unitScale",1);a.setProjectName(current.name);router.push("/copilot/workbench");
  }catch(e){setError(e instanceof Error?e.message:"Could not send part to analysis.");}
 }
 const buttonStyle={padding:"7px 12px",border:"1px solid #aebdca",borderRadius:4,background:"#f4f7fa",color:"#29475d"};
 const bindings:PartCommandBindings={
   regenerate:{run:apply,disabled:!dirty},
   sketch:{run:()=>setSketchOpen(v=>!v),disabled:["revolve","loft","sweep"].includes(draft.profile),pressed:sketchOpen,label:sketchOpen?"3D workspace":"Edit XY sketch"},
   extrude:{run:()=>focusFeature("cad-profile",["revolve","loft","sweep"].includes(draft.profile)?"rectangle":undefined),pressed:focus==="cad-profile"&&!["revolve","loft","sweep"].includes(draft.profile)},
   revolve:{run:()=>focusFeature("cad-profile","revolve"),pressed:focus==="cad-profile"&&draft.profile==="revolve"},
   loft:{run:()=>focusFeature("cad-profile","loft"),pressed:focus==="cad-profile"&&draft.profile==="loft"},
   sweep:{run:()=>focusFeature("cad-profile","sweep"),pressed:focus==="cad-profile"&&draft.profile==="sweep"},
   hole:{run:()=>focusFeature("cad-holes"),disabled:["revolve","loft","sweep"].includes(draft.profile),pressed:focus==="cad-holes"},
   surface:{run:()=>focusFeature("cad-surface"),disabled:["revolve","loft","sweep"].includes(draft.profile),pressed:focus==="cad-surface"},
   corners:{run:()=>focusFeature("cad-corners"),disabled:draft.profile!=="rectangle",pressed:focus==="cad-corners"},
   pattern:{run:()=>focusFeature("cad-patterns"),disabled:["revolve","loft","sweep"].includes(draft.profile),pressed:focus==="cad-patterns"},
   undo:{run:()=>move(index-1),disabled:dirty||index===0},
   redo:{run:()=>move(index+1),disabled:dirty||index===history.length-1},
   save:{run:()=>{try{const snapshot=JSON.stringify(cadDocument(history,index));localStorage.setItem(KEY,snapshot);setSavedSnapshot(snapshot);setNotice("Part saved in this browser.");}catch{setError("Browser save failed.");}},disabled:dirty},
   "export-stl":{run:()=>{try{download(cadPartFileName(current),verifiedCadExport(current).stl,"model/stl");}catch(e){setError(e instanceof Error?e.message:"CAD export failed.");}},disabled:dirty||meshResult?.part!==current},
   "export-editable":{run:()=>download(cadPartFileName(current).replace(/\.stl$/,".orientai-cad.json"),JSON.stringify(cadDocument(history,index),null,2),"application/json"),disabled:dirty},
   open:{run:()=>importInput.current?.click()},
   assembly:{run:()=>{if(unsaved&&!window.confirm("Insert this revision snapshot without saving the Part Studio document?"))return;try{sessionStorage.setItem("orientai-assembly-handoff-v1",JSON.stringify(current));router.push("/cad/assembly");}catch(e){setError(e instanceof Error?e.message:"Assembly handoff failed.");}},disabled:dirty||meshResult?.part!==current},
   analyze:{run:analyze,disabled:dirty||!a.ready||meshResult?.part!==current}
  };
 function openContext(position:ContextPosition,kind:"workspace"|FeatureMenuKind,id?:string){setContext({position,kind,id,source:draft,scope:documentScope});}
 const contextEvents=(kind:"workspace"|FeatureMenuKind,id?:string)=>({
  onContextMenu:(e:MouseEvent<HTMLElement>)=>{e.preventDefault();e.stopPropagation();openContext(menuPosition(e),kind,id);},
  onKeyDown:(e:KeyboardEvent<HTMLElement>)=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();e.stopPropagation();openContext(keyboardMenuPosition(e.currentTarget),kind,id);}}
 });
 const contextValid=context&&context.source===draft&&context.scope===documentScope;
 const contextActions=contextValid?(context.kind==="workspace"?commandContextActions(WORKSPACE_CONTEXT_COMMANDS,bindings):
  featureContextActions(context.kind,context.kind==="base"?{...bindings,extrude:{...bindings.extrude,run:()=>focusFeature("cad-profile")}}:bindings,context.id&&Object.prototype.hasOwnProperty.call(featureStates,context.id)?{
   id:context.id,suppressed:(draft.suppressedIds??[]).includes(context.id),disabled:!!focus,
   toggle:()=>{if(context.id&&!focus)toggleFeature(context.id);},
   remove:()=>{if(context.id&&!focus&&window.confirm("Delete this feature from the draft?"))deleteFeature(context.id);}
  }:undefined)):null;
 function studioShortcut(e:KeyboardEvent<HTMLElement>){
  const target=e.target;
  if(!(target instanceof Element)||!e.currentTarget.contains(target)||target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="menu"],[role="dialog"],[role="combobox"]')||document.querySelector('[role="menu"],[role="dialog"],dialog[open]'))return;
  const shortcut=matchCadShortcut(e.nativeEvent,"studio");
  if(!shortcut)return;
  const action=shortcut.action;
  if(action==="cancel-focus"){if(!featureSession)return;e.preventDefault();e.stopPropagation();cancelFocus();return;}
  if(action==="search"){e.preventDefault();e.currentTarget.querySelector<HTMLInputElement>('input[aria-label="Search CAD commands"]')?.focus();return;}
  if(action==="help"){e.preventDefault();const details=e.currentTarget.querySelector<HTMLDetailsElement>("#cad-shortcut-reference");if(details){setLeftOpen(true);details.open=true;requestAnimationFrame(()=>details.querySelector<HTMLInputElement>("input")?.focus());}return;}
  if(isCadCommandAction(action)){
   // Do not hijack native Enter/Space on a focused control; primary Enter is explicit.
   if(bindings[action].disabled){if(shortcut.primary)e.preventDefault();return;}
   e.preventDefault();e.stopPropagation();runPartCommand(action,bindings);
  }
 }
 return <main className="cadDoc" tabIndex={0} aria-label="Part Studio workspace" onKeyDown={studioShortcut}>
  {contextValid&&contextActions&&<CadContextMenu title={context.kind==="workspace"?"Workspace commands":"Feature commands"} position={context.position} actions={contextActions} onClose={()=>setContext(null)}/>}
  <CadDocumentHeader name={current.name} kind="part" dirty={unsaved} leftOpen={leftOpen} rightOpen={rightOpen} onLeft={()=>setLeftOpen(v=>!v)} onRight={()=>setRightOpen(v=>!v)}><Link href="/cad/freeshape" onClick={e=>{if(unsaved&&!window.confirm("Leave Part Studio with unsaved changes?"))e.preventDefault();}}>FreeShape CAD</Link><Link href="/cad/multi" onClick={e=>{if(unsaved&&!window.confirm("Leave Part Studio with unsaved changes?"))e.preventDefault();}}>Multi-body workspace</Link><button type="button" disabled={dirty||meshResult?.part!==current} onClick={()=>{try{const source={schema:1 as const,part:current,revision:index+1};drawingGeometry(source);if(unsaved&&!window.confirm("Create a drawing from this committed revision without saving the document?"))return;sessionStorage.setItem(DRAWING_HANDOFF,JSON.stringify(source));router.push("/cad/drawing");}catch(e){setError(e instanceof Error?e.message:"Drawing unavailable.");}}}>Create drawing</button><button type="button" disabled={dirty||meshResult?.part!==current} onClick={()=>{try{if(unsaved&&!window.confirm("Open cloud review with this committed revision without saving locally?"))return;const snapshot=readCloudSnapshot({schema:"orientai.part-review.v1",document:{schema:2,history:[current],index:0}});sessionStorage.setItem(COLLAB_HANDOFF,JSON.stringify(snapshot));router.push("/cad/collaboration");}catch(e){setError(e instanceof Error?e.message:"Review handoff failed.");}}}>Cloud review</button></CadDocumentHeader>
  <CadPartCommandBar bindings={bindings}>
   <input ref={importInput} type="file" hidden accept=".json,application/json" aria-label="Open CAD document file" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void openDocument(f);}}/>
  </CadPartCommandBar>
  <div className="cadDocBody" data-left={leftOpen} data-right={rightOpen}>
   <aside aria-label="Feature tree" className="cadTree">
    <h2 className="cadPanelHeading"><ListTree size={15}/>Features</h2><p>Origin · {draft.profile==="revolve"?"RZ plane":"XY plane"}</p><button className="cadFeatureRow" type="button" {...contextEvents("base")} onClick={()=>focusFeature("cad-profile")}><SquarePen size={15}/>Sketch 1 · {draft.profile}</button><button type="button" className="cadFeatureRow" {...contextEvents("base")} onClick={()=>focusFeature("cad-profile")}><Box size={15}/>{draft.profile==="sweep"?"Sweep 1 · "+(draft.sweep?.kind??"path"):draft.profile==="loft"?"Loft 1 · "+(draft.loft?.sections.length??0)+" sections":draft.profile==="revolve"?"Revolve 1 · 360°":"Extrude 1 · "+draft.depthMm+" mm"}</button>{draft.holeDiameterMm>0&&<div className="cadTreeFeature"><button type="button" className="cadFeatureRow" {...contextEvents("hole","center")} onClick={()=>focusFeature("cad-holes")}><CircleDot size={14}/>Centered hole · Ø {draft.holeDiameterMm} mm</button><small>{featureStates.center}</small> {featureToggle("center")}</div>}
    {draft.profile==="rectangle"&&draft.corner&&draft.corner.kind!=="none"&&<button type="button" className="cadFeatureRow" {...contextEvents("corner")} onClick={()=>focusFeature("cad-corners")}><Box size={14}/>{draft.corner.kind==="fillet"?"Corner fillet":"Corner chamfer"} · {draft.corner.sizeMm} mm</button>}
    {(draft.holes??[]).map((h,i)=><div className="cadTreeFeature" key={h.id}><button type="button" className="cadFeatureRow" {...contextEvents("hole",h.id)} onClick={()=>focusFeature("cad-holes")}><CircleDot size={14}/>Hole {i+1} · Ø {h.diameterMm} mm</button><small>{featureStates[h.id]}</small> {featureToggle(h.id)}</div>)}
    {(draft.surfaceFeatures??[]).map((f,i)=><div className="cadTreeFeature" key={f.id}><button type="button" className="cadFeatureRow" {...contextEvents("surface",f.id)} onClick={()=>focusFeature("cad-surface")}><Layers size={14}/>{f.kind==="boss"?"Boss":"Pocket"} {i+1} · Ø{f.diameterMm} × {f.heightMm} mm</button><small>{featureStates[f.id]}</small> {featureToggle(f.id)}</div>)}
    {(draft.patterns??[]).map((p,i)=><div className="cadTreeFeature" key={p.id}><button type="button" className="cadFeatureRow" {...contextEvents("pattern",p.id)} onClick={()=>focusFeature("cad-patterns")}><Layers size={14}/>{p.kind==="linear"?"Linear":p.kind==="mirror"?"Mirror":"Circular"} pattern {i+1} · {p.count} instances</button><small>{featureStates[p.id]}</small> {featureToggle(p.id)}</div>)}
    <small>Revision {index+1} of {history.length}</small>
    <CadShortcutReference bindings={bindings}/>
    <CadReferenceInspector key={documentScope} scope={String(documentScope)} history={history} index={index} draft={draft} dirty={dirty}/>
    <CadFeatureGraph key={JSON.stringify([documentScope,index,current])} part={current} dirty={dirty} onDraft={next=>{verifiedCadExport(next);closeFocus();setDraft(next);setSketchOpen(false);setPreviewDraft(true);setError("");setNotice("Feature prefix loaded as draft. Regenerate to commit or discard to restore the full revision.");}}/>
    {process.env.NEXT_PUBLIC_EXPERIMENTAL_PRECISION==="1"&&<CadPrecisionLab key={JSON.stringify([documentScope,index,current,dirty,meshResult?.part===current])} part={current} disabled={dirty||meshResult?.part!==current}/> }
    <details className="cadEvidence"><summary>Revision & engineering studies</summary><CadRevisionComparison history={history} index={index} onLoadDraft={(next,source)=>{if(source!==current){setError("The committed revision changed. Re-run the design experiment.");return;}if(dirty&&!window.confirm("Replace the existing uncommitted draft with this screened variant?"))return;closeFocus();setDraft(next);setSketchOpen(false);setPreviewDraft(true);setError("");setNotice("Screened variant loaded into draft. Review functional dimensions and regenerate to commit.");}}/></details>
   </aside>
   <section aria-label="CAD graphics viewport" className="cadCanvas" onContextMenu={e=>{if(sketchOpen||!(e.target instanceof HTMLCanvasElement))return;e.preventDefault();openContext(menuPosition(e),"workspace");}}>
    <div className="cadSelectionBar"><button type="button" aria-haspopup="menu" onClick={e=>openContext(keyboardMenuPosition(e.currentTarget),"workspace")}>Workspace actions</button></div>
    {sketchOpen&&draft.profile!=="revolve"&&draft.profile!=="loft"&&draft.profile!=="sweep"?<><section aria-label="Interactive XY sketch modes" className="cadSelectionBar"><button type="button" aria-pressed={!entityMode} onClick={()=>setEntityMode(false)}>Profile sketch</button><button type="button" aria-pressed={entityMode} onClick={()=>setEntityMode(true)}>Entity sketch</button></section>{entityMode?<CadEntitySketchEditor sketch={entitySketch} onSketch={setEntitySketch} constraints={sketchConstraints} onConstraints={setSketchConstraints} onApply={patch=>{const next=sketchExtrusionDraft(draft,patch);verifiedCadExport(next);if((draft.holeDiameterMm>0||(draft.holes??[]).length||(draft.surfaceFeatures??[]).length||(draft.patterns??[]).length||draft.corner?.kind&&draft.corner.kind!=="none")&&!window.confirm("Replace the base with this sketch extrusion? Existing downstream holes, surface features, corner treatments and patterns will be replaced in the draft. The committed revision is retained."))return;setDraft(next);setPreviewDraft(true);setNotice("Verified sketch region loaded as a draft. Review and regenerate to commit.");}}/>:<CadSketchEditor part={draft} onChange={patch=>{setDraft(p=>patch.holeDiameterMm===0?{...removeCadFeature(p,"center"),...patch}:{...p,...patch,...(patch.profile&&patch.profile!=="rectangle"?{corner:undefined}:{})});setPreviewDraft(true);setNotice("Sketch updated. Regenerate to commit.");}}/>}</>:<>
    {previewing&&<p role="status" style={{margin:0,padding:8,background:"#fff0cd"}}>Draft preview only — committed revision unchanged.</p>}
    {previewError&&<p role="alert">{previewError}</p>}
    {meshResult?.part===displayedPart&&<div role="status" style={{padding:"6px 10px",fontSize:12,background:"#f6f8fb"}}>Geometry check passed · {meshResult.verification.mesh.triangles.toLocaleString()} triangles · single closed, consistently oriented shell · nominal volume deviation {(meshResult.verification.relativeVolumeError*100).toFixed(3)}%. Not a manufacturing or structural approval.</div>}
    {dimensionHandles(draft).length>0&&<div className="cadSelectionBar"><button type="button" aria-pressed={showDimensionHandles} disabled={!!focus||dirty&&!previewing} onClick={()=>setShowDimensionHandles(v=>!v)}>Dimension handles</button>{showDimensionHandles&&<small>Drag a handle along its projected axis; release to preview the draft. Regenerate to commit.</small>}</div>}
    {url&&meshResult?.part===displayedPart&&<CadSelectionViewport key={url} url={url} handles={showDimensionHandles&&!focus&&(!dirty||previewing)?dimensionHandles(displayedPart):[]} onDimensionEdit={(key,value)=>{try{const next=dimensionDraft(draft,key,value);verifiedCadExport(next);setDraft(next);setPreviewDraft(true);setError("");setNotice("Viewport dimension updated. Regenerate to commit.");}catch(e){setError(e instanceof Error?e.message:"Invalid viewport dimension.");}}}/>} 
    </>}
   </section>
   <section id="cad-feature-inspector" aria-label="Feature properties" className="cadInspector">
    <h2 className="cadPanelHeading">{focus?featureTitles[focus]:"Feature properties"}</h2>
    {focus&&<div className="cadFocusContext"><span>Focused feature · {previewing?"draft preview":"review parameters"}</span><button type="button" onClick={()=>{if(!featureSessionChanged(featureSession,draft)||window.confirm("Keep focused edits in the uncommitted draft and return to all properties?"))closeFocus();}}>All properties</button><small>Apply commits the entire reviewed draft. Cancel restores the draft from before focused editing began.</small></div>}
    <form onSubmit={e=>{e.preventDefault();apply();}} style={{display:"grid",gap:12}}>
     {!focus&&<label>Part name<input style={{width:"100%"}} value={draft.name} maxLength={80} onChange={e=>setDraft(p=>({...p,name:e.target.value}))}/></label>}
     {show("cad-profile")&&<label id="cad-profile">Sketch profile<select style={{width:"100%"}} value={draft.profile} onChange={e=>changeProfile(e.target.value as CadPart["profile"])}><option value="rectangle">Rectangle</option><option value="circle">Circle</option><option value="polygon">Custom polygon</option><option value="revolve">Revolve (radial section)</option><option value="loft">Loft (parallel sections)</option><option value="sweep">Sweep (circular section)</option></select></label>}
     {draft.profile!=="revolve"&&draft.profile!=="loft"&&draft.profile!=="sweep"&&<>
     {([...(draft.profile==="rectangle"?[["widthMm","Width (mm)"],["lengthMm","Length (mm)"]]:draft.profile==="circle"?[["diameterMm","Diameter (mm)"]]:[]),["depthMm","Extrusion depth (mm)"],["holeDiameterMm","Centered hole diameter (mm)"]] as const).filter(([key])=>show(key==="holeDiameterMm"?"cad-holes":"cad-profile")).map(([key,label])=><label key={key}>{label}<input style={{width:"100%"}} type="number" step="any" min={key==="holeDiameterMm"?0:.1} max={2000} value={draft[key as "widthMm"|"lengthMm"|"diameterMm"|"depthMm"|"holeDiameterMm"]} onChange={e=>{const n=Number(e.target.value);if(key==="holeDiameterMm"&&n===0&&draft.holeDiameterMm>0)deleteFeature("center");else setDraft(p=>({...p,[key]:n}));}}/></label>)}
     {draft.profile==="rectangle"&&show("cad-corners")&&<fieldset id="cad-corners" style={{display:"grid",gap:6,border:"1px solid #aebdca"}}><legend>Vertical edge treatment</legend>
      <label>Corner treatment<select style={{width:"100%"}} value={draft.corner?.kind??"none"} onChange={e=>{const kind=e.target.value as CadCorner["kind"];setDraft(p=>({...p,corner:{kind,sizeMm:kind==="none"?0:Math.min(2,Math.min(p.widthMm,p.lengthMm)/4)}}));setPreviewDraft(true);}}><option value="none">Square corners</option><option value="fillet">Round all four corners</option><option value="chamfer">Chamfer all four corners</option></select></label>
      {draft.corner&&draft.corner.kind!=="none"&&<label>{draft.corner.kind==="fillet"?"Corner radius (mm)":"Chamfer setback (mm)"}<input aria-label="Corner treatment size" style={{width:"100%"}} type="number" min={.1} step="any" value={draft.corner.sizeMm} onChange={e=>{const sizeMm=Number(e.target.value);setDraft(p=>({...p,corner:{kind:p.corner?.kind??"fillet",sizeMm}}));setPreviewDraft(true);}}/></label>}
      <small>Changes the four vertical edges along the entire extrusion. Top and bottom edge rounding is not supported.</small>
     </fieldset>}
     {draft.profile==="polygon"&&show("cad-profile")&&<fieldset style={{display:"grid",gap:6,border:"1px solid #aebdca"}}><legend>Outline vertices (mm)</legend>
      {(draft.vertices??[]).map((v,i)=><div key={i} style={{display:"flex",gap:4}}>{(["xMm","yMm"] as const).map(k=><label key={k} style={{flex:1,minWidth:0}}>{i+1} {k==="xMm"?"X":"Y"}<input type="number" step="any" aria-label={`Vertex ${i+1} ${k}`} style={{width:"100%"}} value={v[k]} onChange={e=>{const n=Number(e.target.value);setDraft(p=>({...p,vertices:(p.vertices??[]).map((q,j)=>j===i?{...q,[k]:n}:q)}));}}/></label>)}</div>)}
      <button type="button" onClick={()=>setSketchOpen(true)}>Draw outline in XY sketch</button>
      <small>Use the Polygon tool to add vertices and close the outline. Coordinates are editable here.</small>
     </fieldset>}
     {show("cad-holes")&&<fieldset id="cad-holes" style={{display:"grid",gap:8,border:"1px solid #aebdca"}}><legend>Additional through-holes</legend>
      {(draft.holes??[]).map((h,i)=><div key={h.id} style={{display:"grid",gap:4,borderBottom:"1px solid #cbd5df",paddingBottom:8}}>
       <strong>Hole {i+1}</strong>
       {(["xMm","yMm","diameterMm"] as const).map(k=><label key={k}>{k==="xMm"?"X center (mm)":k==="yMm"?"Y center (mm)":"Diameter (mm)"}<input aria-label={`Hole ${i+1} ${k}`} type="number" step="any" style={{width:"100%"}} value={h[k]} onChange={e=>{const n=Number(e.target.value);setDraft(p=>({...p,holes:(p.holes??[]).map(v=>v.id===h.id?{...v,[k]:n}:v)}));}}/></label>)}
       <button type="button" onClick={()=>deleteFeature(h.id)}>Remove hole {i+1}</button>
      </div>)}
      <button type="button" disabled={(draft.holes??[]).length>=32} onClick={()=>{const id=crypto.randomUUID();setDraft(p=>({...p,holes:[...(p.holes??[]),{id,xMm:0,yMm:0,diameterMm:Math.min(5,(p.profile==="rectangle"?Math.min(p.widthMm,p.lengthMm):p.diameterMm)/4)}]}));}}>Add positioned hole</button>
      <small>Each hole must fit entirely inside the profile without touching any other hole. Adjust coordinates before regeneration.</small>
     </fieldset>}
     {show("cad-surface")&&<fieldset id="cad-surface" style={{display:"grid",gap:8,border:"1px solid #aebdca"}}><legend>Top-face features</legend>
      {(draft.surfaceFeatures??[]).map((f,i)=><div key={f.id} style={{display:"grid",gap:4,borderBottom:"1px solid #cbd5df",paddingBottom:8}}>
       <strong>{f.kind==="boss"?"Additive boss":"Blind pocket"} {i+1}</strong>
       {(["xMm","yMm","diameterMm","heightMm"] as const).map(k=><label key={k}>{k==="xMm"?"X center (mm)":k==="yMm"?"Y center (mm)":k==="diameterMm"?"Diameter (mm)":f.kind==="boss"?"Height (mm)":"Cut depth (mm)"}<input aria-label={`Surface feature ${i+1} ${k}`} type="number" step="any" style={{width:"100%"}} value={f[k]} onChange={e=>{const n=Number(e.target.value);setDraft(p=>({...p,surfaceFeatures:(p.surfaceFeatures??[]).map(v=>v.id===f.id?{...v,[k]:n}:v)}));}}/></label>)}
       <button type="button" onClick={()=>deleteFeature(f.id)}>Remove feature {i+1}</button>
      </div>)}
      {(["boss","pocket"] as const).map(kind=><button key={kind} type="button" disabled={(draft.surfaceFeatures??[]).length>=16} onClick={()=>{const id=crypto.randomUUID();setDraft(p=>({...p,surfaceFeatures:[...(p.surfaceFeatures??[]),{id,kind,xMm:0,yMm:0,diameterMm:5,heightMm:kind==="boss"?4:p.depthMm/2}]}));}}>{kind==="boss"?"Add circular boss":"Add blind pocket"}</button>)}
      <small>Features are anchored to the base top face and cannot overlap other features. Pockets must leave a solid floor.</small>
     </fieldset>}
     {show("cad-patterns")&&<div id="cad-patterns"><CadPatternEditor part={draft} onChange={patterns=>{setDraft(p=>({...p,patterns,suppressedIds:(p.suppressedIds??[]).filter(id=>!(p.patterns??[]).some(x=>x.id===id)||patterns.some(x=>x.id===id))}));setPreviewDraft(true);}}/></div>}
     </>}
     {draft.profile==="revolve"&&show("cad-profile")&&<fieldset style={{display:"grid",gap:6,border:"1px solid #aebdca"}}><legend>Radial section (R, Z in mm)</legend>
      <small>Enter the closed section boundary in order. Radius zero touches the axis. Do not repeat the first vertex.</small>
      {(draft.vertices??[]).map((v,i)=><div key={i} style={{display:"flex",gap:4,alignItems:"end"}}>{(["xMm","yMm"] as const).map(k=><label key={k} style={{flex:1,minWidth:0}}>{i+1} {k==="xMm"?"R":"Z"}<input type="number" min={0} max={1000} step="any" aria-label={`Revolve vertex ${i+1} ${k==="xMm"?"radius":"Z"}`} style={{width:"100%"}} value={v[k]} onChange={e=>{const n=Number(e.target.value);setDraft(p=>({...p,vertices:(p.vertices??[]).map((q,j)=>j===i?{...q,[k]:n}:q)}));setPreviewDraft(true);}}/></label>)}<button type="button" disabled={(draft.vertices??[]).length<=3} onClick={()=>setDraft(p=>({...p,vertices:(p.vertices??[]).filter((_,j)=>j!==i)}))}>Remove</button></div>)}
      <button type="button" disabled={(draft.vertices??[]).length>=64} onClick={()=>setDraft(p=>({...p,vertices:[...(p.vertices??[]),{xMm:0,yMm:0}]}))}>Add radial vertex</button>
      <button type="button" onClick={()=>setDraft(p=>({...p,vertices:REVOLVE_EXAMPLE.map(v=>({...v}))}))}>Stepped shaft example</button>
      <small>Full 360° revolution only. Planar holes, bosses, pockets and patterns are unavailable in this mode; describe the bore or steps directly in the radial section.</small>
     </fieldset>}
     {draft.profile==="loft"&&draft.loft&&show("cad-profile")&&<CadLoftEditor loft={draft.loft} onChange={loft=>{setDraft(p=>({...p,loft}));setPreviewDraft(true);}}/>}
     {draft.profile==="sweep"&&draft.sweep&&show("cad-profile")&&<CadSweepEditor sweep={draft.sweep} onChange={sweep=>{setDraft(p=>({...p,sweep}));setPreviewDraft(true);}}/>}
     <CadFeatureActions focus={focus} dirty={dirty} previewing={previewing} previewState={!previewing?"committed":meshResult?.part===draft?"valid":previewError?"invalid":"pending"} onCancel={cancelFocus} onPreview={()=>setPreviewDraft(v=>!v)} onDiscard={()=>{if(!window.confirm("Discard all uncommitted draft changes?"))return;setDraft(current);setPreviewDraft(false);closeFocus();setError("");}}/>
    </form>
    {!focus&&<p style={{fontSize:12}}>Zero hole diameter disables the hole. All dimensions are millimeters. This first CAD implementation generates tessellated solid geometry, not a precise B-rep or STEP model.</p>}
    {dirty&&<p role="status">Unapplied changes. Regenerate before export or analysis.</p>}
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    {!focus&&<details className="cadEvidence"><summary>AI design assistant</summary><CadAssistant current={draft} onDraft={part=>{verifiedCadExport(part);setDraft(part);setPreviewDraft(true);setNotice("Verified command transaction loaded. Review the draft preview and regenerate to apply.");setError("");}}/></details>}
   </section>
  </div>
  <CadDocumentTabs kind="part" dirty={unsaved} status={dirty?"Uncommitted draft":unsaved?"Committed · not saved":`Revision ${index+1} · ${meshResult?.part===current?"Geometry checked":"Review geometry"}`}/>
 </main>;
}

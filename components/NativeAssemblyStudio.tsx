"use client";
import {useEffect,useRef,useState} from "react";
import dynamic from "next/dynamic";
import {Box,Boxes,FolderOpen,Save,Download,RefreshCw,ListTree,Move} from "lucide-react";
import {CadDocumentHeader,CadDocumentTabs} from "./CadDocumentChrome";
import {DEFAULT_CAD_PART,readCadDocument,validateCadPart,type CadPart} from "@/lib/native-cad-part";
import {EMPTY_ASSEMBLY,ASSEMBLY_MAX_COMPONENTS,readAssembly,moveAssemblyComponent,prepareAssembly,type AssemblyDocument} from "@/lib/native-cad-assembly";
import {mateKindLabel} from "@/lib/assembly-mates";
import type {Axis3} from "@/lib/assembly-placement";
import ViewerErrorBoundary from "./ViewerErrorBoundary";
import AssemblyMateEditor from "./AssemblyMateEditor";
const AssemblyViewport=dynamic(()=>import("./AssemblyViewport"),{ssr:false});
const KEY="orientai-native-assembly-v1",HANDOFF="orientai-assembly-handoff-v1";
const button={padding:"7px 12px",border:"1px solid #aebdca",borderRadius:4,background:"#f4f7fa",color:"#29475d"};
export default function NativeAssemblyStudio(){
 const [leftOpen,setLeftOpen]=useState(true),[rightOpen,setRightOpen]=useState(true);
 const [savedSnapshot,setSavedSnapshot]=useState(JSON.stringify(EMPTY_ASSEMBLY));
 const [doc,setDoc]=useState<AssemblyDocument>(EMPTY_ASSEMBLY),[selected,setSelected]=useState<string|null>(null);
 const [prepared,setPrepared]=useState<{source:AssemblyDocument;result:ReturnType<typeof prepareAssembly>}|null>(null);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [pending,setPending]=useState<CadPart|null>(null);
 const partInput=useRef<HTMLInputElement>(null),assemblyInput=useRef<HTMLInputElement>(null);
 const component=doc.components.find(c=>c.id===selected);
 const constrained=!!doc.mates?.some(m=>m.movingId===selected);
 const referenced=!!doc.mates?.some(m=>m.referenceId===selected);
 useEffect(()=>{try{
  const raw=localStorage.getItem(KEY);
  if(raw){const saved=readAssembly(JSON.parse(raw));setDoc(saved);setSavedSnapshot(JSON.stringify(saved));setSelected(saved.components[0]?.id??null);}
  const handoff=sessionStorage.getItem(HANDOFF);if(handoff)setPending(validateCadPart(JSON.parse(handoff)));
 }catch(e){setError(e instanceof Error?e.message:"Could not restore assembly.");}},[]);
 const current=prepared?.source===doc?prepared.result:null;
 function add(part:CadPart){
  try{
   if(doc.components.length>=ASSEMBLY_MAX_COMPONENTS)throw Error("Assembly component limit reached.");
   const id=crypto.randomUUID();
   const next=readAssembly({...doc,components:[...doc.components,{id,name:part.name,part,placement:{translationMm:[0,0,0],rotationDeg:[0,0,0]},fixed:doc.components.length===0}]});
   setDoc(next);setSelected(id);setError("");setNotice("Component inserted at assembly origin. Review placement before screening.");return true;
  }catch(e){setError(e instanceof Error?e.message:"Could not add component.");return false;}
 }
 function changeAxis(kind:"translationMm"|"rotationDeg",axis:number,value:number){
  if(!component)return;
  try{const tuple=[...component.placement[kind]] as Axis3;tuple[axis]=value;setDoc(moveAssemblyComponent(doc,component.id,{...component.placement,[kind]:tuple}));setError("");}
  catch(e){setError(e instanceof Error?e.message:"Invalid placement.");}
 }
 async function importPart(file:File){
  try{if(file.size>1024*1024)throw Error("Part document exceeds 1 MB.");const d=readCadDocument(JSON.parse(await file.text()));add(d.history[d.index]);}
  catch(e){setError(e instanceof Error?e.message:"Invalid editable part.");}
 }
 async function importAssembly(file:File){
  if(!window.confirm("Replace the current assembly with the imported document?"))return;
  try{if(file.size>2*1024*1024)throw Error("Assembly document exceeds 2 MB.");const next=readAssembly(JSON.parse(await file.text()));setDoc(next);setSelected(next.components[0]?.id??null);setError("");setNotice("Assembly opened.");}
  catch(e){setError(e instanceof Error?e.message:"Invalid assembly document.");}
 }
 function save(){try{const text=JSON.stringify(readAssembly(doc));if(text.length>2*1024*1024)throw Error("Assembly document exceeds 2 MB.");localStorage.setItem(KEY,text);setSavedSnapshot(JSON.stringify(doc));setNotice("Assembly saved in this browser.");setError("");}catch(e){setError(e instanceof Error?e.message:"Save failed.");}}
 function download(name:string,value:unknown){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function screen(){
  try{const result=prepareAssembly(doc);setDoc(result.solvedDocument);setPrepared({source:result.solvedDocument,result});setError("");setNotice("Assembly preview and bounding-box screening updated.");}
  catch(e){setPrepared(null);setError(e instanceof Error?e.message:"Assembly screening failed.");}
 }
 return <main className="cadDoc">
  <CadDocumentHeader name={doc.name} kind="assembly" dirty={JSON.stringify(doc)!==savedSnapshot} leftOpen={leftOpen} rightOpen={rightOpen} onLeft={()=>setLeftOpen(v=>!v)} onRight={()=>setRightOpen(v=>!v)}/>
  <nav className="cadCommandBar" aria-label="Assembly commands">
   <button style={button} onClick={()=>partInput.current?.click()} disabled={doc.components.length>=ASSEMBLY_MAX_COMPONENTS}><Boxes size={16}/>Insert editable part</button>
   <button style={button} onClick={()=>add({...DEFAULT_CAD_PART,name:"Example block"})} disabled={doc.components.length>=ASSEMBLY_MAX_COMPONENTS}><Box size={16}/>Insert example block</button><span className="cadCommandDivider"/>
   <button style={button} onClick={()=>assemblyInput.current?.click()}><FolderOpen size={15}/>Open assembly</button><button style={button} onClick={save}><Save size={15}/>Save assembly</button>
   <button style={button} onClick={()=>download("orientai-assembly.json",doc)}><Download size={15}/>Export assembly</button><span className="cadCommandDivider"/>
   <button className="cadPrimary" style={button} onClick={screen} disabled={!doc.components.length}><RefreshCw size={15}/>Regenerate and screen</button>
   <input hidden type="file" accept=".json,application/json" ref={partInput} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void importPart(f);}}/>
   <input hidden type="file" accept=".json,application/json" ref={assemblyInput} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void importAssembly(f);}}/>
  </nav>
  {pending&&<div style={{padding:10,background:"#fff0cd"}}>Committed part ready: {pending.name} <button style={button} disabled={doc.components.length>=ASSEMBLY_MAX_COMPONENTS} onClick={()=>{if(add(pending)){sessionStorage.removeItem(HANDOFF);setPending(null);}}}>Insert snapshot</button> <button style={button} onClick={()=>{sessionStorage.removeItem(HANDOFF);setPending(null);}}>Dismiss</button></div>}
  <div className="cadDocBody" data-left={leftOpen} data-right={rightOpen}>
   <aside className="cadTree" aria-label="Assembly component tree"><h2 className="cadPanelHeading"><ListTree size={15}/>Instances</h2>
    <label>Assembly name<input style={{width:"100%"}} maxLength={80} value={doc.name} onChange={e=>setDoc(p=>({...p,name:e.target.value}))}/></label>
    <p><strong>Components ({doc.components.length}/{ASSEMBLY_MAX_COMPONENTS})</strong></p>
    {doc.components.map(c=><button key={c.id} aria-pressed={c.id===selected} style={{...button,display:"block",width:"100%",marginBottom:5,textAlign:"left",background:c.id===selected?"#c8deed":"#f4f7fa"}} onClick={()=>setSelected(c.id)}>{c.fixed?"Fixed · ":""}{c.name}</button>)}
    {component&&<><button style={button} disabled={constrained||referenced} title={constrained||referenced?"Remove dependent mates first":undefined} onClick={()=>setDoc(p=>({...p,components:p.components.map(c=>c.id===component.id?{...c,fixed:!c.fixed}:c)}))}>{component.fixed?"Unlock component":"Fix component"}</button> <button style={button} onClick={()=>{if(window.confirm("Remove this component instance and all associated mates?")){setDoc(p=>({...p,components:p.components.filter(c=>c.id!==component.id),mates:p.mates?.filter(m=>m.movingId!==component.id&&m.referenceId!==component.id)}));setSelected(null);}}}>Remove</button></>}
    <h2 className="cadPanelHeading" style={{marginTop:20}}>Mate features ({doc.mates?.length??0})</h2>
    {(doc.mates??[]).map(m=><button type="button" className="cadFeatureRow" key={m.id} onClick={()=>{setSelected(m.movingId);setRightOpen(true);}}><Move size={15}/>{mateKindLabel(m.kind)} · {doc.components.find(c=>c.id===m.movingId)?.name}</button>)}
   </aside>
   <section aria-label="Assembly graphics viewport" className="cadCanvas">
    {current?<ViewerErrorBoundary><AssemblyViewport prepared={current} selected={selected} onSelect={setSelected}/></ViewerErrorBoundary>:<div style={{display:"grid",placeItems:"center",height:"100%",padding:20,textAlign:"center"}}>{doc.components.length?"Regenerate and screen to display the current placement. Previous results have been withheld.":"Insert an editable part or example block to begin."}</div>}
   </section>
   <section className="cadInspector" aria-label="Placement and interference review">
    <h2 className="cadPanelHeading">Component placement</h2>
    {component?<><p>{component.name}</p><label>Instance name<input style={{width:"100%"}} value={component.name} maxLength={80} onChange={e=>setDoc(p=>({...p,components:p.components.map(c=>c.id===component.id?{...c,name:e.target.value}:c)}))}/></label>
     {(["translationMm","rotationDeg"] as const).map(kind=><fieldset key={kind} disabled={component.fixed||constrained} style={{display:"grid",gap:4,minWidth:0}}><legend>{kind==="translationMm"?"Translation (mm)":"XYZ Euler rotation (°)"}</legend>{["X","Y","Z"].map((axis,i)=><label key={axis}>{axis}<input type="number" step="any" style={{width:"100%"}} value={component.placement[kind][i]} onChange={e=>{if(e.target.value!=="")changeAxis(kind,i,Number(e.target.value));}}/></label>)}</fieldset>)}
    </>:<p>Select a component to edit its rigid placement.</p>}
    <p style={{fontSize:12}}>Parts are independent snapshots. Fixed means editor-locked, not a physical fixture. Coordinate mates use fixed references, not automatically inferred CAD faces.</p>
    <AssemblyMateEditor key={selected??"none"} doc={doc} selected={selected} onChange={next=>{setDoc(next);setError("");setNotice("Mate updated. Regenerate and screen to review the new assembly.");}} onPose={next=>{const result=prepareAssembly(next);setDoc(result.solvedDocument);setPrepared({source:result.solvedDocument,result});setError("");setNotice("Joint pose solved and bounding boxes screened. No continuous collision claim.");}}/>
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    {current&&<><strong>Mate verification</strong>{current.mateEvidence.length?current.mateEvidence.map(m=><div key={m.mateId} style={{fontSize:12}}>Point residual {m.residualMm.toExponential(2)} mm{m.axisResidual===null?"":" · axis residual "+m.axisResidual.toExponential(2)} · {m.remainingDegreesOfFreedom} mathematical DOF remaining</div>):<small>No coordinate mates.</small>}<strong>Bounding-box interference screen</strong><p>{current.totalTriangles} triangles · {current.pairs.length} pairs</p>{current.pairs.map(p=><div key={p.aId+":"+p.bId} style={{borderTop:"1px solid #aebdca",padding:"6px 0",fontSize:12}}><b>{doc.components.find(c=>c.id===p.aId)?.name} / {doc.components.find(c=>c.id===p.bId)?.name}</b><div>{p.status.replaceAll("-"," ")}</div><div>Bounding-box gap {p.gapMm.toFixed(3)} mm</div><div>Box overlap volume {p.overlapBoxVolumeMm3.toFixed(3)} mm³</div></div>)}<small>{current.limitation}</small><p><button style={button} onClick={()=>download("orientai-assembly-screen.json",{schema:1,document:doc,components:current.components.map(({positions,...v})=>v),pairs:current.pairs,mates:current.mateEvidence,bounds:current.bounds,limitation:current.limitation})}>Export screen evidence</button></p></>}
   </section>
  </div>
  <CadDocumentTabs kind="assembly" dirty={JSON.stringify(doc)!==savedSnapshot} status={current?"Screen updated":doc.components.length?"Regeneration required":"Empty assembly"}/>
 </main>;
}

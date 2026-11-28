"use client";
import {useState} from "react";
import CadPreflightComparison from "./CadPreflightComparison";
import CadServiceComparison from "./CadServiceComparison";
import CadThermoelasticComparison from "./CadThermoelasticComparison";
import type {CadPart} from "@/lib/native-cad-part";
import {compareCadRevisions,cadRevisionEvidence} from "@/lib/cad-revision-evidence";
type Comparison=Awaited<ReturnType<typeof compareCadRevisions>>;
function save(name:string,data:unknown){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
 const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function CadRevisionComparison({history,index,onLoadDraft}:{history:CadPart[];index:number;onLoadDraft:(next:CadPart,source:CadPart)=>void}){
 const [baseline,setBaseline]=useState(Math.max(0,index-1));
 const [result,setResult]=useState<{history:CadPart[];index:number;baseline:number;comparison:Comparison}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const selected=Math.min(baseline,history.length-1);
 const comparison=result?.history===history&&result.index===index&&result.baseline===selected?result.comparison:null;
 async function compare(){
  setBusy(true);setError("");setResult(null);
  try{const comparison=await compareCadRevisions(history[selected],history[index]);setResult({history,index,baseline:selected,comparison});}
  catch(e){setError(e instanceof Error?e.message:"Revision comparison failed.");}
  finally{setBusy(false);}
 }
 async function evidence(){
  setBusy(true);setError("");
  try{const result=await cadRevisionEvidence(history[index]);save("orientai-revision-"+(index+1)+"-evidence.json",{revision:index+1,...result});}
  catch(e){setError(e instanceof Error?e.message:"Evidence export failed.");}
  finally{setBusy(false);}
 }
 return <section aria-label="CAD revision evidence" style={{display:"grid",gap:8,borderTop:"1px solid #aebdca",marginTop:16,paddingTop:12}}>
  <strong>Revision evidence</strong>
  <small>Committed revision {index+1}. Geometry metrics only; no manufacturing prediction.</small>
  <button type="button" disabled={busy} onClick={()=>void evidence()}>Export current geometry evidence</button>
  <label>Compare with revision<select style={{width:"100%"}} value={selected} disabled={busy} onChange={e=>setBaseline(Number(e.target.value))}>{history.map((p,i)=><option key={i} value={i}>{i+1} · {p.name}</option>)}</select></label>
  <button type="button" disabled={busy||selected===index} onClick={()=>void compare()}>{busy?"Verifying…":"Compare committed revisions"}</button>
  {error&&<p role="alert">{error}</p>}
  {comparison&&<div role="status" style={{fontSize:12,display:"grid",gap:6}}>
   <div>Nominal volume: {comparison.before.nominalVolumeMm3.toFixed(2)} → {comparison.after.nominalVolumeMm3.toFixed(2)} mm³</div>
   <div>Volume change: {comparison.delta.volumePercent.toFixed(2)}%</div>
   <div>Mesh surface area: {comparison.before.surfaceAreaMm2.toFixed(2)} → {comparison.after.surfaceAreaMm2.toFixed(2)} mm²</div>
   <div>Identical STL bytes: {comparison.sameGeometry?"Yes":"No"}</div>
   <button type="button" onClick={()=>save("orientai-revision-comparison.json",{baselineRevision:selected+1,candidateRevision:index+1,...comparison})}>Export comparison evidence</button>
  </div>}
  <CadPreflightComparison key={selected+":"+index} baseline={history[selected]} candidate={history[index]} baselineIndex={selected} candidateIndex={index} onLoadDraft={onLoadDraft}/>
  <CadServiceComparison key={"service:"+selected+":"+index} baseline={history[selected]} candidate={history[index]} baselineIndex={selected} candidateIndex={index}/>
  <CadThermoelasticComparison key={"thermoelastic:"+selected+":"+index} baseline={history[selected]} candidate={history[index]} baselineIndex={selected} candidateIndex={index}/>
 </section>;
}

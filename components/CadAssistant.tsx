"use client";
import {useEffect,useState} from "react";
import {validateCadProposal,type CadProposal} from "@/lib/cad-proposal";
import {createCadCommandPlan,executeCadCommandPlan,localCadCommandSequence,commandLabel} from "@/lib/cad-command-plan";
import {cadPartMetrics,type CadPart} from "@/lib/native-cad-part";
export default function CadAssistant({current,onDraft}:{current:CadPart;onDraft:(part:CadPart)=>void}){
 const [prompt,setPrompt]=useState(""),[proposal,setProposal]=useState<CadProposal|null>(null);
 const [enabled,setEnabled]=useState(false),[external,setExternal]=useState(false),[approved,setApproved]=useState(false),[token,setToken]=useState("");
 const [allowDestructive,setAllowDestructive]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let alive=true;fetch("/api/cad-assistant",{cache:"no-store"}).then(r=>r.json()).then(x=>{if(alive)setEnabled(x.enabled===true);}).catch(()=>{});return()=>{alive=false;};},[]);
 const base=JSON.stringify(current);
 const [proposalBase,setProposalBase]=useState("");
 let plan:ReturnType<typeof createCadCommandPlan>|null=null;
 let comparison:{before:number;after:number}|null=null;
 if(proposal?.part&&proposalBase===base){try{plan=createCadCommandPlan(current,proposal.part);comparison={before:cadPartMetrics(current).volumeMm3,after:cadPartMetrics(proposal.part).volumeMm3};}catch{}}
 async function propose(){
  if(busy||!prompt.trim())return;
  setBusy(true);setProposal(null);setAllowDestructive(false);setError("");
  try{
   let result:CadProposal;
   if(external){
    if(!enabled||!approved||!token.trim())throw Error("Approve sharing and enter the configured CAD access token.");
    const res=await fetch("/api/cad-assistant",{method:"POST",headers:{"Content-Type":"application/json","x-cad-access-token":token},body:JSON.stringify({prompt,current,approved:true})});
    const data=await res.json();if(!res.ok)throw Error(data.error??"OpenAI proposal failed.");
    result=validateCadProposal(data);
   }else result=localCadCommandSequence(prompt,current);
   setProposal(result);setProposalBase(base);
  }catch(e){setError(e instanceof Error?e.message:"Unable to propose a part.");}
  finally{setBusy(false);}
 }
 return <section aria-label="CAD design assistant" style={{borderTop:"1px solid #aebdca",marginTop:20,paddingTop:12,display:"grid",gap:8}}>
  <h3 style={{margin:0,fontSize:16}}>CAD design assistant</h3>
  <p style={{fontSize:12,margin:0}}>Describe a new part or edit. Local mode accepts up to eight explicit commands separated by semicolons or new lines. Model proposals are converted to a reviewable transaction; no arbitrary code is executed.</p>
  <textarea aria-label="Describe your CAD design" rows={4} maxLength={1500} value={prompt} disabled={busy} onChange={e=>{setPrompt(e.target.value);setProposal(null);}} placeholder="Make a plate 40 x 30 x 8 mm with a 5 mm centered hole"/>
  <label><input type="checkbox" checked={external} disabled={!enabled||busy} onChange={e=>{setExternal(e.target.checked);setProposal(null);setApproved(false);}}/> Use OpenAI model</label>
  {!enabled&&<small>OpenAI connection not configured. Local dimension commands are available.</small>}
  {external&&<>
   <label>CAD access token<input aria-label="CAD access token" type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/></label>
   <label><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/> I approve sending this description and current editable dimensions to OpenAI. No STL or documents are included. Do not enter proprietary or restricted information.</label>
  </>}
  <button type="button" disabled={busy||!prompt.trim()||(external&&(!approved||!token.trim()))} onClick={()=>void propose()}>{busy?"Generating proposal…":"Propose CAD design"}</button>
  {error&&<p role="alert">{error}</p>}
  {proposal&&<div role="status">
   <p>{proposal.message}</p>
   {proposal.part&&<><dl style={{fontSize:12}}>
    <dt>Profile</dt><dd>{proposal.part.profile}</dd>
    <dt>Dimensions</dt><dd>{proposal.part.profile==="sweep"?"Ø "+(proposal.part.sweep?.diameterMm??0):proposal.part.profile==="loft"?(proposal.part.loft?.sections.length??0)+" parallel sections":proposal.part.profile==="revolve"?(proposal.part.vertices??[]).length+" radial section vertices":proposal.part.profile==="polygon"?(proposal.part.vertices??[]).length+" outline vertices":proposal.part.profile==="circle"?"Ø "+proposal.part.diameterMm:proposal.part.widthMm+" × "+proposal.part.lengthMm} mm</dd>
    {(proposal.part.profile==="polygon"||proposal.part.profile==="revolve")&&<><dt>{proposal.part.profile==="revolve"?"Ordered radius / Z vertices":"Ordered XY vertices"}</dt>{(proposal.part.vertices??[]).map((v,i)=><dd key={i}>{i+1}: ({v.xMm}, {v.yMm}) mm</dd>)}</>}
    {proposal.part.corner&&proposal.part.corner.kind!=="none"&&<><dt>Vertical corner treatment</dt><dd>{proposal.part.corner.kind} · {proposal.part.corner.sizeMm} mm</dd></>}
    {proposal.part.profile==="loft"&&proposal.part.loft&&<><dt>Loft sections ({proposal.part.loft.kind})</dt>{proposal.part.loft.sections.map((s,i)=><dd key={i}>Z {s.zMm} mm · {s.widthMm} × {s.lengthMm} mm · center ({s.centerXMm}, {s.centerYMm}) mm</dd>)}</>}
    {proposal.part.profile==="sweep"&&proposal.part.sweep&&<><dt>Sweep path</dt><dd>{proposal.part.sweep.kind==="arc"?`${proposal.part.sweep.bendRadiusMm} mm radius · ${proposal.part.sweep.angleDeg}° bend`:`${proposal.part.sweep.lengthMm} mm straight`}</dd><dt>Bore</dt><dd>{proposal.part.sweep.boreMm} mm</dd></>}
    <dt>Operation</dt><dd>{proposal.part.profile==="sweep"?"Circular section sweep":proposal.part.profile==="loft"?"Parallel-section loft":proposal.part.profile==="revolve"?"Full 360° revolution":proposal.part.depthMm+" mm extrusion"}</dd><dt>Centered through-hole</dt><dd>{proposal.part.holeDiameterMm||"None"} {proposal.part.holeDiameterMm?"mm":""}</dd>
   <dt>Positioned through-holes</dt><dd>{(proposal.part.holes??[]).length}</dd>{(proposal.part.holes??[]).map(h=><dd key={h.id}>Ø {h.diameterMm} mm at X {h.xMm}, Y {h.yMm} mm</dd>)}
   <dt>Top-face features</dt><dd>{(proposal.part.surfaceFeatures??[]).length}</dd>{(proposal.part.surfaceFeatures??[]).map(f=><dd key={f.id}>{f.kind==="boss"?"Boss":"Pocket"} · Ø {f.diameterMm} × {f.heightMm} mm at X {f.xMm}, Y {f.yMm}</dd>)}
   <dt>Linked patterns</dt><dd>{(proposal.part.patterns??[]).length}</dd>{(proposal.part.patterns??[]).map(p=><dd key={p.id}>{p.kind} · {p.count} instances · seed {p.sourceId} · {p.kind==="linear"?`${p.dxMm}, ${p.dyMm} mm spacing`:p.kind==="mirror"?`${p.angleDeg}° mirror line through (${p.centerXMm}, ${p.centerYMm}) mm`:`${p.angleDeg}° spacing around (${p.centerXMm}, ${p.centerYMm}) mm`}</dd>)}
   </dl>{comparison&&<div style={{fontSize:12,border:"1px solid #aebdca",padding:8}}><strong>Nominal solid volume</strong><p>{comparison.before.toFixed(2)} → {comparison.after.toFixed(2)} mm³</p><p>Change: {((comparison.after/comparison.before-1)*100).toFixed(1)}%</p><small>Analytical sketch volume only, not manufacturing cost, print time or strength.</small></div>}{plan&&<section aria-label="Proposed CAD command transaction"><h4>Proposed command transaction ({plan.operations.length})</h4><ol>{plan.operations.map(op=><li key={op.field}><strong>{commandLabel(op.field)}</strong><details><summary>Before / after</summary><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:11}}>{JSON.stringify(op.before,null,2)} → {JSON.stringify(op.after,null,2)}</pre></details></li>)}</ol>{plan.destructive&&<label><input type="checkbox" checked={allowDestructive} onChange={e=>setAllowDestructive(e.target.checked)}/> Confirm replacement or removal of existing geometry/features</label>}{!plan.operations.length&&<p>No geometry or parameter changes proposed.</p>}</section>}
   <button type="button" disabled={proposalBase!==base||!plan?.operations.length||!!plan.destructive&&!allowDestructive} onClick={()=>{if(!plan||proposalBase!==base)return;try{const next=executeCadCommandPlan(current,plan,allowDestructive);onDraft(next);setProposal(null);setError("");}catch(e){setError(e instanceof Error?e.message:"Command transaction rejected.");}}}>Load proposal into editable draft</button>
   {proposalBase!==base&&<small>Part changed. Request a new proposal.</small>}</>}
  </div>}
 </section>;
}

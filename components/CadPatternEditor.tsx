"use client";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPattern} from "@/lib/cad-patterns";
export default function CadPatternEditor({part,onChange}:{part:CadPart;onChange:(patterns:CadPattern[])=>void}){
 const patterns=part.patterns??[];
 const seeds=[...(part.holeDiameterMm>0?[{id:"center",label:"Centered hole"}]:[]),...(part.holes??[]).map((h,i)=>({id:h.id,label:"Positioned hole "+(i+1)})),...(part.surfaceFeatures??[]).map((f,i)=>({id:f.id,label:(f.kind==="boss"?"Boss ":"Pocket ")+(i+1)}))];
 const patch=(id:string,change:Partial<CadPattern>)=>onChange(patterns.map(p=>p.id===id?{...p,...change}:p));
 return <fieldset style={{display:"grid",gap:8,border:"1px solid #aebdca"}}><legend>Linked feature patterns</legend>
  {patterns.map((p,i)=><div key={p.id} style={{display:"grid",gap:5,borderBottom:"1px solid #cbd5df",paddingBottom:8}}>
   <strong>Pattern {i+1}</strong>
   <label>Seed feature<select style={{width:"100%"}} value={p.sourceId} onChange={e=>patch(p.id,{sourceId:e.target.value})}>
    {!seeds.some(s=>s.id===p.sourceId)&&<option value={p.sourceId}>Missing seed — choose another</option>}
    {seeds.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
   </select></label>
   <label>Pattern type<select value={p.kind} onChange={e=>{const kind=e.target.value as CadPattern["kind"];patch(p.id,{kind,...(kind==="mirror"?{count:2,angleDeg:90}:{})});}}><option value="linear">Linear</option><option value="circular">Circular</option><option value="mirror">Mirror</option></select></label>
   <label>Instance count (includes seed)<input aria-label={`Pattern ${i+1} count`} type="number" min={2} max={16} disabled={p.kind==="mirror"} value={p.count} onChange={e=>patch(p.id,{count:Number(e.target.value)})}/></label>
   {(p.kind==="linear"?([["dxMm","X spacing (mm)"],["dyMm","Y spacing (mm)"]] as const):([["centerXMm","Center X (mm)"],["centerYMm","Center Y (mm)"],["angleDeg",p.kind==="mirror"?"Mirror line angle from +X (degrees)":"Angular spacing (degrees)"]] as const)).map(([k,label])=><label key={k}>{label}<input aria-label={`Pattern ${i+1} ${k}`} type="number" step="any" style={{width:"100%"}} value={p[k]} onChange={e=>patch(p.id,{[k]:Number(e.target.value)})}/></label>)}
   <button type="button" onClick={()=>onChange(patterns.filter(v=>v.id!==p.id))}>Remove pattern {i+1}</button>
  </div>)}
  <button type="button" disabled={!seeds.length||patterns.length>=8} onClick={()=>onChange([...patterns,{id:crypto.randomUUID(),sourceId:seeds[0].id,kind:"linear",count:2,dxMm:10,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:90}])}>Add feature pattern</button>
  <small>Mirror reflects the seed across a line passing through Center X and Center Y. An angle of 90° mirrors across a vertical line; 0° mirrors across a horizontal line.</small>
  <small>Copies follow the original feature dimensions. Change the seed or spacing and regenerate. All copies must fit within the base outline without intersecting other features.</small>
 </fieldset>;
}

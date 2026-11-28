"use client";
import type {CadLoft,LoftSection} from "@/lib/cad-loft";
import {LOFT_EXAMPLE} from "@/lib/cad-loft";
export default function CadLoftEditor({loft,onChange}:{loft:CadLoft;onChange:(next:CadLoft)=>void}){
 const update=(i:number,key:keyof LoftSection,value:number)=>onChange({...loft,sections:loft.sections.map((s,j)=>j===i?{...s,[key]:value,...(loft.kind==="circle"&&key==="widthMm"?{lengthMm:value}:{})}:s)});
 return <fieldset style={{display:"grid",gap:8,border:"1px solid #aebdca"}}><legend>Parallel loft sections</legend>
  <label>Section family<select value={loft.kind} onChange={e=>{const kind=e.target.value as CadLoft["kind"];onChange({...loft,kind,sections:loft.sections.map(s=>({...s,lengthMm:kind==="circle"?s.widthMm:s.lengthMm}))});}}><option value="rectangle">Rectangle</option><option value="circle">Circle</option></select></label>
  {loft.sections.map((s,i)=><div key={i} style={{display:"grid",gap:4,borderBottom:"1px solid #cbd5df",paddingBottom:8}}>
   <strong>Section {i+1}</strong>
   {([["zMm","Z height (mm)"],["centerXMm","Center X (mm)"],["centerYMm","Center Y (mm)"],["widthMm",loft.kind==="circle"?"Diameter (mm)":"Width (mm)"],...(loft.kind==="rectangle"?[["lengthMm","Length (mm)"]]:[])] as [keyof LoftSection,string][]).map(([k,label])=><label key={k}>{label}<input aria-label={`Loft section ${i+1} ${k}`} type="number" step="any" disabled={i===0&&k==="zMm"} value={s[k]} style={{width:"100%"}} onChange={e=>update(i,k,Number(e.target.value))}/></label>)}
   <button type="button" disabled={i===0||loft.sections.length<=2} onClick={()=>onChange({...loft,sections:loft.sections.filter((_,j)=>j!==i)})}>Remove section {i+1}</button>
  </div>)}
  <button type="button" disabled={loft.sections.length>=8} onClick={()=>{const last=loft.sections[loft.sections.length-1];onChange({...loft,sections:[...loft.sections,{...last,zMm:last.zMm+10}]});}}>Add loft section</button>
  <button type="button" onClick={()=>onChange({kind:LOFT_EXAMPLE.kind,sections:LOFT_EXAMPLE.sections.map(s=>({...s}))})}>Reset to tapered example</button>
  <small>Sections are parallel to XY. Dimensions and center positions interpolate linearly between sections. The first section starts at Z=0. Mixed profile types, twisting and downstream cuts are not supported.</small>
 </fieldset>;
}

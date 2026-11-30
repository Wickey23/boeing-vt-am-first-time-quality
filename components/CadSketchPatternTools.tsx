"use client";
import {useState} from "react";
import {patternSketch,offsetSketchLoop} from "@/lib/cad-sketch-pattern";
import type {SketchDocument} from "@/lib/cad-sketch-entities";
import type {Constraint} from "@/lib/cad-sketch-constraints";
export default function CadSketchPatternTools({sketch,selected,constraints,onSketch}:{sketch:SketchDocument;selected:string;constraints:Constraint[];onSketch:(s:SketchDocument)=>void}){
 const [ids,setIds]=useState<string[]>([]),[mode,setMode]=useState("linear"),[count,setCount]=useState("4"),[x,setX]=useState("10"),[y,setY]=useState("0"),[sweep,setSweep]=useState("360"),[offset,setOffset]=useState("2"),[replace,setReplace]=useState(false),[status,setStatus]=useState("");
 const chosen=ids.filter(id=>sketch.entities.some(e=>e.id===id));
 const num=(v:string)=>{if(!v.trim()||!Number.isFinite(Number(v)))throw Error("Enter a finite numeric value.");return Number(v);};
 return <details className="cadEvidence"><summary>Sketch patterns and loop offset</summary>
 <div className="cadSelectionBar"><label>Pattern operation<select aria-label="Pattern operation" value={mode} onChange={e=>{setMode(e.target.value);setStatus("");}}><option value="linear">Linear pattern</option><option value="circular">Circular pattern</option><option value="offset">Connected loop offset</option></select></label>
 <button type="button" disabled={!selected} onClick={()=>setIds(old=>[...new Set([...old,selected])])}>Add selected entity</button><button type="button" onClick={()=>setIds(sketch.entities.filter(e=>!e.construction&&e.kind!=="point").map(e=>e.id))}>Select all profile entities</button><button type="button" onClick={()=>setIds([])}>Clear pattern selection</button></div>
 <div role="group" aria-label="Pattern source entities" className="cadSelectionBar">{sketch.entities.map((e,i)=><label key={e.id}><input type="checkbox" checked={chosen.includes(e.id)} onChange={v=>setIds(old=>v.target.checked?[...new Set([...old,e.id])]:old.filter(id=>id!==e.id))}/>{i+1}. {e.kind}</label>)}</div>
 <p>{chosen.length} source entities selected</p>
 <div className="cadSelectionBar">
 {mode!=="offset"?<><label>Instances including original<input aria-label="Pattern instances" type="number" min="2" max="32" value={count} onChange={e=>setCount(e.target.value)}/></label>
 <label>{mode==="linear"?"Step X (mm)":"Center X (mm)"}<input aria-label={mode==="linear"?"Step X (mm)":"Center X (mm)"} type="number" step="any" value={x} onChange={e=>setX(e.target.value)}/></label>
 <label>{mode==="linear"?"Step Y (mm)":"Center Y (mm)"}<input aria-label={mode==="linear"?"Step Y (mm)":"Center Y (mm)"} type="number" step="any" value={y} onChange={e=>setY(e.target.value)}/></label>
 {mode==="circular"&&<label>Sweep (°)<input type="number" step="any" value={sweep} onChange={e=>setSweep(e.target.value)}/></label>}</>:<>
 <label>Outward offset (mm)<input aria-label="Outward offset (mm)" type="number" step="any" value={offset} onChange={e=>setOffset(e.target.value)}/></label>
 <label><input type="checkbox" checked={replace} onChange={e=>setReplace(e.target.checked)}/>Replace selected loop instead of copying</label></>}
 <button type="button" disabled={!chosen.length} onClick={()=>{try{
 const next=mode==="offset"?offsetSketchLoop(sketch,chosen,num(offset),replace?"replace":"copy",()=>crypto.randomUUID(),constraints):patternSketch(sketch,chosen,mode==="linear"?{kind:"linear",count:num(count),dx:num(x),dy:num(y)}:{kind:"circular",count:num(count),center:{x:num(x),y:num(y)},sweepDeg:num(sweep)},()=>crypto.randomUUID());
 onSketch(next);setStatus("Operation applied. Review sketch regions before extrusion.");if(mode==="offset"&&replace)setIds([]);
 }catch(e){setStatus(e instanceof Error?e.message:"Pattern rejected.");}}}>Apply pattern or offset</button></div>
 <small>Patterns create independent editable copies, not associative pattern constraints. A 360° pattern excludes a duplicate closing instance. Positive loop offset is outward; negative is inward. Loop offset accepts one convex closed straight-edged boundary. Replacement refuses constrained entities.</small>
 {status&&<p role="status" aria-label="Sketch pattern status">{status}</p>}
 </details>;
}

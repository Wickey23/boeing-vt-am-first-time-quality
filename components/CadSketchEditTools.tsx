"use client";
import {useState} from "react";
import type {SketchDocument} from "@/lib/cad-sketch-entities";
import type {Constraint} from "@/lib/cad-sketch-constraints";
import {moveSketchEntity,splitSketchLine,editLineToBoundary,offsetSketchEntity,mirrorSketchEntity} from "@/lib/cad-sketch-edit";
export default function CadSketchEditTools({sketch,selected,constraints,onSketch}:{sketch:SketchDocument;selected:string;constraints:Constraint[];onSketch:(s:SketchDocument)=>void}){
 const [mode,setMode]=useState("move"),[x,setX]=useState("5"),[y,setY]=useState("0"),[boundary,setBoundary]=useState(""),[endpoint,setEndpoint]=useState<"a"|"b">("b"),[offset,setOffset]=useState("2"),[status,setStatus]=useState("");
 const entity=sketch.entities.find(e=>e.id===selected);
 const number=(s:string)=>{if(!s.trim()||!Number.isFinite(Number(s)))throw Error("Enter a finite number.");return Number(s);};
 const needsLine=mode==="split"||mode==="trim"||mode==="extend";
 const needsBoundary=mode==="trim"||mode==="extend"||mode==="mirror";
 const disabled=!entity||needsLine&&entity.kind!=="line"||needsBoundary&&(!boundary||boundary===selected)||mode==="offset"&&!["line","circle","arc"].includes(entity.kind);
 return <details className="cadEvidence"><summary>Sketch editing tools</summary>
 <div className="cadSelectionBar">
 <label>Edit operation<select value={mode} onChange={e=>{setMode(e.target.value);setStatus("");}}>{["move","split","trim","extend","offset","mirror"].map(m=><option key={m} value={m}>{m}</option>)}</select></label>
 {mode==="move"||mode==="split"?<><label>{mode==="move"?"Delta X (mm)":"Split X (mm)"}<input type="number" step="any" value={x} onChange={e=>setX(e.target.value)}/></label><label>{mode==="move"?"Delta Y (mm)":"Split Y (mm)"}<input type="number" step="any" value={y} onChange={e=>setY(e.target.value)}/></label></>:null}
 {needsBoundary&&<label>{mode==="mirror"?"Mirror axis":"Boundary line"}<select value={boundary} onChange={e=>setBoundary(e.target.value)}><option value="">Select line…</option>{sketch.entities.filter(e=>e.kind==="line"&&e.id!==selected).map(e=><option key={e.id} value={e.id}>{sketch.entities.indexOf(e)+1}. line</option>)}</select></label>}
 {(mode==="trim"||mode==="extend")&&<label>Endpoint<select value={endpoint} onChange={e=>setEndpoint(e.target.value as "a"|"b")}><option value="a">Start (a)</option><option value="b">End (b)</option></select></label>}
 {mode==="offset"&&<label>Signed offset (mm)<input type="number" step="any" value={offset} onChange={e=>setOffset(e.target.value)}/></label>}
 <button type="button" disabled={disabled} onClick={()=>{try{
 const id=crypto.randomUUID();let next:SketchDocument;
 if(mode==="move")next=moveSketchEntity(sketch,selected,{x:number(x),y:number(y)},constraints);
 else if(mode==="split")next=splitSketchLine(sketch,selected,{x:number(x),y:number(y)},id,constraints);
 else if(mode==="trim"||mode==="extend")next=editLineToBoundary(sketch,selected,boundary,endpoint,mode,constraints);
 else if(mode==="offset")next=offsetSketchEntity(sketch,selected,number(offset),id);
 else next=mirrorSketchEntity(sketch,selected,boundary,id);
 onSketch(next);setStatus("Sketch "+mode+" applied. Review the profile before extrusion.");
 }catch(e){setStatus(e instanceof Error?e.message:"Sketch edit rejected.");}}}>Apply sketch edit</button>
 </div><small>Select geometry on the drawing plane or in the entity list. Split projects onto the selected segment; trim and extend use a finite line boundary. Offset and mirror create new unconstrained copies. Existing constraints are not silently removed.</small>
 {status&&<p role="status" aria-label="Sketch edit status">{status}</p>}
 </details>;
}

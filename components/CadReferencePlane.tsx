"use client";
import {useState} from "react";
import {principalReference,readSketchReference,referencePoint,XY_REFERENCE,type SketchReference} from "@/lib/cad-reference-plane";
import type {Axis3} from "@/lib/assembly-placement";
export default function CadReferencePlane({reference=XY_REFERENCE,onApply}:{reference?:SketchReference;onApply:(r:SketchReference)=>void}){
 const [kind,setKind]=useState(reference.kind),[origin,setOrigin]=useState(reference.originMm.map(String)),[rotation,setRotation]=useState(reference.rotationDeg.map(String)),[error,setError]=useState("");
 function numbers(a:string[]):Axis3{if(a.some(v=>!v.trim()||!Number.isFinite(Number(v))))throw Error("Enter finite plane coordinates.");return a.map(Number) as Axis3;}
 const normal=referencePoint(reference,[0,0,1]).map((v,i)=>Number((v-reference.originMm[i]).toFixed(5)));
 return <details className="cadEvidence"><summary>Sketch reference plane · {reference.kind}</summary>
 <p>Current origin (mm): {reference.originMm.join(", ")} · extrusion normal: {normal.join(", ")}</p>
 <div className="cadSelectionBar"><label>Reference plane<select aria-label="Reference plane" value={kind} onChange={e=>setKind(e.target.value as SketchReference["kind"])}>{["XY","XZ","YZ","custom"].map(k=><option key={k}>{k}</option>)}</select></label>
 {["X","Y","Z"].map((axis,i)=><label key={axis}>Origin {axis} (mm)<input type="number" step="any" value={origin[i]} onChange={e=>setOrigin(a=>a.map((v,j)=>i===j?e.target.value:v))}/></label>)}
 {kind==="custom"&&["X","Y","Z"].map((axis,i)=><label key={axis}>Rotation {axis} (°)<input type="number" step="any" value={rotation[i]} onChange={e=>setRotation(a=>a.map((v,j)=>i===j?e.target.value:v))}/></label>)}
 <button type="button" onClick={()=>{try{const o=numbers(origin),next=kind==="custom"?readSketchReference({kind,originMm:o,rotationDeg:numbers(rotation)}):principalReference(kind,o);onApply(next);setError("");}catch(e){setError(e instanceof Error?e.message:"Invalid reference.");}}}>Apply reference plane</button></div>
 <small>Sketch coordinates remain local u/v. Extrusion follows the positive plane normal; custom rotations use Rx Ry Rz. Changing a reference marks linked bodies stale until regeneration.</small>
 {error&&<p role="alert">{error}</p>}</details>;
}

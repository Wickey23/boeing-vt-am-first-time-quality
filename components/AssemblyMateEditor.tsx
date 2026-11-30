"use client";
import {useState} from "react";
import type {AssemblyDocument} from "@/lib/native-cad-assembly";
import {solveAssemblyMates,readAssembly,setAssemblyJointPosition} from "@/lib/native-cad-assembly";
import {jointPosition,mateKindLabel,type AssemblyMate} from "@/lib/assembly-mates";
import type {Axis3} from "@/lib/assembly-placement";
export default function AssemblyMateEditor({doc,selected,onChange,onPose}:{doc:AssemblyDocument;selected:string|null;onChange:(next:AssemblyDocument)=>void;onPose:(next:AssemblyDocument)=>void}){
 const moving=doc.components.find(c=>c.id===selected),references=doc.components.filter(c=>c.fixed&&c.id!==selected);
 const existing=doc.mates?.find(m=>m.movingId===selected);
 const [refId,setRefId]=useState(""),[kind,setKind]=useState<AssemblyMate["kind"]>("point");
 const [movingPoint,setMovingPoint]=useState<Axis3>([0,0,0]),[referencePoint,setReferencePoint]=useState<Axis3>([0,0,0]);
 const [offset,setOffset]=useState(0),[twist,setTwist]=useState(0),[error,setError]=useState("");
 const [min,setMin]=useState(-90),[max,setMax]=useState(90);
 const reference=references.find(c=>c.id===refId)??references[0];
 function apply(){
  if(!moving||moving.fixed||!reference||existing)return;
  try{
   const mate:AssemblyMate={id:crypto.randomUUID(),movingId:moving.id,referenceId:reference.id,kind,movingPointMm:movingPoint,referencePointMm:referencePoint,offsetMm:kind==="point"?0:offset,twistDeg:kind==="point"?0:twist,...(kind==="revolute"||kind==="slider"?{motionLimits:[min,max] as [number,number]}:{})};
   onChange(solveAssemblyMates({...doc,mates:[...(doc.mates??[]),mate]}).document);setError("");
  }catch(e){setError(e instanceof Error?e.message:"Mate could not be applied.");}
 }
 return <section aria-label="Assembly mates" style={{borderTop:"1px solid #aebdca",paddingTop:10,display:"grid",gap:6}}>
  <strong>Coordinate mates</strong>
  <small>Local CAD coordinates in mm, not picked faces. Point mates retain the current rotation. Axial frame mates align local +Z axes. Revolute joints allow bounded twist; slider joints allow bounded axial travel.</small>
  {!moving||moving.fixed?<small>Select an unlocked component and fix a separate reference component.</small>:existing?<><div>Applied: {existing.kind==="point"?"Point coincidence":mateKindLabel(existing.kind)}</div><div>Reference: {doc.components.find(c=>c.id===existing.referenceId)?.name}</div>{existing.motionLimits&&<JointControl key={existing.id} mate={existing} onPose={value=>{try{onPose(setAssemblyJointPosition(doc,existing.id,value));setError("");}catch(e){setError(e instanceof Error?e.message:"Joint motion failed.");}}}/>}<button type="button" onClick={()=>{onChange(readAssembly({...doc,mates:doc.mates?.filter(m=>m.id!==existing.id)}));setError("");}}>Remove mate</button></>:!reference?<small>Fix another component to create a reference.</small>:<>
   <label>Fixed reference<select style={{width:"100%"}} value={reference.id} onChange={e=>setRefId(e.target.value)}>{references.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>Mate type<select style={{width:"100%"}} value={kind} onChange={e=>setKind(e.target.value as AssemblyMate["kind"])}><option value="point">Coincident points</option><option value="axial-frame">Axial frame with offset / twist</option><option value="revolute">Revolute joint</option><option value="slider">Slider joint</option></select></label>
   {([["Moving local point",movingPoint,setMovingPoint],["Reference local point",referencePoint,setReferencePoint]] as const).map(([label,values,setValues])=><fieldset key={label} style={{minWidth:0,display:"grid",gap:4}}><legend>{label} (mm)</legend>{["X","Y","Z"].map((axis,i)=><label key={axis}>{axis}<input type="number" step="any" style={{width:"100%"}} value={values[i]} onChange={e=>{const p=[...values] as Axis3;p[i]=Number(e.target.value);setValues(p);}}/></label>)}</fieldset>)}
   {kind!=="point"&&<><label>Signed axial offset (mm)<input type="number" step="any" value={offset} onChange={e=>setOffset(Number(e.target.value))}/></label><label>Prescribed twist (°)<input type="number" step="any" value={twist} onChange={e=>setTwist(Number(e.target.value))}/></label></>}
   {(kind==="revolute"||kind==="slider")&&<><label>Minimum travel ({kind==="revolute"?"°":"mm"})<input type="number" step="any" value={min} onChange={e=>setMin(Number(e.target.value))}/></label><label>Maximum travel ({kind==="revolute"?"°":"mm"})<input type="number" step="any" value={max} onChange={e=>setMax(Number(e.target.value))}/></label></>}
   <button type="button" onClick={apply}>Apply coordinate mate</button>
  </>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}

function JointControl({mate,onPose}:{mate:AssemblyMate;onPose:(value:number)=>void}){
 const [value,setValue]=useState(jointPosition(mate)),[min,max]=mate.motionLimits!;
 const unit=mate.kind==="revolute"?"°":"mm";
 return <section aria-label="Joint motion controls" style={{display:"grid",gap:6}}>
  <strong>Controlled joint motion</strong>
  <p>1 degree of freedom · {min} to {max} {unit}</p>
  <label>Joint position ({unit})<input aria-label="Joint position" type="range" min={min} max={max} step="any" value={value} onChange={e=>setValue(Number(e.target.value))}/></label>
  <label>Exact position ({unit})<input aria-label="Exact joint position" type="number" min={min} max={max} step="any" value={value} onChange={e=>setValue(e.target.value===""?NaN:Number(e.target.value))}/></label>
  <button type="button" disabled={!Number.isFinite(value)||value<min||value>max} onClick={()=>onPose(value)}>Apply and screen pose</button>
  <small>Current solved position: {jointPosition(mate)} {unit}. Only the applied pose is screened; no continuous collision or contact certification.</small>
 </section>;
}

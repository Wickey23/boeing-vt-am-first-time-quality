"use client";
import {useEffect,useRef,useState} from "react";
import CadProcessThermalFields from "./CadProcessThermalFields";
import {LPBF_DEMO_INPUTS} from "@/lib/lpbf-transient";
import {validateProcessComparison} from "@/lib/cad-process-thermal-comparison";
import CadVariantServiceFields,{defaultVariantConstraints} from "./CadVariantServiceFields";
import {validateMeshSensitivityLimits,refinedServiceInputs} from "@/lib/cad-mesh-sensitivity";
import {validateVariantServiceConstraints} from "@/lib/cad-variant-service-constraints";
import type {CadPart} from "@/lib/native-cad-part";
import type {CadPreflightSettings} from "@/lib/cad-preflight-comparison";
import {editableVariantDimensions,variantGridBudget,type VariantDimension,type evaluateCadVariants} from "@/lib/cad-variant-experiment";
type Result=Awaited<ReturnType<typeof evaluateCadVariants>>;
const labels:Record<VariantDimension,string>={widthMm:"Width",lengthMm:"Length",diameterMm:"Diameter",depthMm:"Extrusion depth"};
export default function CadVariantExperiment({part,settings,onLoadDraft}:{part:CadPart;settings:CadPreflightSettings;onLoadDraft:(next:CadPart,source:CadPart)=>void}){
 const dimensions=editableVariantDimensions(part);
 const [dimension,setDimension]=useState<VariantDimension>("depthMm");
 const [min,setMin]=useState(""),[max,setMax]=useState(""),[steps,setSteps]=useState(3),[approved,setApproved]=useState(false);
 const [two,setTwo]=useState(false),[secondDimension,setSecondDimension]=useState<VariantDimension>("widthMm"),[secondMin,setSecondMin]=useState(""),[secondMax,setSecondMax]=useState(""),[secondSteps,setSecondSteps]=useState(2);
 const [includeProcess,setIncludeProcess]=useState(false),[processInputs,setProcessInputs]=useState({...LPBF_DEMO_INPUTS,layerThicknessMm:settings.layerHeightMm??LPBF_DEMO_INPUTS.layerThicknessMm});
 const [includeService,setIncludeService]=useState(false),[service,setService]=useState(defaultVariantConstraints);
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setResult(null);setBusy(false);setError("");setApproved(false);setMin("");setMax("");setSecondMin("");setSecondMax("");setTwo(false);setDimension("depthMm");return stop;},[part]);
 useEffect(()=>{stop();setResult(null);setBusy(false);setError("");setApproved(false);return stop;},[settings,dimension,min,max,steps,includeService,service,two,secondDimension,secondMin,secondMax,secondSteps,includeProcess,processInputs]);
 let serviceValid=true;try{if(includeService){validateVariantServiceConstraints(service);if(service.meshSensitivity){validateMeshSensitivityLimits(service.meshSensitivity);refinedServiceInputs(service.inputs);}}}catch{serviceValid=false;}
 let processError="";try{if(includeProcess)validateProcessComparison(processInputs,settings);}catch(e){processError=e instanceof Error?e.message:"Invalid process assumptions.";}
 const gridBudget=variantGridBudget(includeService?service:undefined,includeProcess?processInputs:undefined);
 const secondValid=!two||(dimensions.includes(secondDimension)&&secondDimension!==dimension&&secondMin.trim()!==""&&secondMax.trim()!==""&&Number(secondMin)>=.1&&Number(secondMax)<=2000&&Number(secondMin)<=Number(secondMax)&&steps*secondSteps<=gridBudget);
 const valid=!processError&&(two||steps<=gridBudget)&&secondValid&&serviceValid&&dimensions.includes(dimension)&&min.trim()!==""&&max.trim()!==""&&Number(min)>=.1&&Number(max)<=2000&&Number(min)<=Number(max);
 function run(){
  if(!approved||!valid)return;
  stop();setResult(null);setBusy(true);setError("");
  try{
   const w=new Worker(new URL("../lib/cad-variant-experiment.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;stop();setBusy(false);if(e.data.ok===true)setResult(e.data.result);else setError(e.data.error??"Design experiment failed.");};
   w.onerror=()=>fail("Design experiment worker failed.");
   timer.current=setTimeout(()=>fail("Design experiment exceeded its calculation limit. Results withheld."),includeProcess?480000:includeService?(service.meshSensitivity?360000:240000):60000);
   w.postMessage({part,settings,bounds:{dimension,minMm:Number(min),maxMm:Number(max),steps},secondBounds:two?{dimension:secondDimension,minMm:Number(secondMin),maxMm:Number(secondMax),steps:secondSteps}:undefined,serviceConstraints:includeService?service:undefined,processInputs:includeProcess?processInputs:undefined});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Unable to start experiment.");}
 }
 function save(){if(!result)return;const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="orientai-design-variant-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 if(!dimensions.length)return <small>Design dimension experiments currently support rectangular, circular and polygonal extrusions only.</small>;
 return <section aria-label="Controlled design experiment" style={{display:"grid",gap:7,borderTop:"1px solid #aebdca",paddingTop:10}}>
  <strong>Controlled design experiment</strong><small>Specify permitted ranges for one or two distinct dimensions. Other feature values are retained. Top-anchored features move if the extrusion depth changes.</small>
  <label>Dimension<select value={dimension} disabled={busy} onChange={e=>{const d=e.target.value as VariantDimension;setDimension(d);if(d===secondDimension)setSecondDimension(dimensions.find(x=>x!==d)??d);}}>{dimensions.map(d=><option key={d} value={d}>{labels[d]}</option>)}</select></label>
  <small>Committed value: {part[dimension]} mm</small>
  <label>Minimum permitted value (mm)<input type="number" step="any" min=".1" max="2000" value={min} disabled={busy} onChange={e=>setMin(e.target.value)}/></label>
  <label>Maximum permitted value (mm)<input type="number" step="any" min=".1" max="2000" value={max} disabled={busy} onChange={e=>setMax(e.target.value)}/></label>
  <label>Sample count<select value={steps} disabled={busy} onChange={e=>setSteps(Number(e.target.value))}>{[2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
  {dimensions.length>1&&<label><input type="checkbox" checked={two} disabled={busy} onChange={e=>{setTwo(e.target.checked);if(e.target.checked){setSecondDimension(dimensions.find(x=>x!==dimension)!);setSteps(2);setSecondSteps(2);}}}/> Explore a second dimension simultaneously</label>}
  {two&&<fieldset disabled={busy} style={{minWidth:0,display:"grid",gap:5}}><legend>Second authorized dimension</legend>
   <label>Dimension<select value={secondDimension} onChange={e=>setSecondDimension(e.target.value as VariantDimension)}>{dimensions.filter(d=>d!==dimension).map(d=><option key={d} value={d}>{labels[d]}</option>)}</select></label>
   <small>Committed value: {part[secondDimension]} mm</small>
   <label>Minimum (mm)<input type="number" step="any" min=".1" max="2000" value={secondMin} onChange={e=>setSecondMin(e.target.value)}/></label>
   <label>Maximum (mm)<input type="number" step="any" min=".1" max="2000" value={secondMax} onChange={e=>setSecondMax(e.target.value)}/></label>
   <label>Samples<select value={secondSteps} onChange={e=>setSecondSteps(Number(e.target.value))}>{[2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
   <small>{steps*secondSteps} requested combinations · maximum {gridBudget} for this analysis mode. The committed baseline is evaluated separately if outside the grid.</small>
   {steps*secondSteps>gridBudget&&<p role="status">Reduce either sample count to fit the calculation budget.</p>}
  </fieldset>}
  <label><input type="checkbox" checked={includeService} disabled={busy} onChange={e=>setIncludeService(e.target.checked)}/> Include numerical service constraints</label>
  {includeService&&<CadVariantServiceFields value={service} onChange={setService} disabled={busy}/>}
  {includeService&&!serviceValid&&<small>Enter valid service assumptions and at least one numerical limit.</small>}
  <label><input type="checkbox" checked={includeProcess} disabled={busy} onChange={e=>setIncludeProcess(e.target.checked)}/> Include uniform-slab LPBF thermal research validity gate</label>
  {includeProcess&&<CadProcessThermalFields value={processInputs} onChange={setProcessInputs} disabled={busy}/>}
  {processError&&<p role="alert">{processError}</p>}
  {!two&&steps>gridBudget&&<p role="status">Reduce sample count to {gridBudget} or fewer for this analysis mode.</p>}
  <label><input type="checkbox" checked={approved} disabled={busy||!valid} onChange={e=>setApproved(e.target.checked)}/> Permit exploration of the specified dimension range(s). I will review functional requirements before committing a change. {includeService?"I have reviewed the service assumptions and numerical limits for all alternatives.":""} {includeProcess?"I reviewed the LPBF process assumptions and understand the solid-state model validity gate.":""}</label>
  <button type="button" disabled={busy||!valid||!approved} onClick={run}>{busy?"Evaluating geometry variants…":"Evaluate permitted variants"}</button>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setError("Experiment cancelled.");}}>Cancel experiment</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<>
   <small>{result.limitation}</small>
   {result.serviceConstraints&&<div>Baseline service limits: {result.baseline.blockers.filter(b=>b.startsWith("SERVICE_")).join(", ")||"No selected limit exceeded in this model."}</div>}
   {result.candidates.length===0&&<small>No distinct valid alternatives screened.</small>}
   {result.candidates.map(c=><div key={c.value+":"+c.secondValue} style={{border:"1px solid #aebdca",padding:6,fontSize:12}}>
    <strong>{labels[result.bounds.dimension]} {c.value.toFixed(3)} mm {result.secondBounds&&c.secondValue!==undefined?" · "+labels[result.secondBounds.dimension]+" "+c.secondValue.toFixed(3)+" mm":""}</strong>
    <div>{c.blockers.length?"Blocked: "+c.blockers.join(", "):c.paretoCandidate?"Non-dominated candidate":"Dominated on screened objectives"}</div>
    <div>Nominal volume change {((c.volumeMm3/result.baseline.volumeMm3-1)*100).toFixed(2)}%</div>
    <div>Build height change {c.comparison.delta.buildHeightMm.toFixed(2)} mm</div>
    <div>Down-facing area change {c.comparison.delta.elevatedDownFacingAreaMm2.toFixed(2)} mm²</div>
    <div>Support proxy change {c.comparison.delta.elevatedSupportProxyMm3.toFixed(2)} mm³</div>
    {c.service&&<><div>Model stress {c.service.structural.solver.maxVonMisesMPa.toPrecision(4)} MPa</div><div>Model displacement {c.service.structural.solver.maxDisplacementMm.toPrecision(4)} mm</div><div>Steady maximum temperature {c.service.thermal.maxC.toFixed(3)} °C</div><div>Structural / thermal voxel size {c.service.structural.mesh.cellSizeMm.toPrecision(3)} / {c.service.thermal.mesh.cellSizeMm.toPrecision(3)} mm</div></>}
    {c.meshSensitivity&&<><div>Refined stress {c.meshSensitivity.fine.structural.solver.maxVonMisesMPa.toPrecision(4)} MPa · change {c.meshSensitivity.assessment.stressPercent.toFixed(2)}%</div><div>Refined displacement {c.meshSensitivity.fine.structural.solver.maxDisplacementMm.toPrecision(4)} mm · change {c.meshSensitivity.assessment.displacementPercent.toFixed(2)}%</div><div>Refined temperature {c.meshSensitivity.fine.thermal.maxC.toFixed(3)} °C · rise change {c.meshSensitivity.assessment.temperatureRisePercent.toFixed(2)}%</div><div>{c.meshSensitivity.assessment.withinSelectedTolerance?"Within selected two-resolution tolerances":"Mesh sensitivity check failed"}</div></>}
    {c.processThermal&&<><div>Modeled slab duration {c.processThermal.summary.elapsedSeconds.toFixed(2)} s</div><div>Peak numerical temperature {c.processThermal.summary.peakSolidTemperatureC.toFixed(2)} °C {c.processThermal.summary.exceedsSolidus?"(outside solid-state validity)":""}</div><div>Voxel volume error {c.processThermal.voxelVolumeErrorPercent.toFixed(2)}%</div></>}
    <button type="button" disabled={c.blockers.length>0} onClick={()=>onLoadDraft(c.part,part)}>Review variant in CAD draft</button>
   </div>)}
   {result.rejected.map(c=><div key={c.value+":"+c.secondValue} role="status">{c.value.toFixed(3)} mm {result.secondBounds&&c.secondValue!==undefined?" / "+c.secondValue.toFixed(3)+" mm":""} rejected: {c.reason}</div>)}
   <button type="button" onClick={save}>Export variant experiment evidence</button>
  </>}
 </section>;
}

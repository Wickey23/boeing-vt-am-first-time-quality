"use client";
import CoreStudyViews from "./CoreStudyViews";
import {useEffect,useRef,useState} from "react";
import {THERMAL_PRESETS,THERMAL_NOTICE,validThermalInput,checkThermalField,type CoreThermalEvidence} from "@/lib/core-thermal-study";
import type {ThermalInput,ThermalField} from "@/lib/voxel-thermal";
import type {Candidate} from "@/lib/orientation-engine";
const labels:Record<keyof ThermalInput,string>={conductivityWmK:"Thermal conductivity (W/m·K)",baseTemperatureC:"Base temperature (°C)",topFluxWm2:"Top heat flux (W/m²)",resolution:"Voxel resolution (6–24)"};
type Props={file:File;sha:string;identity:string;candidate:Candidate;unitScale:number;evidence:CoreThermalEvidence|null;onEvidence:(e:CoreThermalEvidence|null)=>void;onShow:(show:boolean)=>void;runRequest?:number};
export default function CoreThermalPanel({file,sha,identity,candidate,unitScale,evidence,onEvidence,onShow,runRequest=0}:Props){
 const [input,setInput]=useState<ThermalInput>(()=>evidence?.field.input??{...THERMAL_PRESETS[1].input});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [reviewed,setReviewed]=useState(false);
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(),sequence=useRef(0);
 function stop(){sequence.current++;worker.current?.terminate();worker.current=null;clearTimeout(timer.current);setBusy(false);}
 useEffect(()=>()=>{sequence.current++;worker.current?.terminate();clearTimeout(timer.current);},[]);
 function edit(p:ThermalInput){stop();onEvidence(null);onShow(false);setInput(p);setReviewed(false);setError("");}
 async function solve(refine=false){
  if(!reviewed||!validThermalInput(input)||!candidate.feasible||busy)return;
  stop();setError("");setBusy(true);
  const seq=sequence.current,previous=evidence;
  if(!refine){onEvidence(null);onShow(false);}
  try{
   const bytes=await file.arrayBuffer();if(seq!==sequence.current)return;
   const settings=refine?{...input,resolution:Math.min(24,Math.ceil(input.resolution*1.5))}:input;
   let fallbackStarted=false;
   const fallback=async()=>{if(fallbackStarted||seq!==sequence.current)return;fallbackStarted=true;worker.current?.terminate();clearTimeout(timer.current);try{if(file.size>1024*1024||settings.resolution>18)throw Error("Worker unavailable; local fallback requires STL ≤ 1 MB and resolution ≤ 18.");const {solvePartThermal}=await import("@/lib/voxel-thermal");if(seq!==sequence.current)return;finish({ok:true,field:solvePartThermal(await file.arrayBuffer(),candidate.rotation,unitScale,settings)});}catch(e){finish({ok:false,error:e instanceof Error?e.message:"Local thermal fallback failed"});}};
   const finish=(data:any)=>{if(seq!==sequence.current)return;stop();
    if(!data.ok){setError(data.error||"Solver failed");return;}
    const field=data.field as ThermalField;
    if(!field||!checkThermalField(field)){setError("Nonfinite output or numerical balance check failed. Result withheld.");return;}
    const output:CoreThermalEvidence={identity,sourceSha256:sha,candidateId:candidate.id,rotation:{...candidate.rotation},unitScale,provenance:"HYPOTHETICAL_BOUNDARY_CONDITIONS",field,notice:THERMAL_NOTICE};
    if(refine&&previous){output.meshSensitivity={coarseResolution:previous.field.input.resolution,fineResolution:field.input.resolution,coarsePeakC:previous.field.max,finePeakC:field.max,peakDifferenceC:Math.abs(previous.field.max-field.max)};setInput(field.input);}
    onEvidence(output);onShow(true);
   };
   let w:Worker;try{w=new Worker(new URL("../../workers/thermal.worker.ts",import.meta.url));worker.current=w;}catch{void fallback();return;}
   timer.current=setTimeout(()=>{if(seq!==sequence.current)return;stop();setError("Thermal computation exceeded 120 seconds. Try lower resolution.");},120000);
   w.onerror=e=>{e.preventDefault();void fallback();};w.onmessage=e=>finish(e.data);w.onmessageerror=()=>void fallback();
   try{w.postMessage({file:bytes,rotation:candidate.rotation,unitScale,input:settings},[bytes]);}catch{void fallback();}
  }catch(e){if(seq!==sequence.current)return;stop();setError(e instanceof Error?e.message:"Thermal solve failed");}
 }
 const seenRun=useRef(runRequest);
 useEffect(()=>{if(seenRun.current===runRequest)return;seenRun.current=runRequest;if(busy)return;if(!reviewed||!validThermalInput(input)||!candidate.feasible){setError("Review and confirm the hypothetical thermal boundary conditions before running the temperature study.");return;}void solve();},[runRequest]);
 const field=evidence?.field;
 return <div className="ocThermal">
 <h3>Optional temperature study</h3><p>{THERMAL_NOTICE}</p>
 <p><b>Synthetic inputs</b> · selected orientation {candidate.id}. Presets are not qualified material or machine parameters.</p>
 <CoreStudyViews resultKey={evidence} hasResult={!!field} setup={<><label>Hypothetical scenario<select aria-label="Thermal scenario" value={THERMAL_PRESETS.find(p=>(Object.keys(input) as (keyof ThermalInput)[]).every(k=>p.input[k]===input[k]))?.id??"custom"} onChange={e=>{const p=THERMAL_PRESETS.find(p=>p.id===e.target.value);if(p)edit({...p.input});}}><option value="custom">Custom hypothetical inputs</option>{THERMAL_PRESETS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <div className="ocThermalInputs">{(Object.keys(labels) as (keyof ThermalInput)[]).map(k=><label key={k}>{labels[k]}<input type="number" step={k==="resolution"?1:"any"} value={Number.isFinite(input[k])?input[k]:""} onChange={e=>edit({...input,[k]:e.target.value===""?NaN:Number(e.target.value)})}/></label>)}</div>
 <label className="ocThermalConfirm"><input type="checkbox" checked={reviewed} onChange={e=>{setReviewed(e.target.checked);setError("");}}/> I understand these are hypothetical boundary conditions.</label>
 {!candidate.feasible&&<p className="ocWarning">Select a geometrically feasible orientation to run this study.</p>}
 {!validThermalInput(input)&&<p className="ocWarning">Enter valid conductivity, base temperature, flux and integer voxel resolution.</p>}
 <button className="ocPrimary" disabled={!reviewed||!validThermalInput(input)||busy||!candidate.feasible} onClick={()=>void solve()}>{busy?"Calculating temperature…":"Calculate temperature field"}</button>
 {busy&&<button onClick={stop}>Cancel thermal calculation</button>}
 {error&&<p role="alert" className="ocWarning">{error}</p>}
 </>} results={<>{field&&<><div className="ocStats"><div><small>Minimum cell</small><strong>{field.min.toFixed(2)} °C</strong></div><div><small>Maximum cell</small><strong>{field.max.toFixed(2)} °C</strong></div><div><small>Occupied cells</small><strong>{field.mesh.cells}</strong></div></div>
 <div className="ocThermalLegend"><span>{field.min.toFixed(2)} °C</span><i/><span>{field.max.toFixed(2)} °C</span></div>
 <p>Numerical residual {field.solver.relativeResidual.toExponential(2)} · energy imbalance {(field.solver.relativeEnergyImbalance*100).toExponential(2)}% · voxel size {field.mesh.cellSizeMm.toFixed(3)} mm. Surface colors are nearest-cell projections.</p>
 <div className="ocCompareButtons"><button onClick={()=>onShow(true)}>Show temperature field</button><button onClick={()=>onShow(false)}>Show plain geometry</button><button disabled={busy||!reviewed||input.resolution>=24} onClick={()=>void solve(true)}>Refine thermal mesh</button></div>
 {evidence?.meshSensitivity&&<p>Peak difference at {evidence.meshSensitivity.coarseResolution} vs {evidence.meshSensitivity.fineResolution} voxels: {evidence.meshSensitivity.peakDifferenceC.toFixed(3)} °C. Two-resolution sensitivity, not proof of convergence.</p>}
 </>}
 </>}/></div>;
}

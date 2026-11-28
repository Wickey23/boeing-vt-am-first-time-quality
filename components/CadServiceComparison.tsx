"use client";
import {useEffect,useRef,useState} from "react";
import type {CadPart} from "@/lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP,END_FACES,type ServiceSetup,type EndFace} from "@/lib/service-load";
import type {ThermalInput} from "@/lib/voxel-thermal";
import type {compareCadService,CadServiceInputs} from "@/lib/cad-service-comparison";
type Result=Awaited<ReturnType<typeof compareCadService>>;
import {DEFAULT_MESH_SENSITIVITY,refinedServiceInputs,type evaluateCadMeshSensitivity} from "@/lib/cad-mesh-sensitivity";
type Sensitivity=Awaited<ReturnType<typeof evaluateCadMeshSensitivity>>;
type PairedSensitivity={schema:1;before:Sensitivity;after:Sensitivity;bothWithinTolerance:boolean};
const defaultThermal:ThermalInput={conductivityWmK:6.7,baseTemperatureC:20,topFluxWm2:1000,resolution:12};
export default function CadServiceComparison({baseline,candidate,baselineIndex,candidateIndex}:{baseline:CadPart;candidate:CadPart;baselineIndex:number;candidateIndex:number}){
 const [inputs,setInputs]=useState<CadServiceInputs>({structural:{...DEFAULT_SERVICE_SETUP},thermal:{...defaultThermal}});
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<Result|null>(null);
 const [sensitivity,setSensitivity]=useState<PairedSensitivity|null>(null);
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setBusy(false);setApproved(false);setResult(null);setSensitivity(null);setError("");return stop;},[baseline,candidate,inputs]);
 function structural<K extends keyof ServiceSetup>(key:K,value:ServiceSetup[K]){setInputs(p=>({...p,structural:{...p.structural,[key]:value}}));}
 function thermal<K extends keyof ThermalInput>(key:K,value:ThermalInput[K]){setInputs(p=>({...p,thermal:{...p.thermal,[key]:value}}));}
 function run(refine=false){
  if(!approved||baselineIndex===candidateIndex)return;
  stop();setResult(null);setSensitivity(null);setError("");setBusy(true);
  try{
   if(refine)refinedServiceInputs(inputs);
   const w=refine?new Worker(new URL("../lib/cad-mesh-sensitivity.worker.ts",import.meta.url)):new Worker(new URL("../lib/cad-service-comparison.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;stop();setBusy(false);if(e.data.ok===true){if(refine)setSensitivity(e.data.result);else setResult(e.data.result);}else setError(e.data.error??"Comparison failed.");};
   w.onerror=()=>fail("Service comparison worker failed.");w.onmessageerror=()=>fail("Service comparison response could not be decoded.");
   timer.current=setTimeout(()=>fail("Paired service comparison exceeded the 240-second limit. Results withheld."),refine?360000:240000);
   w.postMessage({baseline,candidate,inputs,...(refine?{limits:DEFAULT_MESH_SENSITIVITY}:{})});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Unable to start comparison.");}
 }
 function save(){const evidence=sensitivity??result;if(!evidence)return;const url=URL.createObjectURL(new Blob([JSON.stringify({baselineRevision:baselineIndex+1,candidateRevision:candidateIndex+1,...evidence},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=sensitivity?"orientai-service-mesh-sensitivity.json":"orientai-service-revision-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 const sf=[["youngModulusMPa","Young modulus (MPa)"],["poissonRatio","Poisson ratio"],["forceXN","Force X (N)"],["forceYN","Force Y (N)"],["forceZN","Force Z (N)"],["resolution","Structural resolution (6–12)"]] as const;
 const tf=[["conductivityWmK","Conductivity (W/m K)"],["baseTemperatureC","Base temperature (°C)"],["topFluxWm2","Top heat flux (W/m²)"],["resolution","Thermal resolution (6–24)"]] as const;
 return <details style={{borderTop:"1px solid #aebdca",paddingTop:10}}>
  <summary><strong>Matched service simulation</strong></summary>
  <p style={{fontSize:12}}>Illustrative defaults, not approved material or service conditions. Original part axes; one extreme face fixed, opposite face loaded. Steady heat conduction uses fixed Z-min temperature and Z-max flux. These are not LPBF build simulations.</p>
  <fieldset disabled={busy} style={{minWidth:0,display:"grid",gap:5}}><legend>Structural assumptions</legend>
   <label>Fixed face<select value={inputs.structural.fixedFace??"z-min"} onChange={e=>structural("fixedFace",e.target.value as EndFace)}>{END_FACES.map(f=><option key={f}>{f}</option>)}</select></label>
   {sf.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={inputs.structural[k]??0} onChange={e=>structural(k,Number(e.target.value))}/></label>)}
  </fieldset>
  <fieldset disabled={busy} style={{minWidth:0,display:"grid",gap:5}}><legend>Steady conduction assumptions</legend>
   {tf.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={inputs.thermal[k]} onChange={e=>thermal(k,Number(e.target.value))}/></label>)}
  </fieldset>
  <label><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/> I reviewed these assumptions and accept the simplified boundary conditions for both revisions.</label>
  <button type="button" disabled={!approved||busy||baselineIndex===candidateIndex} onClick={()=>run()}>{busy?"Running numerical solves…":"Compare service simulations"}</button>
  <button type="button" disabled={!approved||busy||baselineIndex===candidateIndex} onClick={()=>run(true)}>Compare both revisions at two resolutions</button>
  <small>Preliminary sensitivity criteria: stress 10%, displacement 5%, temperature rise 5% with 0.1 °C absolute allowance. Starting resolutions must be below both maxima.</small>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setApproved(false);setError("Comparison cancelled; results withheld.");}}>Cancel simulation</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status" style={{fontSize:12,display:"grid",gap:6}}>
   <strong>Research-model comparison</strong>
   <div>Maximum von Mises stress: {result.before.structural.solver.maxVonMisesMPa.toPrecision(4)} → {result.after.structural.solver.maxVonMisesMPa.toPrecision(4)} MPa</div>
   <div>Maximum displacement: {result.before.structural.solver.maxDisplacementMm.toPrecision(4)} → {result.after.structural.solver.maxDisplacementMm.toPrecision(4)} mm</div>
   <div>Maximum steady temperature: {result.before.thermal.maxC.toFixed(3)} → {result.after.thermal.maxC.toFixed(3)} °C</div>
   <div>Total imposed heat: {result.before.thermal.solver.heatInputW.toPrecision(4)} → {result.after.thermal.solver.heatInputW.toPrecision(4)} W</div>
   <div>Structural voxel size: {result.before.structural.mesh.cellSizeMm.toPrecision(4)} → {result.after.structural.mesh.cellSizeMm.toPrecision(4)} mm</div>
   <div>Thermal voxel size: {result.before.thermal.mesh.cellSizeMm.toPrecision(4)} → {result.after.thermal.mesh.cellSizeMm.toPrecision(4)} mm</div>
   <small>{result.limitation}</small><button type="button" onClick={save}>Export service comparison evidence</button>
  </div>}
  {sensitivity&&<div role="status" style={{fontSize:12,display:"grid",gap:6}}>
   <strong>{sensitivity.bothWithinTolerance?"Both revisions within selected sensitivity tolerances":"At least one revision exceeds selected sensitivity tolerances"}</strong>
   {([["Baseline",sensitivity.before],["Candidate",sensitivity.after]] as const).map(([label,v])=><div key={label}><strong>{label}</strong><div>Stress change {v.assessment.stressPercent.toFixed(2)}%</div><div>Displacement change {v.assessment.displacementPercent.toFixed(2)}%</div><div>Temperature rise change {v.assessment.temperatureRisePercent.toFixed(2)}% ({v.assessment.temperatureAbsoluteC.toFixed(3)} °C)</div><div>Structural voxel size {v.coarse.structural.mesh.cellSizeMm.toPrecision(3)} → {v.fine.structural.mesh.cellSizeMm.toPrecision(3)} mm</div><div>Thermal voxel size {v.coarse.thermal.mesh.cellSizeMm.toPrecision(3)} → {v.fine.thermal.mesh.cellSizeMm.toPrecision(3)} mm</div><div>{v.assessment.blockers.join(", ")||"No selected sensitivity flags"}</div></div>)}
   <small>{sensitivity.before.limitation}</small><button type="button" onClick={save}>Export mesh sensitivity evidence</button>
  </div>}
 </details>;
}

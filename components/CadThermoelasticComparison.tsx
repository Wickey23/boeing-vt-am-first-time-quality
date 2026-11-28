"use client";
import {useEffect,useRef,useState} from "react";
import type {CadPart} from "@/lib/native-cad-part";
import {DEFAULT_SERVICE_SETUP,END_FACES,type EndFace} from "@/lib/service-load";
import {validateThermoelasticInputs,type ThermoelasticInputs,type compareCadThermoelastic} from "@/lib/cad-thermoelastic";
type Result=Awaited<ReturnType<typeof compareCadThermoelastic>>;
export default function CadThermoelasticComparison({baseline,candidate,baselineIndex,candidateIndex}:{baseline:CadPart;candidate:CadPart;baselineIndex:number;candidateIndex:number}){
 const [input,setInput]=useState<ThermoelasticInputs>({structural:{...DEFAULT_SERVICE_SETUP,resolution:6},thermal:{conductivityWmK:6.7,baseTemperatureC:20,topFluxWm2:1000,resolution:6},expansionPerK:8.6e-6,stressFreeTemperatureC:20});
 const [approved,setApproved]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function stop(){worker.current?.terminate();worker.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 useEffect(()=>{stop();setApproved(false);setBusy(false);setResult(null);setError("");return stop;},[baseline,candidate,input]);
 let invalid="";try{validateThermoelasticInputs(input);}catch(e){invalid=e instanceof Error?e.message:"Invalid inputs.";}
 function run(){
  if(!approved||invalid||baselineIndex===candidateIndex)return;
  stop();setBusy(true);setResult(null);setError("");
  try{
   const w=new Worker(new URL("../lib/cad-thermoelastic.worker.ts",import.meta.url));worker.current=w;
   const fail=(message:string)=>{if(worker.current!==w)return;stop();setBusy(false);setApproved(false);setError(message);};
   w.onmessage=e=>{if(worker.current!==w)return;if(e.data.ok===true){stop();setBusy(false);setResult(e.data.result);}else fail(e.data.error??"Comparison failed.");};
   w.onerror=()=>fail("Thermoelastic worker failed.");w.onmessageerror=()=>fail("Could not decode worker response.");
   timer.current=setTimeout(()=>fail("Thermoelastic calculation exceeded 360 seconds; no result published."),360000);
   w.postMessage({baseline,candidate,input});
  }catch(e){stop();setBusy(false);setError(e instanceof Error?e.message:"Unable to start comparison.");}
 }
 function save(){if(!result)return;const u=URL.createObjectURL(new Blob([JSON.stringify({baselineRevision:baselineIndex+1,candidateRevision:candidateIndex+1,...result},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="orientai-steady-thermoelastic-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 const structural=[["youngModulusMPa","Young modulus (MPa)"],["poissonRatio","Poisson ratio"],["forceXN","Force X (N)"],["forceYN","Force Y (N)"],["forceZN","Force Z (N)"]] as const;
 const thermal=[["conductivityWmK","Conductivity (W/m K)"],["baseTemperatureC","Base temperature (°C)"],["topFluxWm2","Top heat flux (W/m²)"]] as const;
 return <details style={{borderTop:"1px solid #aebdca",paddingTop:10}}><summary><strong>Steady thermoelastic comparison</strong></summary>
  <p style={{fontSize:12}}>One-way steady heat conduction to elastic thermal expansion. Illustrative material assumptions, not qualified properties. Thermal boundaries are Z-min temperature and Z-max heat flux; structural loads use original part axes. This is not LPBF residual stress.</p>
  <fieldset disabled={busy} style={{minWidth:0,display:"grid",gap:5}}><legend>Reviewed thermoelastic assumptions</legend>
   <label>Fixed extreme face<select value={input.structural.fixedFace??"z-min"} onChange={e=>setInput(p=>({...p,structural:{...p.structural,fixedFace:e.target.value as EndFace}}))}>{END_FACES.map(f=><option key={f}>{f}</option>)}</select></label>
   {structural.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={input.structural[k]??0} onChange={e=>setInput(p=>({...p,structural:{...p.structural,[k]:Number(e.target.value)}}))}/></label>)}
   {thermal.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={input.thermal[k]} onChange={e=>setInput(p=>({...p,thermal:{...p.thermal,[k]:Number(e.target.value)}}))}/></label>)}
   <label>Shared resolution (6–12)<input type="number" min={6} max={12} step={1} style={{width:"100%"}} value={input.structural.resolution} onChange={e=>{const resolution=Number(e.target.value);setInput(p=>({...p,structural:{...p.structural,resolution},thermal:{...p.thermal,resolution}}));}}/></label>
   <label>Linear expansion coefficient (1/K)<input type="number" step="any" style={{width:"100%"}} value={input.expansionPerK} onChange={e=>setInput(p=>({...p,expansionPerK:Number(e.target.value)}))}/></label>
   <label>Stress-free reference temperature (°C)<input type="number" step="any" style={{width:"100%"}} value={input.stressFreeTemperatureC} onChange={e=>setInput(p=>({...p,stressFreeTemperatureC:Number(e.target.value)}))}/></label>
  </fieldset>
  {invalid&&<p role="alert">{invalid}</p>}
  <label><input type="checkbox" checked={approved} disabled={busy||!!invalid} onChange={e=>setApproved(e.target.checked)}/> I reviewed these assumptions for both revisions and understand the simplified constraints.</label>
  <button type="button" disabled={!approved||!!invalid||busy||baselineIndex===candidateIndex} onClick={run}>{busy?"Running thermoelastic comparison…":"Compare thermal expansion response"}</button>
  {busy&&<button type="button" onClick={()=>{stop();setBusy(false);setApproved(false);setError("Comparison cancelled; results withheld.");}}>Cancel</button>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status" style={{fontSize:12,display:"grid",gap:6}}>
   {([["Baseline",result.before],["Candidate",result.after]] as const).map(([label,v])=><div key={label}><strong>{label}</strong><div>Steady temperature {v.thermal.minC.toFixed(2)}–{v.thermal.maxC.toFixed(2)} °C</div><div>Mechanical-only → combined stress {v.mechanical.maxVonMisesMPa.toPrecision(4)} → {v.combined.maxVonMisesMPa.toPrecision(4)} MPa</div><div>Mechanical-only → combined displacement {v.mechanical.maxDisplacementMm.toPrecision(4)} → {v.combined.maxDisplacementMm.toPrecision(4)} mm</div><div>Voxel size {v.mesh.cellSizeMm.toFixed(3)} mm</div><div>Absolute force imbalance {v.combined.absoluteForceImbalanceN.toExponential(3)} N</div></div>)}
   <div>Combined stress change {result.delta.combinedStressMPa.toPrecision(4)} MPa</div><div>Combined displacement change {result.delta.combinedDisplacementMm.toPrecision(4)} mm</div><small>{result.limitation}</small><button type="button" onClick={save}>Export thermoelastic evidence</button>
  </div>}
 </details>;
}

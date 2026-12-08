"use client";
import CoreStudyViews from "./CoreStudyViews";
import {useEffect,useRef,useState} from "react";
import {CORE_MATERIALS,CORE_LPBF_NOTICE,defaultCoreProcess,calculateCoreProcess,validCoreProcess,type CoreProcessInput,type CoreProcessEvidence} from "@/lib/core-lpbf-study";
const fields=[["powerW","Laser power (W)"],["speedMmS","Scan speed (mm/s)"],["hatchMm","Hatch spacing (mm)"],["preheatC","Build-plate preheat (°C)"],["conductivity","Conductivity (W/m·K)"],["density","Density (kg/m³)"],["heatCapacity","Specific heat (J/kg·K)"],["expansion","Thermal expansion (1/K)"]] as const;
export default function CoreProcessPanel({layerMm,evidence,onEvidence,runRequest=0}:{layerMm:number;evidence:CoreProcessEvidence|null;onEvidence:(e:CoreProcessEvidence|null)=>void;runRequest?:number}){
 const [input,setInput]=useState<CoreProcessInput>(()=>evidence?.input??defaultCoreProcess(layerMm));
 const p={...input,layerMm};
 const [error,setError]=useState("");const seenRun=useRef(runRequest);
 function calculate(){setError("");try{onEvidence(calculateCoreProcess(p));}catch(e){onEvidence(null);setError(e instanceof Error?e.message:"Process indicator calculation failed.");}}
 useEffect(()=>{if(seenRun.current===runRequest)return;seenRun.current=runRequest;calculate();},[runRequest]);
 function edit(v:CoreProcessInput){setInput(v);onEvidence(null);setError("");}
 return <div className="ocThermal"><h3>LPBF process and material inputs</h3><p>{CORE_LPBF_NOTICE}</p>
 <CoreStudyViews resultKey={evidence} hasResult={!!evidence} setup={<><label>Illustrative material preset<select onChange={e=>{const m=CORE_MATERIALS.find(m=>m.id===e.target.value);if(m)edit({...p,material:m.name,conductivity:m.conductivity,density:m.density,heatCapacity:m.heatCapacity,expansion:m.expansion});}} defaultValue="custom">{CORE_MATERIALS.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <label>Material description<input value={p.material} onChange={e=>edit({...p,material:e.target.value})}/></label>
 <div className="ocThermalInputs">{fields.filter(([k])=>["powerW","speedMmS","hatchMm","preheatC"].includes(k)).map(([k,label])=><label key={k}>{label}<input type="number" step="any" value={Number.isFinite(p[k])?p[k]:""} onChange={e=>edit({...p,[k]:e.target.value===""?NaN:Number(e.target.value)})}/></label>)}</div><details className="ocAdvancedSettings"><summary>Material properties</summary><div className="ocThermalInputs">{fields.filter(([k])=>!["powerW","speedMmS","hatchMm","preheatC"].includes(k)).map(([k,label])=><label key={k}>{label}<input type="number" step="any" value={Number.isFinite(p[k])?p[k]:""} onChange={e=>edit({...p,[k]:e.target.value===""?NaN:Number(e.target.value)})}/></label>)}</div></details>
 <p>Configured layer thickness: {layerMm} mm (edit in manufacturing constraints). Material values are teaching assumptions; not linked automatically to the separate thermal solver.</p>
 <button className="ocPrimary" disabled={!validCoreProcess(p)} onClick={calculate}>Calculate LPBF energy indicators</button>
 {error&&<p role="alert" className="ocWarning">{error}</p>}</>} results={<>{evidence&&<><div className="ocStats"><div><small>Line energy</small><strong>{evidence.assessment.indicators.lineEnergyJMm?.toFixed(3)} J/mm</strong></div><div><small>Area energy</small><strong>{evidence.assessment.indicators.areaEnergyJMm2?.toFixed(3)} J/mm²</strong></div><div><small>Volume energy</small><strong>{evidence.assessment.indicators.volumeEnergyJMm3?.toFixed(2)} J/mm³</strong></div></div><p>Thermal diffusivity: {evidence.thermalDiffusivityM2S.toExponential(3)} m²/s. No qualified process window supplied; defect risk remains unassessed.</p></>}
 </>}/></div>;
}

"use client";
import {DEFAULT_SERVICE_SETUP,END_FACES,type EndFace} from "@/lib/service-load";
import {DEFAULT_MESH_SENSITIVITY,type MeshSensitivityLimits} from "@/lib/cad-mesh-sensitivity";
import type {VariantServiceConstraints,ServiceLimits} from "@/lib/cad-variant-service-constraints";
export function defaultVariantConstraints():VariantServiceConstraints{return {inputs:{structural:{...DEFAULT_SERVICE_SETUP,resolution:6},thermal:{conductivityWmK:6.7,baseTemperatureC:20,topFluxWm2:1000,resolution:6}},limits:{}};}
export default function CadVariantServiceFields({value,onChange,disabled}:{value:VariantServiceConstraints;onChange:(next:VariantServiceConstraints)=>void;disabled:boolean}){
 const {inputs,limits}=value,s=inputs.structural,t=inputs.thermal;
 const sf=[["youngModulusMPa","Young modulus (MPa)"],["poissonRatio","Poisson ratio"],["forceXN","Force X (N)"],["forceYN","Force Y (N)"],["forceZN","Force Z (N)"],["resolution","Structural resolution (6–12)"]] as const;
 const tf=[["conductivityWmK","Conductivity (W/m K)"],["baseTemperatureC","Base temperature (°C)"],["topFluxWm2","Top heat flux (W/m²)"],["resolution","Thermal resolution (6–24)"]] as const;
 const lf:[keyof ServiceLimits,string][]=[["maxStressMPa","Maximum model stress (MPa)"],["maxDisplacementMm","Maximum displacement (mm)"],["maxTemperatureC","Maximum steady temperature (°C)"]];
 return <fieldset disabled={disabled} style={{display:"grid",gap:5,minWidth:0}}><legend>Optional service constraints</legend>
  <small>Illustrative inputs; confirm actual material, forces and boundaries. Both service solvers run on each screened geometry in original part axes, not build axes. Limits are research-model screening criteria, not allowables.</small>
  <label>Fixed extreme face<select value={s.fixedFace??"z-min"} onChange={e=>onChange({...value,inputs:{...inputs,structural:{...s,fixedFace:e.target.value as EndFace}}})}>{END_FACES.map(f=><option key={f}>{f}</option>)}</select></label>
  {sf.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={s[k]??0} onChange={e=>onChange({...value,inputs:{...inputs,structural:{...s,[k]:Number(e.target.value)}}})}/></label>)}
  {tf.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={t[k]} onChange={e=>onChange({...value,inputs:{...inputs,thermal:{...t,[k]:Number(e.target.value)}}})}/></label>)}
  <small>Enter at least one limit. Leave other limits blank to keep them unassessed.</small>
  {lf.map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={limits[k]??""} placeholder="Not assessed" onChange={e=>onChange({...value,limits:{...limits,[k]:e.target.value===""?undefined:Number(e.target.value)}})}/></label>)}
  <label><input type="checkbox" checked={!!value.meshSensitivity} onChange={e=>onChange({...value,meshSensitivity:e.target.checked?{...DEFAULT_MESH_SENSITIVITY}:undefined})}/> Require two-resolution sensitivity check</label>
  {value.meshSensitivity&&<>
   <small>Preliminary tolerances, not qualified convergence criteria. Choose structural resolution below 12 and thermal below 24. Service limits must be satisfied on both meshes.</small>
   {([["stressPercent","Maximum stress change (%)"],["displacementPercent","Maximum displacement change (%)"],["temperatureRisePercent","Maximum temperature-rise change (%)"],["temperatureAbsoluteC","Absolute temperature allowance (°C)"]] as [keyof MeshSensitivityLimits,string][]).map(([k,label])=><label key={k}>{label}<input type="number" step="any" style={{width:"100%"}} value={value.meshSensitivity![k]} onChange={e=>onChange({...value,meshSensitivity:{...value.meshSensitivity!,[k]:Number(e.target.value)}})}/></label>)}
  </>}
 </fieldset>;
}

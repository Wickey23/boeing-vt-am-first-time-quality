"use client";
import type {LpbfInputs} from "@/lib/lpbf-transient";
const labels:Record<keyof LpbfInputs,string>={laserPowerW:"Laser power (W)",scanSpeedMmS:"Scan speed (mm/s)",hatchSpacingMm:"Hatch spacing (mm)",layerThicknessMm:"Physical layer thickness (mm)",absorbedFraction:"Effective absorbed fraction",recoatSecondsPerLayer:"Recoating dwell per layer (s)",densityKgM3:"Density (kg/m³)",specificHeatJKgK:"Specific heat (J/kg K)",conductivityWmK:"Conductivity (W/m K)",solidusC:"Nominal solidus (°C)",ambientTemperatureC:"Ambient (°C)",plateTemperatureC:"Plate (°C)",convectionWm2K:"Convection (W/m² K)",resolution:"Voxel resolution (6–16)"};
export default function CadProcessThermalFields({value,onChange,disabled}:{value:LpbfInputs;onChange:(v:LpbfInputs)=>void;disabled:boolean}){
 return <fieldset disabled={disabled} style={{minWidth:0,display:"grid",gap:6}}><legend>Uniform-slab LPBF research inputs</legend>
  <small>Illustrative inputs only. Confirm material and machine assumptions. Original CAD Z is the build axis; layer pitch must match preflight. No actual scan path, supports, powder conduction or phase change is represented.</small>
  {(Object.keys(labels) as (keyof LpbfInputs)[]).map(k=><label key={k}>{labels[k]}<input type="number" step="any" style={{width:"100%"}} value={value[k]} onChange={e=>onChange({...value,[k]:Number(e.target.value)})}/></label>)}
 </fieldset>;
}

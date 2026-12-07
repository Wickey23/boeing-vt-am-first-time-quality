"use client";
import {useState} from "react";
import type {Settings} from "@/lib/analysis-workspace";
export const CORE_CONSTRAINT_FIELDS=[
 {key:"x",label:"Build envelope X (mm)",min:1,max:5000,step:1},
 {key:"y",label:"Build envelope Y (mm)",min:1,max:5000,step:1},
 {key:"z",label:"Build envelope Z (mm)",min:1,max:5000,step:1},
 {key:"overhangDeg",label:"Down-facing screening angle (°)",min:0,max:89,step:1},
 {key:"layerHeightMm",label:"Assumed layer thickness (mm)",min:.01,max:1,step:.01},
 {key:"support",label:"Support proxy priority",min:0,max:100,step:1},
 {key:"height",label:"Build height priority",min:0,max:100,step:1},
 {key:"contact",label:"Plate contact priority",min:0,max:100,step:1}
] as const;
type Key=typeof CORE_CONSTRAINT_FIELDS[number]["key"];
type Draft=Record<Key,string>;
type Props={settings:Settings;onApply:(patch:Partial<Pick<Settings,Key>>)=>void;busy:boolean};
export default function CoreConstraints({settings,onApply,busy}:Props){
 const [draft,setDraft]=useState<Draft>(()=>Object.fromEntries(CORE_CONSTRAINT_FIELDS.map(f=>[f.key,String(settings[f.key])])) as Draft);
 const [message,setMessage]=useState("");
 const valid=CORE_CONSTRAINT_FIELDS.every(f=>draft[f.key].trim()!==""&&Number.isFinite(Number(draft[f.key]))&&Number(draft[f.key])>=f.min&&Number(draft[f.key])<=f.max)&&Number(draft.support)+Number(draft.height)+Number(draft.contact)>0;
 const changed=CORE_CONSTRAINT_FIELDS.some(f=>Number(draft[f.key])!==settings[f.key]);
 function apply(){if(!valid||!changed)return;const patch:Partial<Pick<Settings,Key>>={};for(const f of CORE_CONSTRAINT_FIELDS){const n=Number(draft[f.key]);if(n!==settings[f.key])patch[f.key]=n;}onApply(patch);setMessage("Study assumptions updated. Run orientation screening again.");}
 return <details><summary>Study assumptions and manufacturing constraints</summary><div className="ocThermal">
 <p>Configured inputs are illustrative until checked against the actual machine, alloy and process. The geometric layer count is ceil(build height / assumed layer thickness); it is not a toolpath or production-time prediction.</p>
 <div className="ocThermalInputs">{CORE_CONSTRAINT_FIELDS.map(f=><label key={f.key}>{f.label}<input type="number" min={f.min} max={f.max} step={f.step} value={draft[f.key]} onChange={e=>{setDraft(s=>({...s,[f.key]:e.target.value}));setMessage("");}}/></label>)}</div>
 <small>Higher priority increases the relative importance of the geometric objective; weights are normalized internally. These are not probabilities of success.</small>
 {!valid&&<p className="ocWarning">Enter values inside the supported ranges and at least one nonzero ranking priority.</p>}
 <button type="button" disabled={!valid||!changed||busy} onClick={apply}>Apply manufacturing constraints</button>{changed&&<small>Unapplied changes do not affect analysis or reports.</small>}{message&&<p role="status">{message}</p>}
 </div></details>;
}

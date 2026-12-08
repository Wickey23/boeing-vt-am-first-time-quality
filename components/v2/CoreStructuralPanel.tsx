"use client";
import {useEffect,useRef,useState} from "react";
import {DEFAULT_SERVICE_SETUP,END_FACES,type ServiceSetup} from "@/lib/service-load";
import {isExactFuselageFixture} from "@/lib/core-fuselage-structural";
import {CORE_STRUCTURAL_NOTICE,type CoreStructuralEvidence} from "@/lib/core-structural-study";
type Props={file:File;hash:string;identity:string;scale:number;evidence:CoreStructuralEvidence|null;onEvidence:(e:CoreStructuralEvidence|null)=>void;onField:(kind:"stress"|"displacement"|null)=>void;};
const fields=[["youngModulusMPa","Elastic modulus (MPa)"],["poissonRatio","Poisson ratio"],["forceXN","Force X (N)"],["forceYN","Force Y (N)"],["forceZN","Force Z (N)"],["resolution","Voxel resolution (6–12)"]] as const;
export default function CoreStructuralPanel({file,hash,identity,scale,evidence,onEvidence,onField}:Props){
 const [input,setInput]=useState<ServiceSetup>(()=>evidence?.field.input??{...DEFAULT_SERVICE_SETUP,fixedFace:"y-min",forceXN:0,forceYN:100,forceZN:0,resolution:12});
 const [skin,setSkin]=useState(false);
 useEffect(()=>{let live=true;file.arrayBuffer().then(bytes=>{if(live)setSkin(isExactFuselageFixture(bytes));}).catch(()=>{if(live)setSkin(false);});return()=>{live=false;};},[file]);
 const [reviewed,setReviewed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");const seq=useRef(0);
 useEffect(()=>()=>{seq.current++;},[]);
 function edit(p:ServiceSetup){seq.current++;setBusy(false);setInput(p);setReviewed(false);onEvidence(null);onField(null);}
 async function calculate(){if(busy||!reviewed)return;const id=++seq.current;setBusy(true);setError("");onEvidence(null);onField(null);
 try{if(file.size>1024*1024)throw Error("Local structural study is limited to STL files up to 1 MB.");const {solveCoreStructural}=await import("@/lib/core-structural-study");const bytes=await file.arrayBuffer();if(id!==seq.current)return;const result=solveCoreStructural(bytes,scale,input);if(id!==seq.current)return;onEvidence({identity,sourceSha256:hash,...result,provenance:"HYPOTHETICAL_SERVICE_LOAD",notice:CORE_STRUCTURAL_NOTICE});onField("stress");setView("results");}catch(e){if(id===seq.current)setError(e instanceof Error?e.message:"Structural solve failed");}finally{if(id===seq.current)setBusy(false);}}
 const f=evidence?.field;
 const [view,setView]=useState<"settings"|"results">("settings");
 return <div className="ocThermal ocCompactStage"><h3>Service-load stress and displacement</h3><nav className="ocCompactTabs" aria-label="Service load views"><button type="button" aria-pressed={view==="settings"} onClick={()=>setView("settings")}>Settings</button><button type="button" aria-pressed={view==="results"} disabled={!f} onClick={()=>setView("results")}>Results</button></nav><details><summary>Method and limitations</summary><p>{CORE_STRUCTURAL_NOTICE}</p></details><div className="ocCompactContent" hidden={view!=="settings"}>
 <label>Clamped end (original part axes)<select value={input.fixedFace} onChange={e=>edit({...input,fixedFace:e.target.value as ServiceSetup["fixedFace"]})}>{(skin?END_FACES.filter(f=>f==="y-min"||f==="y-max"):END_FACES).map(f=><option key={f}>{f}</option>)}</select></label>
 {skin&&<p className="ocMetric">Conforming fuselage mesh · 60 angular segments, 2 cells through thickness, adjustable axial divisions. Both axial end clamps preserve the actual skin and ribs.</p>}
 <div className="ocThermalInputs">{fields.map(([k,label])=><label key={k}>{skin&&k==="resolution"?"Axial mesh divisions (6–12)":label}<input type="number" step="any" value={Number.isFinite(input[k])?input[k]:""} onChange={e=>edit({...input,[k]:e.target.value===""?NaN:Number(e.target.value)})}/></label>)}</div>
 <label className="ocThermalConfirm"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I have reviewed these hypothetical service loads and material assumptions.</label>
 <button className="ocPrimary" disabled={busy||!reviewed} onClick={()=>void calculate()}>{busy?"Solving linear elasticity…":"Calculate service-load field"}</button></div>
 {error&&<p role="alert" className="ocWarning">{error}</p>}
 {f&&view==="results"&&<><div className="ocStats"><div><small>Peak element von Mises</small><strong>{f.solver.maxVonMisesMPa.toFixed(3)} MPa</strong></div><div><small>Peak displacement</small><strong>{f.solver.maxDisplacementMm.toFixed(5)} mm</strong></div><div><small>Volume deviation</small><strong>{(100*(evidence?.volumeDeviation??0)).toFixed(2)}%</strong></div></div>
 <p>{evidence?.meshMethod==="CONFORMING_SYNTHETIC_SKIN"?"Conforming solid mesh":"Voxel mesh"} · {f.mesh.tetrahedra} tetrahedra · Force imbalance {f.solver.relativeForceImbalance?.toExponential(2)} · solver residual {f.solver.relativeResidual.toExponential(2)}. Surface colors are projected cell averages. Passing these checks does not establish mesh convergence or structural qualification.</p><div className="ocCompareButtons"><button onClick={()=>onField("stress")}>Show stress field</button><button onClick={()=>onField("displacement")}>Show displacement field</button><button onClick={()=>onField(null)}>Show plain geometry</button></div></>}
 </div>;
}

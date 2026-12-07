"use client";
import {useState,useEffect,useRef} from "react";
import {evaluateThinWallStrip,STRIP_NOTICE,THICKNESS_NOTICE,type StripInput,type CoreAerospaceEvidence} from "@/lib/core-aerospace-study";
import {FUSELAGE_PANEL,fuselageNominalVolumeMm3} from "@/lib/orientai-benchmark-parts";
type Props={file:File;hash:string;identity:string;candidateId:string;scale:number;demo:boolean;evidence:CoreAerospaceEvidence|null;onEvidence:(e:CoreAerospaceEvidence|null)=>void;onHighlight:(ids:number[])=>void;onSupports:(show:boolean)=>void};
const fields=[["areaMm2","Axial cross section (mm²)"],["lengthMm","Axial length (mm)"],["thicknessMm","Nominal skin (mm)"],["bayWidthMm","Idealized stiffener bay width (mm)"],["youngModulusMPa","Elastic modulus (MPa)"],["poisson","Poisson ratio"],["compressionN","Axial compression (N)"],["expansionPerK","Expansion coefficient (1/K)"],["deltaTemperatureC","Uniform temperature change (°C)"]] as const;
export default function CoreAerospacePanel({file,hash,identity,candidateId,scale,demo,evidence,onEvidence,onHighlight,onSupports}:Props){
 const fresh=():CoreAerospaceEvidence=>({identity,sourceSha256:hash,candidateId,thickness:null,strip:null,supportPreviewRequested:false});
 const [threshold,setThreshold]=useState(evidence?.thickness?.thresholdMm??3),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [input,setInput]=useState<StripInput>(()=>evidence?.strip?.input??{areaMm2:demo?fuselageNominalVolumeMm3()/FUSELAGE_PANEL.axialLengthMm*scale**2:100,lengthMm:demo?36*scale:30,thicknessMm:demo?2.5*scale:2,bayWidthMm:demo?18*scale:20,youngModulusMPa:110000,poisson:.3,compressionN:1000,expansionPerK:9e-6,deltaTemperatureC:100});
 const [confirmed,setConfirmed]=useState(false),generation=useRef(0);
 const latest=useRef(evidence);latest.current=evidence;
 function patch(p:Partial<CoreAerospaceEvidence>){const next={...fresh(),...latest.current,...p};latest.current=next;onEvidence(next);}
 useEffect(()=>()=>{generation.current++;},[]);
 async function thickness(){if(busy||!Number.isFinite(threshold)||threshold<=0)return;const id=++generation.current;setError("");patch({thickness:null});onHighlight([]);setBusy(true);
 try{if(file.size>1024*1024)throw Error("Local thickness screen is limited to STL files up to 1 MB.");const {screenWallThickness}=await import("@/lib/core-aerospace-study");const bytes=await file.arrayBuffer();if(id!==generation.current)return;const result=screenWallThickness(bytes,scale,threshold);if(id!==generation.current)return;patch({thickness:result});}
 catch(e){if(id===generation.current)setError(e instanceof Error?e.message:"Thickness screening failed");}finally{if(id===generation.current)setBusy(false);}}
 const t=evidence?.thickness,s=evidence?.strip;
 return <div className="ocThermal"><h3>Wall thickness screening</h3><p>{THICKNESS_NOTICE}</p>
 <label>Wall review threshold (mm)<input type="number" min=".01" step=".1" value={Number.isFinite(threshold)?threshold:""} onChange={e=>{generation.current++;setBusy(false);setThreshold(e.target.value===""?NaN:Number(e.target.value));patch({thickness:null});onHighlight([]);}}/></label>
 <button className="ocPrimary" disabled={busy||!Number.isFinite(threshold)||threshold<=0} onClick={()=>void thickness()}>{busy?"Sampling walls…":"Calculate sampled wall thickness"}</button>
 {t&&<><div className="ocStats"><div><small>Minimum sample</small><strong>{t.minMm?.toFixed(3)??"—"} mm</strong></div><div><small>Below threshold</small><strong>{t.belowThresholdTriangles.length}</strong></div><div><small>Unresolved</small><strong>{t.unresolved}</strong></div></div><p>{t.valid} valid of {t.sampled} sampled triangles ({t.totalTriangles} source triangles).</p><button disabled={!t.belowThresholdTriangles.length} onClick={()=>onHighlight(t.belowThresholdTriangles)}>Highlight sampled thin regions</button><button onClick={()=>onHighlight([])}>Clear wall highlight</button></>}
 <h3>Support and anchoring preview</h3><p>Display sampled vertical conceptual supports under down-facing facets. Not printable support geometry, thermal contact, or support removal verification.</p>
 <button onClick={()=>{const show=!evidence?.supportPreviewRequested;patch({supportPreviewRequested:show});onSupports(show);}}>{evidence?.supportPreviewRequested?"Hide":"Show"} conceptual support posts</button>
 <h3>Thin-wall analytical reference</h3><p>{STRIP_NOTICE}</p><div className="ocThermalInputs">{fields.map(([k,label])=><label key={k}>{label}<input type="number" step="any" value={Number.isFinite(input[k])?input[k]:""} onChange={e=>{setInput(p=>({...p,[k]:e.target.value===""?NaN:Number(e.target.value)}));setConfirmed(false);patch({strip:null});}}/></label>)}</div>
 <label className="ocThermalConfirm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Review hypothetical load and idealized flat-strip assumptions.</label><button className="ocPrimary" disabled={!confirmed} onClick={()=>{setError("");try{patch({strip:evaluateThinWallStrip(input)});}catch(e){patch({strip:null});setError(e instanceof Error?e.message:"Invalid assumptions");}}}>Calculate analytical references</button>
 {s&&<div className="ocStats"><div><small>Average compression</small><strong>{s.averageCompressionMPa.toFixed(2)} MPa</strong></div><div><small>Ideal elastic strip buckling</small><strong>{s.idealStripBucklingMPa.toFixed(2)} MPa</strong></div><div><small>Free thermal expansion</small><strong>{s.freeExpansionMm.toFixed(4)} mm</strong></div></div>}
 {error&&<p role="alert" className="ocWarning">{error}</p>}
 </div>;
}

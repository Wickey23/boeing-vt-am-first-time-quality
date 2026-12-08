"use client";
import CoreStudyViews from "./CoreStudyViews";
import {useEffect,useRef,useState} from "react";
import type {Candidate} from "@/lib/orientation-engine";
import {CORE_LAYER_NOTICE,type CoreLayerEvidence} from "@/lib/core-lpbf-study";
type Props={file:File;sha:string;identity:string;candidate:Candidate;unitScale:number;configuredLayerMm:number;evidence:CoreLayerEvidence|null;onEvidence:(e:CoreLayerEvidence|null)=>void;index:number;onIndex:(i:number)=>void;cutEnabled:boolean;onCutEnabled:(v:boolean)=>void;runRequest?:number};
export default function CoreLayerPanel({file,sha,identity,candidate,unitScale,configuredLayerMm,evidence,onEvidence,index,onIndex,cutEnabled,onCutEnabled,runRequest=0}:Props){
 const [pitch,setPitch]=useState(evidence?.slices.grid.xyPitchMm??2),[thickness,setThickness]=useState(evidence?.slices.grid.layerThicknessMm??1),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const worker=useRef<Worker|null>(null),seq=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|undefined>();
 function stop(){seq.current++;worker.current?.terminate();worker.current=null;clearTimeout(timer.current);setBusy(false);}
 useEffect(()=>()=>{seq.current++;worker.current?.terminate();clearTimeout(timer.current);},[]);
 function edit(){stop();onEvidence(null);onIndex(0);setError("");}
 const valid=Number.isFinite(pitch)&&pitch>=.04&&pitch<=5&&Number.isFinite(thickness)&&thickness>=.01&&thickness<=1;
 async function calculate(){
  if(!valid||busy||!candidate.feasible)return;stop();setError("");onEvidence(null);onIndex(0);setBusy(true);const token=seq.current;
  try{const bytes=await file.arrayBuffer();if(token!==seq.current)return;const options={unitScaleToMm:unitScale,rotationDeg:candidate.rotation,xyPitchMm:pitch,layerThicknessMm:thickness};
   const finish=(data:any)=>{if(token!==seq.current)return;stop();const {ok,slices,islands,error}=data;if(!ok||!slices||!islands||slices.partSha256!==sha||islands.partSha256!==sha){setError(error??"Layer source identity mismatch.");return;}onEvidence({identity,sourceSha256:sha,candidateId:candidate.id,configuredLayerMm,slices,islands,notice:CORE_LAYER_NOTICE});};
   let fallbackStarted=false;
   const fallback=async()=>{if(fallbackStarted||token!==seq.current)return;fallbackStarted=true;worker.current?.terminate();clearTimeout(timer.current);try{if(file.size>1024*1024)throw Error("Worker unavailable; local fallback is limited to STL files up to 1 MB.");const {slicePhysicalStl}=await import("@/lib/lpbf-physical-slicer");const {reviewPhysicalLayerIslands}=await import("@/lib/lpbf-layer-island-review");if(token!==seq.current)return;const slices=await slicePhysicalStl(await file.arrayBuffer(),options);finish({ok:true,slices,islands:reviewPhysicalLayerIslands(slices)});}catch(e){finish({ok:false,error:e instanceof Error?e.message:"Local layer fallback failed"});}};
   let w:Worker;try{w=new Worker(new URL("../../workers/core-layers.worker.ts",import.meta.url));worker.current=w;}catch{void fallback();return;}
   timer.current=setTimeout(()=>{if(token!==seq.current)return;stop();setError("Layer worker timed out; use coarser sampling.");},120000);
   w.onerror=e=>{e.preventDefault();void fallback();};
   w.onmessage=e=>finish(e.data);w.onmessageerror=()=>void fallback();
   try{w.postMessage({file:bytes,options},[bytes]);}catch{void fallback();}
  }catch(e){if(token!==seq.current)return;stop();setError(e instanceof Error?e.message:"Layer calculation failed");}
 }
 const seenRun=useRef(runRequest);
 useEffect(()=>{if(seenRun.current===runRequest)return;seenRun.current=runRequest;if(busy)return;if(!valid||!candidate.feasible){setError("Review valid layer sampling settings and orientation before running.");return;}void calculate();},[runRequest]);
 const s=evidence?.slices,layer=s?.layers[Math.min(index,s.layers.length-1)],islands=evidence?.islands.islands.filter(i=>i.layer===layer?.layer)??[];
 const flagged=new Set(islands.flatMap(i=>i.cells.map(c=>c.x+","+c.y)));
 return <div className="ocThermal"><h3>Layer geometry and candidate islands</h3><p>{CORE_LAYER_NOTICE}</p>
 <CoreStudyViews resultKey={evidence} hasResult={!!(s&&layer)} setup={<><div className="ocThermalInputs"><label>XY sampling pitch (mm)<input type="number" min=".04" max="5" step=".1" value={Number.isFinite(pitch)?pitch:""} onChange={e=>{edit();setPitch(e.target.value===""?NaN:Number(e.target.value));}}/></label><label>Sample slice thickness (mm)<input type="number" min=".01" max="1" step=".01" value={Number.isFinite(thickness)?thickness:""} onChange={e=>{edit();setThickness(e.target.value===""?NaN:Number(e.target.value));}}/></label></div>
 <p>Configured LPBF layer thickness: {configuredLayerMm} mm. {thickness!==configuredLayerMm?"Coarse study slices differ from configured process layers.":"Sampling thickness matches configured process layer thickness; raster remains approximate."} Browser limit: 600 slices and 180,000 grid cells.</p>
 {!candidate.feasible&&<p className="ocWarning">Select a geometrically feasible orientation first.</p>}
 <button className="ocPrimary" disabled={!valid||busy||!candidate.feasible} onClick={()=>void calculate()}>{busy?"Sampling layers…":"Calculate sampled layers"}</button>{busy&&<button onClick={stop}>Cancel layer calculation</button>}{error&&<p role="alert" className="ocWarning">{error}</p>}
 </>} results={<>{s&&layer&&<><div className="ocStats"><div><small>Sample slices</small><strong>{s.grid.physicalLayers}</strong></div><div><small>Candidate islands (reported)</small><strong>{evidence?.islands.candidateCount}</strong></div><div><small>Volume difference</small><strong>{(s.geometry.relativeVolumeDifference*100).toFixed(2)}%</strong></div></div>
 <label className="ocThermalConfirm"><input type="checkbox" checked={cutEnabled} onChange={e=>onCutEnabled(e.target.checked)}/> Cut 3D model at selected sample plane</label><p>Orange contour in 3D = STL-plane intersection; the 2D raster estimates occupancy. The cut is a geometric inspection, not deposited material or a time step.</p><label>Inspect sample slice {layer.layer+1} of {s.layers.length}<input aria-label="Sample slice index" type="range" min={0} max={s.layers.length-1} step={1} value={layer.layer} onChange={e=>onIndex(Number(e.target.value))}/></label>
 <svg className="ocLayerRaster" viewBox={`0 0 ${s.grid.columns} ${s.grid.rows}`} role="img" aria-label="Sampled STL cross section with candidate islands">
 <rect width={s.grid.columns} height={s.grid.rows} fill="#e9eff5"/>{layer.cells.map(c=><rect key={c.x+","+c.y} x={c.x} y={s.grid.rows-1-c.y} width={1} height={1} fill={flagged.has(c.x+","+c.y)?"#e88a35":"#246a9d"} fillOpacity={Math.max(.25,c.coverage)}/>)}</svg>
 <p>Height above lowest point: {(layer.sampleZMm-s.grid.originMm.z).toFixed(3)} mm · sampled area {layer.areaMm2.toFixed(2)} mm² · {islands.length} reported candidate islands in this slice. Orange: candidate island; blue: sampled material.</p>
 <div className="ocCompareButtons"><button disabled={layer.layer===0} onClick={()=>onIndex(Math.max(0,index-1))}>Previous slice</button><button disabled={layer.layer===s.layers.length-1} onClick={()=>onIndex(Math.min(s.layers.length-1,index+1))}>Next slice</button>{!!evidence?.islands.islands.length&&<button onClick={()=>onIndex(evidence.islands.islands[0].layer)}>First candidate island</button>}</div>
 <details><summary>Sampling diagnostics</summary>{[...s.diagnostics,...(evidence?.islands.notes??[])].map((d,i)=><p key={i}>{d}</p>)}</details>
 </>}
 </>}/></div>;
}

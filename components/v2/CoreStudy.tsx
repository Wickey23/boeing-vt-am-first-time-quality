"use client";
import {useEffect,useRef,useState} from "react";
import dynamic from "next/dynamic";
import {useAnalysis} from "@/components/AnalysisProvider";
import {usePartInspection} from "@/components/PartInspection";
import ViewerErrorBoundary from "@/components/ViewerErrorBoundary";
import StudioCanvasFallback from "./StudioCanvasFallback";
import RiskPreflight from "./RiskPreflight";
import CoreThermalPanel from "./CoreThermalPanel";
import CoreConstraints from "./CoreConstraints";
import CoreProcessPanel from "./CoreProcessPanel";
import CoreLayerPanel from "./CoreLayerPanel";
import CoreAerospacePanel from "./CoreAerospacePanel";
import CoreStructuralPanel from "./CoreStructuralPanel";
import type {CoreStructuralEvidence} from "@/lib/core-structural-study";
import type {CoreAerospaceEvidence} from "@/lib/core-aerospace-study";
import type {CoreProcessEvidence,CoreLayerEvidence} from "@/lib/core-lpbf-study";
import type {CoreThermalEvidence} from "@/lib/core-thermal-study";
import {DEFAULT_SETTINGS,type Settings} from "@/lib/analysis-workspace";
import {SYNTHETIC_SCENARIOS,SYNTHETIC_DATA_NOTICE,scenarioFromFilename,syntheticFilename,scenarioBytes,matchingScenarioSettings} from "@/lib/core-synthetic-scenarios";
import {completedPart} from "@/lib/engineering-journey";
import {createOrientaiBenchmarkStl,ORIENTAI_BENCHMARKS,FUSELAGE_PANEL,createFuselagePanelStl,type BenchmarkPart} from "@/lib/orientai-benchmark-parts";
import type {LpbfPreflight} from "@/lib/lpbf-risk-preflight";
import {Box,FileUp,ArrowRight,CheckCircle2,Download,RotateCcw,ShieldCheck} from "lucide-react";
import "./core-study.css";
const ModelViewer=dynamic(()=>import("@/components/ModelViewer"),{ssr:false});
const STEPS=["Import part","Verify geometry","Compare orientations","Review risks","Export evidence"];
const ANALYSIS_TABS=[["risks","Risk review"],["process","LPBF process"],["layers","Layers"],["thermal","Temperature"],["assessment","LPBF assessment"],["aerospace","Thin-wall / structural"],["service","Service loads"]] as const;
type AnalysisTab=typeof ANALYSIS_TABS[number][0];
const BUILD_TABS=[["process","Process setup"],["layers","Layer inspection"],["thermal","Temperature"],["assessment","LPBF assessment"]] as const;
type BuildTab=typeof BUILD_TABS[number][0];
const fmt=(n:number)=>n.toLocaleString(undefined,{maximumFractionDigits:2});
const notice="Research screening only. No validated prediction of porosity, cracking, residual stress, structural performance or print success.";
const zero={x:0,y:0,z:0};
export default function CoreStudy(){
 const a=useAnalysis();
 const inspect=usePartInspection(a.file,a.settings.unitScale);
 const [step,setStep]=useState(0);
 const [analysisTab,setAnalysisTab]=useState<AnalysisTab>("risks");
 const [buildTab,setBuildTab]=useState<BuildTab>("layers");
 const [sliceIndex,setSliceIndex]=useState(0);
 const [sliceCut,setSliceCut]=useState(true);
 const [aerospace,setAerospace]=useState<CoreAerospaceEvidence|null>(null);
 const [showSupports,setShowSupports]=useState(false);
 const [structural,setStructural]=useState<CoreStructuralEvidence|null>(null);
 const [structuralMode,setStructuralMode]=useState<"stress"|"displacement"|null>(null);
 const [url,setUrl]=useState<string>();
 const [hash,setHash]=useState<string|null>(null);
 const [verifiedSynthetic,setVerifiedSynthetic]=useState<{file:File;sha:string}|null>(null);
 const [scenarioId,setScenarioId]=useState("unsupported-bridge--ample--45");
 const scenario=a.file&&verifiedSynthetic?.file===a.file&&verifiedSynthetic.sha===hash?scenarioFromFilename(a.file.name):undefined;
 const synthetic=Boolean(a.file&&verifiedSynthetic?.file===a.file&&verifiedSynthetic.sha===hash);
 const scenarioMatches=Boolean(scenario&&matchingScenarioSettings(scenario,a.settings));
 const fuselageDemo=synthetic&&a.file?.name===FUSELAGE_PANEL.filename;
 const [highlight,setHighlight]=useState<number[]>([]);
 const [showOverhangs,setShowOverhangs]=useState(false);
 const [risk,setRisk]=useState<LpbfPreflight|null>(null);
 const [thermal,setThermal]=useState<CoreThermalEvidence|null>(null);
 const [showThermal,setShowThermal]=useState(false);
 
 const [process,setProcess]=useState<CoreProcessEvidence|null>(null);
 const [layerStudy,setLayerStudy]=useState<CoreLayerEvidence|null>(null);
 
 const [error,setError]=useState("");
 const [exporting,setExporting]=useState(false);
 const [exported,setExported]=useState(false);
 const input=useRef<HTMLInputElement>(null);
 const confirmed=completedPart(a.journey,a.file,a.settings.unitScale);
 const validMesh=Boolean(inspect.data&&!inspect.data.audit.findings.some(f=>f.level==="blocker"));
 const run=a.result&&hash===a.result.source.fileHashSha256&&a.result.configuration.unitScale===a.settings.unitScale&&confirmed&&validMesh?a.result:null;
 const selected=run?.candidates.find(c=>c.id===a.selected)??run?.candidates[0];
 const baseline=run?.candidates.find(c=>c.id==="O01");
 const recommended=run?.candidates.find(c=>c.feasible);
 const rotation=step>=2?selected?.rotation??zero:zero;
 const thermalIdentity=run&&selected&&hash?run.runId+":"+selected.id+":"+hash:"";
 const currentThermal=thermal&&thermalIdentity&&thermal.identity===thermalIdentity?thermal:null;
 const currentLayers=layerStudy&&thermalIdentity&&layerStudy.identity===thermalIdentity?layerStudy:null;
 const selectedLayer=currentLayers?.slices.layers[Math.min(sliceIndex,currentLayers.slices.layers.length-1)];
 const cutHeightMm=step===3&&analysisTab==="layers"&&sliceCut&&selectedLayer&&currentLayers?selectedLayer.sampleZMm-currentLayers.slices.grid.originMm.z:undefined;
 const inBuild=step===3&&BUILD_TABS.some(t=>t[0]===analysisTab);
 const currentAerospace=aerospace&&thermalIdentity&&aerospace.identity===thermalIdentity?aerospace:null;
 const structuralIdentity=hash?hash+":"+a.settings.unitScale:"";
 const currentStructural=structural&&structural.identity===structuralIdentity?structural:null;
 const structuralField=step===3&&analysisTab==="service"&&structuralMode?currentStructural?.field[structuralMode]:undefined;
 useEffect(()=>{setStructural(null);setStructuralMode(null);},[structuralIdentity]);
 const currentProcess=process&&run&&process.input.layerMm===run.configuration.layerHeightMm?process:null;
 const thermalField=(step===4||step===3&&analysisTab==="thermal")&&showThermal&&!highlight.length?currentThermal?.field:undefined;
 useEffect(()=>{setThermal(null);setShowThermal(false);setLayerStudy(null);setSliceIndex(0);setSliceCut(true);setAerospace(null);setShowSupports(false);},[thermalIdentity]);
 useEffect(()=>{setProcess(null);},[a.file,a.settings.layerHeightMm]);
 const currentRisk=Boolean(run&&risk&&hash===risk.sourceSha256&&risk.unitScaleToMm===a.settings.unitScale&&selected&&(["x","y","z"] as const).every(k=>risk.rotationDeg[k]===selected.rotation[k]&&risk.assumedEnvelopeMm[k]===a.settings[k])&&risk.overhangThresholdDeg===a.settings.overhangDeg);
 useEffect(()=>{
  setHash(null);setVerifiedSynthetic(null);setRisk(null);setHighlight([]);setExported(false);
  if(!a.file){setUrl(undefined);return;}
  const object=URL.createObjectURL(a.file);setUrl(object);
  let live=true;
  const file=a.file;
  const digest=async(b:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
  void (async()=>{const actual=await digest(await file.arrayBuffer());if(!live)return;setHash(actual);const named=scenarioFromFilename(file.name);const basic=ORIENTAI_BENCHMARKS.find(b=>b.id+".stl"===file.name);const expected=named?scenarioBytes(named):basic?createOrientaiBenchmarkStl(basic.id):file.name===FUSELAGE_PANEL.filename?createFuselagePanelStl():null;if(expected&&await digest(expected)===actual&&live)setVerifiedSynthetic({file,sha:actual});})().catch(()=>{if(live)setError("Cannot verify STL identity in this browser.");});
  return()=>{live=false;URL.revokeObjectURL(object);};
 },[a.file]);
 useEffect(()=>{setRisk(null);setHighlight([]);setExported(false);},[a.settings,a.selected,a.result]);
 const gates=[Boolean(a.file),confirmed&&validMesh&&Boolean(hash),Boolean(run&&selected),currentRisk];
 function go(i:number,tab:AnalysisTab="risks"){if(i===3&&BUILD_TABS.some(t=>t[0]===tab))setBuildTab(tab as BuildTab);setAnalysisTab(tab);setShowSupports(false);if(i<3){setRisk(null);setExported(false);}setStep(i);setHighlight([]);setShowOverhangs(false);if(i<3)setShowThermal(false);setError("");}
 function load(f:File|undefined,settings:Settings=DEFAULT_SETTINGS){
  if(!f)return;
  if(!a.ready){setError("Local workspace is loading.");return;}
  if(!/\.stl$/i.test(f.name)||!f.size||f.size>20*1024*1024){setError("Choose a nonempty STL file, up to 20 MB.");return;}
  if(a.file&&!window.confirm("Replace the active local study? Export its evidence first if needed."))return;
  a.restoreProject({projectName:f.name.replace(/\.stl$/i,""),file:f,settings:{...settings},result:null,selected:null});
  setHash(null);setRisk(null);setExported(false);go(1);
 }
 function sample(id:BenchmarkPart){try{load(new File([createOrientaiBenchmarkStl(id)],id+".stl",{type:"model/stl"}));}catch(e){setError(e instanceof Error?e.message:"Could not load benchmark.");}}
 function loadFuselage(){try{load(new File([createFuselagePanelStl()],FUSELAGE_PANEL.filename,{type:"model/stl"}));}catch(e){setError(e instanceof Error?e.message:"Could not generate fuselage example.");}}
 function loadScenario(){const s=SYNTHETIC_SCENARIOS.find(s=>s.id===scenarioId);if(s)load(new File([scenarioBytes(s)],syntheticFilename(s),{type:"model/stl"}),s.settings);}
 function report(){
  if(!run||!selected||!risk||!currentRisk||!inspect.data)return null;
  return {schema:"orientai-core-1",originalCandidate:baseline??null,recommendedCandidate:recommended??null,generatedAt:new Date().toISOString(),qualification:"RESEARCH_ONLY",dataProvenance:synthetic?"SYNTHETIC_GEOMETRY":"USER_SUPPLIED_UNVERIFIED_ORIGIN",syntheticScenario:scenario?{id:scenario.id,settingsMatch:scenarioMatches,expected:scenarioMatches?scenario.expected:null,notice:SYNTHETIC_DATA_NOTICE}:null,aerospaceDemo:fuselageDemo?FUSELAGE_PANEL:null,source:run.source,unitsConfirmed:confirmed,inspection:inspect.data,configuration:run.configuration,orientationMethod:run.method,selectedCandidate:selected,candidates:run.candidates,localizedRisk:risk,thermalStudy:currentThermal,lpbfProcess:currentProcess,layerStudy:currentLayers,aerospaceStudy:currentAerospace,structuralStudy:currentStructural,limitations:[notice,"Support volume is a geometric proxy, not generated support material.","Cross-sections are sampled geometry, not a qualified toolpath."]};
 }
 function json(){const data=report();if(!data)return;const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=u;link.download="orientai-core-evidence.json";link.click();setTimeout(()=>URL.revokeObjectURL(u),1000);setExported(true);}
 async function pdf(){
  const data=report();if(!data)return;setExporting(true);setError("");
  try{
   const {jsPDF}=await import("jspdf");const doc=new jsPDF();let y=19;
   const write=(value:string,bold=false)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(bold?13:10);for(const line of doc.splitTextToSize(value.replace(/[^\x20-\x7e]/g," "),174) as string[]){if(y>275){doc.addPage();y=18;}doc.text(line,18,y);y+=bold?7:5;}y+=2;};
   write("ORIENTAI | Pre-build geometric screening",true);write("RESEARCH ONLY - NOT MANUFACTURING APPROVAL");write("Source: "+data.source.fileName+" | SHA-256: "+data.source.fileHashSha256);write("Generated: "+data.generatedAt);write("Data provenance: "+data.dataProvenance);if(data.syntheticScenario){write("Scenario: "+data.syntheticScenario.id);write("Original synthetic settings match: "+(data.syntheticScenario.settingsMatch?"yes":"no"));write(data.syntheticScenario.notice);}
   if(data.aerospaceDemo){write("Aerospace demonstration: "+data.aerospaceDemo.name,true);write("Nominal curved skin thickness "+data.aerospaceDemo.skinThicknessMm+" mm; "+data.aerospaceDemo.ribCount+" integral ribs; "+data.aerospaceDemo.notice);}
   write("Verified geometry",true);write("Dimensions (mm): "+Object.values(data.inspection.dimensions).map(fmt).join(" x ")+". Triangles: "+data.inspection.audit.triangles+". Open edges: "+data.inspection.audit.openEdges+". Nonmanifold edges: "+data.inspection.audit.nonManifoldEdges+".");for(const f of data.inspection.audit.findings)write(f.code+": "+f.message);
   write("Orientation selection",true);const c=data.selectedCandidate;write("Rank "+c.rank+" | "+c.id+" | rotation XYZ (deg): "+Object.values(c.rotation).map(fmt).join(", "));write("Height: "+fmt(c.buildHeightMm)+" mm; down-facing area: "+fmt(c.downFacingAreaMm2)+" mm2; support proxy: "+fmt(c.supportProxyMm3)+" mm3; envelope fit: "+(c.fitsEnvelope?"yes":"no"));write("Illustrative envelope (mm): "+[data.configuration.x,data.configuration.y,data.configuration.z].join(" x ")+"; angle: "+data.configuration.overhangDeg+" degrees.");write("Geometric layer count: "+c.estimatedLayers+" at "+data.configuration.layerHeightMm+" mm assumed layer thickness; no executed build plan. Ranking weights (support/height/contact): "+[data.configuration.support,data.configuration.height,data.configuration.contact].join("/"));
   if(data.originalCandidate){const b=data.originalCandidate;write("Original vs selected: height "+fmt(b.buildHeightMm)+" -> "+fmt(c.buildHeightMm)+" mm; support proxy "+fmt(b.supportProxyMm3)+" -> "+fmt(c.supportProxyMm3)+" mm3.");}
   write("Localized findings and next actions",true);for(const f of data.localizedRisk.findings){write(f.severity.toUpperCase()+" - "+f.title,true);write(f.observation);write("Evidence: "+f.evidence);write("Next action: "+f.nextAction);}
   if(data.thermalStudy){const t=data.thermalStudy,f=t.field;write("Optional steady temperature study (hypothetical inputs)",true);write(t.notice);write("Candidate "+t.candidateId+" | Conductivity "+f.input.conductivityWmK+" W/m/K; fixed base "+f.input.baseTemperatureC+" deg C; top flux "+f.input.topFluxWm2+" W/m2.");write("Calculated cell temperatures "+fmt(f.min)+" to "+fmt(f.max)+" deg C; "+f.mesh.cells+" cells; residual "+f.solver.relativeResidual.toExponential(2)+"; relative energy imbalance "+f.solver.relativeEnergyImbalance.toExponential(2)+".");if(t.meshSensitivity)write("Two-resolution peak difference: "+fmt(t.meshSensitivity.peakDifferenceC)+" deg C.");write("Projected surface array and solver details are included in JSON.");}
   if(data.lpbfProcess){const p=data.lpbfProcess,i=p.assessment.indicators;write("Hypothetical LPBF process inputs",true);write(p.notice);write("Material: "+p.input.material+"; power "+p.input.powerW+" W; scan speed "+p.input.speedMmS+" mm/s; hatch "+p.input.hatchMm+" mm; layer "+p.input.layerMm+" mm; preheat "+p.input.preheatC+" deg C.");write("Conductivity "+p.input.conductivity+" W/m/K; density "+p.input.density+" kg/m3; specific heat "+p.input.heatCapacity+" J/kg/K; expansion "+p.input.expansion+" 1/K.");write("Nominal line, area, volumetric energy: "+fmt(i.lineEnergyJMm??0)+" J/mm; "+fmt(i.areaEnergyJMm2??0)+" J/mm2; "+fmt(i.volumeEnergyJMm3??0)+" J/mm3. No qualified process window.");}
   if(data.layerStudy){const l=data.layerStudy,s=l.slices;write("Sampled layer geometry",true);write(l.notice);write("Candidate "+l.candidateId+"; configured LPBF thickness "+l.configuredLayerMm+" mm; sampled slice thickness "+s.grid.layerThicknessMm+" mm; XY pitch "+s.grid.xyPitchMm+" mm; "+s.grid.physicalLayers+" sample slices; "+l.islands.candidateCount+" reported candidate islands; sampled volume deviation "+fmt(100*s.geometry.relativeVolumeDifference)+"%.");for(const d of [...s.diagnostics,...l.islands.notes])write(d);}
   if(data.aerospaceStudy){const a=data.aerospaceStudy;write("Thin-wall research screening",true);if(a.thickness){write("Sampled thickness minimum: "+(a.thickness.minMm===null?"unresolved":fmt(a.thickness.minMm)+" mm")+"; "+a.thickness.belowThresholdTriangles.length+" samples below threshold; "+a.thickness.unresolved+" unresolved.");write(a.thickness.notice);}if(a.strip){write("Idealized axial compression "+fmt(a.strip.averageCompressionMPa)+" MPa; flat-strip elastic buckling reference "+fmt(a.strip.idealStripBucklingMPa)+" MPa; uniform free expansion "+fmt(a.strip.freeExpansionMm)+" mm.");write(a.strip.notice);}if(a.supportPreviewRequested)write("Conceptual supports displayed; no support qualification.");}
   if(data.structuralStudy){const s=data.structuralStudy;write("Hypothetical service-load FEM",true);write(s.notice);write("Peak element von Mises "+fmt(s.field.solver.maxVonMisesMPa)+" MPa; peak displacement "+s.field.solver.maxDisplacementMm.toPrecision(5)+" mm; voxel volume deviation "+fmt(s.volumeDeviation*100)+"%.");}
   write("Scope and limitations",true);for(const l of data.limitations)write(l);write("Full orientation table, source-triangle IDs and section samples are included in the JSON evidence.");
   doc.save("orientai-core-evidence.pdf");setExported(true);
  }catch(e){setError(e instanceof Error?e.message:"PDF export failed.");}finally{setExporting(false);}
 }
 return <div className="ocApp">
  <div className="ocHeader"><div className="ocBrand"><Box size={30}/><div><strong>ORIENTAI</strong><span>Metal additive manufacturing / first-time quality</span></div></div><div className="ocHeaderRight"><span><ShieldCheck size={15}/> Research prototype</span><button onClick={()=>{if(!a.file||window.confirm("Clear the active local study? Export its evidence first if needed.")){a.clear();setHash(null);setRisk(null);setExported(false);go(0);}}}><RotateCcw size={15}/> New study</button></div></div>
  <div className="ocIntro"><div><small>CORE WORKFLOW · LPBF</small><h1>LPBF pre-build assessment</h1><p>Geometry, build orientation, thermal studies and manufacturing evidence.</p></div><span className="ocVersion">ENGINEERING WORKBENCH · CORE</span></div>
  <nav className="ocSteps ocMainTabs" aria-label="Engineering analysis tabs">{[0,1,2].map(i=><button key={i} disabled={i!==step&&!gates.slice(0,i).every(Boolean)} aria-current={step===i?"step":undefined} onClick={()=>go(i)}>{STEPS[i]}</button>)}{ANALYSIS_TABS.filter(([id])=>id==="risks"||id==="layers"||id==="aerospace"||id==="service").map(([id,label])=><button key={id} disabled={!gates.slice(0,3).every(Boolean)} aria-current={step===3&&(id==="layers"?inBuild:analysisTab===id)?"step":undefined} onClick={()=>go(3,id==="layers"?buildTab:id)}>{id==="layers"?"Build Simulation":label}</button>)}<button disabled={!gates.every(Boolean)} aria-current={step===4?"step":undefined} onClick={()=>go(4)}>Export evidence</button></nav>
  <div className="ocGrid">
   <section className="ocViewer"><div className="ocViewerHead"><div><strong>3D engineering viewport</strong><small>{a.file?.name??"No STL loaded"}</small></div>{selected&&step>=2&&<span>Rank {selected.rank}</span>}</div><div className="ocCanvas">{url&&inspect.data?<ViewerErrorBoundary key={url} fallback={<StudioCanvasFallback url={url} rotation={rotation} unitScale={a.settings.unitScale} highlightTriangles={highlight} showOverhangs={showOverhangs} overhangDeg={a.settings.overhangDeg} field={structuralField??thermalField} cutHeightMm={cutHeightMm}/>}><ModelViewer url={url} unitScale={a.settings.unitScale} rotation={rotation} overhangDeg={a.settings.overhangDeg} showOverhangs={showOverhangs} highlightTriangles={highlight} field={structuralField??thermalField} fieldLabel={structuralField?structuralMode==="stress"?"Service stress":"Service displacement":"Steady temperature"} showSupports={Boolean(currentAerospace?.supportPreviewRequested)&&step===3&&analysisTab==="aerospace"} cadStyle coreStyle fitPadding={1.15} cutHeightMm={cutHeightMm}/></ViewerErrorBoundary>:<div className="ocEmpty"><Box size={58}/><strong>{a.file?"Inspecting STL…":"Load an STL to begin"}</strong><p>The model will appear here after geometry inspection.</p></div>}</div>{step===3&&analysisTab==="layers"&&currentLayers&&selectedLayer&&<div className="ocViewportLayers"><div><strong>Slice {selectedLayer.layer+1} / {currentLayers.slices.layers.length}</strong><span>{(selectedLayer.sampleZMm-currentLayers.slices.grid.originMm.z).toFixed(3)} mm above plate</span></div><input type="range" aria-label="3D layer position" min={0} max={currentLayers.slices.layers.length-1} step={1} value={selectedLayer.layer} onChange={e=>setSliceIndex(Number(e.target.value))}/><button aria-pressed={sliceCut} onClick={()=>setSliceCut(v=>!v)}>{sliceCut?"Show full part":"Show section cut"}</button></div>}<div className="ocViewerFoot"><span className="ocViewportStatus"><i/> {a.file?"Local STL geometry":"No active model"}</span>{highlight.length?highlight.length+" source triangles highlighted · review region, not a measured defect":cutHeightMm!==undefined?`Section ${selectedLayer!.layer+1} · Z ${cutHeightMm.toFixed(3)} mm above plate`:thermalField?"Computed steady temperature · hypothetical inputs":"Drag to orbit · scroll to zoom"}</div></section>
   <section className="ocPanel" aria-label={inBuild?"Build Simulation":step===3?ANALYSIS_TABS.find(t=>t[0]===analysisTab)?.[1]:STEPS[step]}>
    <div className="ocPanelHeading"><small>LPBF ENGINEERING STUDY</small><h2>{inBuild?"Build Simulation":step===3?ANALYSIS_TABS.find(t=>t[0]===analysisTab)?.[1]:STEPS[step]}</h2></div>{inBuild&&<nav className="ocBuildTabs" aria-label="Build Simulation sections">{BUILD_TABS.map(([id,label])=><button key={id} aria-current={analysisTab===id?"page":undefined} onClick={()=>go(3,id)}>{label}</button>)}</nav>}{synthetic&&<div className="ocCompare"><strong>SYNTHETIC DATA — geometry-only fixture</strong><p>{scenario?scenario.name:fuselageDemo?FUSELAGE_PANEL.name:"Public benchmark STL"}{scenario?" · "+scenario.angle+"° screening angle":""}</p>{scenario&&!scenarioMatches&&<p className="ocWarning">Inputs changed; original scenario expectations no longer apply.</p>}{scenario&&scenarioMatches&&<details><summary>Expected original-pose geometry</summary><p>Dimensions: {Object.values(scenario.expected.originalDimensionsMm).join(" × ")} mm. Original envelope fit: {scenario.expected.originalEnvelopeFits?"yes":"no"}. Any feasible sampled orientation expected: {scenario.expected.anyOrientationFits?"yes":"no"}. Elevated down-facing area: {scenario.expected.originalElevatedDownFacingAreaMm2} mm².</p></details>}{fuselageDemo&&<><p>Nominal skin: {FUSELAGE_PANEL.skinThicknessMm} mm · {FUSELAGE_PANEL.ribCount} integral longitudinal ribs · radius {FUSELAGE_PANEL.radiusMm} mm.</p><p className="ocWarning">{FUSELAGE_PANEL.notice}</p></>}<small>{SYNTHETIC_DATA_NOTICE}</small></div>}
    {step===0&&<><p>Use an approved STL or a public synthetic benchmark. No proprietary files are needed for the demonstration.</p><input ref={input} type="file" accept=".stl" hidden onChange={e=>{load(e.target.files?.[0]);e.currentTarget.value="";}}/><button className="ocPrimary" disabled={!a.ready} onClick={()=>input.current?.click()}><FileUp size={17}/> Import STL</button>{a.file&&<><p className="ocMuted">A local study is already loaded. Importing replaces it; export your evidence first if needed.</p><button onClick={()=>go(1)}>Resume current study</button></>}<details><summary>Run a synthetic manufacturing scenario (24 cases)</summary><label>Scenario<select value={scenarioId} onChange={e=>setScenarioId(e.target.value)}>{SYNTHETIC_SCENARIOS.map(s=><option key={s.id} value={s.id}>{s.name} · {s.angle}°</option>)}</select></label><p>{SYNTHETIC_DATA_NOTICE}</p><button className="ocPrimary" disabled={!a.ready} onClick={loadScenario}>Load synthetic scenario</button></details><h3>Aerospace demonstration</h3><button className="ocAeroDemo" disabled={!a.ready} onClick={loadFuselage}><strong>{FUSELAGE_PANEL.name}</strong><small>Curved 2.5 mm skin with three integral stiffeners. Synthetic thin-wall load-bearing design concept.</small></button><h3>Try a benchmark</h3><div className="ocSamples">{ORIENTAI_BENCHMARKS.map(b=><button key={b.id} disabled={!a.ready} onClick={()=>sample(b.id)}><strong>{b.name}</strong><small>{b.purpose}</small></button>)}</div></>}
    {step===1&&<><p>STL has no inherent units. Verify these dimensions against the source drawing before continuing.</p><label>File coordinate units<select value={a.settings.unitScale} onChange={e=>a.update("unitScale",Number(e.target.value))}><option value={1}>Millimeters</option><option value={25.4}>Inches</option><option value={10}>Centimeters</option><option value={1000}>Meters</option></select></label>
     {inspect.data&&<><div className="ocMetric"><small>Original dimensions (X × Y × Z)</small><strong>{Object.values(inspect.data.dimensions).map(fmt).join(" × ")} mm</strong></div><div className="ocStats"><div><small>Triangles</small><strong>{inspect.data.audit.triangles}</strong></div><div><small>Open edges</small><strong>{inspect.data.audit.openEdges}</strong></div><div><small>Shells</small><strong>{inspect.data.audit.disconnectedShells}</strong></div></div>{inspect.data.audit.findings.map(f=><p key={f.code} className="ocWarning"><b>{f.level==="blocker"?"Blocker":"Review"}:</b> {f.message}</p>)}{!validMesh&&<p className="ocWarning">Repair blocking geometry before screening.</p>}</>}
     {inspect.error&&<p role="alert" className="ocWarning">{inspect.error}</p>}
     <button className="ocPrimary" disabled={!validMesh||confirmed||!hash} onClick={a.confirmPart}>{confirmed?"Dimensions confirmed":"Confirm dimensions"}</button></>}
    {step===2&&<><p>Compare a finite set of candidate rotations against an illustrative build envelope. Lower support proxy is not a guarantee of a successful print.</p>
     <CoreConstraints key={hash??"no-part"} settings={a.settings} busy={a.busy} onApply={patch=>{for(const key of Object.keys(patch) as (keyof typeof patch)[]){const value=patch[key];if(value!==undefined)a.update(key,value);}}}/>
     <button className="ocPrimary" disabled={!confirmed||!validMesh||a.busy} onClick={a.retry}>{a.busy?"Calculating orientations…":run?"Rerun screening":"Run orientation screening"}</button>{a.busy&&<progress value={a.progress} max={1}/>}
     {run&&selected&&<>{!recommended&&<p className="ocWarning">No sampled orientation meets the configured geometric constraints. Review the blockers; do not treat rank 1 as a recommended pose.</p>}{baseline&&<div className="ocCompare"><h3>Original vs selected orientation</h3><div className="ocCompareButtons"><button aria-pressed={selected.id===baseline.id} onClick={()=>a.select(baseline.id)}>Original pose</button><button disabled={!recommended} aria-pressed={selected.id===recommended?.id} onClick={()=>{if(recommended)a.select(recommended.id);}}>Top feasible pose</button></div><table><thead><tr><th>Geometry metric</th><th>Original</th><th>Selected</th></tr></thead><tbody>{[["Height (mm)",baseline.buildHeightMm,selected.buildHeightMm],["Support proxy (mm³)",baseline.supportProxyMm3,selected.supportProxyMm3],["Plate contact (mm²)",baseline.contactAreaMm2,selected.contactAreaMm2]].map(([label,b,s])=><tr key={String(label)}><td>{label}</td><td>{fmt(Number(b))}</td><td>{fmt(Number(s))}</td></tr>)}</tbody></table><small>Geometry trade-offs only. Select the original pose to inspect the bridge roof before comparing alternatives.</small></div>}<label>Orientation candidate<select value={selected.id} onChange={e=>a.select(e.target.value)}>{run.candidates.map(c=><option key={c.id} value={c.id}>Rank {c.rank} · {fmt(c.buildHeightMm)} mm · {c.feasible?"fits constraints":"blocked"}</option>)}</select></label><div className="ocStats"><div><small>Build height</small><strong>{fmt(selected.buildHeightMm)} mm</strong></div><div><small>Down-facing</small><strong>{fmt(selected.downFacingAreaMm2)} mm²</strong></div><div><small>Support proxy</small><strong>{fmt(selected.supportProxyMm3)} mm³</strong></div></div><p className="ocMetric"><small>Estimated geometric layer count · {a.settings.layerHeightMm} mm assumed thickness</small><strong>{selected.estimatedLayers.toLocaleString()} layers</strong><small>Height-based count only; not an executed build plan.</small></p><button onClick={()=>setShowOverhangs(v=>!v)}>{showOverhangs?"Hide":"Show"} down-facing surfaces</button><div className="ocTable"><table><thead><tr><th>Rank</th><th>Height mm</th><th>Support mm³</th><th>Fits</th></tr></thead><tbody>{run.candidates.slice(0,8).map(c=><tr key={c.id} className={c.id===selected.id?"ocSelected":""}><td><button onClick={()=>a.select(c.id)}>{c.rank}</button></td><td>{fmt(c.buildHeightMm)}</td><td>{fmt(c.supportProxyMm3)}</td><td>{c.feasible?"Yes":"No"}</td></tr>)}</tbody></table></div></>}
    </>}
    {step>=3&&run&&selected&&<div style={{display:step===3&&analysisTab==="risks"?"block":"none"}}><RiskPreflight file={a.file} partHash={hash} unitScale={a.settings.unitScale} confirmed={confirmed} rotationDeg={selected.rotation} envelopeMm={{x:a.settings.x,y:a.settings.y,z:a.settings.z}} overhangThresholdDeg={a.settings.overhangDeg} onFocus={triangles=>{setHighlight(triangles);if(triangles.length)setShowThermal(false);}} onSummary={setRisk}/></div>}
    {step>=3&&run&&selected&&<div style={{display:step===3&&analysisTab==="process"?"block":"none"}}><CoreProcessPanel key={hash+":"+a.settings.layerHeightMm} layerMm={a.settings.layerHeightMm} evidence={currentProcess} onEvidence={setProcess}/></div>}
    {step>=3&&run&&selected&&a.file&&hash&&<div style={{display:step===3&&analysisTab==="layers"?"block":"none"}}><CoreLayerPanel key={thermalIdentity} file={a.file} sha={hash} identity={thermalIdentity} candidate={selected} unitScale={a.settings.unitScale} configuredLayerMm={a.settings.layerHeightMm} evidence={currentLayers} onEvidence={setLayerStudy} index={sliceIndex} onIndex={setSliceIndex} cutEnabled={sliceCut} onCutEnabled={setSliceCut}/></div>}
    {step>=3&&run&&selected&&a.file&&hash&&<div style={{display:step===3&&analysisTab==="thermal"?"block":"none"}}><CoreThermalPanel key={thermalIdentity} file={a.file} sha={hash} identity={thermalIdentity} candidate={selected} unitScale={a.settings.unitScale} evidence={currentThermal} onEvidence={setThermal} onShow={show=>{setShowThermal(show);if(show)setHighlight([]);}}/></div>}
    {step>=3&&run&&selected&&a.file&&hash&&<div style={{display:step===3&&analysisTab==="aerospace"?"block":"none"}}><CoreAerospacePanel key={thermalIdentity} file={a.file} hash={hash} identity={thermalIdentity} candidateId={selected.id} scale={a.settings.unitScale} demo={fuselageDemo} evidence={currentAerospace} onEvidence={setAerospace} onHighlight={ids=>{setHighlight(ids);setShowThermal(false);}} onSupports={setShowSupports}/></div>}
    {step>=3&&run&&selected&&a.file&&hash&&<div style={{display:step===3&&analysisTab==="service"?"block":"none"}}><CoreStructuralPanel key={structuralIdentity} file={a.file} hash={hash} identity={structuralIdentity} scale={a.settings.unitScale} evidence={currentStructural} onEvidence={setStructural} onField={kind=>{setStructuralMode(kind);setHighlight([]);setShowThermal(false);}}/></div>}
    {inBuild&&analysisTab==="assessment"&&<div className="ocThermal"><h3>LPBF assessment · available evidence</h3><p>Consolidated research screening for the selected build orientation. This is not a validated defect or print-success predictor.</p><div className="ocCompare"><h3>Process parameters</h3><p>{currentProcess?`Nominal volumetric energy density: ${fmt(currentProcess.assessment.indicators.volumeEnergyJMm3??0)} J/mm³. No qualified process window.`:"Not calculated."}</p><button onClick={()=>go(3,"process")}>Open process setup</button></div><div className="ocCompare"><h3>Layer geometry</h3><p>{currentLayers?`${currentLayers.slices.grid.physicalLayers} sampled slices; ${currentLayers.islands.candidateCount} reported candidate islands; ${fmt(currentLayers.slices.geometry.relativeVolumeDifference*100)}% sampled-volume deviation.`:"Not calculated."}</p><button onClick={()=>go(3,"layers")}>Open layer inspection</button></div><div className="ocCompare"><h3>Steady thermal field</h3><p>{currentThermal?`${fmt(currentThermal.field.min)}–${fmt(currentThermal.field.max)} °C under hypothetical boundary conditions. Not a layer-resolved thermal history.`:"Not calculated."}</p><button onClick={()=>go(3,"thermal")}>Open temperature study</button></div><p className="ocWarning">Porosity, lack of fusion, residual stress, cracking and probability of print success remain unassessed. A coupled transient thermal and process model with validation is still required.</p></div>}
    {step===4&&<><p>Export the selected orientation, source identity, mesh audit, localized findings, cross-section samples and documented limitations.</p>{risk&&currentRisk&&<div className="ocStats"><div><small>Blockers</small><strong>{risk.findings.filter(f=>f.severity==="blocker").length}</strong></div><div><small>Review items</small><strong>{risk.findings.filter(f=>f.severity==="attention").length}</strong></div><div><small>Unassessed</small><strong>{risk.findings.filter(f=>f.severity==="unassessed").length}</strong></div></div>}<button className="ocPrimary" disabled={!currentRisk||exporting} onClick={()=>void pdf()}><Download size={16}/> {exporting?"Generating…":"Export PDF summary"}</button><button disabled={!currentRisk} onClick={json}><Download size={16}/> Export complete JSON evidence</button>{exported&&<p role="status">Export generated.</p>}{currentProcess&&<p>Hypothetical LPBF process indicators included.</p>}{currentLayers&&<p>Sampled layer study included: {currentLayers.slices.grid.physicalLayers} slices, {currentLayers.islands.candidateCount} reported candidate islands.</p>}{currentThermal&&<p>Temperature study included: {fmt(currentThermal.field.min)}–{fmt(currentThermal.field.max)} °C (hypothetical inputs).</p>}<p className="ocWarning">{notice}</p></>}
    {(error||a.error)&&<p className="ocWarning" role="alert">{error||a.error}</p>}
    <div className="ocActions"><button disabled={step===0} onClick={()=>go(step-1,step===4?analysisTab:"risks")}>Back</button>{step<4&&<button className="ocPrimary" disabled={!gates[step]} onClick={()=>go(step+1,analysisTab)}>Continue <ArrowRight size={16}/></button>}</div>
   </section>
  </div>
  <div className="ocFooter"><ShieldCheck size={16}/><span>{notice} STL is processed in browser workers; do not upload controlled data.</span></div>
 </div>;
}

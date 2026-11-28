/** M11 original-byte registered, one-way nonlinear mechanical history.
 * Release is a separate equilibrium solve at unchanged temperature and time.
 */
import {runRegisteredLayerExperiment} from "./lpbf-registered-layer-experiment";
import {runPlasticMeshHistoryResearch,type PlasticMeshHistoryInput} from "./lpbf-plastic-mesh-history-research";
import type {MechanicalPropertyTable} from "./lpbf-mechanical-property-table";
import type {J2Material} from "./lpbf-j2-material-research";
type ThermalArgs=Parameters<typeof runRegisteredLayerExperiment>[0];
export type RegisteredPlasticRequest={referenceFrame:number;releaseFrame:number;acknowledgeStressFreeReset:boolean;material:J2Material;propertyTable?:MechanicalPropertyTable};
export async function runRegisteredPlasticMeshHistory(args:ThermalArgs,request:RegisteredPlasticRequest){
 if(!request.acknowledgeStressFreeReset)throw Error("Explicit stress-free reset assumption required.");
 const selection={...request,material:{...request.material},propertyTable:request.propertyTable?{...request.propertyTable,points:request.propertyTable.points.map(p=>({...p}))}:undefined};
 const result=await runRegisteredLayerExperiment({...args,captureFrames:true});
 return prepareRegisteredPlasticMeshHistory(result,selection);
}
/** Accept only the trusted in-memory result of the registered research worker. */
export function prepareRegisteredPlasticMeshHistory(result:Awaited<ReturnType<typeof runRegisteredLayerExperiment>>,request:RegisteredPlasticRequest){
 if(!request.acknowledgeStressFreeReset)throw Error("Explicit stress-free reset assumption required.");
 const selection={...request,material:{...request.material},propertyTable:request.propertyTable?{...request.propertyTable,points:request.propertyTable.points.map(p=>({...p}))}:undefined};
 const {geometry,thermal,registration}=result,g=geometry.grid,frames=thermal.frames;
 if(!frames?.length||thermal.partSha256!==geometry.partSha256||thermal.sourceSha256!==registration.sourceSha256||
 thermal.grid.cellCount!==g.representedCells||thermal.grid.layers!==g.physicalLayers||
 thermal.grid.pitchMm!==g.xyPitchMm||thermal.grid.layerHeightMm!==g.layerThicknessMm)
  throw Error("Registered nonlinear thermal fields do not match geometry and scan identity.");
 const {referenceFrame,releaseFrame}=selection;
 if(!Number.isInteger(referenceFrame)||!Number.isInteger(releaseFrame)||referenceFrame<0||
 releaseFrame<=referenceFrame||releaseFrame>=frames.length)throw Error("Invalid reference or release frame.");
 if(frames[referenceFrame].layer!==g.physicalLayers-1)throw Error("Reference must follow activation of all material layers.");
 if(g.representedCells>32||frames.length-referenceFrame+1>20)throw Error("Registered nonlinear history limited to 32 cells and 20 mechanical steps including release.");
 const cells=geometry.layers.flatMap(l=>l.cells.map(c=>({x:c.x,y:c.y,layer:l.layer})));
 const key=(c:{x:number;y:number;layer:number})=>[c.x,c.y,c.layer].join(",");
 const keys=new Set(cells.map(key));
 if(keys.size!==cells.length||cells.length!==g.representedCells)throw Error("Ambiguous registered geometry.");
 function temperatures(i:number){
  const f=frames![i],map=new Map(f.cells.map(c=>[key(c),c]));
  if(map.size!==f.cells.length||map.size!==keys.size||[...map.keys()].some(k=>!keys.has(k))||
   f.cells.some(c=>!Number.isFinite(c.temperatureC)))throw Error("Incomplete or ambiguous registered nonlinear thermal frame.");
  return cells.map(c=>map.get(key(c))!.temperatureC);
 }
 const reference=temperatures(referenceFrame),timeOrigin=frames[referenceFrame].timeSeconds;
 const history:PlasticMeshHistoryInput["frames"]=[];
 const provenance:{frameIndex:number;commandIndex:number;absoluteTimeSeconds:number;event:"thermal-frame"|"release"}[]=[];
 for(let i=referenceFrame;i<frames.length;i++){
  const f=frames[i];
  if(!Number.isFinite(f.timeSeconds)||(i>referenceFrame&&f.timeSeconds<=frames[i-1].timeSeconds))throw Error("Nonmonotonic registered thermal time.");
  const t=temperatures(i),timeSeconds=f.timeSeconds-timeOrigin;
  history.push({timeSeconds,temperaturesC:t,constraint:i<=releaseFrame?"clamped-base":"rigid-motion-pins"});
  provenance.push({frameIndex:i,commandIndex:f.commandIndex,absoluteTimeSeconds:f.timeSeconds,event:"thermal-frame"});
  if(i===releaseFrame){
   history.push({timeSeconds,temperaturesC:[...t],constraint:"rigid-motion-pins"});
   provenance.push({frameIndex:i,commandIndex:f.commandIndex,absoluteTimeSeconds:f.timeSeconds,event:"release"});
  }
 }
 const solved=runPlasticMeshHistoryResearch({cells:cells.map((c,i)=>({...c,referenceTemperatureC:reference[i]})),
  pitchMm:g.xyPitchMm,layerHeightMm:g.layerThicknessMm,material:selection.material,propertyTable:selection.propertyTable,frames:history});
 const steps=solved.steps.map((s,i)=>({...s,...provenance[i],temperaturesC:history[i].temperaturesC}));
 return {scope:"UNVALIDATED_REGISTERED_J2_HISTORY" as const,productionActivationAuthorized:false as const,
  partSha256:thermal.partSha256,scanSha256:thermal.sourceSha256,selection,
  coordinateFrame:{kind:"registered-build-grid" as const,originMm:{...g.originMm},pitchMm:g.xyPitchMm,layerHeightMm:g.layerThicknessMm},
  cells:cells.map((c,i)=>({...c,referenceTemperatureC:reference[i]})),steps,
  limitations:[...solved.limitations,"Explicit stress-free reset after deposition discards earlier mechanical history. Command-end temperatures omit within-command loading paths.",
   "Release solves the clamped state first, then releases at the same temperature and time using its converged plastic history.",
   "Displacement at elevated temperature includes reversible thermal expansion; it is not permanent cooled distortion. No qualified process prediction."]};
}

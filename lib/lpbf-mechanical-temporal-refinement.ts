/** M11 separate temporal diagnostics: omission of known thermal samples and
 * mechanical increment sensitivity along a prescribed piecewise-linear path.
 * No interpolation is presented as recovered thermal evidence.
 */
import {runPlasticMeshHistoryResearch,type PlasticMeshHistoryInput} from "./lpbf-plastic-mesh-history-research";
type Frame=PlasticMeshHistoryInput["frames"][number];
type Step=ReturnType<typeof runPlasticMeshHistoryResearch>["steps"][number];
function validate(input:PlasticMeshHistoryInput){
 const f=input.frames;
 if(!Array.isArray(f)||f.length<3||f.length>20||!input.cells.length||input.cells.length>32)throw Error("Invalid bounded mechanical sampling study.");
 if(f[0].timeSeconds!==0||f[0].constraint!=="clamped-base"||f[0].temperaturesC.some((t,i)=>t!==input.cells[i]?.referenceTemperatureC))throw Error("Explicit clamped stress-free reference required.");
 for(const [i,s] of f.entries()){
  if(!Number.isFinite(s.timeSeconds)||s.temperaturesC.length!==input.cells.length||s.temperaturesC.some(t=>!Number.isFinite(t)))throw Error("Invalid temperature samples.");
  if(i===0)continue;
  const p=f[i-1];
  if(s.constraint!==p.constraint){
   if(p.constraint!=="clamped-base"||s.constraint!=="rigid-motion-pins"||s.timeSeconds!==p.timeSeconds||s.temperaturesC.some((t,j)=>t!==p.temperaturesC[j]))throw Error("Preserve explicit same-temperature release; no reclamping or interpolated release.");
  }else if(s.timeSeconds<=p.timeSeconds)throw Error("Thermal sample times must increase.");
 }
}
function summary(s:Step){
 const volume=s.elements.reduce((v,e)=>v+e.volumeMm3,0);
 return {maxVonMisesMPa:s.maxVonMisesMPa,maxDisplacementMm:s.maxDisplacementMm,
  meanEquivalentPlasticStrain:s.elements.reduce((v,e)=>v+e.volumeMm3*e.state.equivalentPlasticStrain,0)/volume,
  maxEquivalentPlasticStrain:Math.max(...s.elements.map(e=>e.state.equivalentPlasticStrain)),
  equilibrium:s.equilibrium};
}
function compare(a:Step,b:Step){
 if(a.timeSeconds!==b.timeSeconds||a.constraint!==b.constraint||a.nodes.length!==b.nodes.length||
  a.nodes.some((n,i)=>n.some((v,j)=>v!==b.nodes[i][j])))throw Error("Nonmatching mechanical sampling comparison.");
 const d=a.displacement.map((v,i)=>Math.hypot(...v.map((x,j)=>x-b.displacement[i][j])));
 const sa=summary(a),sb=summary(b);
 return {timeSeconds:a.timeSeconds,constraint:a.constraint,maxNodalDifferenceMm:Math.max(...d),
  rmsNodalDifferenceMm:Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length),
  peakStressDifferenceMPa:Math.abs(sa.maxVonMisesMPa-sb.maxVonMisesMPa),
  meanPlasticStrainDifference:Math.abs(sa.meanEquivalentPlasticStrain-sb.meanEquivalentPlasticStrain)};
}
function describe(frames:Frame[],steps:Step[]){
 return {steps:frames.length,peakSampledTemperatureC:Math.max(...frames.flatMap(f=>f.temperaturesC)),
  maxTemperatureIncrementC:Math.max(0,...frames.slice(1).flatMap((f,i)=>f.temperaturesC.map((t,j)=>Math.abs(t-frames[i].temperaturesC[j])))),
  cumulativePlasticDissipationNmm:steps.reduce((n,s)=>n+s.plasticDissipationNmm,0),final:summary(steps[steps.length-1])};
}
export function studyMechanicalSampleOmission(input:PlasticMeshHistoryInput,retainedIndices:number[]){
 validate(input);
 const n=input.frames.length,keep=new Set(retainedIndices);
 if(!Array.isArray(retainedIndices)||keep.size!==retainedIndices.length||retainedIndices.some((i,j)=>!Number.isInteger(i)||i<0||i>=n||(j>0&&i<=retainedIndices[j-1]))||
  !keep.has(0)||!keep.has(n-1)||keep.size>=n)throw Error("Provide ordered retained indices including endpoints and omit at least one sample.");
 for(let i=1;i<n;i++)if(input.frames[i].constraint!==input.frames[i-1].constraint&&(!keep.has(i)||!keep.has(i-1)))throw Error("Retain both sides of every release event.");
 const reduced=retainedIndices.map(i=>input.frames[i]);
 const fullResult=runPlasticMeshHistoryResearch(input),reducedResult=runPlasticMeshHistoryResearch({...input,frames:reduced});
 return {scope:"UNVALIDATED_MECHANICAL_SAMPLE_OMISSION" as const,productionActivationAuthorized:false as const,
  retainedIndices:[...retainedIndices],omittedIndices:Array.from({length:n},(_,i)=>i).filter(i=>!keep.has(i)),
  full:describe(input.frames,fullResult.steps),reduced:describe(reduced,reducedResult.steps),
  comparisons:retainedIndices.map((i,j)=>compare(fullResult.steps[i],reducedResult.steps[j])),
  limitations:["The full supplied history is a reference, not ground truth. Omitted peaks can be invisible to command-end sampling.",
   "Identical mechanical mesh/material and release events; this is sample omission, not integration time-step convergence."]};
}
export function studyMechanicalIncrementRefinement(input:PlasticMeshHistoryInput){
 validate(input);
 const runs=[1,2,4].map(subdivisions=>{
  const frames:Frame[]=[input.frames[0]],anchorIndices=[0];
  for(let i=1;i<input.frames.length;i++){
   const a=input.frames[i-1],b=input.frames[i];
   if(a.constraint===b.constraint)for(let j=1;j<subdivisions;j++){
    const f=j/subdivisions;
    frames.push({timeSeconds:a.timeSeconds+f*(b.timeSeconds-a.timeSeconds),constraint:a.constraint,
     temperaturesC:a.temperaturesC.map((t,k)=>t+f*(b.temperaturesC[k]-t))});
   }
   frames.push(b);anchorIndices.push(frames.length-1);
  }
  if(frames.length>20)throw Error("Refined mechanical increments exceed 20-step bound.");
  return {subdivisions,frames,anchorIndices};
 });
 const results=runs.map(r=>({...r,result:runPlasticMeshHistoryResearch({...input,frames:r.frames})}));
 const compareAnchors=(a:typeof results[number],b:typeof results[number])=>a.anchorIndices.map((i,j)=>compare(a.result.steps[i],b.result.steps[b.anchorIndices[j]]));
 return {scope:"UNVALIDATED_MECHANICAL_INCREMENT_REFINEMENT" as const,productionActivationAuthorized:false as const,
  runs:results.map(r=>({subdivisions:r.subdivisions,...describe(r.frames,r.result.steps)})),
  coarseToMedium:compareAnchors(results[0],results[1]),mediumToFine:compareAnchors(results[1],results[2]),
  limitations:["Substeps are linear interpolation of supplied samples, not recovered thermal measurements or simulated peaks.",
   "Same physical anchors, mesh and release; no interpolation across release. Differences measure mechanical increment sensitivity on this assumed path.",
   "No convergence or experimental qualification is asserted."]};
}

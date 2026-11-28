/** M11 mechanical discretization diagnostics on the same prescribed domain.
 * No thermal solver rerun: all refined cells inherit the original thermal
 * history, isolating mechanical mesh sensitivity from thermal discretization.
 */
import {solveThermalMeshResearch,type ThermalMeshInput} from "./lpbf-thermal-mesh-research";
import {runPlasticMeshHistoryResearch,type PlasticMeshHistoryInput} from "./lpbf-plastic-mesh-history-research";
type V=[number,number,number];
type Nodal={nodes:V[];displacement:V[]};
function sharedCornerDifference(a:Nodal,b:Nodal){
 const key=(v:V)=>v.map(x=>x.toFixed(9)).join(",");
 const fine=new Map(b.nodes.map((n,i)=>[key(n),b.displacement[i]]));
 let sum=0,max=0;
 for(const [i,n] of a.nodes.entries()){
  const u=fine.get(key(n));
  if(!u)throw Error("Nonmatching mechanical refinement node.");
  const d=Math.hypot(...a.displacement[i].map((v,j)=>v-u[j]));
  sum+=d*d;max=Math.max(max,d);
 }
 return {matchedNodes:a.nodes.length,rmsDisplacementDifferenceMm:Math.sqrt(sum/a.nodes.length),maxDisplacementDifferenceMm:max};
}
function subdivide<T extends {x:number;y:number;layer:number}>(cells:T[],n:number){
 return cells.flatMap((c,parent)=>Array.from({length:n**3},(_,i)=>({
  ...c,x:c.x*n+i%n,y:c.y*n+Math.floor(i/n)%n,layer:c.layer*n+Math.floor(i/n**2),parent
 })));
}
export function studyElasticMechanicalRefinement(input:ThermalMeshInput){
 if(input.constraint!=="clamped-base")throw Error("Matched elastic refinement requires the same clamped base.");
 if(input.cells.length*64>200)throw Error("Three-level elastic refinement exceeds the cell limit.");
 const runs=[1,2,4].map(n=>{
  const cells=subdivide(input.cells,n);
  const mesh=solveThermalMeshResearch({...input,cells,pitchMm:input.pitchMm/n,layerHeightMm:input.layerHeightMm/n});
  return {n,mesh,volumeMm3:cells.length*(input.pitchMm/n)**2*(input.layerHeightMm/n)};
 });
 const compare=(a:typeof runs[number],b:typeof runs[number])=>({
  ...sharedCornerDifference(a.mesh,b.mesh),
  elasticEnergyDifferenceNmm:Math.abs(a.mesh.elasticEnergyNmm-b.mesh.elasticEnergyNmm),
  peakStressDifferenceMPa:Math.abs(a.mesh.maxVonMisesMPa-b.mesh.maxVonMisesMPa)
 });
 return {scope:"UNVALIDATED_ELASTIC_MECHANICAL_REFINEMENT" as const,productionActivationAuthorized:false as const,
  runs:runs.map(({n,mesh,volumeMm3})=>({refinement:n,cells:mesh.cellResults.length,nodes:mesh.nodes.length,tetrahedra:mesh.tetrahedra,volumeMm3,
   maxDisplacementMm:mesh.maxDisplacementMm,maxVonMisesMPa:mesh.maxVonMisesMPa,elasticEnergyNmm:mesh.elasticEnergyNmm,equilibrium:mesh.equilibrium})),
  coarseToMedium:compare(runs[0],runs[1]),mediumToFine:compare(runs[1],runs[2]),
  limitations:["Identical clamped base, physical volume and piecewise constant prescribed thermal field.",
   "Linear tetrahedral mesh sensitivity only; peak stress at a clamp may be singular. No automatic convergence or validation claim."]};
}
export function studyPlasticMechanicalRefinement(input:PlasticMeshHistoryInput){
 if(input.cells.length*8>32)throw Error("Two-level nonlinear refinement exceeds the cell limit.");
 if(!input.frames.length||input.frames[0].constraint!=="clamped-base")throw Error("Nonlinear refinement requires common initial clamped base.");
 // A refined released solution uses the same pinned origin/axes but its two
 // auxiliary pins are closer to the origin. For comparing displacement,
 // restrict the fixture to an axis-aligned rectangular starting cell and
 // use strain-invariant pair-length gauges instead of raw released vectors.
 const runs=[1,2].map(n=>{
  const cells=subdivide(input.cells,n);
  const result=runPlasticMeshHistoryResearch({...input,cells,pitchMm:input.pitchMm/n,layerHeightMm:input.layerHeightMm/n,
   frames:input.frames.map(f=>({...f,temperaturesC:cells.map(c=>f.temperaturesC[c.parent])}))});
  return {n,result,volumeMm3:cells.length*(input.pitchMm/n)**2*(input.layerHeightMm/n)};
 });
 const stats=(s:typeof runs[number]["result"]["steps"][number])=>{
  const volume=s.elements.reduce((v,e)=>v+e.volumeMm3,0);
  return {meanVonMisesMPa:s.elements.reduce((v,e)=>v+e.volumeMm3*e.vonMisesMPa,0)/volume,
   meanEquivalentPlasticStrain:s.elements.reduce((v,e)=>v+e.volumeMm3*e.state.equivalentPlasticStrain,0)/volume,
   maxVonMisesMPa:s.maxVonMisesMPa,plasticDissipationNmm:s.plasticDissipationNmm,equilibrium:s.equilibrium};
 };
 const key=(v:V)=>v.map(x=>x.toFixed(9)).join(",");
 function gaugeDifference(a:Nodal,b:Nodal){
  const lookup=new Map(b.nodes.map((n,i)=>[key(n),i]));
  const ids=a.nodes.map(n=>lookup.get(key(n)));
  if(ids.some(i=>i===undefined))throw Error("Missing common mechanical gauge node.");
  const deformed=(m:Nodal,i:number)=>m.nodes[i].map((v,d)=>v+m.displacement[i][d]);
  let sum=0,max=0,count=0;
  // First-order axial extension, insensitive to the arbitrary rigid-motion pins
  // in small-strain mechanics (rather than comparing absolute nodal positions).
  for(let i=0;i<a.nodes.length;i++)for(let j=i+1;j<a.nodes.length;j++){
   const v=a.nodes[j].map((x,d)=>x-a.nodes[i][d]),length=Math.hypot(...v);
   const gauge=(m:Nodal,p:number,q:number)=>v.reduce((s,x,d)=>s+x*(m.displacement[q][d]-m.displacement[p][d]),0)/length;
   const diff=Math.abs(gauge(a,i,j)-gauge(b,ids[i]!,ids[j]!));
   sum+=diff*diff;max=Math.max(max,diff);count++;
  }
  return {matchedGauges:count,rmsGaugeExtensionDifferenceMm:Math.sqrt(sum/count),maxGaugeExtensionDifferenceMm:max};
 }
 const comparisons=runs[0].result.steps.map((a,i)=>{
  const b=runs[1].result.steps[i],sa=stats(a),sb=stats(b);
  return {timeSeconds:a.timeSeconds,constraint:a.constraint,...gaugeDifference(a,b),
   meanStressDifferenceMPa:Math.abs(sa.meanVonMisesMPa-sb.meanVonMisesMPa),
   meanPlasticStrainDifference:Math.abs(sa.meanEquivalentPlasticStrain-sb.meanEquivalentPlasticStrain),
   plasticDissipationDifferenceNmm:Math.abs(sa.plasticDissipationNmm-sb.plasticDissipationNmm)};
 });
 return {scope:"UNVALIDATED_PLASTIC_MECHANICAL_REFINEMENT" as const,productionActivationAuthorized:false as const,
  runs:runs.map(r=>({refinement:r.n,cells:input.cells.length*r.n**3,volumeMm3:r.volumeMm3,steps:r.result.steps.map(s=>({timeSeconds:s.timeSeconds,constraint:s.constraint,...stats(s)}))})),
  comparisons,limitations:["Two levels only due to nonlinear cell cap; no observed order or convergence guarantee.",
   "Same prescribed thermal path and domain; volume-weighted stress/plastic metrics and matched first-order gauge extensions.",
   "Synthetic properties and idealized constraints; no experimental prediction accuracy implied."]};
}

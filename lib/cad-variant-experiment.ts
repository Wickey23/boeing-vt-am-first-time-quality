import {validateCadPart,cadPartMetrics,type CadPart} from "./native-cad-part";
import {compareCadPreflight,type CadPreflightSettings} from "./cad-preflight-comparison";
import {evaluateCadMeshSensitivity,validateMeshSensitivityLimits,refinedServiceInputs} from "./cad-mesh-sensitivity";
import {solveCadServiceRevision} from "./cad-service-comparison";
import {validateVariantServiceConstraints,serviceLimitBlockers,type VariantServiceConstraints,type ServiceSummary} from "./cad-variant-service-constraints";
import {solveCadProcessThermal,validateProcessComparison} from "./cad-process-thermal-comparison";
import type {LpbfInputs} from "./lpbf-transient";
export type VariantDimension="widthMm"|"lengthMm"|"diameterMm"|"depthMm";
export type VariantBounds={dimension:VariantDimension;minMm:number;maxMm:number;steps:number};
export function editableVariantDimensions(part:CadPart):VariantDimension[]{
 return part.profile==="rectangle"?["widthMm","lengthMm","depthMm"]:part.profile==="circle"?["diameterMm","depthMm"]:part.profile==="polygon"?["depthMm"]:[];
}
function sampleDimension(base:CadPart,bounds:VariantBounds){
 if(!editableVariantDimensions(base).includes(bounds.dimension))throw Error("This dimension does not apply to the committed profile.");
 if(![bounds.minMm,bounds.maxMm].every(n=>Number.isFinite(n)&&n>=.1&&n<=2000)||bounds.minMm>bounds.maxMm||!Number.isInteger(bounds.steps)||bounds.steps<2||bounds.steps>5)throw Error("Enter ordered dimensions from 0.1 to 2000 mm and 2–5 samples.");
 return [...new Set(Array.from({length:bounds.steps},(_,i)=>i===bounds.steps-1?bounds.maxMm:bounds.minMm+(bounds.maxMm-bounds.minMm)*i/(bounds.steps-1)))];
}
export function variantGridBudget(service?:VariantServiceConstraints,processInputs?:LpbfInputs){
 return processInputs?4:service?.meshSensitivity?4:service?6:9;
}
export function generateCadVariants(part:CadPart,bounds:VariantBounds,secondBounds?:VariantBounds,gridBudget=9){
 const base=validateCadPart(part),values=sampleDimension(base,bounds);
 if(!Number.isInteger(gridBudget)||gridBudget<1||gridBudget>9||values.length>gridBudget)throw Error("Design grid exceeds the permitted combination budget of "+gridBudget+".");
 if(!secondBounds)return values.filter(n=>Math.abs(n-base[bounds.dimension])>1e-8).map(value=>({value,secondValue:undefined as number|undefined,part:{...base,[bounds.dimension]:value}}));
 if(secondBounds.dimension===bounds.dimension)throw Error("Select two distinct authorized dimensions.");
 const secondValues=sampleDimension(base,secondBounds);
 if(!Number.isInteger(gridBudget)||gridBudget<1||gridBudget>9||values.length*secondValues.length>gridBudget)throw Error("Design grid exceeds the permitted combination budget of "+gridBudget+".");
 return values.flatMap(value=>secondValues.map(secondValue=>({value,secondValue,part:{...base,[bounds.dimension]:value,[secondBounds.dimension]:secondValue}}))).filter(v=>Math.abs(v.value-base[bounds.dimension])>1e-8||Math.abs(v.secondValue-base[secondBounds.dimension])>1e-8);
}
type Comparison=Awaited<ReturnType<typeof compareCadPreflight>>;
type Screened={value:number;secondValue?:number;part:CadPart;comparison:Comparison;volumeMm3:number;blockers:string[];service?:ServiceSummary;meshSensitivity?:Awaited<ReturnType<typeof evaluateCadMeshSensitivity>>;processThermal?:Awaited<ReturnType<typeof solveCadProcessThermal>>};
function metrics(c:Screened){
 const g=c.comparison.after.geometry;
 return [c.volumeMm3,g.boundsMm.z,g.elevatedDownFacingAreaMm2,g.elevatedSupportProxyMm3,-g.bedContactAreaProxyMm2];
}
function dominates(a:Screened,b:Screened){
 const x=metrics(a),y=metrics(b);
 return x.every((v,i)=>v<=y[i]+1e-6)&&x.some((v,i)=>v<y[i]-1e-6);
}
export async function evaluateCadVariants(part:CadPart,bounds:VariantBounds,settings:CadPreflightSettings,serviceConstraints?:VariantServiceConstraints,secondBounds?:VariantBounds,processInputs?:LpbfInputs){
 if(processInputs)validateProcessComparison(processInputs,settings);
 if(serviceConstraints){validateVariantServiceConstraints(serviceConstraints);if(serviceConstraints.meshSensitivity){validateMeshSensitivityLimits(serviceConstraints.meshSensitivity);refinedServiceInputs(serviceConstraints.inputs);}}
 const variants=generateCadVariants(part,bounds,secondBounds,variantGridBudget(serviceConstraints,processInputs));
 const original=await compareCadPreflight(part,part,settings);
 const makeRow=(value:number,p:CadPart,comparison:Comparison,secondValue?:number):Screened=>({value,secondValue,part:p,comparison,volumeMm3:cadPartMetrics(p).volumeMm3,blockers:comparison.after.findings.filter(f=>f.severity==="blocker").map(f=>f.code)});
 const baseline=makeRow(part[bounds.dimension],part,original,secondBounds?part[secondBounds.dimension]:undefined);
 async function withService(row:Screened){
  if(!serviceConstraints)return row;
  row.service=await solveCadServiceRevision(row.part,serviceConstraints.inputs);
  if(row.service.sourceSha256!==row.comparison.after.sourceSha256)throw Error("Service and preflight geometry fingerprints differ.");
  row.blockers.push(...serviceLimitBlockers(row.service,serviceConstraints.limits));
  if(serviceConstraints.meshSensitivity){
   row.meshSensitivity=await evaluateCadMeshSensitivity(row.part,serviceConstraints.inputs,serviceConstraints.meshSensitivity,row.service);
   row.blockers.push(...row.meshSensitivity.assessment.blockers,...serviceLimitBlockers(row.meshSensitivity.fine,serviceConstraints.limits));
   row.blockers=[...new Set(row.blockers)];
  }
  return row;
 }
 async function withAnalyses(row:Screened){
  await withService(row);
  if(processInputs){
   row.processThermal=await solveCadProcessThermal(row.part,processInputs);
   if(row.processThermal.sourceSha256!==row.comparison.after.sourceSha256)throw Error("Process and preflight geometry fingerprints differ.");
   row.blockers=[...new Set([...row.blockers,...row.processThermal.blockers])];
  }
  return row;
 }
 await withAnalyses(baseline);
 const screened:Screened[]=[],rejected:{value:number;secondValue?:number;reason:string}[]=[];
 for(const v of variants){
  try{const validated=validateCadPart(v.part);screened.push(await withAnalyses(makeRow(v.value,validated,await compareCadPreflight(part,validated,settings),v.secondValue)));}
  catch(e){rejected.push({value:v.value,secondValue:v.secondValue,reason:e instanceof Error?e.message:"Variant screening failed."});}
 }
 const feasible=[baseline,...screened].filter(v=>v.blockers.length===0);
 return {schema:1 as const,bounds:{...bounds},secondBounds:secondBounds?{...secondBounds}:null,settings:original.settings,serviceConstraints:serviceConstraints??null,processInputs:processInputs?{...processInputs}:null,baseline,candidates:screened.map(v=>({...v,paretoCandidate:!v.blockers.length&&!feasible.some(other=>dominates(other,v))})),rejected,limitation:"One or two user-authorized dimensions varied on a bounded Cartesian grid; no continuous or global optimum is claimed. Feature dimensions and XY centers are retained; top-anchored features move with extrusion depth. Optional service constraints are evaluated using simplified linear elasticity and steady conduction, with numerical balance checks (relative tolerance 1e-4); these are not qualified safety limits or mesh-converged results. Optional two-resolution sensitivity rejects candidates that fail selected tolerances or exceed service limits on either mesh. It is not a mesh independence certificate. Optional uniform-slab LPBF thermal research excludes runs outside solid-state validity or numerical energy balance; no process thermal value is used as a Pareto objective. Unselected constraints remain unassessed. Volume and geometric proxies do not predict defect probability, strength, print time or cost. Review mating dimensions and load requirements before committing any variant."};
}

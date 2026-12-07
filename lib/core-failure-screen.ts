import type {LpbfPreflight} from "./lpbf-risk-preflight";
import type {ThicknessResult} from "./core-aerospace-study";
import type {CoreLayerEvidence,CoreProcessEvidence} from "./core-lpbf-study";
import type {CoreThermalEvidence} from "./core-thermal-study";
export type FailureFinding={code:string;status:"blocker"|"review"|"unassessed";mechanism:string;evidence:string;action:string;triangleIds:number[];sliceIndex?:number};
export function assessBuildFailure(risk:LpbfPreflight,thickness:ThicknessResult|null,layers:CoreLayerEvidence|null,process:CoreProcessEvidence|null,thermal:CoreThermalEvidence|null){
 const findings:FailureFinding[]=[];
 const add=(code:string,status:FailureFinding["status"],mechanism:string,evidence:string,action:string,triangleIds:number[]=[],sliceIndex?:number)=>findings.push({code,status,mechanism,evidence,action,triangleIds,...(sliceIndex===undefined?{}:{sliceIndex})});
 for(const f of risk.findings.filter(f=>f.severity!=="unassessed")){
  add(f.code,f.severity==="blocker"?"blocker":"review",f.code==="ELEVATED_DOWNFACES"?"Down-facing geometry: sagging / poor downskin risk if unsupported":f.title,f.observation+" "+f.evidence,f.nextAction,f.triangleIds);
 }
 if(thickness){
  if(thickness.belowThresholdTriangles.length)add("THIN_WALL","review","Thin-wall dimensional / stability concern",`${thickness.minMm?.toFixed(3)} mm minimum sampled distance; ${thickness.belowThresholdTriangles.length} samples below the declared ${thickness.thresholdMm} mm review criterion. ${thickness.unresolved} unresolved samples.`,"Verify wall thickness against source CAD and qualified minimum feature size; review support, distortion and load cases.",thickness.belowThresholdTriangles);
  else if(!thickness.valid||thickness.unresolved)add("WALL_COVERAGE","unassessed","Incomplete wall-thickness evidence",`${thickness.valid} valid of ${thickness.sampled} sampled triangles.`,"Review unresolved features and obtain CAD thickness measurements.");
 }else add("WALL_NOT_RUN","unassessed","Thin-wall screening not completed","No current wall sampling result.","Run wall thickness screening with a declared review criterion.");
 if(layers&&layers.sourceSha256===risk.sourceSha256){
  const first=layers.islands.islands[0];
  if(first)add("LAYER_ISLAND","review","Candidate disconnected build region",`${layers.islands.candidateCount} reported candidate islands; first at sampled slice ${first.layer+1}, area ${first.areaMm2.toFixed(2)} mm². Coarse previous-slice overlap only.`,"Review actual supports and scan-layer connectivity; refine sampling.",[],first.layer);
 }else add("LAYERS_NOT_RUN","unassessed","Layer connectivity not assessed","No current sampled layer result.","Calculate sampled layers.");
 if(thermal)add("THERMAL_LIMIT","unassessed","Thermal distortion / recoater collision",`Steady full-part field: ${thermal.field.min.toFixed(2)}–${thermal.field.max.toFixed(2)} °C, hypothetical inputs. No transient thermal stress or deformation solution.`,"Validate moving-source thermal history, support stiffness and deformation before clearance assessment.");
 else add("THERMAL_LIMIT","unassessed","Thermal distortion / recoater collision","No transient temperature or deformation solution.","Obtain calibrated thermal and thermomechanical inputs.");
 add("DEFECT_MODEL","unassessed","Lack of fusion, keyholing, porosity and cracking",process?`Nominal energy density ${process.assessment.indicators.volumeEnergyJMm3?.toFixed(2)} J/mm³ is a scalar, not a defect model.`:"No qualified process/defect model.","Compare process combinations with validated melt-pool and inspection data.");
 const blockers=findings.filter(f=>f.status==="blocker").length,reviews=findings.filter(f=>f.status==="review").length;
 return {version:"core-failure-screen-v1",sourceSha256:risk.sourceSha256,rotation:risk.rotationDeg,decision:blockers?"BLOCKED_BY_SCREEN":reviews?"REVIEW_BEFORE_BUILD":"NO_TRIGGERED_RULES",blockers,reviews,unassessed:findings.filter(f=>f.status==="unassessed").length,findings,notice:"Evidence-based conditional failure-risk screening. No predicted probability, actual print failure or manufacturing approval."} as const;
}

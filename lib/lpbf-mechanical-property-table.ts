/** Explicit tabulated solid-state mechanical properties for unvalidated J2 research.
 * Expansion coefficients are instantaneous (tangent), not secant CTE values.
 * No extrapolation or built-in alloy cards.
 */
import {auditMechanicalProvenance,type MechanicalProvenance} from "./lpbf-mechanical-provenance";
import type {J2Material} from "./lpbf-j2-material-research";
export type MechanicalPropertyPoint=Omit<J2Material,"sourceLabel">&{temperatureC:number};
export type MechanicalPropertyTable={materialLabel:string;sourceLabel:string;sourceKind:"synthetic"|"reviewed-user-data";
 expansionConvention:"instantaneous-cte";points:MechanicalPropertyPoint[];provenance?:MechanicalProvenance};
export function createMechanicalPropertyTable(input:MechanicalPropertyTable){
 if(!input.materialLabel.trim()||!input.sourceLabel.trim()||!["synthetic","reviewed-user-data"].includes(input.sourceKind)||
 input.expansionConvention!=="instantaneous-cte"||!Array.isArray(input.points)||input.points.length<2||input.points.length>200)
  throw Error("Explicit mechanical material, source, instantaneous CTE and 2–200 data points required.");
 const points=input.points.map(p=>({...p}));
 for(const [i,p] of points.entries()){
  const {temperatureC:t,youngsModulusMPa:E,poissonRatio:nu,initialYieldMPa:Y,hardeningMPa:H,thermalExpansionPerK:a}=p;
  if(![t,E,nu,Y,H,a].every(Number.isFinite)||t<=-273.15||t>3000||(i>0&&t<=points[i-1].temperatureC)||
   E<100||E>1e6||nu<=-.9||nu>=.49||Y<=0||Y>=.05*E||H<100||H>1e6||a<0||a>1e-3)
   throw Error("Invalid or unordered mechanical property points.");
 }
 const provenance=input.provenance?JSON.parse(JSON.stringify(input.provenance)) as MechanicalProvenance:undefined;
 const audit=input.sourceKind==="reviewed-user-data"?auditMechanicalProvenance(points,input.materialLabel,provenance):undefined;
 if(audit?.status==="BLOCKED")throw Error("Mechanical provenance blocked: "+audit.blockers.join(" "));
 function at(t:number):J2Material{
  if(!Number.isFinite(t)||t<points[0].temperatureC||t>points[points.length-1].temperatureC)
   throw Error("Temperature outside supplied mechanical data range; result withheld.");
  let i=1;while(i<points.length-1&&t>points[i].temperatureC)i++;
  const a=points[i-1],b=points[i],f=(t-a.temperatureC)/(b.temperatureC-a.temperatureC);
  const mix=(k:keyof Omit<MechanicalPropertyPoint,"temperatureC">)=>a[k]+f*(b[k]-a[k]);
  return {youngsModulusMPa:mix("youngsModulusMPa"),poissonRatio:mix("poissonRatio"),initialYieldMPa:mix("initialYieldMPa"),
   hardeningMPa:mix("hardeningMPa"),thermalExpansionPerK:mix("thermalExpansionPerK"),sourceLabel:input.sourceLabel};
 }
 function expansion(reference:number,t:number){
  at(reference);at(t);
  if(reference===t)return 0;
  const lo=Math.min(reference,t),hi=Math.max(reference,t);
  const knots=[lo,...points.map(p=>p.temperatureC).filter(v=>v>lo&&v<hi),hi];
  let integral=0;
  for(let i=1;i<knots.length;i++)integral+=(knots[i]-knots[i-1])*(at(knots[i]).thermalExpansionPerK+at(knots[i-1]).thermalExpansionPerK)/2;
  return Math.sign(t-reference)*integral;
 }
 return {parameters:{...input,points,provenance},audit,at,expansion};
}

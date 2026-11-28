/** Research provenance compatibility gate. Checks declarations and exact table
 * coverage; does not authenticate source files or qualify a material. */
export const MECHANICAL_FIELDS=["youngsModulusMPa","poissonRatio","initialYieldMPa","hardeningMPa","thermalExpansionPerK"] as const;
export type MechanicalField=typeof MECHANICAL_FIELDS[number];
export type MechanicalContext={alloy:string;process:"PBF-LB/M"|"DED-LB/M"|"wrought";condition:string;orientation:string;loadingRegime:string};
export type MechanicalFieldEvidence={field:MechanicalField;context:MechanicalContext;sourceUrl:string;sourceSha256:string;locator:string;
 method:string;reviewed:boolean;convention:"direct"|"reviewed-isotropic-reduction"|"reviewed-j2-hardening-fit"|"instantaneous-cte";
 values:{temperatureC:number;value:number}[]};
export type MechanicalProvenance={target:MechanicalContext;fields:MechanicalFieldEvidence[]};
const normalized=(s:string)=>s.trim().toLowerCase();
const contextKeys=["alloy","process","condition","orientation","loadingRegime"] as const;
type Row={temperatureC:number}&Record<MechanicalField,number>;
export function auditMechanicalProvenance(points:Row[],materialLabel:string,p:MechanicalProvenance|undefined){
 const blockers:string[]=[];
 if(!p)return {status:"BLOCKED" as const,productionActivationAuthorized:false as const,blockers:["Explicit reviewed field-level provenance required."]};
 const {target,fields}=p;
 if(!target||!contextKeys.every(k=>typeof target[k]==="string"&&target[k].trim())||
 !["PBF-LB/M","DED-LB/M","wrought"].includes(target.process)||normalized(target.alloy)!==normalized(materialLabel))
  blockers.push("Target material/process/condition/orientation/loading regime must be explicit and match material label.");
 if(!Array.isArray(fields)||fields.length!==MECHANICAL_FIELDS.length)blockers.push("Exactly one evidence record per mechanical property is required.");
 for(const field of MECHANICAL_FIELDS){
  const matching=(fields??[]).filter(f=>f.field===field);
  if(matching.length!==1){blockers.push(field+": missing or ambiguous evidence.");continue;}
  const f=matching[0];
  if(!f.reviewed||!/^https:\/\/[^\s]+$/.test(f.sourceUrl)||!/^[a-f0-9]{64}$/i.test(f.sourceSha256)||!f.locator.trim()||!f.method.trim())
   blockers.push(field+": missing reviewed source, file fingerprint, method or location.");
  if(!f.context||!target||!contextKeys.every(k=>typeof f.context[k]==="string"&&typeof target[k]==="string"&&normalized(f.context[k])===normalized(target[k])))
   blockers.push(field+": incompatible material/process/condition/orientation/loading regime.");
  const allowed=field==="hardeningMPa"?["reviewed-j2-hardening-fit"]:field==="thermalExpansionPerK"?["instantaneous-cte"]:["direct","reviewed-isotropic-reduction"];
  if(!allowed.includes(f.convention))blockers.push(field+": incompatible constitutive convention.");
  if(!Array.isArray(f.values)||f.values.length<2||f.values.length>200||f.values.some((v,i)=>!Number.isFinite(v.temperatureC)||!Number.isFinite(v.value)||(i>0&&v.temperatureC<=f.values[i-1].temperatureC))){
   blockers.push(field+": invalid or unordered source values.");continue;
  }
  // No silent filling, interpolation or unit conversion at the import gate.
  // Any reviewed normalization must already be recorded in the evidence.
  for(const row of points){
   const v=f.values.find(v=>v.temperatureC===row.temperatureC);
   if(!v||Math.abs(v.value-row[field])>1e-12*Math.max(1,Math.abs(row[field]))){
    blockers.push(field+": normalized evidence does not match table at "+row.temperatureC+" C.");break;
   }
  }
 }
 return {status:blockers.length?"BLOCKED" as const:"REVIEWED_DECLARATIONS_ONLY" as const,productionActivationAuthorized:false as const,blockers};
}

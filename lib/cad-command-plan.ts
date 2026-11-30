import {validateCadPart,type CadPart} from "./native-cad-part";
import {localCadProposal,type CadProposal} from "./cad-proposal";
import {cadFeatureStates,removeCadFeature} from "./cad-feature-state";
import {verifiedCadExport} from "./cad-mesh-verification";
const fields=["name","profile","widthMm","lengthMm","diameterMm","depthMm","holeDiameterMm","vertices","corner","sweep","loft","holes","surfaceFeatures","patterns","suppressedIds"] as const;
type Field=typeof fields[number];
type Operation={field:Field;before:unknown;after:unknown};
export type CadCommandPlan={schema:1;base:string;operations:Operation[];destructive:boolean};
const labels:Record<Field,string>={name:"Rename part",profile:"Change base profile",widthMm:"Set width (mm)",lengthMm:"Set length (mm)",diameterMm:"Set diameter (mm)",depthMm:"Set extrusion depth (mm)",holeDiameterMm:"Set centered hole diameter (mm)",vertices:"Replace section vertices",corner:"Set corner treatment",sweep:"Set sweep definition",loft:"Set loft sections",holes:"Update positioned holes",surfaceFeatures:"Update bosses / pockets",patterns:"Update linked patterns",suppressedIds:"Update feature suppression"};
export function commandLabel(field:Field){return labels[field];}
function normalized(value:CadPart):CadPart{
 const p=validateCadPart(value);
 // Only known fields are retained. Normalize optional defaults so API nulls and
 // empty arrays do not become phantom edits.
 return {schema:1,name:p.name,profile:p.profile,widthMm:p.widthMm,lengthMm:p.lengthMm,diameterMm:p.diameterMm,depthMm:p.depthMm,holeDiameterMm:p.holeDiameterMm,
  ...(p.profile==="polygon"||p.profile==="revolve"?{vertices:p.vertices}:{}),
  ...(p.profile==="sweep"?{sweep:p.sweep}:{}),...(p.profile==="loft"?{loft:p.loft}:{}),
  ...(p.corner&&p.corner.kind!=="none"?{corner:p.corner}:{}),
  holes:p.holes??[],surfaceFeatures:p.surfaceFeatures??[],patterns:p.patterns??[],suppressedIds:p.suppressedIds??[]};
}
function stable(v:unknown):string{
 if(v===undefined||v===null)return "null";
 if(Array.isArray(v))return "["+v.map(stable).join(",")+"]";
 if(typeof v==="object")return "{"+Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>JSON.stringify(k)+":"+stable(x)).join(",")+"}";
 return JSON.stringify(v);
}
export function createCadCommandPlan(base:CadPart,candidate:CadPart):CadCommandPlan{
 const a=normalized(base),b=normalized(candidate);
 const operations=fields.filter(k=>stable(a[k])!==stable(b[k])).map(field=>({field,before:structuredClone(a[field]??null),after:structuredClone(b[field]??null)}));
 const nextIds=new Set([...(b.holeDiameterMm>0?["center"]:[]),...(b.holes??[]).map(x=>x.id),...(b.surfaceFeatures??[]).map(x=>x.id),...(b.patterns??[]).map(x=>x.id)]);
 const previousIds=[...(a.holeDiameterMm>0?["center"]:[]),...(a.holes??[]).map(x=>x.id),...(a.surfaceFeatures??[]).map(x=>x.id),...(a.patterns??[]).map(x=>x.id)];
 return {schema:1,base:stable(a),operations,destructive:a.profile!==b.profile||previousIds.some(id=>!nextIds.has(id))};
}
/** All commands are staged together, then validated as a final transaction.
 * A malformed, stale, or invalid plan never produces a draft. */
export function executeCadCommandPlan(current:CadPart,plan:CadCommandPlan,allowDestructive=false):CadPart{
 const base=normalized(current);
 if(plan.schema!==1||plan.base!==stable(base)||!Array.isArray(plan.operations)||plan.operations.length<1||plan.operations.length>fields.length)throw Error("CAD plan is stale, empty or invalid.");
 const result:Record<string,unknown>={...base},seen=new Set<Field>();
 for(const op of plan.operations){
  if(!op||!fields.includes(op.field)||seen.has(op.field)||stable(base[op.field])!==stable(op.before))throw Error("Invalid or stale CAD command.");
  seen.add(op.field);
  if(op.after===null)delete result[op.field];else result[op.field]=structuredClone(op.after);
 }
 const next=normalized(validateCadPart(result));
 const actual=createCadCommandPlan(base,next);
 if(actual.operations.length===0||stable(actual.operations)!==stable(plan.operations))throw Error("Plan contains noncanonical or ineffective commands.");
 if(actual.destructive&&!allowDestructive)throw Error("Confirm replacement or removal of existing features.");
 verifiedCadExport(next);
 return next;
}
function localStep(prompt:string,current:CadPart):CadProposal{
 const m=prompt.match(/^add (?:a )?(boss|pocket) (\d+(?:\.\d+)?)\s*mm (?:diameter|dia) (?:by|x) (\d+(?:\.\d+)?)\s*mm (?:height|depth) at x\s*(-?\d+(?:\.\d+)?)\s*,?\s*y\s*(-?\d+(?:\.\d+)?)\s*mm[.!]?$/i);
 if(m){
  const ids=cadFeatureStates(current);let i=1;while(Object.hasOwn(ids,"surface-"+i))i++;
  const part=validateCadPart({...current,surfaceFeatures:[...(current.surfaceFeatures??[]),{id:"surface-"+i,kind:m[1].toLowerCase() as "boss"|"pocket",diameterMm:Number(m[2]),heightMm:Number(m[3]),xMm:Number(m[4]),yMm:Number(m[5])}]});
  return {part,message:"Proposed top-face feature."};
 }
 const feature=prompt.match(/^(suppress|restore|delete) feature ([a-zA-Z0-9_-]{1,80})[.!]?$/i);
 if(feature){
  const action=feature[1].toLowerCase(),id=feature[2],states=cadFeatureStates(current);
  if(!Object.hasOwn(states,id))throw Error("Unknown explicit feature ID: "+id);
  const part=action==="delete"?removeCadFeature(current,id):{...current,suppressedIds:action==="suppress"?[...new Set([...(current.suppressedIds??[]),id])]:(current.suppressedIds??[]).filter(x=>x!==id)};
  return {part:validateCadPart(part),message:"Proposed feature state change."};
 }
 return localCadProposal(prompt,current);
}
export function localCadCommandSequence(prompt:string,current:CadPart):CadProposal{
 const steps=prompt.split(/[;\n]+/).map(x=>x.trim()).filter(Boolean);
 if(!steps.length||steps.length>8)return {part:null,message:"Enter one to eight explicit CAD commands separated by semicolons or new lines."};
 let part=structuredClone(current);
 for(let i=0;i<steps.length;i++){
  const next=localStep(steps[i],part);
  if(!next.part)return {part:null,message:"Command "+(i+1)+" not applied: "+next.message};
  part=next.part;
 }
 return {part,message:"Proposed "+steps.length+" command(s). Review the resulting transaction before loading a verified draft."};
}

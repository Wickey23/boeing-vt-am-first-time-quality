import {DEFAULT_CAD_PART,validateCadPart,type CadPart} from "./native-cad-part";
import {validateSketch,sketchToProfile,sketchExtrusionDraft,EMPTY_SKETCH,type SketchDocument} from "./cad-sketch-entities";
import {constraintsSatisfied,MAX_CONSTRAINTS,type Constraint} from "./cad-sketch-constraints";
import {readSketchReference,XY_REFERENCE,exportReferenceBody,type SketchReference} from "./cad-reference-plane";
import {readExtrusionEnd,extrusionGeometryReference,type ExtrusionEnd} from "./cad-extrusion-end";
import {readFaceTermination,resolveFaceDepth,targetGeometrySignature,type FaceTermination,type CommittedFaceTermination} from "./cad-extrusion-target";
import {readExtrusionOptions,extrusionGeometryPart,type ExtrusionOptions} from "./cad-extrusion-draft";
import {assertActiveFeature,normalizeFeatureOrder,validateFeatureOrder} from "./cad-feature-history";
import {readSketchAttachment,sketchFaceFrame,type SketchAttachment,type SketchFaceKey} from "./cad-sketch-attachment";
import {edgeTreatmentPart,readEdgeTreatment,type EdgeTreatment} from "./cad-edge-treatment";
export type NamedSketch={id:string;name:string;revision:number;geometry:SketchDocument;constraints:Constraint[];reference?:SketchReference;attachment?:SketchAttachment};
export type StudioBody={id:string;part:CadPart;reference?:SketchReference;extrusionEnd?:ExtrusionEnd;extrusionOptions?:ExtrusionOptions;edgeTreatment?:EdgeTreatment;faceTermination?:CommittedFaceTermination;source?:{sketchId:string;revision:number}};
export type BooleanFeature={id:string;name:string;kind:"union"|"subtract"|"intersect";target:string;tool:string};
export type MultiStudio={schema:"orientai.multi-studio.v1";name:string;sketches:NamedSketch[];bodies:StudioBody[];booleans?:BooleanFeature[];featureOrder?:string[];suppressedFeatures?:string[]};
export const EMPTY_MULTI:MultiStudio={schema:"orientai.multi-studio.v1",name:"Multi-body study",sketches:[],bodies:[]};
const idOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=100;
const nameOk=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=80;
const revisionOk=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1;
function checkConstraints(value:unknown):Constraint[]{
 if(!Array.isArray(value)||value.length>MAX_CONSTRAINTS)throw Error("Invalid constraint list.");
 const ids=new Set<string>();
 const point=(v:any)=>v&&idOk(v.id)&&["a","b","point","center"].includes(v.slot);
 const dimension=(v:any)=>typeof v==="number"&&Number.isFinite(v)&&v>=.05&&v<=2000;
 for(const c of value){
  if(!c||!idOk(c.id)||ids.has(c.id))throw Error("Invalid or duplicate constraint ID.");
  ids.add(c.id);
  const valid=c.kind==="horizontal"||c.kind==="vertical"?idOk(c.line):
   c.kind==="length"?idOk(c.line)&&dimension(c.value):
   c.kind==="radius"?idOk(c.entity)&&dimension(c.value):
   c.kind==="coincident"?point(c.a)&&point(c.b):
   c.kind==="distance"?point(c.a)&&point(c.b)&&dimension(c.value):
   c.kind==="angle"?idOk(c.a)&&idOk(c.b)&&typeof c.value==="number"&&Number.isFinite(c.value)&&c.value> -180&&c.value<=180:
   c.kind==="fixed"?point(c.a)&&c.value&&[c.value.x,c.value.y].every(Number.isFinite):
   ["parallel","perpendicular","equal","concentric","equal-radius","tangent"].includes(c.kind)?idOk(c.a)&&idOk(c.b):false;
  if(!valid)throw Error("Invalid constraint definition.");
 }
 return structuredClone(value);
}
export function readMultiStudio(value:unknown,reconcileOrder=false):MultiStudio{
 const d=value as MultiStudio;
 if(!d||d.schema!=="orientai.multi-studio.v1"||!nameOk(d.name)||!Array.isArray(d.sketches)||!Array.isArray(d.bodies)||d.sketches.length>16||d.bodies.length>12)throw Error("Invalid multi-body document or item limit exceeded.");
 const ids=new Set<string>();
 const addId=(id:string)=>{if(!idOk(id)||ids.has(id))throw Error("Duplicate or invalid document item ID.");ids.add(id);};
 const sketches=d.sketches.map(s=>{if(!s||!nameOk(s.name)||!revisionOk(s.revision))throw Error("Invalid named sketch.");addId(s.id);return {id:s.id,name:s.name,revision:s.revision,geometry:validateSketch(s.geometry),constraints:checkConstraints(s.constraints),...(s.reference===undefined?{}:{reference:readSketchReference(s.reference)}),...(s.attachment===undefined?{}:{attachment:readSketchAttachment(s.attachment)})};});
 const bodies=d.bodies.map(b=>{
  if(!b)throw Error("Invalid body.");addId(b.id);const part=validateCadPart(b.part);
  const source=b.source,reference=b.reference===undefined?undefined:readSketchReference(b.reference);
  if(source){const s=sketches.find(s=>s.id===source.sketchId);if(!s||!revisionOk(source.revision)||source.revision>s.revision)throw Error("Invalid body sketch dependency.");if(source.revision===s.revision&&JSON.stringify(reference??XY_REFERENCE)!==JSON.stringify(s.reference??XY_REFERENCE))throw Error("Current body reference does not match its sketch.");}
  const extrusionEnd=b.extrusionEnd===undefined?undefined:readExtrusionEnd(b.extrusionEnd,part.depthMm);
  const extrusionOptions=b.extrusionOptions===undefined?undefined:readExtrusionOptions(b.extrusionOptions);
  extrusionGeometryReference(reference,part.depthMm,extrusionEnd,extrusionOptions?.startOffsetMm);
  const edgeTreatment=b.edgeTreatment===undefined?undefined:readEdgeTreatment(b.edgeTreatment);
  if(edgeTreatment&&(extrusionOptions?.draftDeg||b.faceTermination))throw Error("Edge treatment cannot combine with draft or target termination yet.");
  edgeTreatmentPart(extrusionGeometryPart(part,extrusionEnd,extrusionOptions),edgeTreatment);
  let faceTermination:CommittedFaceTermination|undefined;
  if(b.faceTermination!==undefined){
   if(extrusionOptions&&(extrusionOptions.startOffsetMm!==0||extrusionOptions.draftDeg!==0))throw Error("Target termination cannot be combined with start offset or draft yet.");
   const f=readFaceTermination(b.faceTermination);
   if(typeof b.faceTermination.targetSignature!=="string"||b.faceTermination.targetSignature.length>100000||!b.faceTermination.targetSignature.length||(extrusionEnd&&extrusionEnd.kind!=="forward"))throw Error("Invalid committed face termination.");
   faceTermination={...f,targetSignature:b.faceTermination.targetSignature};
  }
  return {id:b.id,part,...(edgeTreatment?{edgeTreatment}:{}),...(extrusionOptions?{extrusionOptions}:{}),...(faceTermination?{faceTermination}:{}),...(extrusionEnd?{extrusionEnd}:{}),...(reference?{reference}:{}),...(source?{source:{sketchId:source.sketchId,revision:source.revision}}:{})};
 });
 const byBody=new Map(bodies.map(b=>[b.id,b]));
 for(const b of bodies){
  if(!b.faceTermination)continue;
  const seen=new Set([b.id]);let f:CommittedFaceTermination|undefined=b.faceTermination;
  while(f){if(seen.has(f.targetId))throw Error("Extrusion face dependency cycle.");seen.add(f.targetId);const t=byBody.get(f.targetId);if(!t)throw Error("Extrusion target missing.");f=t.faceTermination;}
  const t=byBody.get(b.faceTermination.targetId)!;
  if(targetGeometrySignature(t)===b.faceTermination.targetSignature){
   const depth=resolveFaceDepth(b.part,b.reference,t,b.faceTermination);
   if(Math.abs(depth-b.part.depthMm)>1e-7)throw Error("Committed face extrusion depth does not match its target.");
  }
 }
 for(const s of sketches){
  if(!s.attachment)continue;
  const b=byBody.get(s.attachment.bodyId);if(!b||!s.reference)throw Error("Sketch attachment parent or reference missing.");
  if(targetGeometrySignature(b)===s.attachment.signature&&JSON.stringify(sketchFaceFrame(b,s.attachment.face))!==JSON.stringify(s.reference))throw Error("Attached sketch frame does not match its face.");
 }
 const raw=d.booleans;
 if(raw!==undefined&&(!Array.isArray(raw)||raw.length>24))throw Error("Invalid Boolean feature list.");
 const booleans=raw?.map(f=>{
  if(!f||!nameOk(f.name)||!["union","subtract","intersect"].includes(f.kind)||f.target===f.tool||!idOk(f.target)||!idOk(f.tool))throw Error("Invalid Boolean feature operands.");
  addId(f.id);return {id:f.id,name:f.name,kind:f.kind,target:f.target,tool:f.tool};
 });
 // Enforce a DAG, with references restricted to bodies and Boolean definitions.
 const bodyIds=new Set(bodies.map(b=>b.id)),byId=new Map(booleans?.map(f=>[f.id,f])??[]),visiting=new Set<string>(),done=new Set<string>();
 function visit(id:string){
  if(bodyIds.has(id)||done.has(id))return;
  const f=byId.get(id);if(!f)throw Error("Invalid Boolean feature operands.");
  if(visiting.has(id))throw Error("Boolean dependency cycle.");
  visiting.add(id);visit(f.target);visit(f.tool);visiting.delete(id);done.add(id);
 }
 for(const f of booleans??[])visit(f.id);
 const result:MultiStudio={schema:"orientai.multi-studio.v1",name:d.name,sketches,bodies,...(booleans?{booleans}:{})};
 if(d.featureOrder!==undefined){
  if(!Array.isArray(d.featureOrder)||d.featureOrder.length>52||d.featureOrder.some(x=>!idOk(x)))throw Error("Invalid feature history.");
  result.featureOrder=reconcileOrder?normalizeFeatureOrder(result,d.featureOrder):validateFeatureOrder(result,d.featureOrder);
 }else if(reconcileOrder||sketches.some(s=>s.attachment))result.featureOrder=normalizeFeatureOrder(result);
 if(d.suppressedFeatures!==undefined){
  const list=d.suppressedFeatures;
  if(!Array.isArray(list)||list.length>52||list.some(x=>!idOk(x))||new Set(list).size!==list.length||(!reconcileOrder&&list.some(x=>!ids.has(x))))throw Error("Invalid suppressed feature list.");
  result.suppressedFeatures=list.filter(x=>ids.has(x));
 }
 return result;
}
function editHistory(d:MultiStudio,patch:Partial<MultiStudio>):MultiStudio{return readMultiStudio({...d,...patch,featureOrder:d.featureOrder??normalizeFeatureOrder(d)},true);}
export function addNamedSketch(d:MultiStudio,id:string,name:string):MultiStudio{return editHistory(d,{sketches:[...d.sketches,{id,name,revision:1,geometry:EMPTY_SKETCH,constraints:[]}]});}
export function addFaceSketch(d:MultiStudio,id:string,name:string,bodyId:string,face:SketchFaceKey,signature:string):MultiStudio{
 const b=d.bodies.find(b=>b.id===bodyId);if(!b)throw Error("Sketch attachment parent missing.");
 assertActiveFeature(d,bodyId);
 if(linkedBodyStatus(d,b)==="stale"||targetGeometrySignature(b)!==signature)throw Error("Select a current verified face.");
 const reference=sketchFaceFrame(b,face),attachment=readSketchAttachment({bodyId,face,signature});
 verifyStudioBody(d,bodyId);
 return editHistory(d,{sketches:[...d.sketches,{id,name,revision:1,geometry:EMPTY_SKETCH,constraints:[],reference,attachment}]});
}
export function attachedSketchStatus(d:MultiStudio,s:NamedSketch):"independent"|"current"|"stale"{
 if(!s.attachment)return "independent";
 const b=d.bodies.find(b=>b.id===s.attachment!.bodyId);
 return !b||linkedBodyStatus(d,b)==="stale"||targetGeometrySignature(b)!==s.attachment.signature?"stale":"current";
}
export function refreshFaceSketch(d:MultiStudio,id:string):MultiStudio{
 const s=d.sketches.find(s=>s.id===id);if(!s?.attachment)throw Error("Select an attached sketch.");
 assertActiveFeature(d,id);
 const b=d.bodies.find(b=>b.id===s.attachment!.bodyId);if(!b||linkedBodyStatus(d,b)==="stale")throw Error("Regenerate the parent body first.");
 const reference=sketchFaceFrame(b,s.attachment.face),attachment=readSketchAttachment({...s.attachment,signature:targetGeometrySignature(b)});
 verifyStudioBody(d,b.id);
 if(JSON.stringify(reference)===JSON.stringify(s.reference)&&attachment.signature===s.attachment.signature)return d;
 return readMultiStudio({...d,sketches:d.sketches.map(x=>x.id===id?{...x,reference,attachment,revision:x.revision+1}:x)});
}
export function updateNamedSketch(d:MultiStudio,id:string,geometry:SketchDocument,constraints:Constraint[]):MultiStudio{
 if(!d.sketches.some(s=>s.id===id))throw Error("Sketch missing.");
 return readMultiStudio({...d,sketches:d.sketches.map(s=>s.id===id?{...s,geometry,constraints,revision:s.revision+1}:s)});
}
export function setNamedSketchReference(d:MultiStudio,id:string,reference:SketchReference):MultiStudio{
 const s=d.sketches.find(x=>x.id===id);if(!s)throw Error("Sketch missing.");
 if(s.attachment)throw Error("Refresh the attached face rather than changing its reference plane.");
 const frame=readSketchReference(reference);
 if(JSON.stringify(frame)===JSON.stringify(s.reference??XY_REFERENCE))return d;
 return readMultiStudio({...d,sketches:d.sketches.map(x=>x.id===id?{...x,reference:frame,revision:x.revision+1}:x)});
}
export function renameNamedSketch(d:MultiStudio,id:string,name:string):MultiStudio{
 if(!d.sketches.some(s=>s.id===id))throw Error("Sketch missing.");
 return readMultiStudio({...d,sketches:d.sketches.map(s=>s.id===id?{...s,name}:s)});
}
export function linkedBodyStatus(d:MultiStudio,b:StudioBody):"independent"|"current"|"stale"{
 if(b.source){const s=d.sketches.find(s=>s.id===b.source!.sketchId);if(!s||s.revision!==b.source.revision||attachedSketchStatus(d,s)==="stale")return "stale";}
 if(b.faceTermination){
  const t=d.bodies.find(x=>x.id===b.faceTermination!.targetId);
  if(!t||linkedBodyStatus(d,t)==="stale"||targetGeometrySignature(t)!==b.faceTermination.targetSignature)return "stale";
 }
 return b.source||b.faceTermination?"current":"independent";
}
function profile(s:NamedSketch){
 if(s.constraints.length&&!constraintsSatisfied(s.geometry,s.constraints))throw Error("Solve the sketch constraints before regeneration.");
 return sketchToProfile(s.geometry);
}
export function addStudioBody(d:MultiStudio,id:string,name:string,depthMm:number,sketchId?:string,extrusionEnd?:ExtrusionEnd):MultiStudio{
 const s=sketchId?d.sketches.find(x=>x.id===sketchId):undefined;
 if(sketchId&&!s)throw Error("Sketch missing.");
 if(sketchId)assertActiveFeature(d,sketchId);
 if(s&&attachedSketchStatus(d,s)==="stale")throw Error("Refresh the attached sketch face first.");
 const part=validateCadPart({...DEFAULT_CAD_PART,name,depthMm,...(s?profile(s):{})});const reference=s?.reference;exportReferenceBody(part,extrusionGeometryReference(reference,part.depthMm,extrusionEnd));
 return editHistory(d,{bodies:[...d.bodies,{id,part,...(extrusionEnd?{extrusionEnd}:{}),...(reference?{reference}:{}),...(s?{source:{sketchId:s.id,revision:s.revision}}:{})}]});
}
export function regenerateStudioBody(d:MultiStudio,id:string,name:string,depthMm:number,end?:ExtrusionEnd,face?:FaceTermination|null,options?:ExtrusionOptions):MultiStudio{
 const b=d.bodies.find(b=>b.id===id);if(!b)throw Error("Body missing.");
 assertActiveFeature(d,id);
 const s=b.source?d.sketches.find(s=>s.id===b.source!.sketchId):undefined;
 if(b.source&&!s)throw Error("Sketch missing.");
 if(s&&attachedSketchStatus(d,s)==="stale")throw Error("Refresh the attached sketch face first.");
 const reference=s?s.reference:b.reference;
 const requested=face===null?undefined:face??(end===undefined?b.faceTermination:undefined);
 const extrusionOptions=options===undefined?b.extrusionOptions:readExtrusionOptions(options);
 let extrusionEnd=end??b.extrusionEnd,faceTermination:CommittedFaceTermination|undefined;
 let part=s?sketchExtrusionDraft({...b.part,name,depthMm},profile(s)):validateCadPart({...b.part,name,depthMm});
 if(requested){
  if(extrusionOptions&&(extrusionOptions.startOffsetMm!==0||extrusionOptions.draftDeg!==0))throw Error("Target termination cannot be combined with start offset or draft yet.");
  const spec=readFaceTermination(requested),t=d.bodies.find(x=>x.id===spec.targetId);
  if(!t||t.id===id)throw Error("Choose a distinct target body.");
  // Check cycles before inspecting target status.
  for(let x:StudioBody|undefined=t;x;x=x.faceTermination?d.bodies.find(y=>y.id===x!.faceTermination!.targetId):undefined)if(x.id===id)throw Error("Extrusion face dependency cycle.");
  assertActiveFeature(d,t.id);
  if(linkedBodyStatus(d,t)==="stale")throw Error("Regenerate the stale target first.");
  const resolved=resolveFaceDepth(part,reference,t,spec);part=validateCadPart({...part,depthMm:resolved});
  extrusionEnd={kind:"forward"};faceTermination={...spec,targetSignature:targetGeometrySignature(t)};
 }
 if(b.edgeTreatment&&(extrusionOptions?.draftDeg||faceTermination))throw Error("Remove edge treatment before using draft or target termination.");
 exportReferenceBody(edgeTreatmentPart(extrusionGeometryPart(part,extrusionEnd,extrusionOptions),b.edgeTreatment),extrusionGeometryReference(reference,part.depthMm,extrusionEnd,extrusionOptions?.startOffsetMm));
 return editHistory(d,{bodies:d.bodies.map(x=>x.id===id?{id,part,...(b.edgeTreatment?{edgeTreatment:b.edgeTreatment}:{}),...(extrusionOptions?{extrusionOptions}:{}),...(faceTermination?{faceTermination}:{}),...(extrusionEnd?{extrusionEnd}:{}),...(reference?{reference}:{}),...(s?{source:{sketchId:s.id,revision:s.revision}}:{})}:x)});
}
/** Independent solids may be moved without breaking a sketch dependency. */
export function setIndependentBodyReference(d:MultiStudio,id:string,reference:SketchReference):MultiStudio{
 const b=d.bodies.find(x=>x.id===id);if(!b)throw Error("Body missing.");
 if(b.source)throw Error("Move the source sketch reference and regenerate a linked body.");
 if(b.faceTermination)throw Error("Remove face termination before moving this dependent body.");
 const frame=readSketchReference(reference);exportReferenceBody(edgeTreatmentPart(extrusionGeometryPart(b.part,b.extrusionEnd,b.extrusionOptions),b.edgeTreatment),extrusionGeometryReference(frame,b.part.depthMm,b.extrusionEnd,b.extrusionOptions?.startOffsetMm));
 return readMultiStudio({...d,bodies:d.bodies.map(x=>x.id===id?{...x,reference:frame}:x)});
}
export function saveBooleanFeature(d:MultiStudio,feature:BooleanFeature):MultiStudio{
 const list=d.booleans??[],exists=list.some(f=>f.id===feature.id);
 return editHistory(d,{booleans:exists?list.map(f=>f.id===feature.id?feature:f):[...list,feature]});
}
export function removeBooleanFeature(d:MultiStudio,id:string):MultiStudio{
 if(!d.booleans?.some(f=>f.id===id))throw Error("Boolean feature missing.");
 if(d.booleans.some(f=>f.target===id||f.tool===id))throw Error("Remove dependent Boolean features first.");
 return editHistory(d,{booleans:d.booleans.filter(f=>f.id!==id)});
}
export function removeStudioItem(d:MultiStudio,id:string):MultiStudio{
 if(d.sketches.some(s=>s.attachment?.bodyId===id))throw Error("Remove dependent face sketches before deleting this body.");
 if(d.bodies.some(b=>b.faceTermination?.targetId===id))throw Error("Remove dependent face extrusions before deleting this target.");
 if(d.booleans?.some(f=>f.target===id||f.tool===id))throw Error("Remove dependent Boolean features before deleting this body.");
 if(d.bodies.some(b=>b.source?.sketchId===id))throw Error("Remove dependent bodies before deleting this sketch.");
 if(!d.sketches.some(s=>s.id===id)&&!d.bodies.some(b=>b.id===id))throw Error("Document item missing.");
 return editHistory(d,{sketches:d.sketches.filter(s=>s.id!==id),bodies:d.bodies.filter(b=>b.id!==id)});
}
export function setStudioEdgeTreatment(d:MultiStudio,id:string,value:EdgeTreatment|null,signature?:string):MultiStudio{
 const b=d.bodies.find(b=>b.id===id);if(!b)throw Error("Body missing.");
 assertActiveFeature(d,id);
 if(linkedBodyStatus(d,b)==="stale"||signature!==undefined&&signature!==targetGeometrySignature(b))throw Error("Select a current verified edge.");
 const edgeTreatment=value===null?undefined:readEdgeTreatment(value);
 if(edgeTreatment&&(b.extrusionOptions?.draftDeg||b.faceTermination))throw Error("Edge treatment cannot combine with draft or target termination yet.");
 const part=edgeTreatmentPart(extrusionGeometryPart(b.part,b.extrusionEnd,b.extrusionOptions),edgeTreatment);
 exportReferenceBody(part,extrusionGeometryReference(b.reference,b.part.depthMm,b.extrusionEnd,b.extrusionOptions?.startOffsetMm));
 const next={...b,edgeTreatment};
 return readMultiStudio({...d,bodies:d.bodies.map(x=>x.id===id?next:x)});
}
export function verifyStudioBody(d:MultiStudio,id:string){
 const b=d.bodies.find(x=>x.id===id);if(!b)throw Error("Body missing.");
 assertActiveFeature(d,id);
 if(linkedBodyStatus(d,b)==="stale")throw Error("Regenerate the stale linked body before export.");
 return exportReferenceBody(edgeTreatmentPart(extrusionGeometryPart(b.part,b.extrusionEnd,b.extrusionOptions),b.edgeTreatment),extrusionGeometryReference(b.reference,b.part.depthMm,b.extrusionEnd,b.extrusionOptions?.startOffsetMm));
}

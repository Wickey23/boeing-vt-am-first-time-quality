import type {CadPart} from "./native-cad-part";
import {cadFeatureStates,type FeatureState} from "./cad-feature-state";

/** Semantic document-local feature and datum references. Never use these as B-rep face/edge IDs. */
export type ReferenceKind="datum"|"base"|"hole"|"boss"|"pocket"|"corner"|"pattern";
export type ReferenceEntry={key:string;kind:ReferenceKind;label:string;state:FeatureState;signature:string};
const key=(kind:ReferenceKind,id:string)=>JSON.stringify([kind,id]);
export function referenceInventory(part:CadPart):ReferenceEntry[]{
 const states=cadFeatureStates(part);
 const entries:ReferenceEntry[]=[];
 const add=(kind:ReferenceKind,id:string,label:string,signature:string,state:FeatureState="active")=>entries.push({key:key(kind,id),kind,label,signature,state});
 for(const datum of ["Origin","XY","XZ","YZ"])add("datum",datum,datum==="Origin"?datum:datum+" plane","document-datum");
 add("base","profile","Base profile / "+part.profile,part.profile);
 if(part.holeDiameterMm>0)add("hole","center","Centered hole","centered-through-hole",states.center);
 for(const h of part.holes??[])add("hole",h.id,"Hole · "+h.id,"positioned-through-hole",states[h.id]);
 for(const f of part.surfaceFeatures??[])add(f.kind,f.id,(f.kind==="boss"?"Boss":"Pocket")+" · "+f.id,f.kind,states[f.id]);
 if(part.corner&&part.corner.kind!=="none")add("corner","vertical","Vertical corner treatment",part.corner.kind);
 for(const p of part.patterns??[])add("pattern",p.id,"Pattern · "+p.id,JSON.stringify([p.kind,p.sourceId]),states[p.id]);
 if(new Set(entries.map(e=>e.key)).size!==entries.length)throw Error("Duplicate semantic reference identity.");
 return entries;
}

export type PersistentReference={documentScope:string;sourceIndex:number;sourceSnapshot:string;key:string;signature:string;label:string};
export type ReferenceStatus="resolved"|"suppressed"|"deleted"|"changed-kind"|"wrong-document"|"history-unavailable"|"invalid-definition";
export type ReferenceResult={status:ReferenceStatus;entry?:ReferenceEntry;atRevision?:number};
export function captureReference(documentScope:string,history:readonly CadPart[],index:number,entryKey:string):PersistentReference{
 if(!documentScope||!Number.isInteger(index)||index<0||index>=history.length)throw Error("Invalid reference source revision.");
 const part=history[index],entry=referenceInventory(part).find(e=>e.key===entryKey);
 if(!entry||entry.state!=="active")throw Error("Reference source must be active.");
 return {documentScope,sourceIndex:index,sourceSnapshot:JSON.stringify(part),key:entry.key,signature:entry.signature,label:entry.label};
}
function checkPart(reference:PersistentReference,part:CadPart):ReferenceResult{
 try{
  const entry=referenceInventory(part).find(e=>e.key===reference.key);
  if(!entry)return {status:"deleted"};
  if(entry.signature!==reference.signature)return {status:"changed-kind",entry};
  if(entry.state==="missing-seed")return {status:"invalid-definition",entry};
  return {status:entry.state==="active"?"resolved":"suppressed",entry};
 }catch{return {status:"invalid-definition"};}
}
/** Walk retained committed revisions: deletion or kind change breaks continuity even if the ID returns.
 * Suppression is reversible. Missing history, undo before capture, and unrelated documents fail closed.
 * The optional draft is checked only after the committed history passes.
 */
export function resolveReference(reference:PersistentReference,documentScope:string,history:readonly CadPart[],index:number,draft?:CadPart):ReferenceResult{
 if(reference.documentScope!==documentScope)return {status:"wrong-document"};
 if(!Number.isInteger(index)||index<reference.sourceIndex||index>=history.length||reference.sourceIndex<0||JSON.stringify(history[reference.sourceIndex])!==reference.sourceSnapshot)return {status:"history-unavailable"};
 let result:ReferenceResult={status:"history-unavailable"};
 for(let i=reference.sourceIndex;i<=index;i++){
  result=checkPart(reference,history[i]);
  if(result.status!=="resolved"&&result.status!=="suppressed")return {...result,atRevision:i+1};
 }
 return draft?checkPart(reference,draft):result;
}

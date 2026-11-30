import type {MultiStudio} from "./cad-multi-studio";
export type FeatureKind="sketch"|"extrusion"|"boolean";
export type HistoryItem={id:string;name:string;kind:FeatureKind;dependencies:string[]};
export function featureItems(doc:MultiStudio):HistoryItem[]{
 return [
  ...doc.sketches.map(s=>({id:s.id,name:s.name,kind:"sketch" as const,dependencies:s.attachment?[s.attachment.bodyId]:[]})),
  ...doc.bodies.map(b=>({id:b.id,name:b.part.name,kind:"extrusion" as const,dependencies:[...new Set([b.source?.sketchId,b.faceTermination?.targetId].filter((x):x is string=>!!x))]})),
  ...(doc.booleans??[]).map(f=>({id:f.id,name:f.name,kind:"boolean" as const,dependencies:[f.target,f.tool]}))
 ];
}
/** Stable topological migration: prefer the existing order when possible,
 * insert new items after prior definitions, and always put dependencies first. */
export function normalizeFeatureOrder(doc:MultiStudio,preferred?:readonly string[]):string[]{
 const items=featureItems(doc),byId=new Map(items.map(x=>[x.id,x])),rank=new Map<string,number>();
 for(const id of preferred??[])if(byId.has(id)&&!rank.has(id))rank.set(id,rank.size);
 for(const item of items)if(!rank.has(item.id))rank.set(item.id,rank.size);
 const remaining=items.slice().sort((a,b)=>rank.get(a.id)!-rank.get(b.id)!),done=new Set<string>(),order:string[]=[];
 while(remaining.length){
  const i=remaining.findIndex(x=>x.dependencies.every(d=>done.has(d)));
  if(i<0)throw Error("Feature history contains a missing dependency or cycle.");
  const [item]=remaining.splice(i,1);done.add(item.id);order.push(item.id);
 }
 return order;
}
export function validateFeatureOrder(doc:MultiStudio,value:unknown):string[]{
 const items=featureItems(doc),ids=new Set(items.map(x=>x.id));
 if(!Array.isArray(value)||value.length!==ids.size||value.some(x=>typeof x!=="string"||!ids.has(x))||new Set(value).size!==ids.size)throw Error("Feature order must contain every feature exactly once.");
 const positions=new Map<string,number>(value.map((id,i)=>[id,i]));
 for(const item of items)if(item.dependencies.some(d=>!positions.has(d)||positions.get(d)!>=positions.get(item.id)!))throw Error("A feature cannot precede its dependencies.");
 return [...value];
}
export function orderedFeatures(doc:MultiStudio):HistoryItem[]{
 const items=new Map(featureItems(doc).map(x=>[x.id,x]));
 return (doc.featureOrder??normalizeFeatureOrder(doc)).map(id=>items.get(id)!);
}
export function moveStudioFeature(doc:MultiStudio,id:string,direction:-1|1):MultiStudio{
 if(direction!==-1&&direction!==1)throw Error("Invalid feature movement.");
 const order=orderedFeatures(doc).map(x=>x.id),i=order.indexOf(id),j=i+direction;
 if(i<0||j<0||j>=order.length)throw Error("Feature cannot move farther in this direction.");
 [order[i],order[j]]=[order[j],order[i]];
 return {...doc,featureOrder:validateFeatureOrder(doc,order)};
}

export type HistoryState="active"|"suppressed"|"blocked"|"rolled-back";
export function featureStates(doc:MultiStudio,rollback:number|null=null):Map<string,HistoryState>{
 const items=orderedFeatures(doc),cut=rollback===null?items.length:rollback;
 if(!Number.isInteger(cut)||cut<0||cut>items.length)throw Error("Invalid rollback position.");
 const suppressed=new Set(doc.suppressedFeatures??[]),states=new Map<string,HistoryState>();
 for(const [i,item] of items.entries())states.set(item.id,i>=cut?"rolled-back":suppressed.has(item.id)?"suppressed":item.dependencies.some(id=>states.get(id)!=="active")?"blocked":"active");
 return states;
}
export function setFeatureSuppression(doc:MultiStudio,id:string,suppressed:boolean):MultiStudio{
 if(!featureItems(doc).some(x=>x.id===id))throw Error("Feature missing.");
 const ids=new Set(doc.suppressedFeatures??[]);if(suppressed)ids.add(id);else ids.delete(id);
 return {...doc,suppressedFeatures:[...ids]};
}
export function assertActiveFeature(doc:MultiStudio,id:string){
 const state=featureStates(doc).get(id);
 if(state!=="active")throw Error(state==="suppressed"?"Feature is suppressed.":state==="blocked"?"Feature has a suppressed dependency.":"Feature is unavailable.");
}

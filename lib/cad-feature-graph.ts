import {validateCadPart,type CadPart,type CadHole} from "./native-cad-part";
import type {SurfaceFeature} from "./cad-surface-features";
import type {CadPattern} from "./cad-patterns";
import type {CadCorner} from "./cad-corners";
import {cadFeatureStates,type FeatureState} from "./cad-feature-state";

type BasePart=Omit<CadPart,"corner"|"holes"|"surfaceFeatures"|"patterns"|"suppressedIds"|"holeDiameterMm">;
type NodeMeta={key:string;label:string;dependsOn:string[]};
export type FeatureNode=NodeMeta&(
 {kind:"base";value:BasePart}|
 {kind:"corner";value:CadCorner}|
 {kind:"center-hole";diameterMm:number;suppressed:boolean}|
 {kind:"hole";value:CadHole;suppressed:boolean}|
 {kind:"surface";value:SurfaceFeature;suppressed:boolean}|
 {kind:"pattern";value:CadPattern;suppressed:boolean}
);
export type OrderedFeatureGraph={schema:1;nodes:FeatureNode[]};
const baseKey="base",cornerKey="corner";
const featureKey=(id:string)=>JSON.stringify(["feature",id]);

/** Convert the legacy single-body model into its deterministic dependency order.
 * This is not a record of historical user creation order.
 */
export function graphFromPart(value:CadPart):OrderedFeatureGraph{
 const p=validateCadPart(value);
 const {corner,holes,surfaceFeatures,patterns,suppressedIds,holeDiameterMm,...base}=p;
 const suppressed=new Set(suppressedIds??[]);
 const nodes:FeatureNode[]=[{key:baseKey,kind:"base",label:"Base · "+p.profile,dependsOn:[],value:structuredClone(base)}];
 if(corner&&corner.kind!=="none")nodes.push({key:cornerKey,kind:"corner",label:"Corner "+corner.kind,dependsOn:[baseKey],value:structuredClone(corner)});
 const boundary=corner&&corner.kind!=="none"?cornerKey:baseKey;
 if(holeDiameterMm>0)nodes.push({key:featureKey("center"),kind:"center-hole",label:"Centered through-hole",dependsOn:[boundary],diameterMm:holeDiameterMm,suppressed:suppressed.has("center")});
 for(const [i,h] of (holes??[]).entries())nodes.push({key:featureKey(h.id),kind:"hole",label:"Positioned hole "+(i+1),dependsOn:[boundary],value:structuredClone(h),suppressed:suppressed.has(h.id)});
 for(const [i,f] of (surfaceFeatures??[]).entries())nodes.push({key:featureKey(f.id),kind:"surface",label:(f.kind==="boss"?"Boss ":"Pocket ")+(i+1),dependsOn:[boundary],value:structuredClone(f),suppressed:suppressed.has(f.id)});
 for(const [i,pattern] of (patterns??[]).entries())nodes.push({key:featureKey(pattern.id),kind:"pattern",label:pattern.kind+" pattern "+(i+1),dependsOn:[featureKey(pattern.sourceId)],value:structuredClone(pattern),suppressed:suppressed.has(pattern.id)});
 return {schema:1,nodes};
}

/** Replay a validated prefix. The original graph is not mutated; omitted later
 * operations are not silently reapplied. The caller must still verify the mesh.
 */
export function replayFeatureGraph(graph:OrderedFeatureGraph,count=graph.nodes.length):CadPart{
 if(graph.schema!==1||!Array.isArray(graph.nodes)||graph.nodes.length<1||graph.nodes.length>59||!Number.isInteger(count)||count<1||count>graph.nodes.length)throw Error("Invalid feature graph or rollback position.");
 const seen=new Set<string>();
 const seeds=new Set<string>();
 let part:CadPart|undefined;
 let boundary=baseKey;
 let phase=0;
 for(const [i,node] of graph.nodes.entries()){
  if(!node||typeof node.key!=="string"||seen.has(node.key)||!Array.isArray(node.dependsOn)||node.dependsOn.some(key=>!seen.has(key)))throw Error("Feature graph contains a duplicate, missing or forward dependency.");
  if(i===0&&node.kind!=="base"||i>0&&node.kind==="base")throw Error("Feature graph requires exactly one leading base.");
  let expectedKey:string,expectedDependencies:string[];
  const order=node.kind==="base"?0:node.kind==="corner"?1:node.kind==="center-hole"?2:node.kind==="hole"?3:node.kind==="surface"?4:node.kind==="pattern"?5:99;
  if(order<phase||order===99)throw Error("Unsupported feature ordering.");
  phase=order;
  if(node.kind==="base"){expectedKey=baseKey;expectedDependencies=[];}
  else if(node.kind==="corner"){expectedKey=cornerKey;expectedDependencies=[baseKey];boundary=cornerKey;}
  else if(node.kind==="pattern"){
   expectedKey=featureKey(node.value.id);expectedDependencies=[featureKey(node.value.sourceId)];
   if(!seeds.has(node.value.sourceId))throw Error("Pattern must reference an earlier explicit seed.");
  }else{
   const id=node.kind==="center-hole"?"center":node.value.id;
   expectedKey=featureKey(id);expectedDependencies=[boundary];seeds.add(id);
  }
  if(node.key!==expectedKey||JSON.stringify(node.dependsOn)!==JSON.stringify(expectedDependencies))throw Error("Feature identity or dependency mismatch.");
  seen.add(node.key);
  if(i>=count)continue;
  if(node.kind==="base"){
   part={...structuredClone(node.value),corner:undefined,holeDiameterMm:0,holes:[],surfaceFeatures:[],patterns:[],suppressedIds:[]};
   continue;
  }
  if(!part)throw Error("Missing base feature.");
  switch(node.kind){
   case "corner":part.corner=structuredClone(node.value);break;
   case "center-hole":part.holeDiameterMm=node.diameterMm;if(node.suppressed)part.suppressedIds!.push("center");break;
   case "hole":part.holes!.push(structuredClone(node.value));if(node.suppressed)part.suppressedIds!.push(node.value.id);break;
   case "surface":part.surfaceFeatures!.push(structuredClone(node.value));if(node.suppressed)part.suppressedIds!.push(node.value.id);break;
   case "pattern":part.patterns!.push(structuredClone(node.value));if(node.suppressed)part.suppressedIds!.push(node.value.id);break;
  }
 }
 if(!part)throw Error("Missing base feature.");
 return validateCadPart(part);
}
export function graphNodeStates(graph:OrderedFeatureGraph):Record<string,FeatureState>{
 const part=replayFeatureGraph(graph),states=cadFeatureStates(part);
 const result:Record<string,FeatureState>=Object.create(null);
 for(const node of graph.nodes)result[node.key]=node.kind==="base"||node.kind==="corner"?"active":states[node.kind==="center-hole"?"center":node.value.id];
 return result;
}

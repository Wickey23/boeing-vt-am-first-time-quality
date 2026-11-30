import {featureStates} from "./cad-feature-history";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {boundsOfPoints,type Axis3,type Bounds3} from "./assembly-placement";
import {planStudioChain} from "./cad-boolean-chain";
import type {validateBooleanPreview} from "./cad-boolean-preview";
import {linkedBodyStatus,verifyStudioBody,type MultiStudio} from "./cad-multi-studio";
export type SceneBody={id:string;name:string;positions:Float32Array;bounds:Bounds3;triangles:number;colorIndex:number;preview?:boolean};
export type MultiScene={components:SceneBody[];bounds:Bounds3|null;totalTriangles:number;withheld:{id:string;name:string;reason:string}[]};
export const MULTI_SCENE_TRIANGLE_LIMIT=30000;
export type SceneBooleanResult={featureId:string;signature:string;preview:ReturnType<typeof validateBooleanPreview>};
/** A result must match the entire currently saved dependency chain, including
 * all source placements and resolved dimensions, not just the feature ID. */
export function savedBooleanSignature(doc:MultiStudio,featureId:string):string|null{
 const f=doc.booleans?.find(f=>f.id===featureId);if(!f)return null;
 try{const p=planStudioChain(doc,f.kind,f.target,f.tool,f.id);return JSON.stringify([f.target,f.tool,f.kind,p.nodes]);}catch{return null;}
}
export function currentBooleanResults(doc:MultiStudio,results:readonly SceneBooleanResult[]){
 return results.filter(r=>savedBooleanSignature(doc,r.featureId)===r.signature);
}
export function withBooleanResults(doc:MultiStudio,base:MultiScene,results:readonly SceneBooleanResult[]):MultiScene{
 const components=base.components.slice(),withheld=base.withheld.slice();let totalTriangles=base.totalTriangles;
 const current=currentBooleanResults(doc,results);
 for(const [i,f] of (doc.booleans??[]).entries()){
  const r=current.find(r=>r.featureId===f.id);if(!r)continue;
  const p=r.preview;
  if(p.triangles<4||p.positions.length!==p.triangles*9||totalTriangles+p.triangles>MULTI_SCENE_TRIANGLE_LIMIT){
   withheld.push({id:f.id,name:f.name,reason:"Verified Boolean exceeds shared viewport triangle budget."});continue;
  }
  components.push({id:f.id,name:f.name,positions:p.positions,bounds:p.bounds,triangles:p.triangles,colorIndex:doc.bodies.length+i});totalTriangles+=p.triangles;
 }
 return {components,withheld,totalTriangles,bounds:sceneBounds(components)};
}
function sceneBounds(components:SceneBody[]){return components.length?boundsOfPoints(components.flatMap(c=>[c.bounds.min,c.bounds.max])):null;}
/** Preserve each body's document coordinates; never center bodies individually. */
export function prepareMultiScene(doc:MultiStudio):MultiScene{
 const components:SceneBody[]=[],withheld:MultiScene["withheld"]=[];let totalTriangles=0;
 for(const [colorIndex,body] of doc.bodies.entries()){
  try{
   if(linkedBodyStatus(doc,body)==="stale")throw Error("Linked sketch changed; regenerate body.");
   const {stl,verification}=verifyStudioBody(doc,body.id),triangles=verification.mesh.triangles;
   if(totalTriangles+triangles>MULTI_SCENE_TRIANGLE_LIMIT)throw Error("Shared viewport triangle budget exceeded.");
   const geometry=new STLLoader().parse(new TextEncoder().encode(stl).buffer as ArrayBuffer);
   try{
    const p=geometry.getAttribute("position");
    if(p.count!==triangles*3)throw Error("Unexpected triangle count.");
    const positions=new Float32Array(p.count*3),points:Axis3[]=[];
    for(let i=0;i<p.count;i++){const q:Axis3=[p.getX(i),p.getY(i),p.getZ(i)];positions.set(q,i*3);points.push(q);}
    components.push({id:body.id,name:body.part.name,positions,bounds:boundsOfPoints(points),triangles,colorIndex});totalTriangles+=triangles;
   }finally{geometry.dispose();}
  }catch(e){withheld.push({id:body.id,name:body.part.name,reason:e instanceof Error?e.message:"Verification failed."});}
 }
 return {components,bounds:sceneBounds(components),totalTriangles,withheld};
}
export function visibleMultiScene(scene:MultiScene,hidden:readonly string[],isolated:string|null):MultiScene{
 const components=scene.components.filter(c=>isolated?c.id===isolated:!hidden.includes(c.id));
 return {...scene,components,bounds:sceneBounds(components),totalTriangles:components.reduce((n,c)=>n+c.triangles,0)};
}

export function rollbackMultiScene(doc:MultiStudio,scene:MultiScene,position:number|null):MultiScene{
 const states=featureStates(doc,position),components=scene.components.filter(c=>states.get(c.id)==="active");
 return {...scene,components,bounds:sceneBounds(components),totalTriangles:components.reduce((n,c)=>n+c.triangles,0)};
}

/** Preview is display-only; committed counts, export and history stay unchanged. */
export function withExtrusionPreview(scene:MultiScene,preview:SceneBody,replacesId?:string):MultiScene{
 const components=scene.components.filter(c=>c.id!==replacesId),total=components.reduce((n,c)=>n+c.triangles,0)+preview.triangles;
 if(total>MULTI_SCENE_TRIANGLE_LIMIT)throw Error("Draft preview exceeds shared viewport triangle budget.");
 const next=[...components,{...preview,preview:true}];
 return {...scene,components:next,bounds:sceneBounds(next),totalTriangles:total};
}

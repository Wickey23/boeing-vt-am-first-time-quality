import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {boundsOfPoints,type Axis3,type Bounds3} from "./assembly-placement";
import {linkedBodyStatus,verifyStudioBody,type MultiStudio} from "./cad-multi-studio";
export type SceneBody={id:string;name:string;positions:Float32Array;bounds:Bounds3;triangles:number;colorIndex:number};
export type MultiScene={components:SceneBody[];bounds:Bounds3|null;totalTriangles:number;withheld:{id:string;name:string;reason:string}[]};
export const MULTI_SCENE_TRIANGLE_LIMIT=30000;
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

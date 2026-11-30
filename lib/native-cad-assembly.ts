import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {validateCadPart,type CadPart} from "./native-cad-part";
import {verifiedCadExport} from "./cad-mesh-verification";
import {validatePlacement,placePoint,boundsOfPoints,boundsPair,type Placement,type Axis3} from "./assembly-placement";
import {validateAssemblyMates,solveAssemblyMate,mateAtPosition,type AssemblyMate} from "./assembly-mates";
export type AssemblyComponent={id:string;name:string;part:CadPart;placement:Placement;fixed:boolean};
export type AssemblyDocument={schema:1;name:string;components:AssemblyComponent[];mates?:AssemblyMate[]};
export const EMPTY_ASSEMBLY:AssemblyDocument={schema:1,name:"Untitled assembly",components:[]};
export const ASSEMBLY_MAX_COMPONENTS=12;
export function readAssembly(value:unknown):AssemblyDocument{
 if(!value||typeof value!=="object")throw Error("Invalid assembly document.");
 const a=value as AssemblyDocument;
 if(a.schema!==1||typeof a.name!=="string"||!a.name.trim()||a.name.length>80||!Array.isArray(a.components)||a.components.length>ASSEMBLY_MAX_COMPONENTS)throw Error("Invalid assembly name or component count (maximum 12).");
 const ids=new Set<string>();
 const components=a.components.map(c=>{
  if(!c||typeof c.id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(c.id)||ids.has(c.id)||typeof c.name!=="string"||!c.name.trim()||c.name.length>80||typeof c.fixed!=="boolean")throw Error("Invalid or duplicate assembly component.");
  ids.add(c.id);
  return {id:c.id,name:c.name,part:validateCadPart(c.part),placement:validatePlacement(c.placement),fixed:c.fixed};
 });
 return {schema:1,name:a.name,components,mates:validateAssemblyMates(a.mates,components)};
}
export function moveAssemblyComponent(value:AssemblyDocument,id:string,placement:Placement){
 const a=readAssembly(value),component=a.components.find(c=>c.id===id);
 if(!component)throw Error("Unknown assembly component.");
 if(component.fixed)throw Error("Unlock this component before changing placement.");
 if(a.mates?.some(m=>m.movingId===id))throw Error("Remove the mate before changing placement manually.");
 return {...a,components:a.components.map(c=>c.id===id?{...c,placement:validatePlacement(placement)}:c)};
}
export function solveAssemblyMates(value:AssemblyDocument){
 const a=readAssembly(value);
 const evidence=(a.mates??[]).map(m=>({mateId:m.id,movingId:m.movingId,referenceId:m.referenceId,...solveAssemblyMate(m,a.components.find(c=>c.id===m.movingId)!,a.components.find(c=>c.id===m.referenceId)!)}));
 const components=a.components.map(c=>{const solved=evidence.find(e=>e.movingId===c.id);return solved?{...c,placement:solved.placement}:c;});
 return {document:{...a,components},evidence};
}
export function prepareAssembly(value:AssemblyDocument){
 const solved=solveAssemblyMates(value),a=solved.document;let totalTriangles=0;
 const components=a.components.map(c=>{
  const {stl,verification}=verifiedCadExport(c.part);
  totalTriangles+=verification.mesh.triangles;
  if(totalTriangles>30000)throw Error("Assembly preview exceeds 30,000 triangles; reduce component count or complexity.");
  const geometry=new STLLoader().parse(new TextEncoder().encode(stl).buffer as ArrayBuffer);
  try{
   const p=geometry.getAttribute("position"),positions=new Float32Array(p.count*3),points:Axis3[]=[];
   for(let i=0;i<p.count;i++){
    const v=placePoint([p.getX(i),p.getY(i),p.getZ(i)],c.placement);
    points.push(v);positions.set(v,i*3);
   }
   return {id:c.id,name:c.name,positions,bounds:boundsOfPoints(points),triangles:verification.mesh.triangles,nominalVolumeMm3:verification.nominalVolumeMm3};
  }finally{geometry.dispose();}
 });
 const pairs=components.flatMap((a,i)=>components.slice(i+1).map(b=>({aId:a.id,bId:b.id,...boundsPair(a.bounds,b.bounds)})));
 const bounds=components.length?boundsOfPoints(components.flatMap(c=>[c.bounds.min,c.bounds.max])):null;
 return {components,pairs,bounds,totalTriangles,mateEvidence:solved.evidence,solvedDocument:a,limitation:"World axis-aligned bounding boxes only. Overlap is possible interference, not actual collision; separation is a conservative broad-phase result for the represented tessellation. Fixed-reference local coordinate mates and bounded single-axis joints only; sampled pose screening is not continuous collision detection; no general face constraint solver, Boolean union, clearance certification, contact mechanics or assembly manufacturing simulation."};
}

/** Move one bounded joint and solve its fixed-reference relationship; no other mate is changed. */
export function setAssemblyJointPosition(value:AssemblyDocument,id:string,position:number){
 const a=readAssembly(value),mate=a.mates?.find(m=>m.id===id);
 if(!mate)throw Error("Unknown joint.");
 const next=mateAtPosition(mate,position);
 return solveAssemblyMates({...a,mates:a.mates!.map(m=>m.id===id?next:m)}).document;
}

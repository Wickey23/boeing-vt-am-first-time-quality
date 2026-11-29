import {distanceMm,type MeshPick,type MeshPoint,type MeshSnapMode} from "./cad-mesh-measurement";

/** Exact-coordinate keys are scoped to one tessellation, never stable CAD topology. */
const pointKey=(p:MeshPoint)=>[p.x,p.y,p.z].map(n=>String(n)).join(",");
export function meshEntityKey(triangle:number,hit:MeshPoint,vertices:readonly MeshPoint[],mode:MeshSnapMode):string|null{
 if(!Number.isInteger(triangle)||triangle<0||vertices.length!==3||![hit,...vertices].every(p=>[p.x,p.y,p.z].every(Number.isFinite)))return null;
 if(mode==="surface")return "triangle:"+triangle;
 if(mode==="vertex"){
  const nearest=vertices.reduce((a,b)=>distanceMm(hit,b)<distanceMm(hit,a)?b:a);
  return "vertex:"+pointKey(nearest);
 }
 let best=Infinity,key:string|null=null;
 for(let i=0;i<3;i++){
  const a=vertices[i],b=vertices[(i+1)%3],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const length2=dx*dx+dy*dy+dz*dz;
  if(length2<=0)continue;
  const t=Math.max(0,Math.min(1,((hit.x-a.x)*dx+(hit.y-a.y)*dy+(hit.z-a.z)*dz)/length2));
  const d=distanceMm(hit,{x:a.x+t*dx,y:a.y+t*dy,z:a.z+t*dz});
  if(d<best){best=d;key="edge:"+[pointKey(a),pointKey(b)].sort().join("|");}
 }
 return key;
}

export const MAX_MESH_SELECTIONS=32;
export type MeshSelectionState={meshId:string;mode:MeshSnapMode;picks:MeshPick[]};
export function emptyMeshSelection(meshId:string,mode:MeshSnapMode="surface"):MeshSelectionState{
 return {meshId,mode,picks:[]};
}
/** Reject stale mesh IDs, missing keys and mismatched filters. Toggle the same entity off. */
export function toggleMeshSelection(state:MeshSelectionState,meshId:string,pick:MeshPick):MeshSelectionState{
 if(state.meshId!==meshId||pick.mode!==state.mode||!pick.entityKey)return state;
 const index=state.picks.findIndex(p=>p.entityKey===pick.entityKey);
 if(index>=0)return {...state,picks:state.picks.filter((_,i)=>i!==index)};
 if(state.picks.length>=MAX_MESH_SELECTIONS)return state;
 return {...state,picks:[...state.picks,pick]};
}

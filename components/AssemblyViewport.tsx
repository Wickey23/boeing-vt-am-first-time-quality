"use client";
import {useEffect,useMemo,useRef,useState,type PointerEvent} from "react";
import {Canvas,useThree} from "@react-three/fiber";
import {OrbitControls,GizmoHelper,GizmoViewcube,Html} from "@react-three/drei";
import * as THREE from "three";
import {draggedDepth,rayAxisParameter,type DepthHandle} from "@/lib/cad-depth-handle";
import type {GeometricPick,PickMode} from "@/lib/cad-prism-selection";
import type {Axis3} from "@/lib/assembly-placement";
import type {prepareAssembly} from "@/lib/native-cad-assembly";
type AssemblyPrepared=ReturnType<typeof prepareAssembly>;
type Prepared={bounds:AssemblyPrepared["bounds"];components:{id:string;positions:Float32Array;colorIndex?:number;preview?:boolean}[]};
const colors=["#81a8ca","#dbb179","#8fbda7","#c49fcb","#db9587","#92a8ae"];
function Body({positions,color,selected,onSelect,preview=false,onGeometryPick}:{positions:Float32Array;color:string;selected:boolean;onSelect:()=>void;preview?:boolean;onGeometryPick?:(point:Axis3)=>void}){
 const geometry=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(positions,3));g.computeVertexNormals();g.computeBoundingSphere();return g;},[positions]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <mesh geometry={geometry} onClick={preview?undefined:e=>{e.stopPropagation();if(onGeometryPick){const p=e.object.worldToLocal(e.point.clone());onGeometryPick([p.x,p.y,p.z]);}else onSelect();}}><meshStandardMaterial color={preview?"#eab347":color} transparent={preview} opacity={preview?.56:1} depthWrite={!preview} roughness={.65} metalness={.12} emissive={selected?"#1c4166":"#000000"} emissiveIntensity={selected?.5:0}/></mesh>;
}
function ExtrusionDepthHandle({handle,onDepth,span}:{handle:DepthHandle;onDepth:(depth:number)=>void;span:number}){
 const group=useRef<THREE.Group>(null),{camera,gl,controls}=useThree();
 const [dragging,setDragging]=useState(false),[message,setMessage]=useState("");
 const gesture=useRef<{pointer:number;origin:Axis3;axis:Axis3;start:number;handle:DepthHandle;control:{enabled:boolean}|null;wasEnabled:boolean}|null>(null);
 function restore(){const g=gesture.current;if(g?.control)g.control.enabled=g.wasEnabled;gesture.current=null;}
 useEffect(()=>()=>restore(),[]);
 const vec=(v:THREE.Vector3):Axis3=>[v.x,v.y,v.z];
 function ray(e:PointerEvent<HTMLButtonElement>,origin:Axis3,axis:Axis3){
  const rect=gl.domElement.getBoundingClientRect();if(rect.width<=0||rect.height<=0)return null;
  const raycaster=new THREE.Raycaster();raycaster.setFromCamera(new THREE.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera);
  return rayAxisParameter(origin,axis,vec(raycaster.ray.origin),vec(raycaster.ray.direction));
 }
 const length=Math.max(.5,span*.11),direction=new THREE.Vector3(...handle.direction).normalize(),quaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
 return <group ref={group} position={handle.origin}>
  <group quaternion={quaternion}>
   <mesh position={[0,length*.33,0]}><cylinderGeometry args={[length*.035,length*.035,length*.66,12]}/><meshBasicMaterial color="#b96d0d" depthTest={false}/></mesh>
   <mesh position={[0,length*.8,0]}><coneGeometry args={[length*.13,length*.34,16]}/><meshBasicMaterial color="#b96d0d" depthTest={false}/></mesh>
  </group>
  <Html center position={direction.multiplyScalar(length).toArray()} zIndexRange={[90,80]}>
   <button type="button" aria-label="Drag extrusion depth" title="Drag along extrusion axis; arrow keys adjust depth" style={{touchAction:"none",whiteSpace:"nowrap",cursor:dragging?"grabbing":"grab",background:"#fff2d6",border:"1px solid #b96d0d",borderRadius:4,color:"#714305",padding:"5px 8px",fontSize:12,fontWeight:600,boxShadow:"0 2px 7px #0002"}}
    onPointerDown={e=>{e.preventDefault();e.stopPropagation();if(!group.current||gesture.current||e.button!==0)return;
     group.current.updateWorldMatrix(true,false);
     const origin=vec(group.current.localToWorld(new THREE.Vector3())),axis=vec(group.current.localToWorld(new THREE.Vector3(...handle.direction)).sub(new THREE.Vector3(...origin)).normalize());
     const start=ray(e,origin,axis);if(start===null){setMessage("Rotate the view away from the extrusion axis to drag.");return;}
     const control=controls&&"enabled" in controls?controls as unknown as {enabled:boolean}:null;
     gesture.current={pointer:e.pointerId,origin,axis,start,handle,control,wasEnabled:control?.enabled??true};if(control)control.enabled=false;
     e.currentTarget.setPointerCapture(e.pointerId);setMessage("");setDragging(true);
    }}
    onPointerMove={e=>{const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;e.stopPropagation();const t=ray(e,g.origin,g.axis);if(t!==null)onDepth(draggedDepth(g.handle,t-g.start));}}
    onPointerUp={e=>{if(gesture.current?.pointer!==e.pointerId)return;e.stopPropagation();restore();setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
    onPointerCancel={e=>{const g=gesture.current;if(g?.pointer!==e.pointerId)return;onDepth(g.handle.depthMm);restore();setDragging(false);}}
    onLostPointerCapture={()=>{restore();setDragging(false);}}
    onClick={e=>e.stopPropagation()}
    onKeyDown={e=>{if(!["ArrowUp","ArrowRight","ArrowDown","ArrowLeft"].includes(e.key))return;e.preventDefault();e.stopPropagation();const sign=e.key==="ArrowUp"||e.key==="ArrowRight"?1:-1;onDepth(draggedDepth(handle,sign*(e.shiftKey?10:1)/handle.scale));}}>
    {handle.depthMm.toFixed(2)} mm ↕
   </button>{message&&<span role="status" style={{display:"block",width:190,fontSize:11,background:"white",padding:4}}>{message}</span>}
  </Html>
 </group>;
}
function SelectionOutline({pick}:{pick:GeometricPick}){
 const geometry=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pick.segments.flat(),3));return g;},[pick]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <lineSegments geometry={geometry} renderOrder={5}><lineBasicMaterial color="#df7d13" depthTest={false} depthWrite={false}/></lineSegments>;
}
export default function AssemblyViewport({prepared,selected,onSelect,frameBounds,depthControl,onDepth,pickMode="body",geometryPick,onGeometryPick}:{prepared:Prepared;selected:string|null;onSelect:(id:string)=>void;frameBounds?:Prepared["bounds"];depthControl?:DepthHandle;onDepth?:(depth:number)=>void;pickMode?:PickMode;geometryPick?:GeometricPick|null;onGeometryPick?:(id:string,point:Axis3)=>void}){
 const b=frameBounds??prepared.bounds;
 if(!b)return <div style={{display:"grid",placeItems:"center",height:"100%"}}>Add components to begin.</div>;
 const center=b.min.map((v,i)=>(v+b.max[i])/2),span=Math.max(...b.min.map((v,i)=>b.max[i]-v),1);
 return <Canvas key={b.min.join(",")+":"+b.max.join(",")} camera={{position:[span*1.4,span*1.2,span*1.5],near:Math.max(.001,span/10000),far:span*100,fov:42}} style={{background:"#f9fbfc"}}>
  <ambientLight intensity={.8}/><directionalLight position={[span,span*2,span]} intensity={2}/>
  <group rotation={[-Math.PI/2,0,0]}><group position={[-center[0],-center[1],-center[2]]}>
   {prepared.components.map((c,i)=><Body key={c.id} positions={c.positions} color={colors[(c.colorIndex??i)%colors.length]} selected={c.id===selected} preview={c.preview} onSelect={()=>onSelect(c.id)} onGeometryPick={pickMode!=="body"&&onGeometryPick?point=>onGeometryPick(c.id,point):undefined}/>)}
   {geometryPick&&<SelectionOutline pick={geometryPick}/>}
   {depthControl&&onDepth&&<ExtrusionDepthHandle handle={depthControl} onDepth={onDepth} span={span}/>}
  </group></group>
  <OrbitControls makeDefault enableDamping/>
  <GizmoHelper alignment="top-right" margin={[64,64]}><GizmoViewcube/></GizmoHelper>
 </Canvas>;
}

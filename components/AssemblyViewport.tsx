"use client";
import {useEffect,useMemo} from "react";
import {Canvas} from "@react-three/fiber";
import {OrbitControls,GizmoHelper,GizmoViewcube} from "@react-three/drei";
import * as THREE from "three";
import type {prepareAssembly} from "@/lib/native-cad-assembly";
type AssemblyPrepared=ReturnType<typeof prepareAssembly>;
type Prepared={bounds:AssemblyPrepared["bounds"];components:{id:string;positions:Float32Array;colorIndex?:number;preview?:boolean}[]};
const colors=["#81a8ca","#dbb179","#8fbda7","#c49fcb","#db9587","#92a8ae"];
function Body({positions,color,selected,onSelect,preview=false}:{positions:Float32Array;color:string;selected:boolean;onSelect:()=>void;preview?:boolean}){
 const geometry=useMemo(()=>{const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(positions,3));g.computeVertexNormals();g.computeBoundingSphere();return g;},[positions]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <mesh geometry={geometry} onClick={preview?undefined:e=>{e.stopPropagation();onSelect();}}><meshStandardMaterial color={preview?"#eab347":color} transparent={preview} opacity={preview?.56:1} depthWrite={!preview} roughness={.65} metalness={.12} emissive={selected?"#1c4166":"#000000"} emissiveIntensity={selected?.5:0}/></mesh>;
}
export default function AssemblyViewport({prepared,selected,onSelect,frameBounds}:{prepared:Prepared;selected:string|null;onSelect:(id:string)=>void;frameBounds?:Prepared["bounds"]}){
 const b=frameBounds??prepared.bounds;
 if(!b)return <div style={{display:"grid",placeItems:"center",height:"100%"}}>Add components to begin.</div>;
 const center=b.min.map((v,i)=>(v+b.max[i])/2),span=Math.max(...b.min.map((v,i)=>b.max[i]-v),1);
 return <Canvas key={b.min.join(",")+":"+b.max.join(",")} camera={{position:[span*1.4,span*1.2,span*1.5],near:Math.max(.001,span/10000),far:span*100,fov:42}} style={{background:"#f9fbfc"}}>
  <ambientLight intensity={.8}/><directionalLight position={[span,span*2,span]} intensity={2}/>
  <group rotation={[-Math.PI/2,0,0]}><group position={[-center[0],-center[1],-center[2]]}>
   {prepared.components.map((c,i)=><Body key={c.id} positions={c.positions} color={colors[(c.colorIndex??i)%colors.length]} selected={c.id===selected} preview={c.preview} onSelect={()=>onSelect(c.id)}/>)}
  </group></group>
  <OrbitControls makeDefault enableDamping/>
  <GizmoHelper alignment="top-right" margin={[64,64]}><GizmoViewcube/></GizmoHelper>
 </Canvas>;
}

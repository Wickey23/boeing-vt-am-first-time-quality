"use client";
import {useRef,useState} from "react";
import {Html} from "@react-three/drei";
import {useThree} from "@react-three/fiber";
import * as THREE from "three";
import {dragDimension,type DimensionHandle,type DimensionKey} from "@/lib/cad-dimension-handles";
export default function CadDimensionHandle({handle,transform,onEdit}:{handle:DimensionHandle;transform:THREE.Matrix4;onEdit:(key:DimensionKey,value:number)=>void}){
 const camera=useThree(s=>s.camera),size=useThree(s=>s.size);
 const [value,setValue]=useState<number|null>(null);
 const drag=useRef<{id:number;x:number;y:number;axis:{x:number;y:number};value:number}|null>(null);
 const origin=new THREE.Vector3(...handle.anchor).applyMatrix4(transform);
 const finish=(cancel:boolean)=>{const d=drag.current;drag.current=null;setValue(null);if(!cancel&&d&&d.value!==handle.value)onEdit(handle.key,d.value);};
 return <Html position={origin} center zIndexRange={[20,10]} style={{pointerEvents:"auto"}}>
  <button type="button" aria-label={"Drag "+handle.label.toLowerCase()+" dimension"} title="Drag along the projected axis; arrow keys adjust 1 mm; Escape cancels."
   style={{background:"#0d3658",color:"#fff",border:"2px solid #76b9ed",borderRadius:6,padding:"5px 8px",whiteSpace:"nowrap",cursor:"grab",touchAction:"none",fontSize:12}}
   onPointerDown={e=>{
    if(e.button!==0)return;e.stopPropagation();e.preventDefault();
    const a=origin.clone().project(camera);
    const b=new THREE.Vector3(...handle.anchor).add(new THREE.Vector3(...handle.axis)).applyMatrix4(transform).project(camera);
    const axis={x:(b.x-a.x)*size.width/2,y:-(b.y-a.y)*size.height/2};
    if(axis.x**2+axis.y**2<.01)return;
    e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,axis,value:handle.value};setValue(handle.value);
   }}
   onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;e.stopPropagation();d.value=dragDimension(handle,e.clientX-d.x,e.clientY-d.y,d.axis);setValue(d.value);}}
   onPointerUp={e=>{if(drag.current?.id!==e.pointerId)return;e.stopPropagation();finish(false);}}
   onPointerCancel={()=>finish(true)} onLostPointerCapture={()=>finish(true)}
   onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();finish(true);return;}if(!["ArrowUp","ArrowRight","ArrowDown","ArrowLeft"].includes(e.key))return;e.preventDefault();e.stopPropagation();if(drag.current)return;const delta=e.key==="ArrowUp"||e.key==="ArrowRight"?1:-1;onEdit(handle.key,Math.min(2000,Math.max(.1,handle.value+delta)));}}>
   {handle.label} {(value??handle.value).toFixed(1)} mm
  </button>
 </Html>;
}

"use client";
import {useMemo,useState,useEffect} from "react";
import {Canvas,useLoader,useThree,type ThreeEvent} from "@react-three/fiber";
import {Grid,OrbitControls,Line,GizmoHelper,GizmoViewcube} from "@react-three/drei";
import {triangleMetrics,snapMeshPoint,type MeshPick,type MeshSnapMode} from "@/lib/cad-mesh-measurement";
import {meshEntityKey} from "@/lib/cad-selection";
import {sectionPlane,type SectionView} from "@/lib/cad-section-plane";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import * as THREE from "three";
import {RotateCcw} from "lucide-react";
import {sampleVerticalSupports} from "@/lib/support-preview";
import ServiceBoundary from "./ServiceBoundary";
import {DEFAULT_SERVICE_SETUP,type ServiceSetup} from "@/lib/service-load";
type Rotation={x:number;y:number;z:number};
type BoundaryCase="none"|"thermal"|"structural";
function Part({url,rotation,showOverhangs,showSupports,overhangDeg,unitScale,field,boundaryCase,serviceSetup,cameraView,buildFraction,highlightTriangles,fitPadding=1.35,onMeshPick,meshPicks=[],sectionView,snapMode="surface",connectMeshPicks=true}:{connectMeshPicks?:boolean;snapMode?:MeshSnapMode;sectionView?:SectionView;onMeshPick?:(pick:MeshPick)=>void;meshPicks?:readonly MeshPick[];fitPadding?:number;buildFraction?:number;serviceSetup?:ServiceSetup;boundaryCase:BoundaryCase;cameraView:string;url:string;rotation?:Rotation;showOverhangs:boolean;showSupports:boolean;overhangDeg:number;unitScale:number;field?:{values:number[];min:number;max:number;units?:string};highlightTriangles?:number[]}){
 const mesh=useLoader(STLLoader,url);const camera=useThree(s=>s.camera),controls=useThree(s=>s.controls),size=useThree(s=>s.size),invalidate=useThree(s=>s.invalidate);
 const {geometry,dimensions,posts,transform}=useMemo(()=>{
 const e=new THREE.Euler((rotation?.x||0)*Math.PI/180,(rotation?.y||0)*Math.PI/180,(rotation?.z||0)*Math.PI/180,"XYZ");
 const prepared=mesh.clone();prepared.scale(unitScale,unitScale,unitScale);
 prepared.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e));
 prepared.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI/2));
 prepared.computeBoundingBox();const b=prepared.boundingBox!,v=new THREE.Vector3();b.getSize(v);
 const transform=new THREE.Matrix4().makeTranslation(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI/2)).multiply(new THREE.Matrix4().makeRotationFromEuler(e)).multiply(new THREE.Matrix4().makeScale(unitScale,unitScale,unitScale));
 prepared.translate(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);
 prepared.computeVertexNormals();
 const count=prepared.getAttribute("position").count,colors=new Float32Array(count*3);
 const threshold=-Math.sin(Math.max(0,Math.min(89,overhangDeg))*Math.PI/180);
 const p=prepared.getAttribute("position");
 const focused=new Set(highlightTriangles??[]),highlightActive=focused.size>0;
 for(let i=0;i<count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2);
 const n=b.sub(a).cross(c.sub(a)).normalize();const flag=n.y<threshold,selectedFace=focused.has(i/3);for(let j=0;j<3;j++){const k=(i+j)*3;colors[k]=highlightActive?(selectedFace?1:.22):(flag?1:.72);colors[k+1]=highlightActive?(selectedFace?.57:.38):(flag?.38:.82);colors[k+2]=highlightActive?(selectedFace?.07:.52):(flag?.2:.9);}}
 if(field&&field.values.length===count){const color=new THREE.Color();for(let i=0;i<count;i++){const t=(field.values[i]-field.min)/Math.max(field.max-field.min,1e-12);color.setHSL((1-t)*.67,1,.5);colors[i*3]=color.r;colors[i*3+1]=color.g;colors[i*3+2]=color.b;}}
 prepared.setAttribute("color",new THREE.BufferAttribute(colors,3));
 return {geometry:prepared,dimensions:v,transform,posts:sampleVerticalSupports(prepared,overhangDeg)};
 },[mesh,rotation?.x,rotation?.y,rotation?.z,overhangDeg,unitScale,field,highlightTriangles]);
 const riskOverlay=useMemo(()=>{
  if(!highlightTriangles?.length)return null;
  const positions=geometry.getAttribute("position");
  const valid=[...new Set(highlightTriangles)].filter(id=>Number.isInteger(id)&&id>=0&&id*3+2<positions.count);
  if(!valid.length)return null;
  const buffer=new Float32Array(valid.length*9);
  for(let face=0;face<valid.length;face++)for(let vertex=0;vertex<3;vertex++){
   const src=(valid[face]*3+vertex)*3,dst=(face*3+vertex)*3;
   buffer[dst]=positions.array[src];buffer[dst+1]=positions.array[src+1];buffer[dst+2]=positions.array[src+2];
  }
  const overlay=new THREE.BufferGeometry();overlay.setAttribute("position",new THREE.BufferAttribute(buffer,3));overlay.computeVertexNormals();return overlay;
 },[geometry,highlightTriangles]);
 useEffect(()=>()=>riskOverlay?.dispose(),[riskOverlay]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 useEffect(()=>{geometry.computeBoundingBox();const box=geometry.boundingBox!,center=box.getCenter(new THREE.Vector3()),radius=Math.max(.001,box.getSize(new THREE.Vector3()).length()/2);const direction=cameraView==='top'?new THREE.Vector3(0,1,.001):cameraView==='front'?new THREE.Vector3(0,0,1):cameraView==='side'?new THREE.Vector3(1,0,0):new THREE.Vector3(1,.8,1);const perspective=camera as THREE.PerspectiveCamera;const fov=perspective.fov*Math.PI/180;const aspect=Math.max(.2,size.width/Math.max(1,size.height));const verticalFov=aspect<1?2*Math.atan(Math.tan(fov/2)/aspect):fov;const distance=radius/Math.sin(verticalFov/2)*Math.max(1.05,Math.min(2,fitPadding));camera.position.copy(center).addScaledVector(direction.normalize(),distance);camera.lookAt(center);perspective.near=Math.max(.001,radius/1000);perspective.far=distance+radius*20;perspective.updateProjectionMatrix();const orbit=controls as unknown as {target:THREE.Vector3;update:()=>void}|undefined;if(orbit){orbit.target.copy(center);orbit.update();}invalidate();},[geometry,cameraView,camera,controls,size.width,size.height,invalidate,fitPadding]);
 const section=sectionView&&geometry.boundingBox?sectionPlane(geometry.boundingBox,sectionView):null;
 const clip=section?[new THREE.Plane(new THREE.Vector3(section.normal.x,section.normal.y,section.normal.z),section.constant)]:buildFraction===undefined?undefined:[new THREE.Plane(new THREE.Vector3(0,-1,0),Math.max(0,Math.min(1,buildFraction))*dimensions.y)];
 const pick=(event:ThreeEvent<MouseEvent>)=>{
  if(sectionView||!onMeshPick||event.delta>5||event.faceIndex==null||!Number.isInteger(event.faceIndex))return;
  const triangle=event.faceIndex,positions=mesh.getAttribute("position");
  if(triangle<0||triangle*3+2>=positions.count||mesh.index)return;
  const cutoff=Math.max(0,Math.min(1,buildFraction??1))*dimensions.y;
  if(event.point.y>cutoff+1e-7)return;
  const original=event.point.clone().applyMatrix4(transform.clone().invert()).multiplyScalar(unitScale);
  const vertices=[0,1,2].map(i=>new THREE.Vector3().fromBufferAttribute(positions,triangle*3+i).multiplyScalar(unitScale));
  const metrics=triangleMetrics(vertices[0],vertices[1],vertices[2]);
  const snapped=snapMeshPoint(original,vertices,snapMode);
  if(!metrics||!snapped)return;
  event.stopPropagation();onMeshPick({triangle,...snapped,...metrics,entityKey:meshEntityKey(triangle,original,vertices,snapMode)??undefined});
 };
 const markerPoints=meshPicks.map(p=>new THREE.Vector3(p.point.x/unitScale,p.point.y/unitScale,p.point.z/unitScale).applyMatrix4(transform));
 const markerRadius=Math.max(dimensions.length()*.009,.001);
 return <group><mesh geometry={geometry} castShadow receiveShadow onClick={onMeshPick?pick:undefined}>{field?<meshBasicMaterial vertexColors side={THREE.DoubleSide} clippingPlanes={clip}/>:<meshStandardMaterial clippingPlanes={clip} color={showOverhangs?"white":"#b7cbdd"} vertexColors={showOverhangs} side={THREE.DoubleSide} metalness={.2} roughness={.62} flatShading={showOverhangs}/>}</mesh>{!sectionView&&markerPoints.map((p,i)=><mesh key={i} position={p} renderOrder={4} raycast={()=>null}><sphereGeometry args={[markerRadius,12,12]}/><meshBasicMaterial color="#176bd1" depthTest={false} depthWrite={false}/></mesh>)}{!sectionView&&connectMeshPicks&&markerPoints.length===2&&<Line points={markerPoints} color="#176bd1" lineWidth={2} depthTest={false} raycast={()=>null}/>}{riskOverlay&&<mesh geometry={riskOverlay} renderOrder={2}><meshBasicMaterial clippingPlanes={clip} color="#ff8500" side={THREE.DoubleSide} depthTest depthWrite={false} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3}/></mesh>}{!sectionView&&showSupports&&posts.filter(post=>buildFraction===undefined||post.bottomY<=dimensions.y*Math.max(0,Math.min(1,buildFraction))).map((post,i)=><mesh key={i} position={[post.x,(Math.min(post.topY,buildFraction===undefined?post.topY:dimensions.y*Math.max(0,Math.min(1,buildFraction)))+post.bottomY)/2,post.z]}><cylinderGeometry args={[post.radius,post.radius,Math.max(0.00001,Math.min(post.topY,buildFraction===undefined?post.topY:dimensions.y*Math.max(0,Math.min(1,buildFraction)))-post.bottomY),6]}/><meshStandardMaterial color="#35c7ce" transparent opacity={.7}/></mesh>)}{boundaryCase==="structural"&&<ServiceBoundary source={mesh} transform={transform} input={serviceSetup??DEFAULT_SERVICE_SETUP}/>} {boundaryCase==="thermal"&&<><mesh rotation={[-Math.PI/2,0,0]} position={[0,0.025,0]}><planeGeometry args={[Math.max(1,dimensions.x),Math.max(1,dimensions.z)]}/><meshBasicMaterial color="#27d2df" side={THREE.DoubleSide} transparent opacity={.23} depthWrite={false}/></mesh><mesh rotation={[-Math.PI/2,0,0]} position={[0,dimensions.y+.025,0]}><planeGeometry args={[Math.max(1,dimensions.x),Math.max(1,dimensions.z)]}/><meshBasicMaterial color="#ffb454" side={THREE.DoubleSide} transparent opacity={.25} depthWrite={false}/></mesh></> }<mesh rotation={[-Math.PI/2,0,0]} position={[0,-.03,0]}><planeGeometry args={[Math.max(1,dimensions.x*1.45),Math.max(1,dimensions.z*1.45)]}/><meshStandardMaterial color="#173550" transparent opacity={.45} side={THREE.DoubleSide}/></mesh></group>;
}
export default function ModelViewer({url,rotation,showOverhangs=false,showSupports=false,overhangDeg=45,unitScale=1,field,fieldLabel,boundaryCase="none",serviceSetup,cameraView,onCameraViewChange,buildFraction,highlightTriangles,fitPadding=1.35,cadStyle=false,onMeshPick,meshPicks=[],sectionView,snapMode="surface",connectMeshPicks=true}:{connectMeshPicks?:boolean;snapMode?:MeshSnapMode;sectionView?:SectionView;onMeshPick?:(pick:MeshPick)=>void;meshPicks?:readonly MeshPick[];cadStyle?:boolean;fitPadding?:number;buildFraction?:number;serviceSetup?:ServiceSetup;cameraView?:string;onCameraViewChange?:(view:string)=>void;boundaryCase?:BoundaryCase;url?:string;rotation?:Rotation;showOverhangs?:boolean;showSupports?:boolean;overhangDeg?:number;unitScale?:number;field?:{values:number[];min:number;max:number;units?:string};fieldLabel?:string;highlightTriangles?:number[]}){
 const[reset,setReset]=useState(0);const [localView,setLocalView]=useState("iso");const view=cameraView??localView;const setView=(value:string)=>{setLocalView(value);onCameraViewChange?.(value)};const cameraPosition: [number,number,number]=view==="top"?[0,5,.001]:view==="front"?[0,0,5]:view==="side"?[5,0,0]:[4,3,5];
 return <div className={"viewer"+(cadStyle?" cadGraphicsViewport":"")} style={{position:"relative",height:"100%",minHeight:320}}>
 <Canvas frameloop="demand" dpr={[1,1.5]} key={(url||"none")+reset} onCreated={({gl})=>{gl.localClippingEnabled=true;}} shadows camera={{position:cameraPosition,fov:42}}>
 <color attach="background" args={[cadStyle?"#f9fbfc":"#071625"]}/><ambientLight intensity={1.1}/><directionalLight position={[4,8,5]} intensity={2} castShadow/>
 {url?<Part url={url} rotation={rotation} showOverhangs={showOverhangs} showSupports={showSupports} overhangDeg={overhangDeg} unitScale={unitScale} highlightTriangles={highlightTriangles} buildFraction={buildFraction} field={field} boundaryCase={boundaryCase} serviceSetup={serviceSetup} cameraView={view} fitPadding={fitPadding} onMeshPick={onMeshPick} meshPicks={meshPicks} sectionView={sectionView} snapMode={snapMode} connectMeshPicks={connectMeshPicks}/>:<mesh><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#263348" wireframe/></mesh>}
 <Grid infiniteGrid fadeDistance={30} fadeStrength={3} sectionSize={1} cellColor={cadStyle?"#b9c5d0":"#40617a"} sectionColor={cadStyle?"#9aabbc":"#54728e"}/>
 <OrbitControls makeDefault enableDamping dampingFactor={.08}/>
 {cadStyle&&<GizmoHelper alignment="top-right" margin={[64,96]}><GizmoViewcube/></GizmoHelper>}
 </Canvas><select className="cadGraphicsCameraSelect" aria-label="Camera view" value={view} onChange={e=>setView(e.target.value)} style={{position:"absolute",bottom:42,left:12,zIndex:5,width:110}}><option value="iso">Isometric</option><option value="top">Top</option><option value="front">Front</option><option value="side">Side</option></select><button className="cadGraphicsReset" type="button" aria-label="Reset camera" onClick={()=>setReset(x=>x+1)} style={{position:"absolute",top:12,right:12,zIndex:3,background:"#163955",border:"1px solid #4f8db4",color:"white",borderRadius:7,padding:"8px 10px",display:"flex",alignItems:"center",gap:7,cursor:"pointer",fontSize:12}}><RotateCcw size={14}/> Reset camera</button><div className="cadGraphicsLegend" style={{position:"absolute",left:12,top:12,zIndex:4,padding:"10px 12px",borderRadius:8,background:"rgba(7,22,37,.9)",color:"#fff",fontSize:12,maxWidth:"min(280px,calc(100% - 96px))",pointerEvents:"none"}}>{field?<><strong>{fieldLabel||"Calculated result"} ({field.units||"units under review"})</strong><div style={{height:11,margin:"9px 0 5px",borderRadius:4,background:"linear-gradient(to right,#0500ff,#00baff,#00ff73,#edff00,#ff8500,#ff0500)"}}/><div style={{display:"flex",justifyContent:"space-between",gap:12}}><span>{Number.isFinite(field.min)?field.min.toPrecision(4):"—"}</span><span>{Number.isFinite(field.max)?field.max.toPrecision(4):"—"}</span></div><small style={{color:"#c8d6e5"}}>Blue = lower value · Red = higher value. Surface values are approximated from the solver mesh; not a failure-probability scale.</small></>:<><strong>{highlightTriangles?.length?"Selected geometric risk-region triangles":"Geometry & overhang legend"}</strong>{Boolean(highlightTriangles?.length)&&<div><span style={{color:"#ff9800"}}>■</span> Orange = flagged elevated down-facing triangle; other geometry is dimmed.</div>}<div style={{marginTop:7}}><span style={{color:"#ff7533"}}>■</span> Orange = down-facing surface (when overhang overlay selected)</div><div><span style={{color:"#b7d1e5"}}>■</span> Light blue = other part surfaces</div>{showSupports&&<div><span style={{color:"#35c7ce"}}>■</span> Cyan = conceptual supports, not printable</div>}<small style={{color:"#c8d6e5"}}>Lighting changes apparent shade; colors do not indicate stress or temperature.</small></>}</div>{boundaryCase!=="none"&&<div style={{position:"absolute",right:12,bottom:42,zIndex:4,background:"rgba(7,22,37,.9)",color:"#fff",padding:9,borderRadius:7,maxWidth:260,fontSize:11,pointerEvents:"none"}}><strong>{boundaryCase==="thermal"?"Steady conduction boundary schematic":"Service-load FEM boundary schematic"}</strong><div><span style={{color:"#27d2df"}}>■</span> {boundaryCase==="thermal"?"Bottom global plane: prescribed temperature":`Original-part ${serviceSetup?.fixedFace??"z-min"}: clamped end`}</div><div><span style={{color:"#ffb454"}}>■</span> {boundaryCase==="thermal"?"Top global plane: uniform inward heat flux":"Opposite original-part end: distributed X/Y/Z force"}</div><small style={{color:"#c8d6e5"}}>Schematic bounding planes approximate voxel end faces. Service fixtures rotate with the part. Arrow length is illustrative; no bolt-contact model.</small></div>}<div className="viewerHint">{field?`Calculated field: ${field.min.toPrecision(4)} to ${field.max.toPrecision(4)} ${field.units??"degC"} · Blue → red · Nearest voxel projection`:cadStyle?"Drag to orbit · Scroll to zoom · Select view cube to orient":"Drag to orbit · Scroll to zoom · Orange = down-facing · Cyan = conceptual support posts"}</div></div>;
}

"use client";
import {useMemo,useState,useEffect} from "react";
import {Canvas,useLoader,useThree,type ThreeEvent} from "@react-three/fiber";
import {Grid,OrbitControls,Line,GizmoHelper,GizmoViewcube} from "@react-three/drei";
import {triangleMetrics,snapMeshPoint,type MeshPick,type MeshSnapMode} from "@/lib/cad-mesh-measurement";
import {fitPartBounds} from "@/lib/core-camera-fit";
import {horizontalSectionSegments} from "@/lib/build-section";
import {sectionPlane,type SectionView} from "@/lib/cad-section-plane";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import * as THREE from "three";
import {RotateCcw,Box,Layers3,ScanLine,Maximize2} from "lucide-react";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {sampleVerticalSupports} from "@/lib/support-preview";
import ServiceBoundary from "./ServiceBoundary";
import {DEFAULT_SERVICE_SETUP,type ServiceSetup} from "@/lib/service-load";
// Interpolate the numerical scalar, not RGB vertex colors. Ramp matches the legend.
function configureScalarField(shader:{vertexShader:string;fragmentShader:string}){
 shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nattribute float fieldScalar; varying float vFieldScalar;").replace("#include <begin_vertex>","#include <begin_vertex>\nvFieldScalar=fieldScalar;");
 shader.fragmentShader=shader.fragmentShader.replace("#include <common>",`#include <common>
 varying float vFieldScalar;
 vec3 fieldRamp(float t){
  t=clamp(t,0.0,1.0)*5.0;
  vec3 a=vec3(5.,0.,255.)/255., b=vec3(0.,186.,255.)/255., c=vec3(0.,255.,115.)/255., d=vec3(237.,255.,0.)/255., e=vec3(255.,133.,0.)/255., f=vec3(255.,5.,0.)/255.;
  vec3 rgb=t<1.?mix(a,b,t):t<2.?mix(b,c,t-1.):t<3.?mix(c,d,t-2.):t<4.?mix(d,e,t-3.):mix(e,f,t-4.);
  return mix(rgb/12.92,pow((rgb+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),rgb));
 }`).replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=fieldRamp(vFieldScalar);");
}
type Rotation={x:number;y:number;z:number};
type BoundaryCase="none"|"thermal"|"structural";
function CoreEnvironment(){const {gl,scene,invalidate}=useThree();useEffect(()=>{const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(gl);const target=pmrem.fromScene(room,.04);const old=scene.environment;scene.environment=target.texture;invalidate();return()=>{scene.environment=old;target.dispose();room.dispose();pmrem.dispose();};},[gl,scene,invalidate]);return null;}
/** Smooth across shallow STL facet angles without changing source triangle ordering. */
function softenNormals(g:THREE.BufferGeometry){
 const p=g.getAttribute("position"),n=g.getAttribute("normal"),groups=new Map<string,number[]>();
 const box=g.boundingBox,extent=box?box.getSize(new THREE.Vector3()).length():1,tol=Math.max(1e-9,extent*1e-7);
 const key=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x/tol)).join(",");
 for(let i=0;i<p.count;i++){const k=key(i),list=groups.get(k);if(list)list.push(i);else groups.set(k,[i]);}
 const result=new Float32Array(n.count*3),v=new THREE.Vector3(),w=new THREE.Vector3(),sum=new THREE.Vector3(),cos=Math.cos(35*Math.PI/180);
 for(const ids of groups.values()){for(const i of ids){v.fromBufferAttribute(n,i);sum.set(0,0,0);for(const j of ids){w.fromBufferAttribute(n,j);if(v.dot(w)>=cos)sum.add(w);}sum.normalize();result[i*3]=sum.x;result[i*3+1]=sum.y;result[i*3+2]=sum.z;}}
 g.setAttribute("normal",new THREE.BufferAttribute(result,3));
}
function CorePlate({dimensions}:{dimensions:THREE.Vector3}){
 const span=Math.max(dimensions.x,dimensions.z,dimensions.y*.6,1)*1.45;
 const height=span*.035;
 return <group><mesh position={[0,-height/2-.015,0]} receiveShadow><boxGeometry args={[span,height,span]}/><meshStandardMaterial color="#8193a3" roughness={.56} metalness={.55}/></mesh><gridHelper args={[span,20,"#667c90","#aebdc9"]} position={[0,.001,0]}/><Line points={[[-span/2,0.006,-span/2],[span/2,0.006,-span/2],[span/2,0.006,span/2],[-span/2,0.006,span/2],[-span/2,0.006,-span/2]]} color="#7b91a4" lineWidth={1}/><Line points={[[0,.012,0],[span*.19,.012,0]]} color="#d45a51" lineWidth={2}/><Line points={[[0,.012,0],[0,.012,-span*.19]]} color="#389a71" lineWidth={2}/></group>;
}
function Part({url,rotation,showOverhangs,showSupports,overhangDeg,unitScale,field,boundaryCase,serviceSetup,cameraView,buildFraction,cutHeightMm,highlightTriangles,fitPadding=1.35,onMeshPick,meshPicks=[],sectionView,snapMode="surface",coreStyle=false,edgesVisible=true,wireframe=false,fitRequest=0,fitVisible=false,plateVisible=true}:{fitRequest?:number;fitVisible?:boolean;plateVisible?:boolean;coreStyle?:boolean;edgesVisible?:boolean;wireframe?:boolean;snapMode?:MeshSnapMode;sectionView?:SectionView;onMeshPick?:(pick:MeshPick)=>void;meshPicks?:readonly MeshPick[];fitPadding?:number;buildFraction?:number;cutHeightMm?:number;serviceSetup?:ServiceSetup;boundaryCase:BoundaryCase;cameraView:string;url:string;rotation?:Rotation;showOverhangs:boolean;showSupports:boolean;overhangDeg:number;unitScale:number;field?:{values:number[];min:number;max:number;units?:string};highlightTriangles?:number[]}){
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
 if(coreStyle)softenNormals(prepared);
 const count=prepared.getAttribute("position").count,colors=new Float32Array(count*3);
 const threshold=-Math.sin(Math.max(0,Math.min(89,overhangDeg))*Math.PI/180);
 const p=prepared.getAttribute("position");
 const focused=new Set(highlightTriangles??[]),highlightActive=focused.size>0;
 for(let i=0;i<count;i+=3){const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2);
 const n=b.sub(a).cross(c.sub(a)).normalize();const flag=n.y<threshold,selectedFace=focused.has(i/3);for(let j=0;j<3;j++){const k=(i+j)*3;colors[k]=highlightActive?(selectedFace?1:.22):(flag?1:.72);colors[k+1]=highlightActive?(selectedFace?.57:.38):(flag?.38:.82);colors[k+2]=highlightActive?(selectedFace?.07:.52):(flag?.2:.9);}}
 if(field&&field.values.length===count){const span=field.max-field.min;prepared.setAttribute("fieldScalar",new THREE.Float32BufferAttribute(field.values.map(v=>span>1e-12?(v-field.min)/span:.5),1));}
 prepared.setAttribute("color",new THREE.BufferAttribute(colors,3));
 return {geometry:prepared,dimensions:v,transform,posts:sampleVerticalSupports(prepared,overhangDeg)};
 },[mesh,rotation?.x,rotation?.y,rotation?.z,overhangDeg,unitScale,field,highlightTriangles,coreStyle]);
 const edgeGeometry=useMemo(()=>coreStyle?new THREE.EdgesGeometry(geometry,28):null,[geometry,coreStyle]);
 useEffect(()=>()=>edgeGeometry?.dispose(),[edgeGeometry]);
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
 const riskEdges=useMemo(()=>riskOverlay&&field?new THREE.EdgesGeometry(riskOverlay,1):null,[riskOverlay,field]);
 useEffect(()=>()=>riskEdges?.dispose(),[riskEdges]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 // Use stable full-part bounds for playback. Fit visible section only on explicit request.
 useEffect(()=>{
  if(size.width<2||size.height<2)return;
  geometry.computeBoundingBox();const box=geometry.boundingBox!.clone();
  if(fitVisible&&cutHeightMm!==undefined)box.max.y=Math.max(box.min.y+.000001,Math.min(box.max.y,cutHeightMm));
  const direction=cameraView==="top"?new THREE.Vector3(0,1,.001):cameraView==="front"?new THREE.Vector3(0,0,1):cameraView==="side"?new THREE.Vector3(1,0,0):new THREE.Vector3(1,coreStyle?.72:.8,1);
  const perspective=camera as THREE.PerspectiveCamera,aspect=size.width/size.height;
  const fit=fitPartBounds(box,direction,perspective.fov,aspect,coreStyle?Math.max(fitPadding,aspect<.85?1.23:1.16):fitPadding);
  camera.position.copy(fit.position);camera.up.copy(fit.up);camera.lookAt(fit.center);
  perspective.near=fit.near;perspective.far=fit.far;perspective.updateProjectionMatrix();
  const orbit=controls as unknown as {target:THREE.Vector3;update:()=>void}|undefined;if(orbit){orbit.target.copy(fit.center);orbit.update();}
  invalidate();
 // Do not refit when colors, highlights or timeline frame change.
 },[mesh,rotation?.x,rotation?.y,rotation?.z,unitScale,cameraView,camera,controls,size.width,size.height,invalidate,fitPadding,coreStyle,fitRequest,fitVisible]);

 const section=sectionView&&geometry.boundingBox?sectionPlane(geometry.boundingBox,sectionView):null;
 const sliceHeight=cutHeightMm===undefined?undefined:Math.max(0,Math.min(dimensions.y,cutHeightMm));
 const outline=useMemo(()=>{if(sliceHeight===undefined)return null;const data=horizontalSectionSegments(geometry.getAttribute("position").array,sliceHeight,Math.max(1e-7,dimensions.length()*1e-8));if(!data.length)return null;const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(data,3));return g;},[geometry,sliceHeight,dimensions]);
 useEffect(()=>()=>outline?.dispose(),[outline]);
 useEffect(()=>{invalidate();},[sliceHeight,outline,invalidate]);
 const clip=section?[new THREE.Plane(new THREE.Vector3(section.normal.x,section.normal.y,section.normal.z),section.constant)]:sliceHeight!==undefined?[new THREE.Plane(new THREE.Vector3(0,-1,0),sliceHeight)]:buildFraction===undefined?undefined:[new THREE.Plane(new THREE.Vector3(0,-1,0),Math.max(0,Math.min(1,buildFraction))*dimensions.y)];
 const pick=(event:ThreeEvent<MouseEvent>)=>{
  if(sectionView||!onMeshPick||event.delta>5||event.faceIndex==null||!Number.isInteger(event.faceIndex))return;
  const triangle=event.faceIndex,positions=mesh.getAttribute("position");
  if(triangle<0||triangle*3+2>=positions.count||mesh.index)return;
  const cutoff=sliceHeight??Math.max(0,Math.min(1,buildFraction??1))*dimensions.y;
  if(event.point.y>cutoff+1e-7)return;
  const original=event.point.clone().applyMatrix4(transform.clone().invert()).multiplyScalar(unitScale);
  const vertices=[0,1,2].map(i=>new THREE.Vector3().fromBufferAttribute(positions,triangle*3+i).multiplyScalar(unitScale));
  const metrics=triangleMetrics(vertices[0],vertices[1],vertices[2]);
  const snapped=snapMeshPoint(original,vertices,snapMode);
  if(!metrics||!snapped)return;
  event.stopPropagation();onMeshPick({triangle,...snapped,...metrics});
 };
 const markerPoints=meshPicks.map(p=>new THREE.Vector3(p.point.x/unitScale,p.point.y/unitScale,p.point.z/unitScale).applyMatrix4(transform));
 const markerRadius=Math.max(dimensions.length()*.009,.001);
 return <group><mesh geometry={geometry} castShadow receiveShadow onClick={onMeshPick?pick:undefined}>{field&&geometry.hasAttribute("fieldScalar")?<meshBasicMaterial key="scalar-field" toneMapped={false} side={THREE.DoubleSide} clippingPlanes={clip} onBeforeCompile={configureScalarField}/>:<meshStandardMaterial clippingPlanes={clip} color={showOverhangs||highlightTriangles?.length?"white":coreStyle?"#aab9c8":"#b7cbdd"} vertexColors={showOverhangs||Boolean(highlightTriangles?.length)} side={THREE.DoubleSide} metalness={coreStyle?.62:.2} roughness={coreStyle?.37:.62} envMapIntensity={coreStyle?1.1:1} flatShading={showOverhangs} wireframe={wireframe}/>}</mesh>{outline&&<lineSegments geometry={outline} renderOrder={3} raycast={()=>null}><lineBasicMaterial color="#ff8d22" depthTest depthWrite={false}/></lineSegments>}{coreStyle&&edgesVisible&&!field&&!showOverhangs&&!highlightTriangles?.length&&edgeGeometry&&<lineSegments geometry={edgeGeometry} raycast={()=>null}><lineBasicMaterial color="#42586b" transparent opacity={.45} clippingPlanes={clip}/></lineSegments>}{!sectionView&&markerPoints.map((p,i)=><mesh key={i} position={p} renderOrder={4} raycast={()=>null}><sphereGeometry args={[markerRadius,12,12]}/><meshBasicMaterial color="#176bd1" depthTest={false} depthWrite={false}/></mesh>)}{!sectionView&&markerPoints.length===2&&<Line points={markerPoints} color="#176bd1" lineWidth={2} depthTest={false} raycast={()=>null}/>}{riskEdges&&<lineSegments geometry={riskEdges} renderOrder={3}><lineBasicMaterial color="#ff35b7" clippingPlanes={clip} depthTest depthWrite={false}/></lineSegments>}{riskOverlay&&!field&&<mesh geometry={riskOverlay} renderOrder={2}><meshBasicMaterial clippingPlanes={clip} color="#ff8500" side={THREE.DoubleSide} depthTest depthWrite={false} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3}/></mesh>}{!sectionView&&showSupports&&posts.filter(post=>buildFraction===undefined||post.bottomY<=dimensions.y*Math.max(0,Math.min(1,buildFraction))).map((post,i)=><mesh key={i} position={[post.x,(Math.min(post.topY,buildFraction===undefined?post.topY:dimensions.y*Math.max(0,Math.min(1,buildFraction)))+post.bottomY)/2,post.z]}><cylinderGeometry args={[post.radius,post.radius,Math.max(0.00001,Math.min(post.topY,buildFraction===undefined?post.topY:dimensions.y*Math.max(0,Math.min(1,buildFraction)))-post.bottomY),6]}/><meshStandardMaterial color="#35c7ce" transparent opacity={.7}/></mesh>)}{boundaryCase==="structural"&&<ServiceBoundary source={mesh} transform={transform} input={serviceSetup??DEFAULT_SERVICE_SETUP}/>} {boundaryCase==="thermal"&&<><mesh rotation={[-Math.PI/2,0,0]} position={[0,0.025,0]}><planeGeometry args={[Math.max(1,dimensions.x),Math.max(1,dimensions.z)]}/><meshBasicMaterial color="#27d2df" side={THREE.DoubleSide} transparent opacity={.23} depthWrite={false}/></mesh><mesh rotation={[-Math.PI/2,0,0]} position={[0,dimensions.y+.025,0]}><planeGeometry args={[Math.max(1,dimensions.x),Math.max(1,dimensions.z)]}/><meshBasicMaterial color="#ffb454" side={THREE.DoubleSide} transparent opacity={.25} depthWrite={false}/></mesh></> }{coreStyle?(plateVisible?<CorePlate dimensions={dimensions}/>:null):<mesh rotation={[-Math.PI/2,0,0]} position={[0,-.03,0]}><planeGeometry args={[Math.max(1,dimensions.x*1.45),Math.max(1,dimensions.z*1.45)]}/><meshStandardMaterial color="#173550" transparent opacity={.45} side={THREE.DoubleSide}/></mesh>}</group>;
}
export default function ModelViewer({url,rotation,showOverhangs=false,showSupports=false,overhangDeg=45,unitScale=1,field,fieldLabel,boundaryCase="none",serviceSetup,cameraView,onCameraViewChange,buildFraction,cutHeightMm,highlightTriangles,fitPadding=1.35,cadStyle=false,onMeshPick,meshPicks=[],sectionView,snapMode="surface",coreStyle=false}:{coreStyle?:boolean;snapMode?:MeshSnapMode;sectionView?:SectionView;onMeshPick?:(pick:MeshPick)=>void;meshPicks?:readonly MeshPick[];cadStyle?:boolean;fitPadding?:number;buildFraction?:number;cutHeightMm?:number;serviceSetup?:ServiceSetup;cameraView?:string;onCameraViewChange?:(view:string)=>void;boundaryCase?:BoundaryCase;url?:string;rotation?:Rotation;showOverhangs?:boolean;showSupports?:boolean;overhangDeg?:number;unitScale?:number;field?:{values:number[];min:number;max:number;units?:string};fieldLabel?:string;highlightTriangles?:number[]}){
 const[reset,setReset]=useState(0);const [fitVisible,setFitVisible]=useState(false);const [plateVisible,setPlateVisible]=useState(true);const [edgesVisible,setEdgesVisible]=useState(true);const [wireframe,setWireframe]=useState(false);const [localView,setLocalView]=useState("iso");const view=cameraView??localView;const setView=(value:string)=>{setFitVisible(false);setLocalView(value);onCameraViewChange?.(value);setReset(v=>v+1)};const cameraPosition: [number,number,number]=view==="top"?[0,5,.001]:view==="front"?[0,0,5]:view==="side"?[5,0,0]:[4,3,5];
 return <div className={"viewer"+(cadStyle?" cadGraphicsViewport":"")} style={{position:"relative",height:"100%",minHeight:coreStyle?0:320}} data-core-viewer={coreStyle?"true":undefined} data-cut-height-mm={cutHeightMm}>
 <div className={coreStyle?"ocRenderSurface":undefined} style={{height:"100%",minHeight:0}}><Canvas frameloop="demand" dpr={[1,coreStyle?2:1.5]} key={(url||"none")+(coreStyle?"":reset)} onCreated={({gl})=>{gl.localClippingEnabled=true;}} shadows camera={{position:cameraPosition,fov:42}}>
 <color attach="background" args={[coreStyle?"#e6eef8":cadStyle?"#f9fbfc":"#071625"]}/>{coreStyle?<><CoreEnvironment/><hemisphereLight args={["#f4f8ff","#526879",1.45]}/><directionalLight position={[4,8,5]} intensity={2.5}/><directionalLight position={[-6,3,-4]} intensity={1.4}/></>:<><ambientLight intensity={1.1}/><directionalLight position={[4,8,5]} intensity={2} castShadow/></>}
 {url?<Part url={url} rotation={rotation} showOverhangs={showOverhangs} showSupports={showSupports} overhangDeg={overhangDeg} unitScale={unitScale} highlightTriangles={highlightTriangles} buildFraction={buildFraction} cutHeightMm={cutHeightMm} field={field} boundaryCase={boundaryCase} serviceSetup={serviceSetup} cameraView={view} fitPadding={fitPadding} onMeshPick={onMeshPick} meshPicks={meshPicks} sectionView={sectionView} snapMode={snapMode} coreStyle={coreStyle} edgesVisible={edgesVisible} wireframe={wireframe} fitRequest={reset} fitVisible={fitVisible} plateVisible={plateVisible}/>:<mesh><boxGeometry args={[1,1,1]}/><meshStandardMaterial color="#263348" wireframe/></mesh>}
 {!coreStyle&&<Grid infiniteGrid fadeDistance={30} fadeStrength={3} sectionSize={1} cellColor={cadStyle?"#b9c5d0":"#40617a"} sectionColor={cadStyle?"#9aabbc":"#54728e"}/>}
 <OrbitControls makeDefault enableDamping dampingFactor={.08}/>
 {cadStyle&&<GizmoHelper alignment={coreStyle?"bottom-right":"top-right"} margin={coreStyle?[48,48]:[64,96]}><GizmoViewcube/></GizmoHelper>}
 </Canvas></div>{coreStyle&&<div className="ocViewTools"><div className="ocCameraViews">{(["iso","top","front","side"] as const).map((v,i)=><button key={v} type="button" aria-pressed={view===v} onClick={()=>setView(v)}>{["Isometric","Top","Front","Side"][i]}</button>)}</div><span className="ocToolDivider" aria-hidden="true"/><button type="button" aria-label="Reset camera" onClick={()=>{setFitVisible(false);setReset(x=>x+1)}} title="Fit the entire part"><RotateCcw size={14}/><span>Reset camera</span></button>{cutHeightMm!==undefined&&<button type="button" onClick={()=>{setFitVisible(true);setReset(x=>x+1)}} title="Fit the current visible section once"><Maximize2 size={14}/><span>Fit section</span></button>}<span className="ocToolDivider" aria-hidden="true"/><button type="button" aria-label="Toggle feature edges" aria-pressed={edgesVisible} onClick={()=>setEdgesVisible(v=>!v)}><ScanLine size={15}/><span>Edges</span></button><button type="button" aria-label="Toggle wireframe" aria-pressed={wireframe} onClick={()=>setWireframe(v=>!v)}><Layers3 size={15}/><span>Mesh</span></button><button type="button" aria-pressed={plateVisible} onClick={()=>setPlateVisible(v=>!v)} title="Show or hide the contextual build plate">Plate</button></div>}{!coreStyle&&<><select className="cadGraphicsCameraSelect" aria-label="Camera view" value={view} onChange={e=>setView(e.target.value)} style={{position:"absolute",bottom:42,left:12,zIndex:5,width:110}}><option value="iso">Isometric</option><option value="top">Top</option><option value="front">Front</option><option value="side">Side</option></select><button className="cadGraphicsReset" type="button" aria-label="Reset camera" onClick={()=>setReset(x=>x+1)} style={{position:"absolute",top:12,right:12,zIndex:3,background:"#163955",border:"1px solid #4f8db4",color:"white",borderRadius:7,padding:"8px 10px",display:"flex",alignItems:"center",gap:7,cursor:"pointer",fontSize:12}}><RotateCcw size={14}/> Reset camera</button></>}{(!coreStyle||field||showOverhangs||Boolean(highlightTriangles?.length)||showSupports)&&<div className="cadGraphicsLegend" style={{position:"absolute",left:12,top:12,zIndex:4,padding:"10px 12px",borderRadius:8,background:"rgba(7,22,37,.9)",color:"#fff",fontSize:12,maxWidth:"min(280px,calc(100% - 96px))",pointerEvents:"none"}}>{field?<><strong>{fieldLabel||"Calculated result"} ({field.units||"units under review"})</strong><div style={{height:11,margin:"9px 0 5px",borderRadius:4,background:"linear-gradient(to right,#0500ff,#00baff,#00ff73,#edff00,#ff8500,#ff0500)"}}/><div style={{display:"flex",justifyContent:"space-between",gap:12}}><span>{Number.isFinite(field.min)?field.min.toPrecision(4):"—"}</span><span>{Number.isFinite(field.max)?field.max.toPrecision(4):"—"}</span></div><small style={{color:"#c8d6e5"}}>Blue = lower value · Red = higher value. Scalar interpolation of projected solver values; not a failure-probability scale.</small>{Boolean(highlightTriangles?.length)&&<div><span style={{color:"#ff35b7"}}>■</span> Magenta outline = selected geometric concern</div>}</>:<><strong>{highlightTriangles?.length?"Selected geometric risk-region triangles":"Geometry & overhang legend"}</strong>{Boolean(highlightTriangles?.length)&&<div><span style={{color:"#ff9800"}}>■</span> Orange = selected source-triangle concern; other geometry is dimmed.</div>}<div style={{marginTop:7}}><span style={{color:"#ff7533"}}>■</span> Orange = down-facing surface (when overhang overlay selected)</div><div><span style={{color:"#b7d1e5"}}>■</span> Light blue = other part surfaces</div>{showSupports&&<div><span style={{color:"#35c7ce"}}>■</span> Cyan = conceptual supports, not printable</div>}<small style={{color:"#c8d6e5"}}>Lighting changes apparent shade; colors do not indicate stress or temperature.</small></>}</div>}{boundaryCase!=="none"&&<div style={{position:"absolute",right:12,bottom:42,zIndex:4,background:"rgba(7,22,37,.9)",color:"#fff",padding:9,borderRadius:7,maxWidth:260,fontSize:11,pointerEvents:"none"}}><strong>{boundaryCase==="thermal"?"Steady conduction boundary schematic":"Service-load FEM boundary schematic"}</strong><div><span style={{color:"#27d2df"}}>■</span> {boundaryCase==="thermal"?"Bottom global plane: prescribed temperature":`Original-part ${serviceSetup?.fixedFace??"z-min"}: clamped end`}</div><div><span style={{color:"#ffb454"}}>■</span> {boundaryCase==="thermal"?"Top global plane: uniform inward heat flux":"Opposite original-part end: distributed X/Y/Z force"}</div><small style={{color:"#c8d6e5"}}>Schematic bounding planes approximate voxel end faces. Service fixtures rotate with the part. Arrow length is illustrative; no bolt-contact model.</small></div>}<div className="viewerHint">{field?`Calculated field: ${field.min.toPrecision(4)} to ${field.max.toPrecision(4)} ${field.units??"degC"} · Blue → red · Nearest voxel projection`:cadStyle?"Drag to orbit · Scroll to zoom · Select view cube to orient":"Drag to orbit · Scroll to zoom · Orange = down-facing · Cyan = conceptual support posts"}</div></div>;
}

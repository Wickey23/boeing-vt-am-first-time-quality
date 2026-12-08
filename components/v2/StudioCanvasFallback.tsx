"use client";
import {useEffect,useRef,useState} from "react";
import {Euler,Vector3} from "three";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
type P={x:number;y:number;z:number};
type Props={url?:string;buildFraction?:number;cutHeightMm?:number;thumbnail?:boolean;rotation?:P;unitScale?:number;highlightTriangles?:number[];showOverhangs?:boolean;overhangDeg?:number;field?:{values:number[];min:number;max:number}};
type Face={id:number;points:P[]};
const cap=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
function fieldRamp(value:number,min:number,max:number){const stops=[[5,0,255],[0,186,255],[0,255,115],[237,255,0],[255,133,0],[255,5,0]];const t=cap(max-min>1e-12?(value-min)/(max-min):.5,0,1)*5,i=Math.min(4,Math.floor(t)),f=t-i;return `rgb(${stops[i].map((v,j)=>Math.round(v+(stops[i+1][j]-v)*f)).join(",")})`;}
/** Fallback renders actual STL triangles on a 2D canvas; no physical field is implied. */
export default function StudioCanvasFallback({url,buildFraction=1,cutHeightMm,thumbnail=false,rotation,unitScale=1,highlightTriangles,showOverhangs=false,overhangDeg=45,field}:Props){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [triangles,setTriangles]=useState<Face[]>([]);
 const [error,setError]=useState("");
 const [size,setSize]=useState({w:600,h:400});
 const [yaw,setYaw]=useState(.7);
 const [zoom,setZoom]=useState(1);
 const drag=useRef<{x:number;yaw:number}|null>(null);
 useEffect(()=>{
  const parent=canvas.current?.parentElement;
  if(!parent)return;
  const update=()=>{if(parent.clientWidth>0&&parent.clientHeight>0)setSize({w:parent.clientWidth,h:parent.clientHeight});};
  update();
  const obs=new ResizeObserver(update);obs.observe(parent);return()=>obs.disconnect();
 },[]);
 useEffect(()=>{
  let cancelled=false;
  setTriangles([]);setError("");
  if(!url)return;
  void(async()=>{
   try{
    const response=await fetch(url);if(!response.ok)throw Error("Unable to read STL");
    const bytes=await response.arrayBuffer();
    const mesh=new STLLoader().parse(bytes);
    const a=mesh.getAttribute("position");
    const stride=Math.max(1,Math.ceil(a.count/3/15000));
    const out:Face[]=[];
    const euler=new Euler((rotation?.x??0)*Math.PI/180,(rotation?.y??0)*Math.PI/180,(rotation?.z??0)*Math.PI/180,"XYZ");
    const focused=new Set(highlightTriangles??[]);
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=0;i+2<a.count;i+=3){
     const id=i/3;
     const tri=[i,i+1,i+2].map(k=>{const p=new Vector3(a.getX(k),a.getY(k),a.getZ(k)).multiplyScalar(unitScale).applyEuler(euler);return {x:p.x,y:p.z,z:-p.y};});
     for(const p of tri){minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);}
     if(id%stride===0||focused.has(id))out.push({id,points:tri});
    }
    mesh.dispose();
    const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
    if(!cancelled)setTriangles(out.map(face=>({id:face.id,points:face.points.map(p=>({x:p.x-cx,y:p.y-minY,z:p.z-cz}))})));
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"STL projection failed");}
  })();
  return()=>{cancelled=true;};
 },[url,rotation?.x,rotation?.y,rotation?.z,unitScale,highlightTriangles]);
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");
  if(!node||!ctx)return;
  const ratio=Math.min(2,window.devicePixelRatio||1);
  node.width=Math.ceil(size.w*ratio);node.height=Math.ceil(size.h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  const grad=ctx.createLinearGradient(0,0,size.w,size.h);
  grad.addColorStop(0,"#eef4fa");grad.addColorStop(1,"#d7e5f1");
  ctx.fillStyle=grad;ctx.fillRect(0,0,size.w,size.h);
  if(!triangles.length)return;
  let high=.001,radius=.001;
  for(const face of triangles)for(const p of face.points){high=Math.max(high,p.y);radius=Math.max(radius,Math.hypot(p.x,p.z),p.y);}
  const cutoff=cutHeightMm===undefined?high*cap(buildFraction,0,1):cap(cutHeightMm,0,high);
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  const pitch=.52,sp=Math.sin(pitch),cp=Math.cos(pitch);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const face of triangles)for(const p of face.points){const x=p.x*cy-p.z*sy,y=p.y*cp-(p.x*sy+p.z*cy)*sp;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  const fraction=thumbnail?.84:.76;
  const span=Math.min(size.w*fraction/Math.max(maxX-minX,1e-8),size.h*fraction/Math.max(maxY-minY,1e-8))*zoom;
  const cx=(minX+maxX)/2,cy2=(minY+maxY)/2;
  const projected:{poly:P[];depth:number;brightness:number;flag:boolean;temperatureColor?:string}[]=[];
  const focused=new Set(highlightTriangles??[]);
  const sectionLines:P[][]=[];
  for(const face of triangles){
   const tri=face.points;
   const u3=new Vector3(tri[1].x-tri[0].x,tri[1].y-tri[0].y,tri[1].z-tri[0].z),v3=new Vector3(tri[2].x-tri[0].x,tri[2].y-tri[0].y,tri[2].z-tri[0].z);
   const flag=focused.size?focused.has(face.id):showOverhangs&&u3.cross(v3).normalize().y< -Math.sin(overhangDeg*Math.PI/180);
   const clipped:P[]=[];
   for(let i=0;i<tri.length;i++){
    const p=tri[i],q=tri[(i+1)%tri.length],inside=p.y<=cutoff,next=q.y<=cutoff;
    if(inside)clipped.push(p);
    if(inside!==next){
     const t=(cutoff-p.y)/(q.y-p.y);
     clipped.push({x:p.x+(q.x-p.x)*t,y:cutoff,z:p.z+(q.z-p.z)*t});
    }
   }
   if(clipped.length<3)continue;
   const poly=clipped.map(p=>{
    const rx=p.x*cy-p.z*sy,rz=p.x*sy+p.z*cy;
    return {x:size.w/2+(rx-cx)*span,y:size.h/2-(p.y*cp-rz*sp-cy2)*span,z:rz*cp+p.y*sp};
   });
   if(cutHeightMm!==undefined&&tri.some(p=>p.y>cutoff+1e-7)&&tri.some(p=>p.y<cutoff-1e-7)){const edge=poly.filter((p,i)=>Math.abs(clipped[i].y-cutoff)<1e-7);if(edge.length===2)sectionLines.push(edge);}
   const u=poly[1],v=poly[0],w=poly[2];
   const brightness=cap(.52+((u.x-v.x)*(w.y-v.y)-(u.y-v.y)*(w.x-v.x))/(radius*radius*span*span)*12,.23,.88);
   projected.push({poly,depth:poly.reduce((a,p)=>a+p.z,0)/poly.length,brightness,flag,temperatureColor:field&&field.values.length>face.id*3+2?fieldRamp((field.values[face.id*3]+field.values[face.id*3+1]+field.values[face.id*3+2])/3,field.min,field.max):undefined});
  }
  projected.sort((a,b)=>a.depth-b.depth);
  for(const face of projected){
   ctx.beginPath();face.poly.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
   const intensity=Math.round(157+face.brightness*75);
   ctx.fillStyle=face.temperatureColor??(face.flag?"#ef8b31":focused.size?"#546c83":`rgb(${intensity-13},${intensity-3},${intensity+4})`);ctx.fill();if(field&&face.flag&&focused.size){ctx.strokeStyle="#ff35b7";ctx.lineWidth=1.5;ctx.stroke();}
  }
  ctx.strokeStyle="#ff9b36";ctx.lineWidth=1.4;for(const line of sectionLines){ctx.beginPath();ctx.moveTo(line[0].x,line[0].y);ctx.lineTo(line[1].x,line[1].y);ctx.stroke();}
 },[size,triangles,yaw,zoom,buildFraction,cutHeightMm,highlightTriangles,showOverhangs,overhangDeg,field,thumbnail]);
 return <div className={"psFallback"+(thumbnail?" psThumbnailRenderer":"")} data-cut-height-mm={cutHeightMm} aria-label={thumbnail?"Actual STL model thumbnail":"STL viewer without WebGL"}>
  <canvas ref={canvas} role="img" aria-label="Canvas projection of uploaded STL geometry"
   onPointerDown={e=>{drag.current={x:e.clientX,yaw};e.currentTarget.setPointerCapture(e.pointerId);}}
   onPointerMove={e=>{if(drag.current)setYaw(drag.current.yaw+(e.clientX-drag.current.x)*.008);}}
   onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}
   onWheel={e=>{e.preventDefault();setZoom(z=>cap(z*(e.deltaY<0?1.08:.92),.4,2.7));}}/>
  {!thumbnail&&<><div className="psFallbackInfo">2D STL geometry preview <small>WebGL unavailable · drag to rotate</small></div><button className="ocFallbackFit" type="button" onClick={()=>{setZoom(1);setYaw(.7);}}>Reset camera</button></>}
  {!triangles.length&&<p className="psFallbackError">{error||"Preparing geometric projection…"}</p>}
 </div>;
}

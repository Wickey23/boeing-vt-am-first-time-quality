"use client";
import {useState} from "react";
import {rectangleCornerOutline} from "@/lib/cad-corners";
import {validatePolygon,type CadVertex} from "@/lib/cad-polygon";
import {activeCadDefinition} from "@/lib/cad-feature-state";
import {expandCadPatterns} from "@/lib/cad-patterns";
import type {CadPart} from "@/lib/native-cad-part";
import {snapSketchPoint,sketchDimensionPatch,type SketchPoint,type SketchTool} from "@/lib/cad-sketch";
export default function CadSketchEditor({part,onChange}:{part:CadPart;onChange:(patch:Partial<CadPart>)=>void}){
 const [tool,setTool]=useState<SketchTool|"polygon">("rectangle"),[span,setSpan]=useState(100),[grid,setGrid]=useState(1);
 const [hover,setHover]=useState<SketchPoint|null>(null),[error,setError]=useState("");
 const [vertices,setVertices]=useState<CadVertex[]>([]);
 const half=span/2,scale=280/span;
 const width=part.profile==="rectangle"?part.widthMm:part.diameterMm,length=part.profile==="rectangle"?part.lengthMm:part.diameterMm;
 let shownHoles=part.holes??[],shownFeatures=part.surfaceFeatures??[];
 try{const expanded=expandCadPatterns(activeCadDefinition(part));shownHoles=expanded.holes;shownFeatures=expanded.surfaceFeatures;}catch{}
 let cornerPoints:CadVertex[]=[];try{if(part.profile==="rectangle"&&part.corner?.kind!=="none"&&part.corner)cornerPoints=rectangleCornerOutline(width,length,part.corner);}catch{}
 const valid=(n:number)=>Number.isFinite(n)&&n>0;
 const point=(e:React.PointerEvent<SVGSVGElement>)=>{
  const matrix=e.currentTarget.getScreenCTM();
  if(!matrix)return null;
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
  return snapSketchPoint({x:(p.x-150)/scale,y:(150-p.y)/scale},grid);
 };
 const preview=hover?{w:2*Math.abs(hover.x)*scale,h:2*Math.abs(hover.y)*scale,r:Math.hypot(hover.x,hover.y)*scale}:null;
 return <section className="cadSketchCanvas" aria-label="Interactive XY sketch" style={{background:"#f6f8fb",padding:10,color:"#29475d",display:"grid",gap:8}}>
  <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center"}}>
   <strong>XY sketch</strong>
   {(["rectangle","circle","hole","polygon"] as const).map(t=><button key={t} type="button" aria-pressed={tool===t} onClick={()=>{setTool(t);setHover(null);setError("");setVertices(t==="polygon"&&part.profile==="polygon"?(part.vertices??[]):[]);}}>{t==="hole"?"Centered hole":t==="rectangle"?"Rectangle":t==="polygon"?"Polygon":"Circle"}</button>)}
   <label>Grid (mm) <select value={grid} onChange={e=>setGrid(Number(e.target.value))}><option value={.1}>0.1</option><option value={.5}>0.5</option><option value={1}>1</option><option value={5}>5</option><option value={10}>10</option></select></label>
   <label>View width (mm) <select value={span} onChange={e=>{setSpan(Number(e.target.value));setHover(null);}}>{[10,25,50,100,200,500,1000,2000,4000].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
   {tool==="polygon"&&<><button type="button" disabled={!vertices.length} onClick={()=>setVertices(v=>v.slice(0,-1))}>Undo vertex</button><button type="button" onClick={()=>setVertices([])}>Clear outline</button><button type="button" disabled={vertices.length<3} onClick={()=>{try{onChange({profile:"polygon",vertices:validatePolygon(vertices)});setError("");}catch(e){setError(e instanceof Error?e.message:"Invalid outline.");}}}>Close polygon</button></>}
   <button type="button" onClick={()=>{onChange({holeDiameterMm:0});setError("");}}>Remove hole</button>
  </div>
  <svg aria-label="XY drawing plane" viewBox="0 0 300 300" style={{width:"100%",maxHeight:340,background:"#fff",border:"1px solid #aebdca",touchAction:"none",cursor:"crosshair"}}
   onPointerMove={e=>{if(e.pointerType==="mouse")setHover(point(e));}} onPointerLeave={()=>setHover(null)}
   onPointerDown={e=>{if(e.button!==0)return;const p=point(e);if(!p)return;try{if(tool==="polygon"){if(vertices.length>=64)throw Error("Maximum 64 vertices.");setVertices(v=>[...v,{xMm:p.x,yMm:p.y}]);}else onChange(sketchDimensionPatch(tool,p));setError("");}catch(err){setError(err instanceof Error?err.message:"Invalid sketch.");}}}>
   {Array.from({length:11},(_,i)=>10+i*28).map(p=><g key={p}><path d={`M${p} 10V290 M10 ${p}H290`} stroke="#e0e8ef" strokeWidth=".65"/></g>)}
   <path d="M10 150H290 M150 10V290" stroke="#91a6b9" strokeDasharray="4 3"/>
   {part.profile==="polygon"?<polygon points={(part.vertices??[]).map(p=>`${150+p.xMm*scale},${150-p.yMm*scale}`).join(" ")} fill="#91badb" fillOpacity=".24" stroke="#285d86"/>:valid(width)&&valid(length)&&(part.profile==="rectangle"?(cornerPoints.length?<polygon points={cornerPoints.map(p=>`${150+p.xMm*scale},${150-p.yMm*scale}`).join(" ")} fill="#91badb" fillOpacity=".24" stroke="#285d86"/>:<rect x={150-width*scale/2} y={150-length*scale/2} width={width*scale} height={length*scale} fill="#91badb" fillOpacity=".24" stroke="#285d86"/>):<circle cx="150" cy="150" r={width*scale/2} fill="#91badb" fillOpacity=".24" stroke="#285d86"/>)}
   {!(part.suppressedIds??[]).includes("center")&&valid(part.holeDiameterMm)&&<circle cx="150" cy="150" r={part.holeDiameterMm*scale/2} fill="#fff" stroke="#285d86"/>}
   {shownHoles.filter(h=>valid(h.diameterMm)&&Number.isFinite(h.xMm)&&Number.isFinite(h.yMm)).map(h=><circle key={h.id} cx={150+h.xMm*scale} cy={150-h.yMm*scale} r={h.diameterMm*scale/2} fill="#fff" stroke="#285d86"/>)}
   {shownFeatures.filter(f=>valid(f.diameterMm)&&Number.isFinite(f.xMm)&&Number.isFinite(f.yMm)).map(f=><circle key={f.id} cx={150+f.xMm*scale} cy={150-f.yMm*scale} r={f.diameterMm*scale/2} fill={f.kind==="boss"?"#91badb":"#fff"} fillOpacity={f.kind==="boss"?".6":"1"} stroke="#285d86" strokeDasharray={f.kind==="pocket"?"3 2":undefined}/>)}
   {tool==="polygon"&&<><polyline points={[...vertices,...(hover?[{xMm:hover.x,yMm:hover.y}]:[])].map(p=>`${150+p.xMm*scale},${150-p.yMm*scale}`).join(" ")} fill="none" stroke="#e59a32" strokeWidth="1.4"/>{vertices.map((v,i)=><circle key={i} cx={150+v.xMm*scale} cy={150-v.yMm*scale} r="2.5" fill="#e59a32"/>)}</>}
   {tool!=="polygon"&&preview&&(tool==="rectangle"?<rect x={150-preview.w/2} y={150-preview.h/2} width={preview.w} height={preview.h} fill="none" stroke="#e59a32" strokeDasharray="4 3"/>:<circle cx="150" cy="150" r={preview.r} fill="none" stroke="#e59a32" strokeDasharray="4 3"/>)}
   <circle cx="150" cy="150" r="2.5" fill="#345879"/><text x="284" y="145" fontSize="9">X</text><text x="155" y="17" fontSize="9">Y</text>
   <text x="10" y="298" fontSize="8">{-half} mm</text><text x="290" y="298" textAnchor="end" fontSize="8">{half} mm</text>
  </svg>
  <small>Click a corner for a centered rectangle, or a radius point for a circle or hole. For a polygon, click successive vertices and select Close polygon. Grid snapping is in millimeters; exact dimensions remain editable in Feature properties. The visible grid divisions represent one tenth of the view width.</small>
  {hover&&<small>Cursor X {hover.x.toFixed(2)} mm · Y {hover.y.toFixed(2)} mm</small>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}

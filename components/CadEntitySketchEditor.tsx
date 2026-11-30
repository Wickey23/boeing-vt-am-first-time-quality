"use client";
import {useRef,useState,type PointerEvent,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {pickSketchDragTarget,sketchDragPreview,sketchHandles,type DragTarget} from "@/lib/cad-sketch-drag";
import CadSketchConstraints from "./CadSketchConstraints";
import CadSketchEditTools from "./CadSketchEditTools";
import CadSketchPatternTools from "./CadSketchPatternTools";
import {pickSketchEntity,requireUnconstrained} from "@/lib/cad-sketch-edit";
import {constraintsSatisfied,type Constraint} from "@/lib/cad-sketch-constraints";
import {addSketchEntities,arcEndpoints,approximateSketchEllipse,sketchToolPointCount,createSketchEntities,deleteSketchEntity,EMPTY_SKETCH,sketchToProfile,updateSketchEntity,type EntityTool,type SketchDocument,type SketchEntity,type SketchPoint2} from "@/lib/cad-sketch-entities";
import {snapSketchPoint} from "@/lib/cad-sketch";
import type {CadPart} from "@/lib/native-cad-part";

export default function CadEntitySketchEditor({sketch,onSketch,onApply,constraints,onConstraints,planeLabel="XY",applyLabel="Use sketch as base profile",canvasTarget,toolbarTarget,persistenceNote="Sketch entities are retained in this Part Studio session. The solid model receives only the supported profile; other sketch data is not yet included in editable CAD exports."}:{canvasTarget?:HTMLElement|null;toolbarTarget?:HTMLElement|null;planeLabel?:string;applyLabel?:string;persistenceNote?:string;sketch:SketchDocument;onSketch:(s:SketchDocument)=>void;onApply:(p:Partial<CadPart>)=>void;constraints:Constraint[];onConstraints:(c:Constraint[])=>void}){
 const [tool,setTool]=useState<EntityTool|"select"|"drag">("line"),[construction,setConstruction]=useState(false),[pending,setPending]=useState<SketchPoint2[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[grid,setGrid]=useState(1),[span,setSpan]=useState(100);
 const [dragPreview,setDragPreview]=useState<SketchDocument|null>(null),[dragStatus,setDragStatus]=useState("");
 const gesture=useRef<{pointer:number;source:SketchDocument;constraints:Constraint[];target:DragTarget;start:SketchPoint2;clientX:number;clientY:number;grid:number;moved:boolean}|null>(null);
 const scale=280/span,xy=(p:SketchPoint2)=>({x:150+p.x*scale,y:150-p.y*scale});
 const current=sketch.entities.find(e=>e.id===selected);
 const handle=(fn:()=>void)=>{try{fn();setError("");}catch(e){setError(e instanceof Error?e.message:"Invalid sketch.");}};
 const instruction=tool==="drag"?"Select an entity, then drag its body or visible endpoint, center or radius handle":tool==="select"?"Click geometry to select":tool==="ellipse"?"Click center, major-axis endpoint, then minor-axis distance":tool==="spline"?"Click start, first control, second control, then end":tool==="three-point arc"?"Click start, point on arc, then end":tool==="point"?"Click point":tool==="arc"?"Click center, start, then end direction (counterclockwise)":"Click "+(tool==="circle"?"center and radius point":tool==="rectangle"?"two opposite corners":"two endpoints");
 let profileError="",voids=0;try{voids=sketchToProfile(sketch).holes?.length??0;}catch(e){profileError=e instanceof Error?e.message:"Invalid profile.";}
 function pointFromEvent(e:PointerEvent<SVGSVGElement>){const matrix=e.currentTarget.getScreenCTM();if(!matrix)return null;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());return {point:{x:(p.x-150)/scale,y:(150-p.y)/scale},tolerance:7/Math.max(Math.hypot(matrix.a,matrix.b)*scale,.001)};}
 function cancelDrag(){gesture.current=null;setDragPreview(null);setDragStatus("Drag cancelled; original geometry retained.");}
 function previewDrag(e:PointerEvent<SVGSVGElement>,finish=false){
  const g=gesture.current;if(!g||g.pointer!==e.pointerId)return;
  if(g.source!==sketch||g.constraints!==constraints){cancelDrag();return;}
  const q=pointFromEvent(e);
  if(!q){cancelDrag();return;}
  if(Math.hypot(e.clientX-g.clientX,e.clientY-g.clientY)>=3)g.moved=true;
  if(!g.moved){if(finish){gesture.current=null;setDragPreview(null);}return;}
  try{
   const next=sketchDragPreview(g.source,g.target,{x:q.point.x-g.start.x,y:q.point.y-g.start.y},g.grid,g.constraints);
   if(finish){gesture.current=null;setDragPreview(null);if(JSON.stringify(next)!==JSON.stringify(g.source))onSketch(next);setDragStatus("Sketch drag accepted. Solid revision unchanged.");}
   else{setDragPreview(next);setDragStatus("Drag preview — release to apply or Escape to cancel.");}
  }catch(err){setDragPreview(null);setDragStatus(err instanceof Error?err.message:"Drag rejected.");if(finish)gesture.current=null;}
 }
 const renderedSketch=dragPreview??sketch;
 const activeEntity=renderedSketch.entities.find(e=>e.id===selected);
 function change(e:SketchEntity){handle(()=>{requireUnconstrained([e.id],constraints);onSketch(updateSketchEntity(sketch,e.id,e));});}
 const place=(node:ReactNode,target?:HTMLElement|null)=>target?createPortal(node,target):node;
 return <div className="cadEntitySketch">
  {place(<div className="cadSelectionBar cadSketchDrawingTools"><strong>Entity sketch · {planeLabel}</strong>{(["select","drag","line","rectangle","circle","arc","three-point arc","ellipse","spline","point"] as const).map(t=><button type="button" key={t} aria-pressed={tool===t} onClick={()=>{if(gesture.current)cancelDrag();setTool(t);setPending([]);setError("");setDragStatus("");}}>{t[0].toUpperCase()+t.slice(1)}</button>)}
   <label><input type="checkbox" checked={construction} onChange={e=>{setConstruction(e.target.checked);setPending([]);}}/>Construction</label>
   <label>Grid (mm)<select value={grid} onChange={e=>{setGrid(Number(e.target.value));setPending([]);}}>{[.1,.5,1,5,10].map(n=><option key={n}>{n}</option>)}</select></label>
   <label>View width (mm)<select value={span} onChange={e=>{setSpan(Number(e.target.value));setPending([]);}}>{[25,50,100,200,500,1000,2000].map(n=><option key={n}>{n}</option>)}</select></label>
  </div>,toolbarTarget)}
  <small>{instruction}. {pending.length} point(s) entered. Grid-snapped; constraints are solved explicitly.</small>
  {place(<svg aria-label="Entity drawing plane" tabIndex={0} onKeyDown={e=>{if(e.key==="Escape"&&gesture.current){e.preventDefault();e.stopPropagation();cancelDrag();}else if(e.key==="Escape"&&pending.length){e.preventDefault();e.stopPropagation();setPending([]);}}} onPointerMove={e=>previewDrag(e)} onPointerUp={e=>previewDrag(e,true)} onPointerCancel={()=>{if(gesture.current)cancelDrag();}} onLostPointerCapture={()=>{if(gesture.current)cancelDrag();}} viewBox="0 0 300 300" style={{width:"100%",maxHeight:420,background:"white",border:"1px solid #aebdca",touchAction:"none",cursor:tool==="drag"?"move":tool==="select"?"default":"crosshair"}} onPointerDown={e=>{
   if(e.button!==0)return;
   const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
   const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
   if(tool==="select"){const q={x:(p.x-150)/scale,y:(150-p.y)/scale};const unit=Math.hypot(matrix.a,matrix.b);setSelected(pickSketchEntity(sketch,q,7/Math.max(unit*scale,.001))??"");return;}
   if(tool==="drag"){const q=pointFromEvent(e);if(!q)return;const target=pickSketchDragTarget(sketch,q.point,q.tolerance,selected);setSelected(target?.id??"");setDragStatus("");if(!target)return;e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);gesture.current={pointer:e.pointerId,source:sketch,constraints,target,start:q.point,clientX:e.clientX,clientY:e.clientY,grid,moved:false};return;}
   const next=[...pending,snapSketchPoint({x:(p.x-150)/scale,y:(150-p.y)/scale},grid)];
   const needed=sketchToolPointCount(tool);
   if(next.length<needed){setPending(next);return;}
   setPending([]);handle(()=>{const entities=createSketchEntities(tool,next,construction,()=>crypto.randomUUID());onSketch(addSketchEntities(sketch,entities));setSelected(entities[0].id);});
  }}>
   {Array.from({length:11},(_,i)=><path key={i} d={"M"+(10+i*28)+" 10V290 M10 "+(10+i*28)+"H290"} stroke="#e0e8ef" strokeWidth=".65"/>)}
   <path d="M10 150H290 M150 10V290" stroke="#91a6b9" strokeDasharray="4 3"/>
   {renderedSketch.entities.map(e=>{
    const props={stroke:e.id===selected?"#df902a":"#285d86",strokeWidth:e.id===selected?2.5:1.7,strokeDasharray:e.construction?"4 3":undefined,fill:"none"};
    if(e.kind==="line"){const a=xy(e.a),b=xy(e.b);return <line key={e.id} {...props} x1={a.x} y1={a.y} x2={b.x} y2={b.y}/>;}
    if(e.kind==="point"){const p=xy(e.point);return <circle key={e.id} {...props} cx={p.x} cy={p.y} r={2.5}/>;}
    if(e.kind==="circle"){const p=xy(e.center);return <circle key={e.id} {...props} cx={p.x} cy={p.y} r={e.radius*scale}/>;}
    if(e.kind==="ellipse"){const p=xy(e.center);return <ellipse key={e.id} {...props} cx={p.x} cy={p.y} rx={e.major*scale} ry={e.minor*scale} transform={"rotate("+(-e.rotationDeg)+" "+p.x+" "+p.y+")"}/>;}
    if(e.kind==="spline"){const a=xy(e.a),b=xy(e.b),c1=xy(e.c1),c2=xy(e.c2);return <path key={e.id} {...props} d={"M"+a.x+" "+a.y+" C"+c1.x+" "+c1.y+" "+c2.x+" "+c2.y+" "+b.x+" "+b.y}/>;}
    const ends=arcEndpoints(e),a=xy(ends.a),b=xy(ends.b),radius=e.radius*scale;
    return <path key={e.id} {...props} d={"M"+a.x+" "+a.y+" A"+radius+" "+radius+" 0 "+(e.sweepDeg>180?1:0)+" 0 "+b.x+" "+b.y}/>;
   })}
   {tool==="drag"&&activeEntity&&sketchHandles(activeEntity).map(h=>{const p=xy(h.point);return <rect key={h.kind} x={p.x-3} y={p.y-3} width="6" height="6" fill="#fff" stroke="#df902a" strokeWidth="1.5" pointerEvents="none"/>;})}
   {pending.map((p,i)=>{const q=xy(p);return <circle key={i} cx={q.x} cy={q.y} r={3} fill="#df902a"/>;})}
  </svg>,canvasTarget)}
  {dragStatus&&<p role="status" aria-label="Sketch drag status">{dragStatus}</p>}
  <div className="cadSelectionBar">
   <label>Sketch entity<select aria-label="Sketch entity" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select entity…</option>{sketch.entities.map((e,i)=><option key={e.id} value={e.id}>{i+1}. {e.kind}{e.construction?" (construction)":""}</option>)}</select></label>
   <button type="button" disabled={!current} onClick={()=>{handle(()=>{requireUnconstrained([selected],constraints);onSketch(deleteSketchEntity(sketch,selected));setSelected("");});}}>Delete entity</button>
   <button type="button" disabled={!current} onClick={()=>{if(current)change({...current,construction:!current.construction});}}>Toggle construction</button>
   <button type="button" disabled={!pending.length} onClick={()=>setPending([])}>Cancel drawing</button>
   <button type="button" disabled={!sketch.entities.length||constraints.length>0} title={constraints.length?"Remove constraints before clearing the sketch":undefined} onClick={()=>{if(window.confirm("Clear all entity sketch geometry?")){onSketch({...EMPTY_SKETCH,entities:[]});setSelected("");setPending([]);}}}>Clear sketch</button>
  </div>
  {current&&<div className="cadSelectionBar">
   {((current.kind==="line"?["a","b"]:current.kind==="spline"?["a","c1","c2","b"]:current.kind==="point"?["point"]:["center"]) as ("a"|"b"|"c1"|"c2"|"point"|"center")[]).map(k=>{
    const p=(current as unknown as Record<string,SketchPoint2>)[k];
    return (["x","y"] as const).map(axis=><label key={k+axis}>{k} {axis} (mm)<input type="number" step="any" style={{width:70}} value={p[axis]} onChange={e=>{if(e.target.value!=="")change({...current,[k]:{...p,[axis]:Number(e.target.value)}});}}/></label>);
   })}
   {current.kind==="ellipse"&&(["major","minor","rotationDeg"] as const).map(k=><label key={k}>{k==="major"?"Major radius (mm)":k==="minor"?"Minor radius (mm)":"Ellipse rotation (°)"}<input type="number" step="any" value={current[k]} onChange={e=>{if(e.target.value!=="")change({...current,[k]:Number(e.target.value)});}}/></label>)}
   {(current.kind==="circle"||current.kind==="arc")&&<label>Radius (mm)<input type="number" step="any" min=".05" value={current.radius} onChange={e=>{if(e.target.value!=="")change({...current,radius:Number(e.target.value)});}}/></label>}
   {current.kind==="arc"&&(["startDeg","sweepDeg"] as const).map(k=><label key={k}>{k==="startDeg"?"Start angle (°)":"Sweep (°)"}<input type="number" step="any" value={current[k]} onChange={e=>{if(e.target.value!=="")change({...current,[k]:Number(e.target.value)});}}/></label>)}
  </div>}
  {current?.kind==="ellipse"&&<div className="cadSelectionBar"><button type="button" onClick={()=>handle(()=>{requireUnconstrained([current.id],constraints);if(!window.confirm("Replace this ellipse with 48 straight segments? The result is an inscribed polygon, not an exact elliptical CAD curve."))return;onSketch(approximateSketchEllipse(sketch,current.id,48,()=>crypto.randomUUID()));setSelected("");})}>Approximate ellipse as 48 lines</button><small>Explicit polygon conversion for legacy extrusion; exact curve is replaced in the sketch.</small></div>}
  <CadSketchEditTools sketch={sketch} selected={selected} constraints={constraints} onSketch={onSketch}/>
  <CadSketchPatternTools sketch={sketch} selected={selected} constraints={constraints} onSketch={onSketch}/>
  <CadSketchConstraints sketch={sketch} constraints={constraints} onConstraints={onConstraints} onSolve={onSketch}/>
  <p role="status">{sketch.entities.length} entities · {profileError||("One valid solid profile"+(voids?" · "+voids+" internal circular cutout(s)":""))}</p>
  <button type="button" disabled={!!profileError||!!dragPreview} onClick={()=>handle(()=>{if(constraints.length&&!constraintsSatisfied(sketch,constraints))throw Error("Solve the current constraints before transferring the profile.");onApply(sketchToProfile(sketch));})}>{applyLabel}</button>
  <small>{persistenceNote}</small>
  {error&&<p role="alert">{error}</p>}
 </div>;
}

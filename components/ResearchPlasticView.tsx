"use client";
import {useMemo,useState} from "react";
import type {prepareRegisteredPlasticMeshHistory} from "@/lib/lpbf-registered-plastic-mesh-history";
import {preparePlasticDisplayMesh} from "@/lib/lpbf-plastic-display-mesh";
import {prepareMechanicalSurface} from "@/lib/lpbf-mechanical-surface";
type History=ReturnType<typeof prepareRegisteredPlasticMeshHistory>;
type Field="stress"|"displacement"|"plastic";
export default function ResearchPlasticView({history}:{history:History}){
 const [index,setIndex]=useState(history.steps.length-1),[field,setField]=useState<Field>("plastic"),[scale,setScale]=useState(0),[angle,setAngle]=useState(35);
 const meshes=useMemo(()=>history.steps.map((_,i)=>preparePlasticDisplayMesh(history,i)),[history]);
 const step=history.steps[index],mesh=meshes[index],g=history.coordinateFrame;
 const max=field==="displacement"?Math.max(...meshes.map(m=>m.maxDisplacementMm)):Math.max(...meshes.flatMap(m=>m.cellResults.map(c=>field==="plastic"?c.meanEquivalentPlasticStrain:c.meanVonMisesMPa)));
 const unit=field==="plastic"?"mm/mm":field==="stress"?"MPa":"mm";
 const faces=useMemo(()=>prepareMechanicalSurface(mesh,g.pitchMm,g.layerHeightMm,scale,field),[mesh,g,scale,field]);
 const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
 const project=(v:number[])=>[c*v[0]-s*v[1],.45*(s*v[0]+c*v[1])-.89*v[2],.89*(s*v[0]+c*v[1])+.45*v[2]];
 const polygons=faces.map(f=>({...f,p:f.vertices.map(project),o:f.original.map(project)})).sort((a,b)=>a.p.reduce((n,p)=>n+p[2],0)-b.p.reduce((n,p)=>n+p[2],0));
 // Fit all mechanical states at the current magnification so switching frames
 // does not silently rescale the geometry.
 const points=meshes.flatMap(m=>m.nodes.flatMap((n,i)=>[project(n),project(n.map((v,d)=>v+scale*m.displacement[i][d]))]));
 const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]));
 const factor=300/Math.max(maxX-minX,maxY-minY,1e-6);
 const xy=(p:number[])=>[200+(p[0]-(minX+maxX)/2)*factor,190+(p[1]-(minY+maxY)/2)*factor].join(",");
 const color=(v:number)=>max===0?"#b6c5d5":"hsl("+(240*(1-Math.min(1,v/max)))+" 80% 48%)";
 const release=history.steps.findIndex(s=>s.event==="release");
 const label=(i:number)=>i===release?"After release":i===release-1?"Before release":i===0?"Stress-free reference":"Thermal step "+(i+1);
 const prior=history.steps[release-1],after=history.steps[release];
 return <section aria-label="Research nonlinear mechanical contours" style={{display:"grid",gap:12}}>
  <h2>Nonlinear J2 mechanical history</h2>
  <p>Registered synthetic thermal frames; accumulated equivalent plastic strain is irreversible material strain, not displacement. No permanent cooled-distortion claim.</p>
  <div style={{display:"flex",gap:12,flexWrap:"wrap"}}>
   <label>Nonlinear step <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{history.steps.map((s,i)=><option key={i} value={i}>{label(i)} · command {s.commandIndex+1}</option>)}</select></label>
   <label>Nonlinear field <select value={field} onChange={e=>setField(e.target.value as Field)}><option value="plastic">Equivalent plastic strain</option><option value="stress">Mean cell von Mises stress</option><option value="displacement">Displacement magnitude</option></select></label>
   <label>Nonlinear deformation scale <select value={scale} onChange={e=>setScale(Number(e.target.value))}>{[0,1,100,1000,10000].map(n=><option key={n} value={n}>{n===0?"Undeformed":n+"×"}</option>)}</select></label>
   <label>Nonlinear view azimuth <input type="range" min={0} max={360} value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label>
  </div>
  <p role="status">{label(index)} · t = {step.absoluteTimeSeconds.toFixed(6)} s · maximum element stress {mesh.maxVonMisesMPa.toExponential(4)} MPa · maximum equivalent plastic strain {mesh.maxEquivalentPlasticStrain.toExponential(4)} · maximum nodal displacement {mesh.maxDisplacementMm.toExponential(4)} mm · deformation {scale}×</p>
  {mesh.maxEquivalentPlasticStrain===0&&<p>No plastic yielding in this calculated state. A zero contour is a result, not missing data.</p>}
  <svg role="img" aria-label="Projected nonlinear mechanical mesh contour" viewBox="0 0 400 380" style={{width:"100%",maxWidth:580,background:"#f3f4f6",border:"1px solid #94a3b8"}}>
   {polygons.map(f=><polygon key={f.id} points={f.p.map(xy).join(" ")} fill={color(f.values.reduce((n,v)=>n+v,0)/4)} stroke="#334155" strokeWidth=".8"><title>{f.cellKey}: {(f.values.reduce((n,v)=>n+v,0)/4).toExponential(4)} {unit}</title></polygon>)}
   {scale>0&&polygons.map(f=><polygon key={"ref"+f.id} points={f.o.map(xy).join(" ")} fill="none" stroke="#475569" strokeDasharray="3 4" opacity=".5"/>)}
  </svg>
  <div style={{height:12,maxWidth:580,background:max===0?"#b6c5d5":"linear-gradient(to right,blue,cyan,lime,yellow,red)"}}/>
  <p>Fixed history range: 0–{max.toExponential(4)} {unit}. Colors show volume-weighted cell averages for stress and plastic strain, or mean corner displacement magnitude. Scale changes geometry only; dashed lines are undeformed.</p>
  <h3>Same-temperature release comparison</h3>
  <table><thead><tr><th>Quantity</th><th>Before release</th><th>After release</th></tr></thead><tbody>
   <tr><td>Maximum von Mises (MPa)</td><td>{prior.maxVonMisesMPa.toExponential(4)}</td><td>{after.maxVonMisesMPa.toExponential(4)}</td></tr>
   <tr><td>Maximum displacement (mm)</td><td>{prior.maxDisplacementMm.toExponential(4)}</td><td>{after.maxDisplacementMm.toExponential(4)}</td></tr>
   <tr><td>Maximum equivalent plastic strain</td><td>{meshes[release-1].maxEquivalentPlasticStrain.toExponential(4)}</td><td>{meshes[release].maxEquivalentPlasticStrain.toExponential(4)}</td></tr>
  </tbody></table>
  <details><summary>Text alternative: nonlinear cell results</summary><table><thead><tr><th>Cell</th><th>Mean stress (MPa)</th><th>Mean plastic strain</th></tr></thead><tbody>{mesh.cellResults.map(v=><tr key={[v.x,v.y,v.layer].join(",")}><td>{v.x}, {v.y}, {v.layer}</td><td>{v.meanVonMisesMPa.toExponential(4)}</td><td>{v.meanEquivalentPlasticStrain.toExponential(4)}</td></tr>)}</tbody></table></details>
 </section>;
}

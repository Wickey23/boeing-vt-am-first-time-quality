"use client";
import {useState} from "react";
import {graphFromPart,graphNodeStates,replayFeatureGraph} from "@/lib/cad-feature-graph";
import {cadPartMetrics,type CadPart} from "@/lib/native-cad-part";
export default function CadFeatureGraph({part,dirty,onDraft}:{part:CadPart;dirty:boolean;onDraft:(part:CadPart)=>void}){
 const [position,setPosition]=useState<number|null>(null),[error,setError]=useState("");
 let graph:ReturnType<typeof graphFromPart>;
 try{graph=graphFromPart(part);}catch(e){return <p role="alert">{e instanceof Error?e.message:"Feature graph unavailable."}</p>;}
 const count=position===null?graph.nodes.length:Math.max(1,Math.min(position,graph.nodes.length));
 const states=graphNodeStates(graph);
 let volume:number|null=null;
 try{volume=cadPartMetrics(replayFeatureGraph(graph,count)).volumeMm3;}catch{}
 return <details className="cadEvidence">
  <summary>Ordered feature graph</summary>
  <p>Committed dependency order for the current single-body engine. Earlier steps can be replayed into a new draft.</p>
  <ol aria-label="Ordered CAD features">
   {graph.nodes.map((node,i)=><li key={node.key}>
    <button type="button" aria-pressed={count===i+1} onClick={()=>{setPosition(i+1);setError("");}}>{node.label}</button>
    <small> · {i<count?states[node.key]:"after rollback"}</small>
    {node.dependsOn.length>0&&<small> · depends on {node.dependsOn.map(key=>graph.nodes.find(n=>n.key===key)?.label??"missing").join(", ")}</small>}
   </li>)}
  </ol>
  <label>Replay through feature <input aria-label="Replay through feature" type="range" min={1} max={graph.nodes.length} value={count} onChange={e=>{setPosition(Number(e.target.value));setError("");}}/></label>
  <p role="status" aria-label="Feature replay status">{count} of {graph.nodes.length} features included.{volume!==null?" Nominal volume "+volume.toFixed(3)+" mm³.":" Prefix invalid."}</p>
  <button type="button" disabled={dirty||count===graph.nodes.length||volume===null} onClick={()=>{if(!window.confirm("Load this feature prefix as an uncommitted draft? Later features will be omitted if you regenerate. The current committed revision is retained."))return;try{onDraft(replayFeatureGraph(graph,count));setError("");}catch(e){setError(e instanceof Error?e.message:"Feature replay failed.");}}}>Load feature prefix as draft</button>
  {dirty&&<small>Regenerate or discard the existing draft before loading a feature prefix.</small>}
  {error&&<p role="alert">{error}</p>}
 </details>;
}

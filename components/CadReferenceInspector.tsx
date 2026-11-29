"use client";
import {useState} from "react";
import {captureReference,referenceInventory,resolveReference,type PersistentReference,type ReferenceStatus} from "@/lib/cad-persistent-reference";
import type {CadPart} from "@/lib/native-cad-part";
const labels:Record<ReferenceStatus,string>={resolved:"Resolved",suppressed:"Suppressed — unavailable",deleted:"Deleted — reselect", "changed-kind":"Definition changed — reselect","wrong-document":"Different document","history-unavailable":"Source history unavailable — reselect","invalid-definition":"Invalid definition"};
/** Mounted per opened document; captures only committed semantic identities. */
export default function CadReferenceInspector({scope,history,index,draft,dirty}:{scope:string;history:readonly CadPart[];index:number;draft:CadPart;dirty:boolean}){
 const [reference,setReference]=useState<PersistentReference|null>(null);
 let entries:ReturnType<typeof referenceInventory>=[];
 try{entries=referenceInventory(history[index]).filter(e=>e.state==="active");}catch{}
 const committed=reference?resolveReference(reference,scope,history,index):null;
 const candidate=reference&&dirty?resolveReference(reference,scope,history,index,draft):null;
 return <details className="cadEvidence">
  <summary>Feature reference tracker</summary>
  <p>Track a committed feature or datum through revisions. These are semantic references, not CAD face or edge IDs.</p>
  <label>Track reference<select aria-label="Track reference" value="" onChange={e=>{if(e.target.value)setReference(captureReference(scope,history,index,e.target.value));}}>
   <option value="">Choose committed feature…</option>
   {entries.map(e=><option key={e.key} value={e.key}>{e.label}</option>)}
  </select></label>
  {reference&&committed&&<div>
   <strong>{reference.label}</strong>
   <p role="status" aria-label="Committed reference status">{labels[committed.status]}{committed.atRevision?" · revision "+committed.atRevision:""}</p>
   {candidate&&<p role="status" aria-label="Draft reference status">Draft: {labels[candidate.status]}</p>}
   <button type="button" onClick={()=>setReference(null)}>Clear tracked reference</button>
  </div>}
 </details>;
}

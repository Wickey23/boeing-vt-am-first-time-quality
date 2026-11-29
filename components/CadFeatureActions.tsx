"use client";
import {Check,X,Eye,EyeOff} from "lucide-react";
import type {FeatureFocus} from "@/lib/cad-feature-session";

export default function CadFeatureActions({focus,dirty,previewing,previewState,onCancel,onPreview,onDiscard}:{focus:FeatureFocus|null;dirty:boolean;previewing:boolean;previewState:"pending"|"valid"|"invalid"|"committed";onCancel:()=>void;onPreview:()=>void;onDiscard:()=>void}){
 return <>
  {focus&&<p className="cadFeatureValidation" role="status">{previewState==="valid"?"Draft geometry checked — not yet committed.":previewState==="invalid"?"Draft geometry invalid. Correct parameters or cancel.":previewState==="pending"?"Checking draft geometry…":"Committed geometry shown. Apply validates the full draft."}</p>}
  <div className="cadInspectorActions">
   <button disabled={!dirty} type="submit"><Check size={15}/>{focus?"Apply feature":"Regenerate part"}</button>
   {focus&&<button type="button" onClick={onCancel}><X size={15}/>Cancel focused edits</button>}
   {dirty&&<><button type="button" aria-pressed={previewing} onClick={onPreview}>{previewing?<EyeOff size={15}/>:<Eye size={15}/>} {previewing?"Show committed revision":"Preview draft in 3D"}</button><button type="button" onClick={onDiscard}>Discard edits</button></>}
  </div>
 </>;
}

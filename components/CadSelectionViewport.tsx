"use client";
import {useState} from "react";
import {matchCadShortcut} from "@/lib/cad-shortcuts";
import CadContextMenu,{menuPosition,keyboardMenuPosition,type ContextPosition} from "./CadContextMenu";
import type {DimensionHandle,DimensionKey} from "@/lib/cad-dimension-handles";
import dynamic from "next/dynamic";
import {emptyMeshSelection,toggleMeshSelection,MAX_MESH_SELECTIONS} from "@/lib/cad-selection";
import type {MeshSnapMode} from "@/lib/cad-mesh-measurement";
import ViewerErrorBoundary from "@/components/ViewerErrorBoundary";
const ModelViewer=dynamic(()=>import("@/components/ModelViewer"),{ssr:false});

/** Parent must key this component by the displayed mesh URL so regeneration cannot retain stale references. */
export default function CadSelectionViewport({url,handles=[],onDimensionEdit}:{url:string;handles?:readonly DimensionHandle[];onDimensionEdit?:(key:DimensionKey,value:number)=>void}){
 const [selection,setSelection]=useState(()=>emptyMeshSelection(url));
 const [enabled,setEnabled]=useState(false);
 const [menu,setMenu]=useState<ContextPosition|null>(null);
 const clear=()=>setSelection(s=>emptyMeshSelection(url,s.mode));
 return <>
  {menu&&enabled&&<CadContextMenu title="Mesh selection commands" position={menu} onClose={()=>setMenu(null)} actions={[{id:"clear",label:"Clear selection",disabled:!selection.picks.length,run:clear},{id:"exit",label:"Exit selection mode",run:()=>{setEnabled(false);clear();}}]}/>}
  <div className="cadSelectionBar" role="group" aria-label="Mesh selection controls" tabIndex={0} onKeyDown={e=>{
   if(e.target instanceof Element&&e.target.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="menu"]'))return;
   const shortcut=matchCadShortcut(e.nativeEvent,"selection");if(!shortcut||menu)return;
   if(shortcut.action==="select-toggle"){e.preventDefault();e.stopPropagation();setEnabled(v=>!v);clear();return;}
   if(!enabled)return;
   e.preventDefault();e.stopPropagation();
   if(shortcut.action==="select-clear")clear();
   else {const mode=shortcut.action==="select-surface"?"surface":shortcut.action==="select-edge"?"edge":"vertex";setSelection(emptyMeshSelection(url,mode));}
  }}>
   <button type="button" aria-pressed={enabled} onClick={()=>{setEnabled(v=>!v);clear();}}>Select geometry</button>
   <label>Selection filter <select aria-label="Selection filter" disabled={!enabled} value={selection.mode} onChange={e=>setSelection(emptyMeshSelection(url,e.target.value as MeshSnapMode))}>
    <option value="surface">Mesh triangles</option><option value="edge">Mesh edges</option><option value="vertex">Mesh vertices</option>
   </select></label>
   <button type="button" disabled={!selection.picks.length} onClick={clear}>Clear selection</button>
   {enabled&&<button type="button" aria-haspopup="menu" onClick={e=>setMenu(keyboardMenuPosition(e.currentTarget))}>Selection actions</button>}
   <span role="status" aria-label="Mesh selection count">{selection.picks.length} selected{selection.picks.length===MAX_MESH_SELECTIONS?" (limit reached)":""}</span>
  </div>
  {enabled&&<div className="cadSelectionNotice">Click to toggle mesh entities. Markers refer to this tessellation only, not persistent CAD faces or edges. Selections clear when the model changes.</div>}
  <div className="cadViewerContext" onContextMenu={e=>{if(!enabled||!selection.picks.length||!(e.target instanceof HTMLCanvasElement))return;e.preventDefault();e.stopPropagation();setMenu(menuPosition(e));}}><ViewerErrorBoundary fallback={<p>3D preview unavailable. The editable part and STL export remain available.</p>}>
   <ModelViewer url={url} unitScale={1} cadStyle onMeshPick={enabled?pick=>setSelection(s=>toggleMeshSelection(s,url,pick)):undefined} meshPicks={selection.picks} snapMode={selection.mode} connectMeshPicks={false} dimensionHandles={enabled?[]:handles} onDimensionEdit={onDimensionEdit}/>
  </ViewerErrorBoundary></div>
 </>;
}

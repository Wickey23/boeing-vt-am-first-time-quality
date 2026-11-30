"use client";
import {useState} from "react";
import {searchCadShortcuts,shortcutLabel,shortcutEnabled} from "@/lib/cad-shortcuts";
import type {PartCommandBindings} from "@/lib/cad-command-registry";
export default function CadShortcutReference({bindings}:{bindings:PartCommandBindings}){
 const [query,setQuery]=useState("");
 const matches=searchCadShortcuts(query);
 return <details id="cad-shortcut-reference" className="cadEvidence">
  <summary>Keyboard shortcuts</summary>
  <p>Focus Part Studio before using shortcuts. Mesh shortcuts work inside the selection controls. Text fields, menus and dialogs retain their normal keyboard behavior.</p>
  <label>Find shortcut<input aria-label="Find shortcut" type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <table className="cadShortcutTable"><thead><tr><th>Action</th><th>Keys</th><th>Scope</th></tr></thead><tbody>
   {matches.map(s=><tr key={s.action+shortcutLabel(s)}><td>{s.label}{!shortcutEnabled(s,bindings)?" (unavailable)":""}</td><td><kbd>{shortcutLabel(s)}</kbd></td><td>{s.scope}</td></tr>)}
  </tbody></table>
  {!matches.length&&<p role="status">No matching shortcuts.</p>}
 </details>;
}

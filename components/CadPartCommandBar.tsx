"use client";
import {Fragment,useState} from "react";
import {SquarePen,ArrowUpFromLine,RotateCw,CircleDot,Layers,CornerUpRight,Box,Undo2,Redo2,Save,FolderOpen,Download,Boxes,Activity,Search,type LucideIcon} from "lucide-react";
import {searchPartCommands,runPartCommand,type PartCommandId,type PartCommandBindings} from "@/lib/cad-command-registry";
const icons:Partial<Record<PartCommandId,LucideIcon>>={sketch:SquarePen,extrude:ArrowUpFromLine,revolve:RotateCw,loft:Layers,sweep:CornerUpRight,hole:CircleDot,surface:Layers,corners:Box,pattern:Layers,undo:Undo2,redo:Redo2,save:Save,"export-stl":Download,"export-editable":Download,open:FolderOpen,assembly:Boxes,analyze:Activity};
export default function CadPartCommandBar({bindings,children}:{bindings:PartCommandBindings;children?:React.ReactNode}){
 const [query,setQuery]=useState("");
 const commands=searchPartCommands(query,bindings);
 const enabled=commands.filter(command=>!bindings[command.id].disabled);
 function execute(id:PartCommandId){
  if(runPartCommand(id,bindings))setQuery("");
 }
 return <nav aria-label="Part Studio commands" className="cadCommandBar">
  <label className="cadCommandSearch"><Search size={15} aria-hidden="true"/><input type="search" aria-label="Search CAD commands" placeholder="Search tools…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
   if(e.key==="Escape"){e.preventDefault();setQuery("");}
   if(e.key==="Enter"&&query.trim()&&enabled.length===1){e.preventDefault();execute(enabled[0].id);}
  }}/></label>
  {commands.map((command,i)=>{
   const binding=bindings[command.id],Icon=icons[command.id];
   return <Fragment key={command.id}>
    {i>0&&commands[i-1].group!==command.group&&<span className="cadCommandDivider" aria-hidden="true"/>}
    <button type="button" className={command.id==="regenerate"?"cadPrimary":undefined} disabled={binding.disabled} aria-pressed={binding.pressed} title={binding.label??command.label} onClick={()=>execute(command.id)}>{Icon&&<Icon size={16} aria-hidden="true"/>}{binding.label??command.label}</button>
   </Fragment>;
  })}
  {!commands.length&&<span role="status">No matching CAD commands.</span>}
  {children}
 </nav>;
}

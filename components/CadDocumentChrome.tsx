"use client";
import Link from "next/link";
import {Box,Boxes,Activity,Home,PanelLeft,PanelRight,CheckCircle2,AlertCircle} from "lucide-react";
import type {ReactNode} from "react";
export function CadDocumentHeader({name,kind,leftOpen,rightOpen,onLeft,onRight,children}:{name:string;kind:"part"|"assembly";leftOpen:boolean;rightOpen:boolean;onLeft:()=>void;onRight:()=>void;children?:ReactNode}){
 return <header className="cadDocHeader"><Link href="/" className="cadDocBrand"><Box size={20}/><b>ORIENTAI</b></Link><span className="cadDocDivider"/><div className="cadDocTitle"><strong>{name||"Untitled"}</strong><small>{kind==="part"?"Part Studio":"Assembly Studio"} · Local document</small></div><div className="cadDocHeaderActions">{children}<button type="button" aria-label="Toggle feature or instance tree" title="Toggle tree" aria-pressed={leftOpen} onClick={onLeft}><PanelLeft size={18}/></button><button type="button" aria-label="Toggle properties panel" title="Toggle properties" aria-pressed={rightOpen} onClick={onRight}><PanelRight size={18}/></button></div></header>;
}
export function CadDocumentTabs({kind,dirty=false,status}:{kind:"part"|"assembly";dirty?:boolean;status:string}){
 const confirmLeave=(event:React.MouseEvent)=>{if(dirty&&!window.confirm("Leave this workspace with unsaved or uncommitted changes? Save the document first to retain your edits."))event.preventDefault();};
 return <footer className="cadDocFooter"><nav aria-label="CAD document workspaces" className="cadDocTabs"><Link href="/" onClick={confirmLeave} title="Home"><Home size={16}/></Link><Link href="/cad" onClick={kind==="part"?undefined:confirmLeave} aria-current={kind==="part"?"page":undefined}><Box size={16}/>Part Studio</Link><Link href="/cad/assembly" onClick={kind==="assembly"?undefined:confirmLeave} aria-current={kind==="assembly"?"page":undefined}><Boxes size={16}/>Assembly</Link><Link href="/copilot/workbench" onClick={confirmLeave}><Activity size={16}/>Engineering</Link></nav><div className="cadDocStatus">{dirty?<AlertCircle size={14}/>:<CheckCircle2 size={14}/>}<span>{status}</span><span className="cadDocUnits">mm · °</span></div></footer>;
}

"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import type {ContextAction} from "@/lib/cad-context-menu";
export type ContextPosition={x:number;y:number;trigger:HTMLElement|null};
export function menuPosition(e:{clientX:number;clientY:number;currentTarget:HTMLElement}):ContextPosition{
 return {x:e.clientX,y:e.clientY,trigger:e.currentTarget};
}
export function keyboardMenuPosition(target:HTMLElement):ContextPosition{
 const rect=target.getBoundingClientRect();return {x:rect.left,y:rect.bottom,trigger:target};
}
export default function CadContextMenu({title,position,actions,onClose}:{title:string;position:ContextPosition;actions:ContextAction[];onClose:()=>void}){
 const root=useRef<HTMLDivElement>(null);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const [coords,setCoords]=useState({x:position.x,y:position.y});
 const active=()=>Array.from(root.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")??[]);
 function close(restore:boolean){closeRef.current();if(restore&&position.trigger?.isConnected)position.trigger.focus();}
 useEffect(()=>{
  const box=root.current?.getBoundingClientRect();
  if(box)setCoords({x:Math.max(8,Math.min(position.x,window.innerWidth-box.width-8)),y:Math.max(8,Math.min(position.y,window.innerHeight-box.height-8))});
  (active()[0]??root.current)?.focus();
  const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))close(false);};
  const resize=()=>close(false);
  document.addEventListener("pointerdown",outside,true);window.addEventListener("resize",resize);window.addEventListener("blur",resize);
  return()=>{document.removeEventListener("pointerdown",outside,true);window.removeEventListener("resize",resize);window.removeEventListener("blur",resize);};
 },[position]);
 return createPortal(<div ref={root} role="menu" aria-label={title} tabIndex={-1} className="cadContextMenu" style={{left:coords.x,top:coords.y}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{
  if(e.key==="Escape"||e.key==="Tab"){e.preventDefault();e.stopPropagation();close(true);return;}
  if(!["ArrowDown","ArrowUp","Home","End"].includes(e.key))return;
  e.preventDefault();e.stopPropagation();const buttons=active();if(!buttons.length)return;
  const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
  const n=e.key==="Home"?0:e.key==="End"?buttons.length-1:e.key==="ArrowDown"?(i+1)%buttons.length:(i<=0?buttons.length-1:i-1);
  buttons[n].focus();
 }}>
  <div className="cadContextTitle" aria-hidden="true">{title}</div>
  {actions.map(a=><button key={a.id} type="button" role="menuitem" disabled={a.disabled} tabIndex={-1} onClick={()=>{if(a.disabled)return;close(true);a.run();}}>{a.label}</button>)}
 </div>,document.body);
}

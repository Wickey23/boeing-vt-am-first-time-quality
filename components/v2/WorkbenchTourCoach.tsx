"use client";
import {useEffect,useRef,useState} from "react";
import {usePathname} from "next/navigation";
import {TOUR_TARGETS} from "@/lib/workbench-tour-targets";
import {TOUR_STEPS} from "@/lib/workbench-tour";
const KEY="orientai.tour.coach.v1";
export function requestCoach(chapter:number){
 if(!TOUR_TARGETS[chapter])return;
 try{sessionStorage.setItem(KEY,String(chapter));}catch{}
 window.dispatchEvent(new CustomEvent("orientai-tour-coach",{detail:chapter}));
}
function visible(e:Element|null):e is HTMLElement{
 return e instanceof HTMLElement&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
}
export default function WorkbenchTourCoach({onReturn}:{onReturn:(chapter:number)=>void}){
 const path=usePathname();
 const [chapter,setChapter]=useState<number|null>(null),[index,setIndex]=useState(0);
 const [state,setState]=useState<"missing"|"disabled"|"ready"|"observed">("missing");
 const anchor=useRef<HTMLElement|null>(null);
 const target=chapter===null?undefined:TOUR_TARGETS[chapter]?.[index];
 useEffect(()=>{
  if(path!=="/copilot/workbench"){setChapter(null);return;}
  const load=(value:unknown)=>{if(typeof value==="number"&&Number.isInteger(value)&&TOUR_TARGETS[value]){setChapter(value);setIndex(0);}};
  try{const raw=sessionStorage.getItem(KEY);if(raw!==null)load(Number(raw));}catch{}
  const listener=(e:Event)=>load((e as CustomEvent).detail);
  window.addEventListener("orientai-tour-coach",listener);
  return()=>window.removeEventListener("orientai-tour-coach",listener);
 },[path]);
 useEffect(()=>{
  if(!target)return;
  const refresh=()=>{
   const next=Array.from(document.querySelectorAll(target.selector)).find(visible)??null;
   if(anchor.current!==next){anchor.current?.classList.remove("oaTourHighlight");anchor.current=next;next?.classList.add("oaTourHighlight");}
   const observed=target.observedSelector?Array.from(document.querySelectorAll(target.observedSelector)).some(visible):
    Boolean(next&&target.observedAttribute&&next.getAttribute(target.observedAttribute)===target.observedValue);
   const disabled=next instanceof HTMLButtonElement&&next.disabled;
   setState(observed?"observed":!next?"missing":disabled?"disabled":"ready");
  };
  refresh();
  const observer=new MutationObserver(refresh);
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-pressed","aria-expanded","disabled","hidden"]});
  window.addEventListener("resize",refresh);
  return()=>{observer.disconnect();window.removeEventListener("resize",refresh);anchor.current?.classList.remove("oaTourHighlight");anchor.current=null;};
 },[target]);
 const dismiss=()=>{setChapter(null);try{sessionStorage.removeItem(KEY);}catch{}};
 if(chapter===null||!target)return null;
 const targets=TOUR_TARGETS[chapter];
 return <aside className="oaTourCoach" aria-label="Walkthrough practice coach">
  <header><strong>Practice · {TOUR_STEPS[chapter].title}</strong><button type="button" onClick={dismiss} aria-label="Dismiss practice coach">×</button></header>
  <p>{target.hint}</p>
  <p className="oaTourCoachState" role="status">{state==="observed"?"Control state observed. You can continue.":state==="disabled"?"This control is disabled until its normal prerequisites are met.":state==="missing"?"Control not visible in this layout or study. Open the relevant panel or load a part.":"Highlighted control is available. Operate it yourself."}</p>
  <div className="oaTourCoachButtons"><button type="button" disabled={state==="missing"} onClick={()=>{anchor.current?.scrollIntoView({block:"nearest",inline:"nearest"});if(anchor.current instanceof HTMLButtonElement&&!anchor.current.disabled)anchor.current.focus();}}>Locate {target.label}</button>
   {targets.length>1&&<button type="button" onClick={()=>setIndex(i=>(i+1)%targets.length)}>Next tool</button>}
   <button type="button" onClick={()=>{dismiss();onReturn(chapter);}}>Return to chapter</button></div>
 </aside>;
}

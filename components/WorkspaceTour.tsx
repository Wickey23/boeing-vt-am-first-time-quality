"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {TOURS,tourKey,readTourProgress,type TourWorkspace,type TourProgress} from "@/lib/cad-onboarding";
export default function WorkspaceTour({workspace}:{workspace:TourWorkspace}){
 const steps=TOURS[workspace];
 const [ready,setReady]=useState(false),[open,setOpen]=useState(false),[seen,setSeen]=useState(false),[progress,setProgress]=useState<TourProgress>({version:1,index:0,status:"in-progress"}),[message,setMessage]=useState("");
 const launcher=useRef<HTMLButtonElement>(null),heading=useRef<HTMLHeadingElement>(null),highlighted=useRef<Element|null>(null);
 const clearHighlight=()=>{highlighted.current?.classList.remove("oaTourHighlight");highlighted.current=null;};
 useEffect(()=>{try{const raw=localStorage.getItem(tourKey(workspace));if(raw){setProgress(readTourProgress(JSON.parse(raw),workspace));setSeen(true);}}catch{}setReady(true);return clearHighlight;},[workspace]);
 function persist(next:TourProgress){setProgress(next);setSeen(true);try{localStorage.setItem(tourKey(workspace),JSON.stringify(next));}catch{setMessage("Progress could not be saved locally.");}}
 function change(index:number){clearHighlight();setMessage("");persist({version:1,index,status:"in-progress"});}
 function close(status:TourProgress["status"]="in-progress"){clearHighlight();persist({...progress,status});setOpen(false);launcher.current?.focus();}
 function start(){if(progress.status!=="in-progress")change(0);else persist(progress);setOpen(true);}
 useEffect(()=>{if(open)heading.current?.focus();},[open,progress.index]);
 function locate(){
  clearHighlight();const target=document.querySelector(steps[progress.index].target);
  if(!target||!target.getClientRects().length||getComputedStyle(target).visibility==="hidden"){setMessage("This control is not visible in the current layout. Follow the step instructions to reveal it, or continue.");return;}
  target.classList.add("oaTourHighlight");highlighted.current=target;target.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});setMessage("Highlighted the relevant control. Use it when you are ready.");
 }
 const step=steps[progress.index];
 return <>
  <button ref={launcher} type="button" className="oaTourLaunch" aria-label="Open guided walkthrough" onClick={start} disabled={!ready}>{!seen?"New here? Start tour":progress.status==="in-progress"?"Resume tour":"Replay tour"}</button>
  {open&&createPortal(<section role="region" aria-label="Workspace guided walkthrough" className="oaTourPanel" onKeyDown={e=>{e.stopPropagation();if(e.key==="Escape"){e.preventDefault();close();}}}>
   <div className="oaTourTop"><span>GUIDED WALKTHROUGH</span><button type="button" aria-label="Close walkthrough" onClick={()=>close()}>×</button></div>
   <p className="oaTourCount">Step {progress.index+1} of {steps.length}</p>
   <progress max={steps.length} value={progress.index+1} aria-label="Walkthrough progress"/>
   <h2 ref={heading} tabIndex={-1}>{step.title}</h2><p>{step.body}</p>
   {step.tip&&<p className="oaTourTip">{step.tip}</p>}
   <button type="button" onClick={locate}>Highlight control</button>
   {message&&<p role="status">{message}</p>}
   <div className="oaTourNav"><button type="button" disabled={progress.index===0} onClick={()=>change(progress.index-1)}>Back</button><button type="button" onClick={()=>progress.index===steps.length-1?close("completed"):change(progress.index+1)}>{progress.index===steps.length-1?"Finish":"Next"}</button></div>
   <div className="oaTourNav"><button type="button" onClick={()=>change(0)}>Restart</button><button type="button" onClick={()=>close("skipped")}>Skip tour</button></div>
   <small>Explore at your own pace. The walkthrough never changes a document or runs an analysis for you.</small>
  </section>,document.body)}
 </>;
}

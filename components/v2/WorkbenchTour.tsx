"use client";
import {useEffect,useRef,useState} from "react";
import {BookOpen,ChevronLeft,ChevronRight,X} from "lucide-react";
import {TOUR_KEY,TOUR_STEPS,readTourProgress,type TourStep} from "@/lib/workbench-tour";
import "./workbench-tour.css";
import WorkbenchTourCoach,{requestCoach} from "./WorkbenchTourCoach";
import {TOUR_TARGETS} from "@/lib/workbench-tour-targets";

export default function WorkbenchTour({onExplore,onPractice,practiceAvailable}:{onExplore:(step:TourStep)=>void;onPractice:()=>void;practiceAvailable:boolean}){
 const [progress,setProgress]=useState({completed:false,step:0});
 const [loaded,setLoaded]=useState(false);
 const [open,setOpen]=useState(false);
 const modal=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{try{setProgress(readTourProgress(localStorage.getItem(TOUR_KEY)));}catch{}setLoaded(true);},[]);
 useEffect(()=>{if(loaded)try{localStorage.setItem(TOUR_KEY,JSON.stringify(progress));}catch{}},[progress,loaded]);
 useEffect(()=>{const d=modal.current;if(!d)return;if(open&&!d.open)d.showModal();else if(!open&&d.open)d.close();},[open]);
 useEffect(()=>{if(open)heading.current?.focus();},[open,progress.step]);
 const close=()=>{modal.current?.close();setOpen(false);trigger.current?.focus();};
 const step=TOUR_STEPS[progress.step];
 const move=(n:number)=>setProgress(p=>({...p,step:Math.max(0,Math.min(TOUR_STEPS.length-1,n))}));
 const finish=()=>{setProgress({completed:true,step:0});close();};
 return <>
  <button ref={trigger} type="button" className="oaTourTrigger" aria-label="Open feature walkthrough" onClick={()=>setOpen(true)} title="Learn every main engineering feature">
   <BookOpen size={17} aria-hidden="true"/><span>{loaded&&!progress.completed?"Start walkthrough":"Walkthrough"}</span>{loaded&&!progress.completed&&<span className="oaTourNew" aria-hidden="true"/>}
  </button>
  <dialog ref={modal} className="oaTourDialog" aria-labelledby="oa-tour-title" onCancel={e=>{e.preventDefault();close();}} onClose={()=>setOpen(false)}>
   <div className="oaTourTop"><span>ORIENTAI / Feature walkthrough</span><button type="button" aria-label="Close walkthrough" onClick={close}><X size={20}/></button></div>
   <div className="oaTourBody">
    <div className="oaTourProgress"><span>Chapter {progress.step+1} of {TOUR_STEPS.length}</span><progress value={progress.step+1} max={TOUR_STEPS.length} aria-label="Walkthrough progress"/></div>
    <label className="oaTourChapter">Jump to a feature<select aria-label="Jump to walkthrough chapter" value={progress.step} onChange={e=>move(Number(e.target.value))}>{TOUR_STEPS.map((s,i)=><option value={i} key={s.title}>{i+1}. {s.title}</option>)}</select></label>
    <h2 id="oa-tour-title" ref={heading} tabIndex={-1}>{step.title}</h2>
    <p className="oaTourWhere">{step.where}</p><p>{step.purpose}</p>
    <h3>How to use it</h3><ol>{step.instructions.map(s=><li key={s}>{s}</li>)}</ol>
    <div className="oaTourLimit"><strong>Important limitation</strong><p>{step.limit}</p></div>
    {step.practice&&<div className="oaTourPractice"><button type="button" disabled={!practiceAvailable} onClick={()=>{close();onPractice();}}>Load 20 mm practice cube</button><small>{practiceAvailable?"Synthetic geometry only; confirm units before analysis.":"Practice is available only when the workspace is ready and no part is loaded. Your saved study is preserved."}</small></div>}
    {(step.stage||step.href)&&<button type="button" className="oaTourExplore" onClick={()=>{close();onExplore(step);}}>Open this area in the app</button>}
    {TOUR_TARGETS[progress.step]&&<button type="button" className="oaTourExplore" onClick={()=>{close();requestCoach(progress.step);onExplore(step);}}>Practice with highlighted controls</button>}
   </div>
   <footer className="oaTourFooter"><button type="button" onClick={close}>Save & close</button><div><button type="button" disabled={progress.step===0} onClick={()=>move(progress.step-1)}><ChevronLeft size={16}/> Back</button>{progress.step===TOUR_STEPS.length-1?<button type="button" className="oaTourPrimary" onClick={finish}>Finish walkthrough</button>:<button type="button" className="oaTourPrimary" onClick={()=>move(progress.step+1)}>Next <ChevronRight size={16}/></button>}</div></footer>
  </dialog>
  <WorkbenchTourCoach onReturn={chapter=>{move(chapter);setOpen(true);}}/>
 </>;
}

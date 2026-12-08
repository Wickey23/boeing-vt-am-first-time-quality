"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
/** Keep input state and result controls mounted; show only the active page. */
export default function CoreStudyViews({hasResult,resultKey,setup,results}:{hasResult:boolean;resultKey?:unknown;setup:ReactNode;results:ReactNode}){
 const [view,setView]=useState<"settings"|"results">(hasResult?"results":"settings");
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{setView(hasResult?"results":"settings");if(root.current?.getClientRects().length){const p=root.current.closest(".ocPanelBody");if(p&&getComputedStyle(p).overflowY==="auto")p.scrollTop=0;}},[hasResult,resultKey]);
 const current=hasResult?view:"settings";
 function choose(v:"settings"|"results"){setView(v);const p=root.current?.closest(".ocPanelBody");if(p&&getComputedStyle(p).overflowY==="auto")p.scrollTop=0;}
 return <div ref={root} className="ocStudyViews">
 <div className="ocStudyViewSwitch" role="group" aria-label="Study settings and results"><button type="button" aria-pressed={current==="settings"} onClick={()=>choose("settings")}>Settings</button><button type="button" aria-pressed={current==="results"} disabled={!hasResult} onClick={()=>choose("results")}>Results {hasResult?"✓":""}</button><small>{hasResult?"Calculated evidence available":"Review inputs and calculate"}</small></div>
 <div className="ocStudyViewContent" hidden={current!=="settings"}>{setup}</div>
 <div className="ocStudyViewContent" hidden={current!=="results"}>{results}</div>
 </div>;
}

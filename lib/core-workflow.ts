export const CORE_FLOW=[
 {id:"import",step:0,tab:"risks",label:"Import part",instruction:"Choose an STL or the guided failure-risk example."},
 {id:"geometry",step:1,tab:"risks",label:"Verify geometry",instruction:"Check dimensions and mesh integrity, then confirm the physical units."},
 {id:"orientation",step:2,tab:"risks",label:"Compare orientations",instruction:"Run the orientation screening. Compare the original pose with the top feasible pose; choose the pose to study."},
 {id:"risks",step:3,tab:"risks",label:"Risk review",instruction:"Review the automatic findings. Locate the concerning surfaces in 3D before exploring the build."},
 {id:"build",step:3,tab:"layers",label:"Build Simulation",instruction:"Review process assumptions, calculate sampled layers and temperature, then inspect the combined failure assessment. Thermal history is optional."},
 {id:"aerospace",step:3,tab:"aerospace",label:"Thin-wall / structural",instruction:"Check sampled wall thickness, conceptual supports and idealized strip references. These are optional research studies."},
 {id:"service",step:3,tab:"service",label:"Service loads",instruction:"Review the assumed material, fixture and loads before running the optional structural solver."},
 {id:"export",step:4,tab:"risks",label:"Export evidence",instruction:"Review the study coverage and findings, then export the engineering evidence. Unrun studies remain unassessed."},
 {id:"preview",step:5,tab:"risks",label:"Print preview",instruction:"Inspect the final build pose, replay available sampled sections or thermal snapshots, and review outstanding manufacturing concerns. No machine job is generated."}
] as const;
export type FlowId=typeof CORE_FLOW[number]["id"];
export function flowIndex(step:number,tab:string){
 return step===3?tab==="risks"?3:tab==="aerospace"?5:tab==="service"?6:4:step===5?8:step===4?7:Math.min(2,Math.max(0,step));
}
export function flowAvailable(index:number,gates:readonly boolean[]){
 if(index===0)return true;
 if(index===1)return !!gates[0];
 if(index===2)return gates.slice(0,2).every(Boolean);
 if(index>=3&&index<=6)return gates.slice(0,3).every(Boolean);
 return gates.every(Boolean);
}
export function flowNext(index:number,gates:readonly boolean[]){
 const next=index+1;return next<CORE_FLOW.length&&flowAvailable(next,gates)&&(index!==3||gates[3])?CORE_FLOW[next]:null;
}

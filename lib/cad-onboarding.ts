/** Versioned, workspace-specific onboarding. These are instructions, not model mutations. */
export type TourWorkspace="home"|"part"|"multi"|"assembly"|"engineering";
export type TourStep={id:string;title:string;body:string;target:string;tip?:string};
export const TOUR_VERSION=1;
export const TOURS:Record<TourWorkspace,readonly TourStep[]>={
 home:[
  {id:"start",title:"Choose how to begin",body:"Start a guided part review by importing an STL, or use a synthetic benchmark to explore the research workflow without proprietary data.",target:'[aria-label="Start a guided part review"]'},
  {id:"benchmark",title:"Try a research benchmark",body:"The benchmark parts exercise geometric screening. They are synthetic examples, not validated production parts.",target:'[aria-label="Synthetic research benchmark parts"]'},
  {id:"workbench",title:"Open the engineering sandbox",body:"Open the engineering workbench to inspect geometry, context, manufacturing concerns and reports. Part Studio is available there for native CAD creation.",target:'[aria-label="Choose workspace"]'}
 ],
 part:[
  {id:"toolbar",title:"Find modeling commands",body:"Use the command ribbon or its search field. Sketch, extrude, revolve, loft, sweep, holes, bosses, pockets, corners and patterns are supported within the documented geometry limits.",target:'[aria-label="Part Studio commands"]'},
  {id:"tree",title:"Understand the feature tree",body:"Select a feature to edit it. Right-click for context actions. Feature replay loads an earlier dependency prefix as a draft; it does not erase the committed revision.",target:'[aria-label="Feature tree"]',tip:"Expand the feature tree using the header button if it is hidden."},
  {id:"sketch",title:"Sketch and constrain",body:"Choose Edit XY sketch. Use profile or entity sketch mode, draw a supported closed profile and solve constraints before transferring it to a base feature.",target:'[aria-label="Part Studio commands"]',tip:"Use 3D workspace to return to the solid view."},
  {id:"viewport",title:"Inspect and manipulate geometry",body:"Orbit and zoom the model. Dimension handles edit supported extrusion sizes. Mesh selection identifies tessellation entities, not persistent exact CAD faces.",target:'[aria-label="CAD graphics viewport"]'},
  {id:"properties",title:"Edit a feature as a draft",body:"Use the properties panel to change dimensions. Preview changes, then regenerate to commit the verified draft. Cancel restores the focused edit; undo and redo move between committed revisions.",target:'[aria-label="Feature properties"]',tip:"Expand the properties panel if hidden."},
  {id:"ai",title:"Propose changes with the assistant",body:"Open AI design assistant in the properties panel. Try explicit local commands such as set depth to 12 mm. Review before/after changes and load the verified draft, then regenerate. External AI needs configuration and approval.",target:'[aria-label="Feature properties"]',tip:"Return to All properties if a feature is focused."},
  {id:"export",title:"Save and transfer verified geometry",body:"Save the document locally, export STL or editable JSON, or insert the committed revision into Assembly. Analyze current revision opens the engineering workflow. Experimental STEP support is available only in qualified test builds.",target:'[aria-label="Part Studio commands"]'},
  {id:"workspaces",title:"Move between workspaces",body:"Use the workspace tabs for Part Studio, Assembly and Engineering. The header also links to the experimental multi-body workspace. Save unsaved changes before leaving.",target:'[aria-label="CAD document workspaces"]'}
 ],
 multi:[
  {id:"tree",title:"Create separate sketches and bodies",body:"Add a named XY sketch or an independent block. Select one item to inspect or edit. Each body has its own identity and verified geometry.",target:'[aria-label="Multi-body document tree"]'},
  {id:"editor",title:"Generate a linked body",body:"Select a sketch, draw a supported closed profile and create a linked body. Sketch changes mark dependent bodies stale until you regenerate them. Other independent bodies are unaffected.",target:'[aria-label="Multi-body editor"]'},
  {id:"save",title:"Preserve the document",body:"Save locally or export document JSON. Export each verified body separately. Shared-coordinate Boolean operations and combined engineering export are not yet supported.",target:'.cadMultiHeader'}
 ],
 assembly:[
  {id:"insert",title:"Insert component snapshots",body:"Insert editable part JSON or an example block. Components are snapshots of committed parts, not live references. The first component is fixed by default.",target:'[aria-label="Assembly commands"]'},
  {id:"tree",title:"Manage components",body:"Select an instance, fix or unlock it, and remove it only when intended. The tree also lists coordinate mates.",target:'[aria-label="Assembly component tree"]'},
  {id:"mates",title:"Define component relationships",body:"Select an unlocked component and a separate fixed reference. Define local coordinates and a point, axial-frame, revolute or slider mate. Motion joints have explicit travel limits.",target:'[aria-label="Assembly mates"]'},
  {id:"screen",title:"Review placement and motion",body:"Apply a joint pose or regenerate and screen to update the 3D preview and bounding-box interference review. A screened pose is not proof of continuous collision-free motion.",target:'[aria-label="Assembly graphics viewport"]'},
  {id:"save",title:"Save and export the assembly",body:"Save the assembly locally or export its JSON. Screen evidence describes the represented placement, not manufacturing qualification.",target:'[aria-label="Assembly commands"]'}
 ],
 engineering:[
  {id:"stages",title:"Follow the engineering stages",body:"Start with part geometry and unit confirmation, then provide engineering context, review manufacturing concerns and inspect the report. Switch to the guided study layout if stages are hidden.",target:'[aria-label="Assessment stages"]'},
  {id:"active",title:"Review evidence and assumptions",body:"Use the active stage to confirm dimensions, document intended use, materials and constraints. Distinguish known evidence from missing inputs. Do not infer service loads from the STL alone.",target:'[aria-label="Active assessment stage"]'},
  {id:"viewer",title:"Inspect the engineering model",body:"Use the persistent viewer to inspect geometry, orientation, sections and localized screening results. The CAD layout provides additional model-first controls.",target:'[aria-label="Persistent engineering model viewer"]'},
  {id:"action",title:"Run the next appropriate assessment",body:"Follow the recommended workflow action. Review geometric risk evidence, and explicitly approve research model assumptions before running simulations. Unvalidated simulations are not production defect probabilities.",target:'[aria-label="Recommended workflow action"]'},
  {id:"report",title:"Review and export evidence",body:"Open the pre-build assessment report. Retain its evidence, assumptions and limitations for engineering review; a report does not certify manufacturing readiness.",target:'[aria-label="Open pre-build assessment report"]'}
 ]
};
export type TourProgress={version:1;index:number;status:"in-progress"|"completed"|"skipped"};
export const tourKey=(workspace:TourWorkspace)=>"orientai-onboarding-v"+TOUR_VERSION+":"+workspace;
export function readTourProgress(value:unknown,workspace:TourWorkspace):TourProgress{
 const p=value as TourProgress;
 if(p?.version===1&&Number.isInteger(p.index)&&p.index>=0&&p.index<TOURS[workspace].length&&["in-progress","completed","skipped"].includes(p.status))return {version:1,index:p.index,status:p.status};
 return {version:1,index:0,status:"in-progress"};
}

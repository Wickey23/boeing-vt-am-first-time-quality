import {addStudioBody,regenerateStudioBody,saveBooleanFeature,type MultiStudio,type BooleanFeature} from "./cad-multi-studio";
import {planStudioChain} from "./cad-boolean-chain";
import type {ExtrusionEnd} from "./cad-extrusion-end";
import type {FaceTermination} from "./cad-extrusion-target";
import type {ExtrusionOptions} from "./cad-extrusion-draft";
export type ExtrusionOperation="new"|"add"|"remove"|"intersect";
export type ExtrusionCommand={bodyId:string;name:string;depthMm:number;end:ExtrusionEnd;face:FaceTermination|null;options:ExtrusionOptions;operation:ExtrusionOperation;targetId?:string;featureId?:string};
const kinds={add:"union",remove:"subtract",intersect:"intersect"} as const;
/** Prepare the body and the feature together. A rejected plan never mutates the
 * source document. Definitions are not evidence of a completed kernel result. */
export function applyStudioExtrusion(doc:MultiStudio,command:ExtrusionCommand){
 const c=command;
 if(!["new","add","remove","intersect"].includes(c.operation))throw Error("Unknown extrusion operation.");
 const next=regenerateStudioBody(doc,c.bodyId,c.name,c.depthMm,c.end,c.face,c.options);
 if(c.operation==="new")return {doc:next,feature:null,plan:null};
 if(!c.targetId||c.targetId===c.bodyId||!c.featureId)throw Error("Choose a distinct extrusion operation target.");
 if(doc.booleans?.some(f=>f.id===c.featureId))throw Error("Extrusion operation feature ID already exists.");
 const kind=kinds[c.operation],name=(c.operation==="add"?"Add":c.operation==="remove"?"Remove":"Intersect")+" extrusion "+c.name;
 const feature: BooleanFeature={id:c.featureId,name:name.slice(0,80),kind,target:c.targetId,tool:c.bodyId};
 const plan=planStudioChain(next,kind,feature.target,feature.tool);
 return {doc:saveBooleanFeature(next,feature),feature,plan};
}

/** Create a linked tool and apply its end conditions/operation as one immutable
 * transaction. The initial positive-depth seed is never published separately. */
export function createStudioExtrusion(doc:MultiStudio,sketchId:string,command:ExtrusionCommand){
 if(!doc.sketches.some(s=>s.id===sketchId))throw Error("Choose an existing sketch.");
 if(doc.bodies.some(b=>b.id===command.bodyId))throw Error("Extrusion body ID already exists.");
 const seed=addStudioBody(doc,command.bodyId,command.name,command.face?8:command.depthMm,sketchId);
 return applyStudioExtrusion(seed,command);
}

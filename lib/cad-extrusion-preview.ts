import {applyStudioExtrusion,createStudioExtrusion,type ExtrusionCommand} from "./cad-extrusion-operation";
import {prepareMultiScene} from "./cad-multi-scene";
import {edgeTreatmentPart} from "./cad-edge-treatment";
import {extrusionGeometryPart} from "./cad-extrusion-draft";
import {cadPartMetrics} from "./native-cad-part";
import type {MultiStudio} from "./cad-multi-studio";
import {extrusionInterval} from "./cad-extrusion-end";
export function prepareExtrusionPreview(doc:MultiStudio,command:ExtrusionCommand,sketchId?:string){
 const applied=sketchId?createStudioExtrusion(doc,sketchId,command):applyStudioExtrusion(doc,command);
 const b=applied.doc.bodies.find(b=>b.id===command.bodyId);
 if(!b)throw Error("Draft body missing.");
 const scene=prepareMultiScene(applied.doc),mesh=scene.components.find(c=>c.id===b.id);
 if(!mesh)throw Error(scene.withheld.find(w=>w.id===b.id)?.reason??"Draft geometry could not be verified.");
 return {mesh:{...mesh,id:"@draft-preview",preview:true},interval:extrusionInterval(b.part.depthMm,b.extrusionEnd,b.extrusionOptions?.startOffsetMm),volumeMm3:cadPartMetrics(edgeTreatmentPart(extrusionGeometryPart(b.part,b.extrusionEnd,b.extrusionOptions),b.edgeTreatment)).volumeMm3,expectedResultVolumeMm3:applied.plan?.expectedVolumeMm3??null};
}

import {DEFAULT_CAD_PART,validateCadPart,type CadPart} from "./native-cad-part";
export type CadProposal={part:CadPart|null;message:string};
export function validateCadProposal(value:unknown):CadProposal{
 if(!value||typeof value!=="object")throw Error("Invalid CAD proposal.");
 const v=value as CadProposal;
 if(typeof v.message!=="string"||!v.message.trim()||v.message.length>1500)throw Error("Invalid proposal explanation.");
 return {message:v.message,part:v.part===null?null:validateCadPart(v.part)};
}
/** Offline command grammar. Deliberately limited; never guesses missing dimensions. */
export function localCadProposal(prompt:string,current:CadPart):CadProposal{
 const q=prompt.trim().toLowerCase();
 const rectangle=q.match(/^(?:make |create )?(?:a )?(?:rectangular plate|rectangle|plate)\s+(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm(?:\s+with\s+(?:a\s+)?(\d+(?:\.\d+)?)\s*mm\s+(?:centered\s+)?(?:through[- ]?)?hole)?[.!]?$/);
 const circle=q.match(/^(?:make |create )?(?:a )?(?:circle|cylinder|disc|disk)\s+(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*mm(?:\s+with\s+(?:a\s+)?(\d+(?:\.\d+)?)\s*mm\s+(?:centered\s+)?(?:through[- ]?)?hole)?[.!]?$/);
 const edit=q.match(/^(?:set|change)\s+(width|length|diameter|depth|thickness|hole diameter)\s+to\s+(\d+(?:\.\d+)?)\s*mm[.!]?$/);
 const addHole=q.match(/^add (?:a )?(\d+(?:\.\d+)?) mm (?:through[- ]?)?hole at x\s*(-?\d+(?:\.\d+)?)\s*(?:,\s*)?y\s*(-?\d+(?:\.\d+)?)\s*mm[.!]?$/);
 let part:CadPart;
 if(rectangle)part={...DEFAULT_CAD_PART,name:"Rectangular plate",widthMm:Number(rectangle[1]),lengthMm:Number(rectangle[2]),depthMm:Number(rectangle[3]),holeDiameterMm:Number(rectangle[4]??0)};
 else if(circle)part={...DEFAULT_CAD_PART,name:"Circular part",profile:"circle",diameterMm:Number(circle[1]),depthMm:Number(circle[2]),holeDiameterMm:Number(circle[3]??0)};
 else if(addHole){
  if(current.profile==="revolve"||current.profile==="loft"||current.profile==="sweep")return {part:null,message:"This operation is unavailable for radial, loft or sweep definitions. Edit the defining sections instead."};
  const ids=new Set((current.holes??[]).map(h=>h.id));let i=1;while(ids.has("hole-"+i))i++;
  part={...current,holes:[...(current.holes??[]),{id:"hole-"+i,diameterMm:Number(addHole[1]),xMm:Number(addHole[2]),yMm:Number(addHole[3])}]};
 }
 else if(edit){
  if(current.profile==="revolve"||current.profile==="loft"||current.profile==="sweep")return {part:null,message:"Edit the defining radial, loft or sweep parameters instead of inactive extrusion dimensions."};
  const keys={width:"widthMm",length:"lengthMm",diameter:"diameterMm",depth:"depthMm",thickness:"depthMm","hole diameter":"holeDiameterMm"} as const;
  const key=keys[edit[1] as keyof typeof keys];
  if((current.profile==="circle"&&(key==="widthMm"||key==="lengthMm"))||(current.profile==="rectangle"&&key==="diameterMm")||(current.profile==="polygon"&&["widthMm","lengthMm","diameterMm"].includes(key)))return {part:null,message:"That dimension does not apply to the current sketch profile."};
  part={...current,[key]:Number(edit[2])};
 }else return {part:null,message:"Offline commands support a plate 40 x 30 x 8 mm, cylinder 30 x 10 mm, or set depth to 12 mm. Append with a 5 mm centered hole to a creation command. To add a positioned hole, use: add a 5 mm hole at x 10 y -8 mm. Other requests require more capable modeling tools or the optional OpenAI connection."};
 return {part:validateCadPart(part),message:"Proposed editable geometry in millimeters. Review the dimensions and regenerate the part to apply it."};
}

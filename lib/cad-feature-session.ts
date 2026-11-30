import type {CadPart} from "./native-cad-part";

export type FeatureFocus="cad-profile"|"cad-holes"|"cad-surface"|"cad-corners"|"cad-patterns";
export const FEATURE_TITLES:Record<FeatureFocus,string>={"cad-profile":"Base feature","cad-holes":"Hole","cad-surface":"Boss / pocket","cad-corners":"Fillet / chamfer","cad-patterns":"Pattern"};
export type FeatureSnapshot={draft:CadPart;preview:boolean;sketch:boolean};
export type FeatureSession={id:FeatureFocus;baseline:FeatureSnapshot};
export function hasDraftChanges(a:CadPart,b:CadPart):boolean{return JSON.stringify(a)!==JSON.stringify(b);}
export function beginFeatureSession(id:FeatureFocus,snapshot:FeatureSnapshot):FeatureSession{
 return {id,baseline:structuredClone(snapshot)};
}
export function featureSessionChanged(session:FeatureSession|null,draft:CadPart):boolean{
 return !!session&&hasDraftChanges(session.baseline.draft,draft);
}
export function cancelFeatureSession(session:FeatureSession):FeatureSnapshot{
 return structuredClone(session.baseline);
}
/** Validate before returning new history. A failure leaves the existing history untouched. */
export function commitFeatureDraft(history:readonly CadPart[],index:number,draft:CadPart,validate:(part:CadPart)=>CadPart,verify:(part:CadPart)=>unknown){
 if(!Number.isInteger(index)||index<0||index>=history.length)throw Error("Invalid revision index.");
 if(!hasDraftChanges(history[index],draft))return null;
 const part=validate(draft);
 verify(part);
 const next=[...history.slice(0,index+1),part].slice(-100);
 return {part,history:next,index:next.length-1};
}

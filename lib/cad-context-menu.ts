import {PART_COMMANDS,runPartCommand,type PartCommandBindings,type PartCommandId} from "./cad-command-registry";
export type ContextAction={id:string;label:string;disabled?:boolean;run:()=>void};
export type FeatureMenuKind="base"|"hole"|"surface"|"corner"|"pattern";
const commands:Record<FeatureMenuKind,PartCommandId>={base:"extrude",hole:"hole",surface:"surface",corner:"corners",pattern:"pattern"};
export function commandContextActions(ids:readonly PartCommandId[],bindings:PartCommandBindings):ContextAction[]{
 return ids.map(id=>({id,label:bindings[id].label??PART_COMMANDS.find(c=>c.id===id)!.label,disabled:bindings[id].disabled,run:()=>{runPartCommand(id,bindings);}}));
}
export function featureContextActions(kind:FeatureMenuKind,bindings:PartCommandBindings,actions?:{id:string;suppressed:boolean;disabled:boolean;toggle:()=>void;remove:()=>void}):ContextAction[]{
 const edit=commandContextActions([commands[kind]],bindings).map(a=>({...a,label:"Edit "+(kind==="base"?"base feature":kind==="surface"?"boss / pocket":kind)}));
 if(!actions)return edit;
 return [...edit,{id:"toggle:"+actions.id,label:actions.suppressed?"Restore feature":"Suppress feature",disabled:actions.disabled,run:actions.toggle},{id:"remove:"+actions.id,label:"Delete feature",disabled:actions.disabled,run:actions.remove}];
}
export const WORKSPACE_CONTEXT_COMMANDS:readonly PartCommandId[]=["sketch","extrude","hole","surface","corners","pattern","regenerate","undo","redo","save"];

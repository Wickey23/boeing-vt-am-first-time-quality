import {PART_COMMANDS, type PartCommandId,type PartCommandBindings} from "./cad-command-registry";
export type ShortcutAction=PartCommandId|"search"|"help"|"cancel-focus"|"select-toggle"|"select-surface"|"select-edge"|"select-vertex"|"select-clear";
export type Shortcut={action:ShortcutAction;key:string;primary?:boolean;shift?:boolean;label:string;scope:"studio"|"selection"};
export const CAD_SHORTCUTS:readonly Shortcut[]=[
 {action:"search",key:"/",label:"Search CAD commands",scope:"studio"},
 {action:"help",key:"?",label:"Keyboard shortcut reference",scope:"studio"},
 {action:"sketch",key:"k",label:"Toggle XY sketch",scope:"studio"},
 {action:"extrude",key:"e",label:"Extrude",scope:"studio"},
 {action:"hole",key:"h",label:"Hole",scope:"studio"},
 {action:"surface",key:"b",label:"Boss / pocket",scope:"studio"},
 {action:"corners",key:"f",label:"Fillet / chamfer",scope:"studio"},
 {action:"pattern",key:"p",label:"Pattern",scope:"studio"},
 {action:"regenerate",key:"Enter",primary:true,label:"Regenerate draft",scope:"studio"},
 {action:"undo",key:"z",primary:true,label:"Undo committed revision",scope:"studio"},
 {action:"redo",key:"z",primary:true,shift:true,label:"Redo committed revision",scope:"studio"},
 {action:"redo",key:"y",primary:true,label:"Redo committed revision",scope:"studio"},
 {action:"save",key:"s",primary:true,label:"Save part",scope:"studio"},
 {action:"cancel-focus",key:"Escape",label:"Cancel focused feature edits",scope:"studio"},
 {action:"select-toggle",key:"v",label:"Toggle mesh selection",scope:"selection"},
 {action:"select-surface",key:"1",label:"Mesh triangle filter",scope:"selection"},
 {action:"select-edge",key:"2",label:"Mesh edge filter",scope:"selection"},
 {action:"select-vertex",key:"3",label:"Mesh vertex filter",scope:"selection"},
 {action:"select-clear",key:"Escape",label:"Clear mesh selection",scope:"selection"}
];
type KeyInput={key:string;ctrlKey:boolean;metaKey:boolean;altKey:boolean;shiftKey:boolean;repeat?:boolean;isComposing?:boolean;defaultPrevented?:boolean};
export function matchCadShortcut(e:KeyInput,scope:Shortcut["scope"],editing=false):Shortcut|undefined{
 if(editing||e.defaultPrevented||e.isComposing||e.repeat||e.altKey||(e.ctrlKey&&e.metaKey))return;
 const key=e.key==="/"&&e.shiftKey?"?":e.key.length===1?e.key.toLowerCase():e.key;
 return CAD_SHORTCUTS.find(s=>s.scope===scope&&s.key===key&&!!s.primary===(e.ctrlKey||e.metaKey)&&(s.key==="?"||!!s.shift===e.shiftKey));
}
export function shortcutLabel(s:Shortcut){return [s.primary?"Ctrl/Cmd":"",s.shift?"Shift":"",s.key.length===1?s.key.toUpperCase():s.key].filter(Boolean).join(" + ");}
export function searchCadShortcuts(query:string){const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);return CAD_SHORTCUTS.filter(s=>terms.every(t=>[s.label,s.action,shortcutLabel(s),s.scope].join(" ").toLowerCase().includes(t)));}
export function shortcutEnabled(s:Shortcut,bindings:PartCommandBindings):boolean{
 return !PART_COMMANDS.some(c=>c.id===s.action)||!bindings[s.action as PartCommandId].disabled;
}
export function isCadCommandAction(action:ShortcutAction):action is PartCommandId{return PART_COMMANDS.some(c=>c.id===action);}

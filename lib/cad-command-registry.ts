/** Stable command identifiers shared by CAD UI surfaces. Only implemented actions belong here. */
export const PART_COMMANDS = [
 {id:"regenerate",label:"Regenerate",group:"commit",aliases:"apply commit rebuild update"},
 {id:"sketch",label:"Edit XY sketch",group:"model",aliases:"draw 2d profile rectangle circle polygon 3d workspace"},
 {id:"extrude",label:"Extrude",group:"model",aliases:"depth solid base"},
 {id:"revolve",label:"Revolve",group:"model",aliases:"rotate radial shaft"},
 {id:"loft",label:"Loft",group:"model",aliases:"sections transition"},
 {id:"sweep",label:"Sweep",group:"model",aliases:"path pipe"},
 {id:"hole",label:"Hole",group:"model",aliases:"drill bore through"},
 {id:"surface",label:"Boss / pocket",group:"model",aliases:"add cut blind circular"},
 {id:"corners",label:"Fillet / chamfer",group:"model",aliases:"round bevel corner"},
 {id:"pattern",label:"Pattern",group:"model",aliases:"linear circular mirror repeat"},
 {id:"undo",label:"Undo",group:"document",aliases:"previous revision"},
 {id:"redo",label:"Redo",group:"document",aliases:"next revision"},
 {id:"save",label:"Save part",group:"document",aliases:"persist local document"},
 {id:"export-stl",label:"Export STL",group:"document",aliases:"download mesh triangle"},
 {id:"export-editable",label:"Export editable part",group:"document",aliases:"download json native cad"},
 {id:"open",label:"Open editable part",group:"document",aliases:"import json native cad"},
 {id:"assembly",label:"Insert revision into assembly",group:"document",aliases:"component handoff"},
 {id:"analyze",label:"Analyze current revision",group:"document",aliases:"engineering lpbf manufacturing preflight"}
] as const;

export type PartCommand = (typeof PART_COMMANDS)[number];
export type PartCommandId = PartCommand["id"];
export type CommandBinding = {run:()=>void; disabled?:boolean; pressed?:boolean; label?:string};
export type PartCommandBindings = Record<PartCommandId,CommandBinding>;

export function searchPartCommands(query:string,bindings?:PartCommandBindings):PartCommand[]{
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return PART_COMMANDS.filter(command=>{
  const haystack=[command.id,command.label,command.aliases,bindings?.[command.id].label].join(" ").toLowerCase();
  return terms.every(term=>haystack.includes(term));
 });
}

/** Dispatch always rechecks current availability, including keyboard invocations. */
export function runPartCommand(id:PartCommandId,bindings:PartCommandBindings):boolean{
 const binding=bindings[id];
 if(!binding||binding.disabled)return false;
 binding.run();
 return true;
}

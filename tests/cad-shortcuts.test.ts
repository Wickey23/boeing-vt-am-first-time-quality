import {test} from "node:test";
import assert from "node:assert/strict";
import {matchCadShortcut,searchCadShortcuts,shortcutLabel,CAD_SHORTCUTS} from "../lib/cad-shortcuts";
const key=(key:string,patch:Partial<Parameters<typeof matchCadShortcut>[0]>={})=>({key,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,...patch});
test("shortcut matching distinguishes platform modifiers and scope",()=>{
 assert.equal(matchCadShortcut(key("h"),"studio")?.action,"hole");
 assert.equal(matchCadShortcut(key("z",{ctrlKey:true}),"studio")?.action,"undo");
 assert.equal(matchCadShortcut(key("Z",{metaKey:true,shiftKey:true}),"studio")?.action,"redo");
 assert.equal(matchCadShortcut(key("2"),"selection")?.action,"select-edge");
 assert.equal(matchCadShortcut(key("2"),"studio"),undefined);
 assert.equal(matchCadShortcut(key("?",{shiftKey:true}),"studio")?.action,"help");
});
test("typing, repeats, composition, browser modifiers and handled events are protected",()=>{
 assert.equal(matchCadShortcut(key("h"),"studio",true),undefined);
 for(const patch of [{repeat:true},{isComposing:true},{altKey:true},{defaultPrevented:true},{ctrlKey:true,metaKey:true},{shiftKey:true}])assert.equal(matchCadShortcut(key("h",patch),"studio"),undefined);
});
test("reference search and displayed keys come from the matching registry",()=>{
 assert.ok(searchCadShortcuts("redo ctrl").length===2);
 assert.equal(searchCadShortcuts("no match").length,0);
 assert.equal(shortcutLabel(CAD_SHORTCUTS.find(s=>s.action==="regenerate")!),"Ctrl/Cmd + Enter");
});

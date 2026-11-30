import {test} from "node:test";
import assert from "node:assert/strict";
import {PART_COMMANDS,type PartCommandBindings} from "../lib/cad-command-registry";
import {commandContextActions,featureContextActions} from "../lib/cad-context-menu";
test("context commands reuse current registry guards",()=>{
 const calls:string[]=[];
 const bindings=Object.fromEntries(PART_COMMANDS.map(c=>[c.id,{run:()=>{calls.push(c.id);},disabled:c.id==="undo"}])) as unknown as PartCommandBindings;
 const [undo,hole]=commandContextActions(["undo","hole"],bindings);
 assert.equal(undo.disabled,true);undo.run();hole.run();assert.deepEqual(calls,["hole"]);
});
test("feature menu exposes only supported feature actions",()=>{
 const bindings=Object.fromEntries(PART_COMMANDS.map(c=>[c.id,{run:()=>{}}])) as unknown as PartCommandBindings;
 assert.deepEqual(featureContextActions("base",bindings).map(a=>a.id),["extrude"]);
 const actions=featureContextActions("hole",bindings,{id:"h",suppressed:true,disabled:true,toggle:()=>{},remove:()=>{}});
 assert.equal(actions[1].label,"Restore feature");assert.equal(actions[1].disabled,true);assert.equal(actions[2].disabled,true);
});

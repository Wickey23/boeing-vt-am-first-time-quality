import {test} from "node:test";
import assert from "node:assert/strict";
import {PART_COMMANDS,searchPartCommands,runPartCommand,type PartCommandBindings} from "../lib/cad-command-registry";

test("registry has unique stable IDs and exposes only known commands",()=>{
 assert.equal(new Set(PART_COMMANDS.map(c=>c.id)).size,PART_COMMANDS.length);
 assert.deepEqual(searchPartCommands(""),[...PART_COMMANDS]);
 assert.deepEqual(searchPartCommands("not-a-cad-command"),[]);
 assert.equal(searchPartCommands("STEP").length,0);
});
test("search is case insensitive, tokenized and supports aliases",()=>{
 assert.deepEqual(searchPartCommands("  DRILL ").map(c=>c.id),["hole"]);
 assert.deepEqual(searchPartCommands("export mesh").map(c=>c.id),["export-stl"]);
 assert.deepEqual(searchPartCommands("bevel").map(c=>c.id),["corners"]);
});
test("dispatch respects disabled state and current dynamic labels",()=>{
 let calls=0;
 const bindings=Object.fromEntries(PART_COMMANDS.map(c=>[c.id,{run:()=>{calls++;}}])) as PartCommandBindings;
 bindings.hole.disabled=true;
 assert.equal(runPartCommand("hole",bindings),false);
 assert.equal(calls,0);
 assert.equal(runPartCommand("extrude",bindings),true);
 assert.equal(calls,1);
 bindings.sketch.label="Return to model";
 assert.deepEqual(searchPartCommands("return model",bindings).map(c=>c.id),["sketch"]);
});

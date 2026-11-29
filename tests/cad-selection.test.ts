import {test} from "node:test";
import assert from "node:assert/strict";
import {meshEntityKey,emptyMeshSelection,toggleMeshSelection,MAX_MESH_SELECTIONS} from "../lib/cad-selection";
import type {MeshPick} from "../lib/cad-mesh-measurement";
const a={x:0,y:0,z:0},b={x:10,y:0,z:0},c={x:0,y:10,z:0},d={x:0,y:-10,z:0};
test("triangle keys are scoped to triangle identity",()=>{
 assert.equal(meshEntityKey(1,a,[a,b,c],"surface"),"triangle:1");
 assert.notEqual(meshEntityKey(1,a,[a,b,c],"surface"),meshEntityKey(2,a,[a,b,c],"surface"));
});
test("shared vertices and reversed edges resolve to the same mesh entity",()=>{
 assert.equal(meshEntityKey(1,a,[a,b,c],"vertex"),meshEntityKey(2,a,[b,a,d],"vertex"));
 assert.equal(meshEntityKey(1,{x:2,y:0,z:0},[a,b,c],"edge"),meshEntityKey(2,{x:8,y:0,z:0},[b,a,d],"edge"));
 assert.equal(meshEntityKey(-1,a,[a,b,c],"edge"),null);
});
const pick=(triangle:number):MeshPick=>({triangle,point:a,normal:{x:0,y:0,z:1},areaMm2:50,mode:"surface",entityKey:"triangle:"+triangle});
test("selection toggles without mutating and rejects stale mesh or filter",()=>{
 const empty=emptyMeshSelection("revision-a");
 const one=toggleMeshSelection(empty,"revision-a",pick(1));
 assert.equal(empty.picks.length,0);
 assert.equal(one.picks.length,1);
 assert.equal(toggleMeshSelection(one,"revision-a",pick(1)).picks.length,0);
 assert.equal(toggleMeshSelection(one,"revision-b",pick(2)),one);
 assert.equal(toggleMeshSelection(one,"revision-a",{...pick(2),mode:"edge"}),one);
 assert.equal(emptyMeshSelection("revision-b").picks.length,0);
});
test("selection count is bounded",()=>{
 let state=emptyMeshSelection("mesh");
 for(let i=0;i<MAX_MESH_SELECTIONS+1;i++)state=toggleMeshSelection(state,"mesh",pick(i));
 assert.equal(state.picks.length,MAX_MESH_SELECTIONS);
 assert.equal(toggleMeshSelection(state,"mesh",pick(0)).picks.length,MAX_MESH_SELECTIONS-1);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,setIndependentBodyReference,saveBooleanFeature,removeBooleanFeature,regenerateStudioBody} from "../lib/cad-multi-studio";
import {prepareMultiScene,withBooleanResults,currentBooleanResults,savedBooleanSignature,visibleMultiScene,type SceneBooleanResult} from "../lib/cad-multi-scene";
import {principalReference} from "../lib/cad-reference-plane";
function setup(){
 let d=addStudioBody(EMPTY_MULTI,"a","Target",8);d=addStudioBody(d,"b","Tool",8);d=setIndependentBodyReference(d,"b",principalReference("XY",[0,0,4]));
 d=saveBooleanFeature(d,{id:"f",name:"Cut",kind:"subtract",target:"a",tool:"b"});
 // Generate the actual verified rectangular remainder (40 x 30 x 4)
 // through the independent mesh path as a session-preview test fixture.
 const fixture=prepareMultiScene(addStudioBody(EMPTY_MULTI,"fixture","Remainder",4)).components[0];
 const r:SceneBooleanResult={featureId:"f",signature:savedBooleanSignature(d,"f")!,preview:{positions:new Float32Array(fixture.positions),bounds:fixture.bounds,triangles:fixture.triangles}};
 return {d,r};
}
test("saved verified Boolean joins shared coordinates, can isolate and retains source bodies",()=>{
 const {d,r}=setup(),s=withBooleanResults(d,prepareMultiScene(d),[r]);
 assert.deepEqual(s.components.map(x=>x.id),["a","b","f"]);
 const isolated=visibleMultiScene(s,[],"f");assert.deepEqual(isolated.components.map(x=>x.id),["f"]);assert.deepEqual(isolated.bounds,{min:[-20,-15,0],max:[20,15,4]});
 assert.equal(d.bodies.length,2);assert.deepEqual(visibleMultiScene(s,["f"],null).components.map(x=>x.id),["a","b"]);
});
test("editing any dependency or deleting the definition immediately withholds old result",()=>{
 const {d,r}=setup();const edited=regenerateStudioBody(d,"b","Tool",6);
 assert.equal(currentBooleanResults(edited,[r]).length,0);
 assert.deepEqual(withBooleanResults(edited,prepareMultiScene(edited),[r]).components.map(x=>x.id),["a","b"]);
 const deleted=removeBooleanFeature(d,"f");assert.equal(savedBooleanSignature(deleted,"f"),null);
 assert.equal(withBooleanResults(deleted,prepareMultiScene(deleted),[r]).components.length,2);
});

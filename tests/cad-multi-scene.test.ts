import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,setIndependentBodyReference,addNamedSketch,updateNamedSketch} from "../lib/cad-multi-studio";
import {prepareMultiScene,visibleMultiScene} from "../lib/cad-multi-scene";
import {principalReference} from "../lib/cad-reference-plane";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
test("shared scene preserves body coordinates, identity and stable colors",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","A",8);d=addStudioBody(d,"b","B",8);d=setIndependentBodyReference(d,"b",principalReference("XY",[100,0,0]));
 const scene=prepareMultiScene(d);assert.equal(scene.components.length,2);assert.equal(scene.withheld.length,0);
 assert.deepEqual(scene.bounds?.min,[-20,-15,0]);assert.deepEqual(scene.bounds?.max,[120,15,8]);
 const hidden=visibleMultiScene(scene,["a"],null);assert.deepEqual(hidden.components.map(c=>c.id),["b"]);assert.equal(hidden.components[0].colorIndex,1);assert.equal(hidden.bounds?.min[0],80);
 const isolated=visibleMultiScene(scene,["b"],"b");assert.equal(isolated.components.length,1);assert.equal(isolated.components[0].id,"b");assert.equal(scene.components.length,2);
});
test("stale linked bodies withheld while unrelated bodies remain visible",()=>{
 let d=addNamedSketch(EMPTY_MULTI,"s","Sketch");const geometry={...EMPTY_SKETCH,entities:[{id:"c",kind:"circle" as const,construction:false,center:{x:0,y:0},radius:5}]};
 d=updateNamedSketch(d,"s",geometry,[]);d=addStudioBody(d,"a","Linked",8,"s");d=addStudioBody(d,"b","Independent",8);
 assert.throws(()=>setIndependentBodyReference(d,"a",principalReference("XY",[10,0,0])),/source sketch/);
 d=updateNamedSketch(d,"s",geometry,[]);const scene=prepareMultiScene(d);
 assert.deepEqual(scene.components.map(c=>c.id),["b"]);assert.equal(scene.withheld[0].id,"a");assert.match(scene.withheld[0].reason,/regenerate/i);
});

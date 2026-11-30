import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody} from "../lib/cad-multi-studio";
import {prepareExtrusionPreview} from "../lib/cad-extrusion-preview";
import {prepareMultiScene,withExtrusionPreview} from "../lib/cad-multi-scene";
import type {ExtrusionCommand} from "../lib/cad-extrusion-operation";
const command:ExtrusionCommand={bodyId:"a",name:"Block",depthMm:12,end:{kind:"symmetric"},face:null,options:{startOffsetMm:2,draftDeg:0},operation:"new"};
test("draft geometry uses real end conditions and leaves committed document intact",()=>{
 const d=addStudioBody(EMPTY_MULTI,"a","Block",8),before=JSON.stringify(d),scene=prepareMultiScene(d);
 const p=prepareExtrusionPreview(d,command);
 assert.deepEqual(p.interval,[-4,8]);assert.equal(p.volumeMm3,14400);
 const shown=withExtrusionPreview(scene,p.mesh,"a");
 assert.deepEqual(shown.components.map(c=>c.id),["@draft-preview"]);assert.equal(shown.components[0].preview,true);
 assert.deepEqual(shown.bounds,{min:[-20,-15,-4],max:[20,15,8]});
 assert.deepEqual(scene.bounds,{min:[-20,-15,0],max:[20,15,8]});assert.equal(JSON.stringify(d),before);
 assert.throws(()=>prepareExtrusionPreview(d,{...command,depthMm:0}));
});
test("Boolean draft exposes only the tool mesh and separate expected result volume",()=>{
 let d=addStudioBody(EMPTY_MULTI,"a","Block",8);d=addStudioBody(d,"b","Target",8);
 const p=prepareExtrusionPreview(d,{...command,depthMm:8,end:{kind:"forward"},options:{startOffsetMm:4,draftDeg:0},operation:"remove",targetId:"b",featureId:"draft"});
 assert.equal(p.volumeMm3,9600);assert.equal(p.expectedResultVolumeMm3,4800);assert.equal(d.booleans,undefined);
});

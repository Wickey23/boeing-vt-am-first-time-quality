import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,regenerateStudioBody,setIndependentBodyReference,readMultiStudio,linkedBodyStatus,verifyStudioBody,removeStudioItem} from "../lib/cad-multi-studio";
import {principalReference} from "../lib/cad-reference-plane";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
function setup(){let d=addStudioBody(EMPTY_MULTI,"a","Source",8);d=addStudioBody(d,"b","Target",8);return setIndependentBodyReference(d,"b",principalReference("XY",[0,0,20]));}
test("up-to-face persists exact depth and invalidates when target moves",()=>{
 let d=setup();d=regenerateStudioBody(d,"a","Source",8,{kind:"forward"},{targetId:"b",face:"start",offsetMm:-2});
 assert.equal(d.bodies[0].part.depthMm,18);assert.equal(linkedBodyStatus(d,d.bodies[0]),"current");
 assert.deepEqual(primitiveForBody(d,d.bodies[0]),{kind:"box",min:[-20,-15,0],max:[20,15,18]});
 d=readMultiStudio(JSON.parse(JSON.stringify(d)));d=setIndependentBodyReference(d,"b",principalReference("XY",[0,0,25]));
 assert.equal(linkedBodyStatus(d,d.bodies[0]),"stale");assert.throws(()=>verifyStudioBody(d,"a"),/stale/);
 d=regenerateStudioBody(d,"a","Source",18);assert.equal(d.bodies[0].part.depthMm,23);assert.equal(verifyStudioBody(d,"a").verification.pass,true);
 assert.throws(()=>removeStudioItem(d,"b"),/dependent face/);
});
test("target end face, finite footprint and plane orientation are checked",()=>{
 let d=setup();const end={targetId:"b",face:"end" as const,offsetMm:0};
 d=regenerateStudioBody(d,"a","Source",8,{kind:"forward"},end);assert.equal(d.bodies[0].part.depthMm,28);
 const shifted=setIndependentBodyReference(setup(),"b",principalReference("XY",[1,0,20]));
 assert.throws(()=>regenerateStudioBody(shifted,"a","Source",8,{kind:"forward"},end),/finite face/);
 const tilted=setIndependentBodyReference(setup(),"b",principalReference("XZ",[0,0,20]));
 assert.throws(()=>regenerateStudioBody(tilted,"a","Source",8,{kind:"forward"},end),/parallel/);
 assert.throws(()=>regenerateStudioBody(d,"b","Target",8,{kind:"forward"},{targetId:"a",face:"end",offsetMm:0}),/cycle/);
});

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

test("up-to-next and through-all resolve near and far end faces with explicit target scope",()=>{
 let d=setup();d=regenerateStudioBody(d,"a","Source",8,{kind:"forward"},{targetId:"b",face:"end",offsetMm:0,mode:"up-to-next"});
 assert.equal(d.bodies[0].part.depthMm,20);assert.equal(d.bodies[0].faceTermination?.mode,"up-to-next");
 d=regenerateStudioBody(d,"a","Source",20,{kind:"forward"},{targetId:"b",face:"start",offsetMm:.1,mode:"through-all"});
 assert.equal(d.bodies[0].part.depthMm,28.1);
 d=readMultiStudio(JSON.parse(JSON.stringify(d)));d=regenerateStudioBody(d,"b","Target",12);
 assert.equal(linkedBodyStatus(d,d.bodies[0]),"stale");d=regenerateStudioBody(d,"a","Source",28.1);
 assert.equal(d.bodies[0].part.depthMm,32.1);assert.equal(d.bodies[0].faceTermination?.mode,"through-all");
 assert.equal(verifyStudioBody(d,"a").verification.pass,true);
});
test("reverse target normal resolves near/far geometrically rather than by cap label",()=>{
 let d=setup();d=setIndependentBodyReference(d,"b",{kind:"custom",originMm:[0,0,28],rotationDeg:[180,0,0]});
 d=regenerateStudioBody(d,"a","Source",8,{kind:"forward"},{targetId:"b",face:"start",offsetMm:0,mode:"up-to-next"});
 assert.ok(Math.abs(d.bodies[0].part.depthMm-20)<1e-8);
 d=regenerateStudioBody(d,"a","Source",20,{kind:"forward"},{targetId:"b",face:"end",offsetMm:.2,mode:"through-all"});
 assert.ok(Math.abs(d.bodies[0].part.depthMm-28.2)<1e-8);
});
test("target modes reject unsafe clearance and targets straddling the sketch",()=>{
 const d=setup(),end={targetId:"b",face:"start" as const,mode:"through-all" as const,offsetMm:0};
 assert.throws(()=>regenerateStudioBody(d,"a","Source",8,{kind:"forward"},end),/positive clearance/);
 assert.throws(()=>regenerateStudioBody(d,"a","Source",8,{kind:"forward"},{...end,mode:"up-to-next",offsetMm:1}),/without an offset/);
 const straddle=setIndependentBodyReference(d,"b",principalReference("XY",[0,0,-4]));
 assert.throws(()=>regenerateStudioBody(straddle,"a","Source",8,{kind:"forward"},{...end,offsetMm:.1}),/ahead of the sketch/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,addNamedSketch,updateNamedSketch,readMultiStudio,linkedBodyStatus,verifyStudioBody} from "../lib/cad-multi-studio";
import {createStudioExtrusion,type ExtrusionCommand} from "../lib/cad-extrusion-operation";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
import {primitiveForBody} from "../lib/cad-boolean-primitives";
function setup(){
 let d=addStudioBody(EMPTY_MULTI,"target","Target",8);
 d=addNamedSketch(d,"s","Circle");
 return updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
}
const command:ExtrusionCommand={bodyId:"tool",name:"Tool",depthMm:10,end:{kind:"forward"},face:null,options:{startOffsetMm:-1,draftDeg:0},operation:"remove",targetId:"target",featureId:"f"};
test("create from sketch commits linked body and operation together, with correct cut volume",()=>{
 const d=setup(),before=JSON.stringify(d),a=createStudioExtrusion(d,"s",command);
 assert.equal(JSON.stringify(d),before);
 assert.equal(a.doc.bodies.length,2);assert.equal(a.doc.booleans?.length,1);
 assert.equal(a.doc.bodies[1].source?.sketchId,"s");
 assert.ok(Math.abs(a.plan!.expectedVolumeMm3-(9600-200*Math.PI))<1e-7);
 const saved=readMultiStudio(JSON.parse(JSON.stringify(a.doc)));
 assert.equal(linkedBodyStatus(saved,saved.bodies[1]),"current");
 const p=primitiveForBody(saved,saved.bodies[1]);assert.equal(p.kind,"cylinder");
 if(p.kind==="cylinder")assert.deepEqual(p.origin,[0,0,-1]);
 assert.equal(verifyStudioBody(saved,"tool").verification.pass,true);
});
test("new linked symmetric extrusion and invalid Boolean creation are atomic",()=>{
 const d=setup(),before=JSON.stringify(d);
 const n=createStudioExtrusion(d,"s",{...command,operation:"new",end:{kind:"symmetric"},options:{startOffsetMm:0,draftDeg:0}});
 assert.equal(n.feature,null);assert.equal(n.doc.bodies[1].extrusionEnd?.kind,"symmetric");
 assert.throws(()=>createStudioExtrusion(d,"s",{...command,options:{startOffsetMm:100,draftDeg:0}}),/overlap/);
 assert.throws(()=>createStudioExtrusion(d,"missing",command),/existing sketch/);
 assert.equal(JSON.stringify(d),before);
});
test("editing source sketch invalidates the created linked tool",()=>{
 const a=createStudioExtrusion(setup(),"s",command).doc;
 const d=updateNamedSketch(a,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:6}]},[]);
 assert.equal(linkedBodyStatus(d,d.bodies[1]),"stale");
 assert.throws(()=>primitiveForBody(d,d.bodies[1]),/stale/);
});

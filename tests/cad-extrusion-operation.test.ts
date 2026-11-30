import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,readMultiStudio,removeStudioItem,regenerateStudioBody,setIndependentBodyReference} from "../lib/cad-multi-studio";
import {applyStudioExtrusion,type ExtrusionCommand} from "../lib/cad-extrusion-operation";
import {planStudioChain} from "../lib/cad-boolean-chain";
import {principalReference} from "../lib/cad-reference-plane";
function setup(){let d=addStudioBody(EMPTY_MULTI,"target","Target",8);d=addStudioBody(d,"tool","Tool",8);return setIndependentBodyReference(d,"tool",principalReference("XY",[0,0,4]));}
const command:ExtrusionCommand={bodyId:"tool",name:"Tool",depthMm:8,end:{kind:"forward"},face:null,options:{startOffsetMm:0,draftDeg:0},operation:"add",targetId:"target",featureId:"f"};
test("extrusion operation creates the editable feature and independent exact plan atomically",()=>{
 const d=setup(),before=JSON.stringify(d);
 for(const [operation,kind,expected] of [["add","union",14400],["remove","subtract",4800],["intersect","intersect",4800]] as const){
  const applied=applyStudioExtrusion(d,{...command,operation});
  assert.equal(applied.feature?.kind,kind);assert.equal(applied.plan?.expectedVolumeMm3,expected);
  assert.equal(applied.doc.bodies.length,2);assert.equal(applied.doc.booleans?.length,1);
  const reopened=readMultiStudio(JSON.parse(JSON.stringify(applied.doc)));
  assert.equal(planStudioChain(reopened,kind,"target","tool","f").expectedVolumeMm3,expected);
  assert.throws(()=>removeStudioItem(reopened,"tool"),/dependent Boolean/);
 }
 assert.equal(JSON.stringify(d),before);
});
test("invalid operation or unsupported draft never commits the edited tool",()=>{
 const d=setup(),before=JSON.stringify(d);
 assert.throws(()=>applyStudioExtrusion(d,{...command,targetId:"tool"}),/distinct/);
 assert.throws(()=>applyStudioExtrusion(d,{...command,options:{startOffsetMm:50,draftDeg:0}}),/overlap/);
 assert.throws(()=>applyStudioExtrusion(d,{...command,options:{startOffsetMm:0,draftDeg:5}}),/not yet qualified/);
 assert.equal(JSON.stringify(d),before);
 const n=applyStudioExtrusion(d,{...command,operation:"new",options:{startOffsetMm:0,draftDeg:5}});
 assert.equal(n.feature,null);assert.equal(n.doc.bodies[1].extrusionOptions?.draftDeg,5);
});
test("downstream extrusion can target earlier Boolean definitions",()=>{
 const d=applyStudioExtrusion(setup(),command).doc;
 let next=addStudioBody(d,"c","Second tool",8);next=setIndependentBodyReference(next,"c",principalReference("XY",[0,0,8]));
 const r=applyStudioExtrusion(next,{...command,bodyId:"c",name:"Second tool",targetId:"f",featureId:"f2",operation:"add"});
 assert.equal(r.plan?.operationCount,2);assert.equal(r.plan?.expectedVolumeMm3,19200);
});

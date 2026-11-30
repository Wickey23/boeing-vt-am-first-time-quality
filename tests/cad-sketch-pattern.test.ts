import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,addSketchEntities,createSketchEntities,sketchToProfile,sketchExtrusionDraft} from "../lib/cad-sketch-entities";
import {DEFAULT_CAD_PART,cadPartMetrics} from "../lib/native-cad-part";
import {verifiedCadExport} from "../lib/cad-mesh-verification";
import {patternSketch,offsetSketchLoop} from "../lib/cad-sketch-pattern";
const p=(x:number,y:number)=>({x,y});let i=0;const id=()=>String(++i);
test("linear pattern creates holes in a verified plate",()=>{
 const outer=createSketchEntities("rectangle",[p(-20,-15),p(20,15)],false,id),c=createSketchEntities("circle",[p(-10,0),p(-8,0)],false,id)[0];
 const s=addSketchEntities(EMPTY_SKETCH,[...outer,c]),n=patternSketch(s,[c.id],{kind:"linear",count:3,dx:10,dy:0},id);
 assert.equal(n.entities.length,7);assert.equal(s.entities.length,5);
 const part=sketchExtrusionDraft(DEFAULT_CAD_PART,sketchToProfile(n));assert.equal(part.holes?.length,3);assert.equal(verifiedCadExport(part).verification.pass,true);
});
test("full circular pattern has no repeated closing instance and rotates geometry",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,createSketchEntities("line",[p(10,0),p(12,0)],false,id));
 const n=patternSketch(s,[s.entities[0].id],{kind:"circular",count:4,center:p(0,0),sweepDeg:360},id);
 assert.equal(n.entities.length,4);const q=n.entities[1];assert.ok(q.kind==="line");assert.ok(Math.abs(q.a.x)<1e-8);assert.ok(Math.abs(q.a.y-10)<1e-8);assert.ok(Math.abs(q.b.y-12)<1e-8);
 assert.throws(()=>patternSketch(s,[s.entities[0].id],{kind:"linear",count:33,dx:1,dy:0},id),/limit/);
});
test("connected convex offsets preserve exact closure and extrusion dimensions",()=>{
 const s=addSketchEntities(EMPTY_SKETCH,createSketchEntities("rectangle",[p(-10,-5),p(10,5)],false,id)),ids=s.entities.map(e=>e.id);
 for(const delta of [2,-2]){
 const n=offsetSketchLoop(s,ids,delta,"replace",id);
 const part=sketchExtrusionDraft(DEFAULT_CAD_PART,sketchToProfile(n));
 assert.ok(Math.abs(cadPartMetrics(part).volumeMm3-(20+2*delta)*(10+2*delta)*8)<1e-7);
 assert.equal(verifiedCadExport(part).verification.pass,true);}
 assert.throws(()=>offsetSketchLoop(s,ids,-6,"replace",id),/collapse|invert/);
 assert.throws(()=>offsetSketchLoop(s,ids.slice(0,3),2,"replace",id),/open|branching/);
 assert.throws(()=>offsetSketchLoop(s,ids,2,"replace",id,[{id:"k",kind:"horizontal",line:ids[0]}]),/constraints/);
 assert.equal(offsetSketchLoop(s,ids,2,"copy",id).entities.length,8);
});

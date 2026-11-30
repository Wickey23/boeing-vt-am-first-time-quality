import {test} from "node:test";
import assert from "node:assert/strict";
import {solveAssemblyMate,validateAssemblyMates,mateAtPosition,jointPosition,type AssemblyMate,type MateComponent} from "../lib/assembly-mates";
import {placePoint,type Axis3} from "../lib/assembly-placement";
const moving:MateComponent={id:"m",fixed:false,placement:{translationMm:[10,20,30],rotationDeg:[12,23,34]}};
const reference:MateComponent={id:"r",fixed:true,placement:{translationMm:[40,50,60],rotationDeg:[25,40,15]}};
const point:AssemblyMate={id:"mate",movingId:"m",referenceId:"r",kind:"point",movingPointMm:[1,2,3],referencePointMm:[4,5,6],offsetMm:0,twistDeg:0};
function close(a:Axis3,b:Axis3){assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<1e-7);}
test("point coincidence preserves moving rotation and aligns arbitrary local points",()=>{
 const r=solveAssemblyMate(point,moving,reference);
 assert.deepEqual(r.placement.rotationDeg,moving.placement.rotationDeg);
 close(placePoint(point.movingPointMm,r.placement),placePoint(point.referencePointMm,reference.placement));
 assert.equal(r.remainingDegreesOfFreedom,3);
});
test("axial frame aligns local Z with signed offset and prescribed twist",()=>{
 const r=solveAssemblyMate({...point,kind:"axial-frame",offsetMm:-8,twistDeg:90},moving,reference);
 close(placePoint(point.movingPointMm,r.placement),placePoint([4,5,-2],reference.placement));
 assert.ok(r.axisResidual!<1e-9);
 assert.equal(r.placement.rotationDeg[2],105);
 assert.equal(r.remainingDegreesOfFreedom,0);
});
test("reject moving fixed components, free references and duplicate constraints",()=>{
 assert.throws(()=>validateAssemblyMates([point],[{...moving,fixed:true},reference]),/unlocked/);
 assert.throws(()=>validateAssemblyMates([point],[moving,{...reference,fixed:false}]),/fixed reference/);
 assert.throws(()=>validateAssemblyMates([point,{...point,id:"second"}],[moving,reference]),/Duplicate/);
 assert.throws(()=>validateAssemblyMates([{...point,referenceId:"missing"}],[moving,reference]),/fixed reference/);
});
test("invalid offset, points and twist are rejected",()=>{
 assert.throws(()=>validateAssemblyMates([{...point,offsetMm:1}],[moving,reference]),/zero offset/);
 assert.throws(()=>validateAssemblyMates([{...point,movingPointMm:[0,0,Infinity]}],[moving,reference]),/finite/);
 assert.throws(()=>validateAssemblyMates([{...point,kind:"axial-frame",twistDeg:400}],[moving,reference]),/offset or twist/);
});

test("revolute joint preserves axis and anchor at bounded angles",()=>{
 const m:AssemblyMate={...point,kind:"revolute",offsetMm:4,motionLimits:[-90,90]};
 const next=mateAtPosition(m,60),result=solveAssemblyMate(next,moving,reference);
 close(placePoint(m.movingPointMm,result.placement),placePoint([4,5,10],reference.placement));
 assert.equal(result.remainingDegreesOfFreedom,1);assert.ok(result.axisResidual!<1e-9);
 assert.equal(jointPosition(next),60);assert.equal(m.twistDeg,0);
 assert.throws(()=>mateAtPosition(m,91),/travel limits/);
});
test("slider preserves twist and follows reference local Z",()=>{
 const m:AssemblyMate={...point,kind:"slider",twistDeg:25,motionLimits:[-20,20]};
 const a=solveAssemblyMate(mateAtPosition(m,-10),moving,reference),b=solveAssemblyMate(mateAtPosition(m,10),moving,reference);
 assert.deepEqual(a.placement.rotationDeg,b.placement.rotationDeg);
 assert.ok(Math.abs(Math.hypot(...b.placement.translationMm.map((v,i)=>v-a.placement.translationMm[i]))-20)<1e-7);
 assert.equal(b.remainingDegreesOfFreedom,1);
 assert.throws(()=>validateAssemblyMates([{...m,motionLimits:[20,-20]}],[moving,reference]),/travel limits/);
 assert.throws(()=>validateAssemblyMates([{...m,motionLimits:undefined}],[moving,reference]),/travel limits/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,type SketchDocument} from "../lib/cad-sketch-entities";
import {solveSketchConstraints,constraintsSatisfied,type Constraint} from "../lib/cad-sketch-constraints";
const p=(x:number,y:number)=>({x,y});
const s:SketchDocument={...EMPTY_SKETCH,entities:[{id:"a",kind:"line",construction:false,a:p(0,0),b:p(8,2)},{id:"b",kind:"line",construction:false,a:p(8,3),b:p(9,10)}]};
test("horizontal, fixed and length constraints converge without mutating input",()=>{
 const constraints:Constraint[]=[{id:"1",kind:"horizontal",line:"a"},{id:"2",kind:"length",line:"a",value:10},{id:"3",kind:"fixed",a:{id:"a",slot:"a"},value:p(0,0)}];
 const before=JSON.stringify(s),res=solveSketchConstraints(s,constraints);
 assert.equal(res.ok,true);if(!res.ok)return;
 assert.ok(res.residual<=1e-6);
 assert.ok(constraintsSatisfied(res.sketch,constraints));
 assert.equal(JSON.stringify(s),before);
});
test("perpendicular and coincidence solve together",()=>{
 const constraints:Constraint[]=[{id:"1",kind:"perpendicular",a:"a",b:"b"},{id:"2",kind:"coincident",a:{id:"a",slot:"b"},b:{id:"b",slot:"a"}}];
 const res=solveSketchConstraints(s,constraints);
 assert.equal(res.ok,true);if(!res.ok)return;
 const [a,b]=res.sketch.entities;
 if(a.kind!=="line"||b.kind!=="line")throw Error("Wrong entity type");
 assert.deepEqual(a.b,b.a);
});
test("conflicting and missing constraints fail closed",()=>{
 const before=JSON.stringify(s);
 const bad:Constraint[]=[{id:"1",kind:"length",line:"a",value:10},{id:"2",kind:"length",line:"a",value:20}];
 assert.equal(solveSketchConstraints(s,bad).ok,false);
 assert.equal(solveSketchConstraints(s,[{id:"1",kind:"vertical",line:"missing"}]).ok,false);
 assert.equal(JSON.stringify(s),before);
});

test("concentric and equal radius constraints converge and preserve source geometry",()=>{
 const source:SketchDocument={...EMPTY_SKETCH,entities:[
 {id:"a",kind:"circle",construction:false,center:p(0,0),radius:4},
 {id:"b",kind:"circle",construction:false,center:p(2,6),radius:8}]};
 const c:Constraint[]=[{id:"1",kind:"concentric",a:"a",b:"b"},{id:"2",kind:"equal-radius",a:"a",b:"b"}];
 const before=JSON.stringify(source),res=solveSketchConstraints(source,c);assert.ok(res.ok);if(!res.ok)return;
 const [a,b]=res.sketch.entities;assert.ok(a.kind==="circle"&&b.kind==="circle");assert.deepEqual(a.center,b.center);assert.equal(a.radius,6);assert.equal(b.radius,6);
 assert.ok(constraintsSatisfied(res.sketch,c));assert.equal(JSON.stringify(source),before);
});
test("tangent circle meets finite line and rejects incompatible entity types",()=>{
 const source:SketchDocument={...EMPTY_SKETCH,entities:[{id:"l",kind:"line",construction:false,a:p(0,0),b:p(10,0)},{id:"c",kind:"circle",construction:false,center:p(12,3),radius:2}]};
 const c:Constraint[]=[{id:"1",kind:"tangent",a:"l",b:"c"}];const res=solveSketchConstraints(source,c);assert.ok(res.ok);if(!res.ok)return;
 const q=res.sketch.entities[1];assert.ok(q.kind==="circle");assert.deepEqual(q.center,p(10,2));assert.ok(constraintsSatisfied(res.sketch,c));
 assert.equal(solveSketchConstraints(source,[{id:"1",kind:"tangent",a:"c",b:"l"}]).ok,false);
});
test("directed angular constraint and point distance respect dimensions",()=>{
 const source:SketchDocument={...EMPTY_SKETCH,entities:[{id:"l",kind:"line",construction:false,a:p(0,0),b:p(10,0)},{id:"m",kind:"line",construction:false,a:p(2,3),b:p(7,3)},{id:"a",kind:"point",construction:true,point:p(0,0)},{id:"b",kind:"point",construction:true,point:p(3,4)}]};
 const c:Constraint[]=[{id:"1",kind:"angle",a:"l",b:"m",value:-60},{id:"2",kind:"distance",a:{id:"a",slot:"point"},b:{id:"b",slot:"point"},value:10}];
 const res=solveSketchConstraints(source,c);assert.ok(res.ok);if(!res.ok)return;
 const m=res.sketch.entities[1],a=res.sketch.entities[2],b=res.sketch.entities[3];
 assert.ok(m.kind==="line"&&a.kind==="point"&&b.kind==="point");
 assert.ok(Math.abs(Math.atan2(m.b.y-m.a.y,m.b.x-m.a.x)*180/Math.PI+60)<1e-7);
 assert.ok(Math.abs(Math.hypot(b.point.x-a.point.x,b.point.y-a.point.y)-10)<1e-7);
 assert.ok(constraintsSatisfied(res.sketch,c));
 assert.equal(solveSketchConstraints(source,[{id:"1",kind:"angle",a:"l",b:"m",value:360}]).ok,false);
});

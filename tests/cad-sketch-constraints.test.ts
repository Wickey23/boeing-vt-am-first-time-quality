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

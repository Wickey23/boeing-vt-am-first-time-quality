import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,type SketchDocument} from "../lib/cad-sketch-entities";
import {diagnoseSketchConstraints} from "../lib/cad-sketch-diagnostics";
import type {Constraint} from "../lib/cad-sketch-constraints";
const p=(x:number,y:number)=>({x,y});
const line:SketchDocument={...EMPTY_SKETCH,entities:[{id:"l",kind:"line",construction:false,a:p(0,0),b:p(10,0)}]};
test("line freedom and ordered redundant constraint detection",()=>{
 assert.equal(diagnoseSketchConstraints(line,[]).freedom,4);
 const cs:Constraint[]=[{id:"h",kind:"horizontal",line:"l"},{id:"len",kind:"length",line:"l",value:10},{id:"f",kind:"fixed",a:{id:"l",slot:"a"},value:p(0,0)},{id:"h2",kind:"horizontal",line:"l"}];
 const before=JSON.stringify(line),d=diagnoseSketchConstraints(line,cs);
 assert.equal(d.status,"solved");assert.equal(d.rank,4);assert.equal(d.freedom,0);assert.deepEqual(d.dependent,["h2"]);assert.equal(JSON.stringify(line),before);
});
test("coincidence contributes two independent rows, unlike scalar distance",()=>{
 const s:SketchDocument={...EMPTY_SKETCH,entities:[{id:"a",kind:"point",construction:true,point:p(0,0)},{id:"b",kind:"point",construction:true,point:p(0,0)}]};
 const c:Constraint={id:"c",kind:"coincident",a:{id:"a",slot:"point"},b:{id:"b",slot:"point"}};
 const d=diagnoseSketchConstraints(s,[c]);assert.equal(d.rank,2);assert.equal(d.freedom,2);
});
test("unsolved and conflicting dimensions do not report a rigidity estimate",()=>{
 const c:Constraint={id:"a",kind:"length",line:"l",value:15};
 const d=diagnoseSketchConstraints(line,[c]);assert.equal(d.status,"unsolved");assert.equal(d.freedom,undefined);
 const bad=diagnoseSketchConstraints(line,[c,{...c,id:"b",value:20}]);assert.equal(bad.status,"nonconvergent");assert.deepEqual(bad.conflicts,[["a","b"]]);assert.equal(bad.rank,undefined);
 assert.equal(diagnoseSketchConstraints(line,[{id:"bad",kind:"horizontal",line:"missing"}]).status,"invalid");
});
test("fixed circle center and radius remove all three parameter freedoms",()=>{
 const s:SketchDocument={...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:p(0,0),radius:4}]};
 const d=diagnoseSketchConstraints(s,[{id:"f",kind:"fixed",a:{id:"c",slot:"center"},value:p(0,0)},{id:"r",kind:"radius",entity:"c",value:4}]);
 assert.equal(d.rank,3);assert.equal(d.freedom,0);
});

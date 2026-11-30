import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_SKETCH,addSketchEntities,type SketchEntity} from "../lib/cad-sketch-entities";
import {pickSketchEntity,moveSketchEntity,splitSketchLine,editLineToBoundary,offsetSketchEntity,mirrorSketchEntity} from "../lib/cad-sketch-edit";
const line=(id:string,x:number,y:number,X:number,Y:number):SketchEntity=>({id,kind:"line",construction:false,a:{x,y},b:{x:X,y:Y}});
const make=(...entities:SketchEntity[])=>addSketchEntities(EMPTY_SKETCH,entities);
test("select nearest line, circle and finite arc, not infinite extension",()=>{
 const s=make(line("l",0,0,10,0),{id:"c",kind:"circle",construction:false,center:{x:20,y:0},radius:3},{id:"a",kind:"arc",construction:false,center:{x:0,y:20},radius:5,startDeg:0,sweepDeg:90});
 assert.equal(pickSketchEntity(s,{x:5,y:.1},.3),"l");assert.equal(pickSketchEntity(s,{x:12,y:0},.3),null);
 assert.equal(pickSketchEntity(s,{x:23,y:0},.3),"c");assert.equal(pickSketchEntity(s,{x:-5,y:20},.3),null);
 assert.equal(pickSketchEntity(s,{x:5,y:20},.3),"a");
});
test("move and split preserve source and exact connected endpoint",()=>{
 const s=make(line("l",0,0,10,0));const m=moveSketchEntity(s,"l",{x:2,y:3});
 assert.deepEqual(m.entities[0],line("l",2,3,12,3));assert.deepEqual(s.entities[0],line("l",0,0,10,0));
 const q=splitSketchLine(s,"l",{x:4,y:2},"new");assert.deepEqual(q.entities,[line("l",0,0,4,0),line("new",4,0,10,0)]);
 assert.throws(()=>splitSketchLine(s,"l",{x:0,y:0},"new"),/inside/);
 assert.throws(()=>moveSketchEntity(s,"l",{x:1,y:0},[{id:"k",kind:"horizontal",line:"l"}]),/constraints/);
});
test("trim and extend selected endpoint to finite line boundary",()=>{
 const s=make(line("l",0,0,10,0),line("b",5,-5,5,5),line("e",15,-5,15,5));
 assert.deepEqual(editLineToBoundary(s,"l","b","b","trim").entities[0],line("l",0,0,5,0));
 assert.deepEqual(editLineToBoundary(s,"l","e","b","extend").entities[0],line("l",0,0,15,0));
 assert.throws(()=>editLineToBoundary(s,"l","b","b","extend"),/does not support/);
 assert.throws(()=>editLineToBoundary(s,"l","e","a","extend"),/does not support/);
});
test("offset and mirror create independent geometry and reject invalid radius",()=>{
 const s=make(line("l",0,1,10,1),line("axis",-10,0,10,0),{id:"c",kind:"circle",construction:false,center:{x:4,y:4},radius:2});
 assert.deepEqual(offsetSketchEntity(s,"l",2,"copy").entities.at(-1),line("copy",0,3,10,3));
 assert.deepEqual(mirrorSketchEntity(s,"l","axis","copy").entities.at(-1),line("copy",0,-1,10,-1));
 assert.throws(()=>offsetSketchEntity(s,"c",-3,"copy"),/radius/);
 const a=make(line("axis",-10,0,10,0),{id:"a",kind:"arc",construction:false,center:{x:0,y:4},radius:2,startDeg:0,sweepDeg:90});
 const reflected=mirrorSketchEntity(a,"a","axis","r").entities.at(-1);
 assert.ok(reflected?.kind==="arc");assert.deepEqual(reflected.center,{x:0,y:-4});assert.equal(reflected.startDeg,270);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {readAssembly,moveAssemblyComponent,prepareAssembly,type AssemblyDocument} from "../lib/native-cad-assembly";
const doc:AssemblyDocument={schema:1,name:"Two blocks",components:[{id:"a",name:"A",part:DEFAULT_CAD_PART,placement:{translationMm:[0,0,0],rotationDeg:[0,0,0]},fixed:true},{id:"b",name:"B",part:DEFAULT_CAD_PART,placement:{translationMm:[50,0,0],rotationDeg:[0,0,0]},fixed:false}]};
test("verified geometry snapshots yield world bounds and pair evidence",()=>{
 const result=prepareAssembly(doc);
 assert.equal(result.components.length,2);assert.equal(result.pairs.length,1);
 assert.equal(result.pairs[0].status,"separated");assert.equal(result.pairs[0].gapMm,10);
 const changed=moveAssemblyComponent(doc,"b",{translationMm:[30,0,0],rotationDeg:[0,0,0]});
 assert.equal(prepareAssembly(changed).pairs[0].status,"possible-interference");
 assert.equal(doc.components[1].placement.translationMm[0],50);
});
test("fixed placement and duplicate component identity are rejected",()=>{
 assert.throws(()=>moveAssemblyComponent(doc,"a",{translationMm:[1,0,0],rotationDeg:[0,0,0]}),/Unlock/);
 assert.throws(()=>readAssembly({...doc,components:[doc.components[0],doc.components[0]]}),/duplicate/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,addNamedSketch,updateNamedSketch,saveBooleanFeature,readMultiStudio,verifyStudioBody} from "../lib/cad-multi-studio";
import {featureStates,setFeatureSuppression} from "../lib/cad-feature-history";
import {prepareMultiScene,rollbackMultiScene} from "../lib/cad-multi-scene";
import {planStudioChain} from "../lib/cad-boolean-chain";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
function setup(){
 let d=addStudioBody(EMPTY_MULTI,"a","Block",8);d=addNamedSketch(d,"s","Circle");
 d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=addStudioBody(d,"b","Tool",8,"s");return saveBooleanFeature(d,{id:"f",name:"Cut",kind:"subtract",target:"a",tool:"b"});
}
test("suppression propagates through dependencies and blocks exports and Boolean plans",()=>{
 const d=setup(),off=setFeatureSuppression(d,"s",true);
 assert.deepEqual([...featureStates(off)],[["a","active"],["s","suppressed"],["b","blocked"],["f","blocked"]]);
 assert.deepEqual(prepareMultiScene(off).components.map(c=>c.id),["a"]);
 assert.throws(()=>verifyStudioBody(off,"b"),/suppressed dependency/);
 assert.throws(()=>planStudioChain(off,"subtract","a","b","f"),/suppressed dependency/);
 const saved=readMultiStudio(JSON.parse(JSON.stringify(off)));assert.deepEqual(saved.suppressedFeatures,["s"]);
 assert.equal(featureStates(setFeatureSuppression(saved,"s",false)).get("f"),"active");
});
test("rollback is temporary and does not alter persistent suppression",()=>{
 const d=setup(),s=prepareMultiScene(d);
 assert.deepEqual(rollbackMultiScene(d,s,0).components,[]);
 assert.deepEqual(rollbackMultiScene(d,s,1).components.map(c=>c.id),["a"]);
 assert.deepEqual(rollbackMultiScene(d,s,null).components.map(c=>c.id),["a","b"]);
 assert.equal(featureStates(d,2).get("f"),"rolled-back");assert.throws(()=>featureStates(d,99),/rollback/);
 assert.equal(d.suppressedFeatures,undefined);
});
test("individual suppression survives suppression and restoration of parent",()=>{
 let d=setFeatureSuppression(setup(),"b",true);d=setFeatureSuppression(d,"s",true);d=setFeatureSuppression(d,"s",false);
 assert.equal(featureStates(d).get("b"),"suppressed");assert.equal(featureStates(d).get("f"),"blocked");
 assert.throws(()=>readMultiStudio({...d,suppressedFeatures:["unknown"]}),/suppressed feature/);
});

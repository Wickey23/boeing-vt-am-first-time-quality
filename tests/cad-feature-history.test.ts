import {test} from "node:test";
import assert from "node:assert/strict";
import {EMPTY_MULTI,addStudioBody,addNamedSketch,updateNamedSketch,readMultiStudio,saveBooleanFeature,removeBooleanFeature,removeStudioItem} from "../lib/cad-multi-studio";
import {orderedFeatures,moveStudioFeature,normalizeFeatureOrder} from "../lib/cad-feature-history";
import {EMPTY_SKETCH} from "../lib/cad-sketch-entities";
function setup(){
 let d=addStudioBody(EMPTY_MULTI,"a","Block",8);
 d=addNamedSketch(d,"s","Circle");
 d=updateNamedSketch(d,"s",{...EMPTY_SKETCH,entities:[{id:"c",kind:"circle",construction:false,center:{x:0,y:0},radius:5}]},[]);
 d=addStudioBody(d,"b","Tool",8,"s");
 return saveBooleanFeature(d,{id:"f",name:"Cut",kind:"subtract",target:"a",tool:"b"});
}
test("unified history preserves chronological additions and dependencies after save",()=>{
 const d=setup();assert.deepEqual(d.featureOrder,["a","s","b","f"]);
 assert.deepEqual(orderedFeatures(d).map(x=>[x.id,x.dependencies]),[["a",[]],["s",[]],["b",["s"]],["f",["a","b"]]]);
 assert.deepEqual(readMultiStudio(JSON.parse(JSON.stringify(d))).featureOrder,d.featureOrder);
});
test("reorder permits independent features but rejects moving before dependencies",()=>{
 const d=setup(),m=moveStudioFeature(d,"s",-1);
 assert.deepEqual(m.featureOrder,["s","a","b","f"]);assert.deepEqual(d.featureOrder,["a","s","b","f"]);
 assert.throws(()=>moveStudioFeature(d,"b",-1),/dependencies/);
 assert.throws(()=>moveStudioFeature(d,"f",-1),/dependencies/);
 assert.throws(()=>readMultiStudio({...d,featureOrder:["f","a","s","b"]}),/dependencies/);
 assert.throws(()=>readMultiStudio({...d,featureOrder:["a","s","s","f"]}),/exactly once/);
});
test("legacy documents migrate deterministically and deletion cleans order",()=>{
 const d=setup(),{featureOrder,...legacy}=d;
 const old=readMultiStudio(legacy);assert.deepEqual(normalizeFeatureOrder(old),["s","a","b","f"]);
 const moved=moveStudioFeature(old,"a",-1);assert.deepEqual(moved.featureOrder,["a","s","b","f"]);
 const next=removeStudioItem(removeBooleanFeature(moved,"f"),"b");assert.deepEqual(next.featureOrder,["a","s"]);
});

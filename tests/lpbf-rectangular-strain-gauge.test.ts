import {test} from "node:test";
import assert from "node:assert/strict";
import {rectangularGaugeElasticStrain,type ElasticCell} from "../lib/lpbf-rectangular-strain-gauge";
const a:ElasticCell={id:"a",minMm:[0,0,0],maxMm:[1,1,1],elasticStrain:[.001,0,.002,0,0,0]};
const b:ElasticCell={id:"b",minMm:[1,0,0],maxMm:[2,1,1],elasticStrain:[.003,0,-.002,0,0,0]};
test("uniform elastic tensor stays unchanged under a subcell gauge",()=>{
 const r=rectangularGaugeElasticStrain([a],{centerMm:[.5,.5,.5],sizeMm:[.5,.5,.5]});
 assert.deepEqual(r.elasticStrain,a.elasticStrain);assert.equal(r.validationEstablished,false);
});
test("gauge across two cells gives exact unequal volume weighted average",()=>{
 const r=rectangularGaugeElasticStrain([a,b],{centerMm:[.75,.5,.5],sizeMm:[1,1,1]});
 assert.ok(Math.abs(r.xx-.0015)<1e-14);assert.ok(Math.abs(r.zz-.001)<1e-14);
 assert.deepEqual(r.weights,[{cellId:"a",volumeMm3:.75},{cellId:"b",volumeMm3:.25}]);
});
test("gauge refuses gaps, overlaps and invalid measurements",()=>{
 assert.throws(()=>rectangularGaugeElasticStrain([a],{centerMm:[1,.5,.5],sizeMm:[1,1,1]}),/Incomplete/);
 assert.throws(()=>rectangularGaugeElasticStrain([a,{...a,id:"overlap"}],{centerMm:[.5,.5,.5],sizeMm:[1,1,1]}),/Overlapping/);
 assert.throws(()=>rectangularGaugeElasticStrain([a],{centerMm:[.5,.5,.5],sizeMm:[0,1,1]}),/Invalid/);
});

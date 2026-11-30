import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {createCadCommandPlan,executeCadCommandPlan,localCadCommandSequence} from "../lib/cad-command-plan";
test("offline multi-command proposal produces an atomic verified editable draft",()=>{
 const source=DEFAULT_CAD_PART;
 const p=localCadCommandSequence("set depth to 12 mm; add a 5 mm hole at x 10 y -8 mm; add boss 4 mm diameter by 2 mm height at x -10 y 8 mm",source);
 assert.ok(p.part);
 const plan=createCadCommandPlan(source,p.part);
 assert.deepEqual(plan.operations.map(o=>o.field),["depthMm","holes","surfaceFeatures"]);
 const next=executeCadCommandPlan(source,plan);
 assert.equal(next.depthMm,12);assert.equal(next.holes?.length,1);assert.equal(next.surfaceFeatures?.length,1);
 assert.equal(source.depthMm,8);assert.equal(source.holes,undefined);
});
test("unsupported command rejects entire sequence",()=>{
 const result=localCadCommandSequence("set depth to 12 mm; create turbine blade",DEFAULT_CAD_PART);
 assert.equal(result.part,null);assert.match(result.message,/Command 2/);
});
test("stale, unknown and destructive plans are fail closed",()=>{
 const source={...DEFAULT_CAD_PART,holeDiameterMm:5};
 const target={...source,holeDiameterMm:0};
 const plan=createCadCommandPlan(source,target);
 assert.equal(plan.destructive,true);
 assert.throws(()=>executeCadCommandPlan(source,plan),/Confirm replacement/);
 assert.equal(executeCadCommandPlan(source,plan,true).holeDiameterMm,0);
 assert.throws(()=>executeCadCommandPlan({...source,depthMm:9},plan,true),/stale/);
 const tampered={...plan,operations:[...plan.operations,{field:"__proto__",before:null,after:{}}]} as typeof plan;
 assert.throws(()=>executeCadCommandPlan(source,tampered,true),/Invalid/);
});
test("API optional fields are normalized without phantom operations",()=>{
 const target={...DEFAULT_CAD_PART,holes:[],surfaceFeatures:[],patterns:[],suppressedIds:[],sweep:null,loft:null};
 assert.equal(createCadCommandPlan(DEFAULT_CAD_PART,target).operations.length,0);
});

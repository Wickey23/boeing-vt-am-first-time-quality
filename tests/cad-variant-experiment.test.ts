import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {editableVariantDimensions,generateCadVariants,evaluateCadVariants} from "../lib/cad-variant-experiment";
test("variants alter only the authorized dimension and preserve the original",()=>{
 const part:CadPart={...DEFAULT_CAD_PART,holes:[{id:"h",xMm:5,yMm:0,diameterMm:4}]};
 const snapshot=JSON.stringify(part);
 const variants=generateCadVariants(part,{dimension:"depthMm",minMm:6,maxMm:10,steps:3});
 assert.deepEqual(variants.map(v=>v.value),[6,10]);
 for(const v of variants)assert.deepEqual(v.part,{...part,depthMm:v.value});
 assert.equal(JSON.stringify(part),snapshot);
 assert.deepEqual(editableVariantDimensions({...DEFAULT_CAD_PART,profile:"circle"}),["diameterMm","depthMm"]);
});
test("screened alternatives retain matched settings and identify geometric tradeoffs",async()=>{
 const r=await evaluateCadVariants(DEFAULT_CAD_PART,{dimension:"depthMm",minMm:6,maxMm:10,steps:3},DEFAULT_CAD_PREFLIGHT);
 assert.deepEqual(r.settings,DEFAULT_CAD_PREFLIGHT);
 assert.equal(r.candidates.length,2);
 assert.equal(r.candidates[0].volumeMm3,7200);
 assert.equal(r.candidates[0].comparison.delta.buildHeightMm,-2);
 assert.equal(r.candidates[0].paretoCandidate,true);
 assert.equal(r.candidates[1].paretoCandidate,false);
});
test("incompatible features reject invalid alternatives and envelope blockers exclude candidates",async()=>{
 const part:CadPart={...DEFAULT_CAD_PART,surfaceFeatures:[{id:"p",kind:"pocket",xMm:0,yMm:0,diameterMm:6,heightMm:5}]};
 const r=await evaluateCadVariants(part,{dimension:"depthMm",minMm:4,maxMm:12,steps:3},{...DEFAULT_CAD_PREFLIGHT,envelopeMm:{x:250,y:250,z:10}});
 assert.equal(r.rejected.length,1);assert.equal(r.rejected[0].value,4);
 assert.match(r.rejected[0].reason,/solid floor/);
 assert.equal(r.candidates.length,1);assert.ok(r.candidates[0].blockers.includes("ENVELOPE_FIT"));
 assert.equal(r.candidates[0].paretoCandidate,false);
});
test("unapproved dimensions and unbounded sampling are refused",()=>{
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,{dimension:"diameterMm",minMm:5,maxMm:10,steps:3}),/does not apply/);
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,{dimension:"depthMm",minMm:6,maxMm:10,steps:100}),/2–5/);
 assert.throws(()=>generateCadVariants(DEFAULT_CAD_PART,{dimension:"depthMm",minMm:10,maxMm:6,steps:3}),/ordered/);
});

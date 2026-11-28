import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {screenCadOrientations} from "../lib/cad-design-recommendations";
import {cadRevisionEvidence} from "../lib/cad-revision-evidence";
test("orientation experiment preserves exact committed geometry and identifies feasible poses",async()=>{
 const settings={...DEFAULT_CAD_PREFLIGHT,envelopeMm:{x:35,y:45,z:50}};
 const original=JSON.stringify(DEFAULT_CAD_PART);
 const result=await screenCadOrientations(DEFAULT_CAD_PART,settings);
 assert.equal(JSON.stringify(DEFAULT_CAD_PART),original);
 assert.equal(result.sourceSha256,(await cadRevisionEvidence(DEFAULT_CAD_PART)).stlSha256);
 assert.equal(result.candidates.length,6);
 assert.ok(result.baseline.blockerCodes.includes("ENVELOPE_FIT"));
 assert.ok(result.reviewActions.some(a=>a.code==="ENVELOPE_FIT"));
 assert.ok(result.candidates.some(c=>c.paretoCandidate&&c.blockerCodes.length===0));
 assert.ok(result.candidates.every(c=>!c.paretoCandidate||c.blockerCodes.length===0));
});
test("flat plate orientation trades off height and contact without a weighted score",async()=>{
 const r=await screenCadOrientations(DEFAULT_CAD_PART,DEFAULT_CAD_PREFLIGHT);
 assert.equal(r.baseline.buildHeightMm,8);
 assert.ok(r.candidates[0].paretoCandidate);
 assert.ok(r.candidates.filter(c=>Math.abs(c.rotationDeg.y)===90).every(c=>!c.paretoCandidate));
});
test("unfit machine envelope yields no recommended candidate",async()=>{
 const r=await screenCadOrientations(DEFAULT_CAD_PART,{...DEFAULT_CAD_PREFLIGHT,envelopeMm:{x:5,y:5,z:5}});
 assert.ok(r.candidates.every(c=>!c.paretoCandidate));
});
test("invalid inputs fail closed",async()=>{
 await assert.rejects(()=>screenCadOrientations({...DEFAULT_CAD_PART,depthMm:0},DEFAULT_CAD_PREFLIGHT));
 await assert.rejects(()=>screenCadOrientations(DEFAULT_CAD_PART,{...DEFAULT_CAD_PREFLIGHT,overhangThresholdDeg:100}),/angle/);
});

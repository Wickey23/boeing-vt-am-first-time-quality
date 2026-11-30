import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {compareCadPreflight,DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
import {cadRevisionEvidence} from "../lib/cad-revision-evidence";
test("same geometry and matched settings produce zero LPBF deltas",async()=>{
 const result=await compareCadPreflight(DEFAULT_CAD_PART,DEFAULT_CAD_PART,DEFAULT_CAD_PREFLIGHT);
 assert.equal(result.before.sourceSha256,result.after.sourceSha256);
 for(const v of Object.values(result.delta))assert.equal(v,0);
 assert.deepEqual(result.addedFindingCodes,[]);
 assert.deepEqual(result.removedFindingCodes,[]);
 assert.equal(result.before.sourceSha256,(await cadRevisionEvidence(DEFAULT_CAD_PART)).stlSha256);
});
test("envelope findings and build height delta track committed geometry",async()=>{
 const settings={...DEFAULT_CAD_PREFLIGHT,envelopeMm:{x:250,y:250,z:10}};
 const result=await compareCadPreflight(DEFAULT_CAD_PART,{...DEFAULT_CAD_PART,depthMm:12},settings);
 assert.equal(result.delta.buildHeightMm,4);
 assert.ok(result.addedFindingCodes.includes("ENVELOPE_FIT"));
 assert.ok(result.delta.peakSectionAreaMm2!==null&&Math.abs(result.delta.peakSectionAreaMm2)<1e-9);
 assert.deepEqual(result.settings,settings);
});
test("layer fallback prevents direct comparison of differently resolved section peaks",async()=>{
 const part:CadPart={...DEFAULT_CAD_PART,depthMm:100};
 const result=await compareCadPreflight(DEFAULT_CAD_PART,part,DEFAULT_CAD_PREFLIGHT);
 assert.equal(result.before.sections?.mode,"configured-layer");
 assert.equal(result.after.sections?.mode,"sampled");
 assert.equal(result.delta.peakSectionAreaMm2,null);
});
test("invalid screening settings and invalid revisions fail closed",async()=>{
 await assert.rejects(()=>compareCadPreflight(DEFAULT_CAD_PART,DEFAULT_CAD_PART,{...DEFAULT_CAD_PREFLIGHT,overhangThresholdDeg:99}),/angle/);
 await assert.rejects(()=>compareCadPreflight(DEFAULT_CAD_PART,{...DEFAULT_CAD_PART,depthMm:0},DEFAULT_CAD_PREFLIGHT));
});

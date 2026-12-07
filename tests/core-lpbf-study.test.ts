import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateCoreProcess,defaultCoreProcess} from "../lib/core-lpbf-study";
import {slicePhysicalStl} from "../lib/lpbf-physical-slicer";
import {reviewPhysicalLayerIslands} from "../lib/lpbf-layer-island-review";
import {createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
test("LPBF synthetic process indicators use dimensionally consistent formulas and do not qualify recipes",()=>{
 const r=calculateCoreProcess(defaultCoreProcess(.04));
 assert.equal(r.assessment.indicators.lineEnergyJMm,.25);
 assert.equal(r.assessment.indicators.areaEnergyJMm2,2.5);
 assert.equal(r.assessment.indicators.volumeEnergyJMm3,62.5);
 assert.equal(r.assessment.decision,"insufficient-evidence");
 assert.ok(r.thermalDiffusivityM2S>0);
 assert.throws(()=>calculateCoreProcess({...defaultCoreProcess(.04),speedMmS:0}));
});
test("Final partial sample slice preserves analytic cube volume",async()=>{
 const s=await slicePhysicalStl(createOrientaiBenchmarkStl("calibration-cube"),{unitScaleToMm:1,xyPitchMm:2,layerThicknessMm:.9});
 assert.equal(s.layers.length,23);
 const final=s.layers.at(-1)!;
 assert.ok(final.sampleZMm<final.topZMm&&final.sampleZMm>final.bottomZMm);
 assert.equal(final.areaMm2,400);
 assert.ok(Math.abs(s.geometry.sampledVolumeMm3-8000)<1e-6);
 assert.equal(reviewPhysicalLayerIslands(s).candidateCount,0);
});
test("Bridge layer cross section grows from two legs to actual full roof",async()=>{
 const s=await slicePhysicalStl(createOrientaiBenchmarkStl("unsupported-bridge"),{unitScaleToMm:1,xyPitchMm:1,layerThicknessMm:1});
 assert.equal(s.layers.length,24);
 assert.equal(s.layers[0].areaMm2,180);
 assert.equal(s.layers[16].areaMm2,600);
 assert.equal(reviewPhysicalLayerIslands(s).candidateCount,0,"Roof connects to earlier legs; not a disconnected island");
});

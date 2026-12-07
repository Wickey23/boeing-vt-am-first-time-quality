import {test} from "node:test";
import assert from "node:assert/strict";
import {screenWallThickness,evaluateThinWallStrip} from "../lib/core-aerospace-study";
import {createOrientaiBenchmarkStl,createFuselagePanelStl} from "../lib/orientai-benchmark-parts";
test("Wall sampling: closed cube gives 20 mm inward opposing distances",()=>{
 const r=screenWallThickness(createOrientaiBenchmarkStl("calibration-cube"),1,21);
 assert.equal(r.valid,12);assert.equal(r.unresolved,0);assert.equal(r.belowThresholdTriangles.length,12);
 assert.ok(Math.abs(r.minMm!-20)<1e-6);
});
test("Wall sampling: annular sleeve detects approximate 2 mm walls with explicit sampling coverage",()=>{
 const r=screenWallThickness(createOrientaiBenchmarkStl("thin-walled-sleeve"),1,3);
 assert.ok(r.minMm!>1.9&&r.minMm!<2.1);assert.ok(r.belowThresholdTriangles.length>0);assert.ok(r.valid+r.unresolved===r.sampled);
});
test("Wall sampling: curved skin produces bounded source-triangle indices",()=>{
 const r=screenWallThickness(createFuselagePanelStl(),1,3);
 assert.ok(r.valid>0);assert.ok(r.belowThresholdTriangles.length>0);assert.ok(r.belowThresholdTriangles.every(i=>i>=0&&i<r.totalTriangles));
});
test("Thin-wall analytical reference: compression, flat plate buckling and free strain",()=>{
 const r=evaluateThinWallStrip({areaMm2:100,lengthMm:36,thicknessMm:2,bayWidthMm:20,youngModulusMPa:100000,poisson:0,compressionN:1000,expansionPerK:1e-5,deltaTemperatureC:100});
 assert.equal(r.averageCompressionMPa,10);assert.ok(Math.abs(r.idealStripBucklingMPa-4*Math.PI**2*100000/12*.01)<1e-8);assert.ok(Math.abs(r.freeExpansionMm-.036)<1e-8);
 assert.throws(()=>evaluateThinWallStrip({...r.input,thicknessMm:10}));
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {createFuselagePanelStl,createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
import {solveCoreStructural} from "../lib/core-structural-study";
import {isExactFuselageFixture} from "../lib/core-fuselage-structural";
import {DEFAULT_SERVICE_SETUP} from "../lib/service-load";
const bytes=createFuselagePanelStl(),setup={...DEFAULT_SERVICE_SETUP,fixedFace:"y-min" as const,forceXN:0,forceYN:100,forceZN:0,resolution:6};
test("Exact synthetic fuselage uses conforming skin solid mesh, retains enclosed volume, equilibrates actual load",()=>{
 assert.ok(isExactFuselageFixture(bytes));assert.ok(!isExactFuselageFixture(createOrientaiBenchmarkStl("calibration-cube")));
 const r=solveCoreStructural(bytes,1,setup);
 assert.equal(r.meshMethod,"CONFORMING_SYNTHETIC_SKIN");
 assert.ok(r.volumeDeviation<1e-5);assert.equal(r.field.mesh.cells,720);assert.equal(r.field.mesh.tetrahedra,4320);
 assert.ok(r.field.solver.relativeForceImbalance!<1e-4);
 assert.ok(r.field.solver.maxDisplacementMm>0&&r.field.solver.maxVonMisesMPa>0);
 assert.ok(Math.abs(r.field.solver.reactionForceN![1]+100)<.01);
 assert.ok(r.field.stress.values.every(Number.isFinite));
 const reverse=solveCoreStructural(bytes,1,{...setup,fixedFace:"y-max",forceYN:-100});
 assert.ok(Math.abs(reverse.field.solver.maxDisplacementMm-r.field.solver.maxDisplacementMm)/r.field.solver.maxDisplacementMm<.05);
});
test("Conforming fixture is source-byte-specific and only accepts axial clamps",()=>{
 assert.throws(()=>solveCoreStructural(bytes,1,{...setup,fixedFace:"x-min"}),/axial end clamps/);
 const copy=bytes.slice(0);new Uint8Array(copy)[0]^=1;assert.ok(!isExactFuselageFixture(copy));
});

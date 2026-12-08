import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateCoreHistory,coreHistoryDefaults,useProcessInputs,selectCoreHistoryResolution} from "../lib/core-lpbf-history";
import {calculateCoreProcess,defaultCoreProcess} from "../lib/core-lpbf-study";
import {createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
const zero={x:0,y:0,z:0};
const cube=()=>createOrientaiBenchmarkStl("calibration-cube");
const base={...coreHistoryDefaults(.04),resolution:8,recoatSecondsPerLayer:0,ambientTemperatureC:25,plateTemperatureC:25};
test("Core transient: zero heating preserves equilibrium, physical slab heights and source volume",()=>{
 const {result,volumeDeviation}=calculateCoreHistory(cube(),1,zero,{...base,laserPowerW:0});
 assert.equal(result.mesh.virtualSlabs,8);assert.equal(result.mesh.nominalLayers,500);
 assert.ok(volumeDeviation<1e-8);assert.equal(result.summary.absorbedEnergyJ,0);
 assert.ok(result.frames.every(f=>Math.abs(f.meanC-25)<1e-8&&f.field.values.length===36));
 assert.ok(result.summary.relativeEnergyImbalance<1e-4);
 assert.ok(Math.abs(result.frames.at(-1)!.zMm-20)<1e-8);
});
test("Core transient: selected build rotation changes actual slab height and nominal layer count",()=>{
 const bytes=cube(),view=new DataView(bytes);
 for(let i=0;i<view.getUint32(80,true);i++)for(let j=0;j<3;j++){const off=84+50*i+12+j*12;view.setFloat32(off+4,view.getFloat32(off+4,true)*.5,true);view.setFloat32(off+8,view.getFloat32(off+8,true)*.25,true);}
 const a=calculateCoreHistory(bytes,1,zero,{...base,laserPowerW:0}).result;
 const b=calculateCoreHistory(bytes,1,{x:0,y:90,z:0},{...base,laserPowerW:0}).result;
 assert.equal(a.mesh.nominalLayers,125);assert.equal(b.mesh.nominalLayers,500);
 assert.ok(Math.abs(a.frames.at(-1)!.zMm-5)<1e-6);assert.ok(Math.abs(b.frames.at(-1)!.zMm-20)<1e-6);
});
test("Core transient: nonzero energy input produces time-varying temperatures and conserved energy",()=>{
 const {result}=calculateCoreHistory(cube(),1,zero,{...base,laserPowerW:100});
 assert.ok(result.summary.absorbedEnergyJ>0);assert.ok(result.summary.peakSolidTemperatureC>25);
 assert.ok(result.summary.relativeEnergyImbalance<1e-4);assert.ok(result.frames.every((f,i)=>i===0||f.timeSeconds>result.frames[i-1].timeSeconds));
});
test("Process inputs copy without claiming retained-energy coupling is measured",()=>{
 const p=calculateCoreProcess(defaultCoreProcess(.04)),d=coreHistoryDefaults(.04),v=useProcessInputs(d,p);
 assert.equal(v.laserPowerW,p.input.powerW);assert.equal(v.densityKgM3,p.input.density);
 assert.equal(v.absorbedFraction,d.absorbedFraction);
});

test("Core thermal mesh screen refines a thin plate before integration and retains the volume gate",()=>{
 const bytes=cube(),view=new DataView(bytes);
 for(let i=0;i<view.getUint32(80,true);i++)for(let j=0;j<3;j++){const off=84+50*i+12+j*12+8;view.setFloat32(off,view.getFloat32(off,true)*.15,true);}
 const selected=selectCoreHistoryResolution(bytes,1,zero,base);
 assert.ok(selected.resolution>8&&selected.resolution<=16);
 assert.ok(selected.volumeDeviation<=.15);
 assert.throws(()=>selectCoreHistoryResolution(bytes,1,zero,base,8),/15%/);
});

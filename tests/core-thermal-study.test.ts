import {test} from "node:test";
import assert from "node:assert/strict";
import {createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
import {solvePartThermal} from "../lib/voxel-thermal";
import {checkThermalField,validThermalInput,THERMAL_PRESETS} from "../lib/core-thermal-study";
const bytes=createOrientaiBenchmarkStl("calibration-cube"),rotation={x:0,y:0,z:0};
for(const preset of THERMAL_PRESETS)test("Core temperature: analytic 20 mm cube / "+preset.id,()=>{
 const input={...preset.input};
 assert.ok(validThermalInput(input));
 const f=solvePartThermal(bytes,rotation,1,input);
 const h=.020/input.resolution;
 const expectedMin=input.baseTemperatureC+input.topFluxWm2*h/2/input.conductivityWmK;
 const expectedMax=input.baseTemperatureC+input.topFluxWm2*(.020-h/2)/input.conductivityWmK;
 assert.ok(Math.abs(f.min-expectedMin)<1e-5);
 assert.ok(Math.abs(f.max-expectedMax)<1e-5);
 assert.equal(f.values.length,36);
 assert.equal(f.mesh.cells,input.resolution**3);
 assert.ok(checkThermalField(f));
 assert.ok(Math.abs(f.solver.heatInputW-input.topFluxWm2*.020*.020)<1e-8);
});
test("Core temperature: finer voxel grid approaches analytic surface temperature",()=>{
 const input={...THERMAL_PRESETS[1].input},coarse=solvePartThermal(bytes,rotation,1,input),fine=solvePartThermal(bytes,rotation,1,{...input,resolution:18});
 const analytical=input.baseTemperatureC+input.topFluxWm2*.020/input.conductivityWmK;
 assert.ok(Math.abs(fine.max-analytical)<Math.abs(coarse.max-analytical));
 assert.ok(checkThermalField(fine));
});
test("Core temperature: real bridge geometry produces finite projected temperatures with energy balance",()=>{
 const f=solvePartThermal(createOrientaiBenchmarkStl("unsupported-bridge"),rotation,1,{...THERMAL_PRESETS[1].input,resolution:20});
 assert.ok(checkThermalField(f));
 assert.ok(f.max>f.min);
 assert.ok(f.values.length>36);
});
test("Core temperature: reject invalid input and unbalanced output",()=>{
 const input={...THERMAL_PRESETS[1].input};
 assert.ok(!validThermalInput({...input,conductivityWmK:0}));
 assert.ok(!validThermalInput({...input,resolution:12.5}));
 const f=solvePartThermal(bytes,rotation,1,input);
 assert.ok(!checkThermalField({...f,solver:{...f.solver,relativeEnergyImbalance:.01}}));
});

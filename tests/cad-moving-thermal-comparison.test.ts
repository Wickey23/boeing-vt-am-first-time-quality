import {test} from "node:test";
import assert from "node:assert/strict";
import {occupiedVoxelSegments,generateOccupiedVoxelScan} from "../lib/lpbf-occupied-voxel-scan";
import {MOVING_DEMO_INPUTS} from "../lib/lpbf-moving-source";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {verifiedCadExport} from "../lib/cad-mesh-verification";
import {compareCadMovingThermal} from "../lib/cad-moving-thermal-comparison";
import {DEFAULT_CAD_PREFLIGHT} from "../lib/cad-preflight-comparison";
const inputs={...MOVING_DEMO_INPUTS,layerThicknessMm:.04,laserPowerW:1,recoatSecondsPerLayer:0,resolution:6};
test("powered tracks do not bridge an empty voxel gap",()=>{
 const cells:Array<[number,number,number]>=[[0,0,0],[2,0,0],[0,0,1],[2,0,1]];
 const segments=occupiedVoxelSegments(cells,1,{minX:0,maxX:3,minY:0,maxY:1},10,100);
 assert.equal(segments.length,6);
 assert.deepEqual(segments.filter(s=>s.slab===0).map(s=>[s.x0Mm,s.x1Mm,s.powerW]),[[0,1,10],[1,2,0],[2,3,10]]);
});
test("generated scan hashes are deterministic and geometry-dependent",async()=>{
 const part={...DEFAULT_CAD_PART,widthMm:6,lengthMm:6,depthMm:6};
 const bytes=(p:typeof part)=>new TextEncoder().encode(verifiedCadExport(p).stl).buffer as ArrayBuffer;
 const a=await generateOccupiedVoxelScan(bytes(part),inputs);
 const b=await generateOccupiedVoxelScan(bytes(part),inputs);
 const c=await generateOccupiedVoxelScan(bytes({...part,widthMm:8}),inputs);
 assert.equal(a.plan.sha256,b.plan.sha256);
 assert.notEqual(a.plan.sha256,c.plan.sha256);
 assert.equal(a.poweredSegmentCount,36);
});
test("paired research reports regenerated scan evidence and numerical diagnostics",async()=>{
 const part={...DEFAULT_CAD_PART,widthMm:6,lengthMm:6,depthMm:6};
 const r=await compareCadMovingThermal(part,{...part,widthMm:8},inputs,DEFAULT_CAD_PREFLIGHT);
 assert.notEqual(r.before.sourceSha256,r.after.sourceSha256);
 assert.notEqual(r.before.scan.plan.sha256,r.after.scan.plan.sha256);
 assert.equal(r.before.engine,"lpbf-occupied-voxel-enthalpy-0.1");
 assert.ok(r.before.summary.relativeEnergyImbalance<=1e-4);
 assert.ok(Number.isFinite(r.delta.elapsedSeconds));
 assert.equal(r.modelScope,"research-not-qualified");
});

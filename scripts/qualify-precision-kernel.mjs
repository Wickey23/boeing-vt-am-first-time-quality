// Run only in the isolated precision qualification CI job.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part.ts";
import {buildPrecisionStep,precisionPlan,PRECISION_VOLUME_TOLERANCE} from "../lib/cad-precision-kernel.ts";
import {replicadKernel} from "../lib/cad-replicad-adapter.ts";
const require=createRequire(import.meta.url);
const replicad=await import("replicad");
const ocPackage=await import("replicad-opencascadejs");
const init=ocPackage.default?.default??ocPackage.default;
assert.equal(typeof init,"function","OpenCascade initializer must be callable");
const entry=require.resolve("replicad-opencascadejs");
const wasmPath=resolve(dirname(entry),"replicad_single.wasm");
const wasmBinary=await readFile(wasmPath);
const oc=await init({wasmBinary,locateFile:file=>resolve(dirname(entry),file)});
replicad.setOC(oc);
const kernel=replicadKernel(replicad);
const seed={id:"seed",xMm:-10,yMm:0,diameterMm:4};
const fixtures=[
 ["box",DEFAULT_CAD_PART],
 ["cylinder",{...DEFAULT_CAD_PART,profile:"circle",diameterMm:30}],
 ["through-hole",{...DEFAULT_CAD_PART,holeDiameterMm:8}],
 ["blind-pocket",{...DEFAULT_CAD_PART,surfaceFeatures:[{id:"p",kind:"pocket",xMm:0,yMm:0,diameterMm:8,heightMm:3}]}],
 ["boss",{...DEFAULT_CAD_PART,surfaceFeatures:[{id:"b",kind:"boss",xMm:0,yMm:0,diameterMm:8,heightMm:3}]}],
 ["mirror",{...DEFAULT_CAD_PART,holes:[seed],patterns:[{id:"m",sourceId:"seed",kind:"mirror",count:2,dxMm:0,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:90}]}],
 ["combined",{...DEFAULT_CAD_PART,holeDiameterMm:4,holes:[seed],surfaceFeatures:[{id:"b",kind:"boss",xMm:10,yMm:0,diameterMm:6,heightMm:3}]}]
];
await mkdir("precision-qualification",{recursive:true});
const report=[];
for(const [name,part] of fixtures){
 const result=buildPrecisionStep(part,kernel),expected=precisionPlan(part).nominalVolumeMm3;
 const raw=await result.step.text();
 assert.match(raw,/^\s*ISO-10303-21;/i);
 assert.match(raw,/END-ISO-10303-21;\s*$/i);
 const imported=await replicad.importSTEP(result.step);
 try{
  const roundTrip=replicad.measureVolume(imported),relativeError=Math.abs(roundTrip-expected)/expected;
  assert.ok(Number.isFinite(roundTrip)&&roundTrip>0&&relativeError<=PRECISION_VOLUME_TOLERANCE,name+" STEP round-trip volume mismatch");
  await writeFile("precision-qualification/"+name+".step",Buffer.from(await result.step.arrayBuffer()));
  report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:roundTrip,relativeError,operationCount:result.operationCount});
  console.log(name,"passed",relativeError);
 }finally{imported.delete();}
}
await writeFile("precision-qualification/report.json",JSON.stringify({runtime:"replicad 1.2.1 / replicad-opencascadejs 1.2.1",fixtures:report},null,2));

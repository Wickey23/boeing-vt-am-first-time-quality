// Run only in the isolated precision qualification CI job.
import assert from "node:assert/strict";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {createHash} from "node:crypto";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part.ts";
import {buildPrecisionStep,precisionPlan,PRECISION_VOLUME_TOLERANCE} from "../lib/cad-precision-kernel.ts";
import {analyzeBooleanChain,buildBooleanChain} from "../lib/cad-boolean-chain.ts";
import {validateBooleanPreview} from "../lib/cad-boolean-preview.ts";
import {booleanPlan,buildBooleanStep,checkBooleanEvidence} from "../lib/cad-precision-boolean.ts";
import {replicadBooleanKernel,inspectBooleanBody} from "../lib/cad-replicad-boolean.ts";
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
const boundsToleranceMm=1e-4;
function checkShape(shape,expectedBounds,label){
 const bbox=shape.boundingBox;
 let bounds;
 try{bounds=bbox.bounds.map(p=>Array.from(p));}
 finally{bbox.delete();}
 assert.equal(bounds.length,2);
 for(let k=0;k<2;k++)for(let axis=0;axis<3;axis++){
  assert.ok(Number.isFinite(bounds[k][axis])&&Math.abs(bounds[k][axis]-expectedBounds[k][axis])<=boundsToleranceMm,label+" bounds mismatch "+k+"/"+axis);
 }
 const solids=shape.solids;
 assert.ok(Array.isArray(solids),label+" missing solid enumeration");
 try{assert.equal(solids.length,1,label+" expected exactly one solid");}
 finally{for(const solid of solids)if(solid!==shape)solid.delete();}
 return bounds;
}
// Actual runtime ownership check: neither boolean operation may invalidate operands.
for(const operation of ["cut","fuse"]){
 const a=replicad.makeBox([0,0,0],[2,2,2]),b=replicad.makeBox([1,1,1],[3,3,3]);
 let output;
 try{
  output=kernel[operation](a,b);
  assert.notEqual(output,a);assert.notEqual(output,b);
  assert.ok(Math.abs(replicad.measureVolume(a)-8)<1e-7);
  assert.ok(Math.abs(replicad.measureVolume(b)-8)<1e-7);
  assert.ok(Math.abs(replicad.measureVolume(output)-(operation==="cut"?7:15))<1e-7);
 }finally{if(output&&output!==a&&output!==b)output.delete();b.delete();a.delete();}
}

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
const independentVolumes={
 box:40*30*8,
 cylinder:Math.PI*15**2*8,
 "through-hole":40*30*8-Math.PI*4**2*8,
 "blind-pocket":40*30*8-Math.PI*4**2*3,
 boss:40*30*8+Math.PI*4**2*3,
 mirror:40*30*8-2*Math.PI*2**2*8,
 combined:40*30*8-2*Math.PI*2**2*8+Math.PI*3**2*3
};
const report=[];
for(const [name,part] of fixtures){
 const plan=precisionPlan(part),expected=independentVolumes[name];
 assert.ok(Math.abs(plan.nominalVolumeMm3-expected)<=1e-8*expected,name+" independent analytical volume mismatch");
 const p=plan.base;
 const expectedBounds=p.kind==="box"?[p.min.slice(),p.max.slice()]:[[p.origin[0]-p.radiusMm,p.origin[1]-p.radiusMm,p.origin[2]],[p.origin[0]+p.radiusMm,p.origin[1]+p.radiusMm,p.origin[2]+p.heightMm]];
 for(const op of plan.operations)if(op.kind==="fuse"&&op.tool.kind==="cylinder")expectedBounds[1][2]=Math.max(expectedBounds[1][2],op.tool.origin[2]+op.tool.heightMm);
 let nativeBounds;
 const checkedKernel={...kernel,step:body=>{nativeBounds=checkShape(body,expectedBounds,name+" native");return kernel.step(body);}};
 const result=buildPrecisionStep(part,checkedKernel);
 const raw=await result.step.text();
 assert.match(raw,/^\s*ISO-10303-21;/i);
 assert.match(raw,/END-ISO-10303-21;\s*$/i);
 const imported=await replicad.importSTEP(result.step);
 try{
  const roundTrip=replicad.measureVolume(imported),relativeError=Math.abs(roundTrip-expected)/expected;
  assert.ok(Number.isFinite(roundTrip)&&roundTrip>0&&relativeError<=PRECISION_VOLUME_TOLERANCE,name+" STEP round-trip volume mismatch");
  const importedBounds=checkShape(imported,expectedBounds,name+" STEP reimport");
  const bytes=Buffer.from(await result.step.arrayBuffer());
  await writeFile("precision-qualification/"+name+".step",bytes);
  report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:roundTrip,relativeError,operationCount:result.operationCount,expectedBounds,nativeBounds,importedBounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});
  console.log(name,"passed",relativeError);
  await writeFile("precision-qualification/partial-report.json",JSON.stringify({status:"incomplete until all fixtures pass",fixtures:report},null,2));
 }finally{imported.delete();}
}
for(const [kind,expected,expectedBounds] of [["union",15,[[0,0,0],[3,3,3]]],["subtract",7,[[0,0,0],[2,2,2]]],["intersect",1,[[1,1,1],[2,2,2]]]]){
 const name="boolean-"+kind,plan=booleanPlan(kind,{kind:"box",min:[0,0,0],max:[2,2,2]},{kind:"box",min:[1,1,1],max:[3,3,3]});
 assert.equal(plan.expectedVolumeMm3,expected);assert.deepEqual(plan.expectedBounds,expectedBounds);
 const result=buildBooleanStep(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{
 const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.01,angularTolerance:10});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");
 }finally{imported.delete();}
}
{
 const name="boolean-chain",nodes=[{id:"a",kind:"box",box:{kind:"box",min:[0,0,0],max:[2,2,2]}},{id:"b",kind:"box",box:{kind:"box",min:[1,1,1],max:[3,3,3]}},{id:"u",kind:"union",target:"a",tool:"b"},{id:"c",kind:"box",box:{kind:"box",min:[1,0,0],max:[2,3,3]}},{id:"r",kind:"intersect",target:"u",tool:"c"}];
 const plan=analyzeBooleanChain(nodes,"r"),expected=7,expectedBounds=[[1,0,0],[2,3,3]];
 assert.equal(plan.expectedVolumeMm3,expected);assert.deepEqual(plan.expectedBounds,expectedBounds);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);const mesh=imported.mesh({tolerance:.01,angularTolerance:10});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:2,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,kind,a,b,expected,expectedBounds] of [
 ["coaxial-subtract","subtract",{kind:"cylinder",origin:[0,0,0],direction:[0,0,1],radiusMm:2,heightMm:4},{kind:"cylinder",origin:[0,0,-1],direction:[0,0,1],radiusMm:1,heightMm:6},12*Math.PI,[[-2,-2,0],[2,2,4]]],
 ["coaxial-x-union","union",{kind:"cylinder",origin:[0,0,0],direction:[1,0,0],radiusMm:2,heightMm:3},{kind:"cylinder",origin:[2,0,0],direction:[1,0,0],radiusMm:1,heightMm:3},14*Math.PI,[[0,-2,-2],[5,2,2]]],
 ["coaxial-y-intersect","intersect",{kind:"cylinder",origin:[0,0,0],direction:[0,1,0],radiusMm:2,heightMm:4},{kind:"cylinder",origin:[0,1,0],direction:[0,1,0],radiusMm:1,heightMm:4},3*Math.PI,[[-1,1,-1],[1,4,1]]]
 ]){
 const plan=analyzeBooleanChain([{id:"a",kind:"cylinder",cylinder:a},{id:"b",kind:"cylinder",cylinder:b},{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-9);assert.deepEqual(plan.expectedBounds,expectedBounds);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,nodes,expected,expectedBounds] of [
 ["mixed-through-hole",[{id:"a",kind:"box",box:{kind:"box",min:[-5,-5,0],max:[5,5,4]}},{id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,-1],direction:[0,0,1],radiusMm:2,heightMm:6}},{id:"r",kind:"subtract",target:"a",tool:"b"}],400-16*Math.PI,[[-5,-5,0],[5,5,4]]],
 ["mixed-boss",[{id:"a",kind:"box",box:{kind:"box",min:[-5,-5,0],max:[5,5,4]}},{id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,3],direction:[0,0,1],radiusMm:2,heightMm:3}},{id:"r",kind:"union",target:"a",tool:"b"}],400+8*Math.PI,[[-5,-5,0],[5,5,6]]],
 ["mixed-intersection",[{id:"a",kind:"box",box:{kind:"box",min:[0,-5,-5],max:[4,5,5]}},{id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[2,1,0],direction:[1,0,0],radiusMm:2,heightMm:4}},{id:"r",kind:"intersect",target:"a",tool:"b"}],8*Math.PI,[[2,-1,-2],[4,3,2]]],
 ["mixed-two-holes",[{id:"a",kind:"box",box:{kind:"box",min:[-5,-5,0],max:[5,5,4]}},{id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[-2,0,-1],direction:[0,0,1],radiusMm:1,heightMm:6}},{id:"h",kind:"subtract",target:"a",tool:"b"},{id:"c",kind:"cylinder",cylinder:{kind:"cylinder",origin:[2,0,-1],direction:[0,0,1],radiusMm:1,heightMm:6}},{id:"r",kind:"subtract",target:"h",tool:"c"}],400-8*Math.PI,[[-5,-5,0],[5,5,4]]]
 ]){
 const plan=analyzeBooleanChain(nodes,"r");assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);assert.deepEqual(plan.expectedBounds,expectedBounds);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:plan.operationCount,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
{
 const name="rotated-box-intersection",nodes=[{id:"a",kind:"box",box:{kind:"box",min:[-1,-1,0],max:[1,1,2]}},{id:"b",kind:"rotated-box",box:{kind:"rotated-box",min:[-1,-1,0],max:[1,1,2],angleDeg:45}},{id:"r",kind:"intersect",target:"a",tool:"b"}];
 const plan=analyzeBooleanChain(nodes,"r"),expected=16*(Math.SQRT2-1),expectedBounds=[[-1,-1,0],[1,1,2]];
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);const mesh=imported.mesh({tolerance:.01,angularTolerance:10});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,nodes,expected,expectedBounds] of [
 ["oriented-x-intersection",[{id:"a",kind:"box",box:{kind:"box",min:[-1,-1,-1],max:[1,1,1]}},{id:"b",kind:"oriented-box",box:{kind:"oriented-box",min:[-1,-1,-1],max:[1,1,1],origin:[0,0,0],rotationDeg:[45,0,0]}},{id:"r",kind:"intersect",target:"a",tool:"b"}],16*(Math.SQRT2-1),[[-1,-1,-1],[1,1,1]]],
 ["oriented-xyz-union",[{id:"a",kind:"box",box:{kind:"box",min:[-5,-5,-5],max:[5,5,5]}},{id:"b",kind:"oriented-box",box:{kind:"oriented-box",min:[-1,-1,-1],max:[1,1,1],origin:[1,0,0],rotationDeg:[25,35,15]}},{id:"r",kind:"union",target:"a",tool:"b"}],1000,[[-5,-5,-5],[5,5,5]]]
 ]){
 const plan=analyzeBooleanChain(nodes,"r");assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.01,angularTolerance:10});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:plan.operationCount,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,kind,a,b,expected,expectedBounds] of [
 ["oblique-coaxial-cut","subtract",{kind:"cylinder",origin:[0,0,0],direction:[.6,0,.8],radiusMm:2,heightMm:4},{kind:"cylinder",origin:[-.6,0,-.8],direction:[.6,0,.8],radiusMm:1,heightMm:6},12*Math.PI,[[-1.6,-2,-1.2],[4,2,4.4]]],
 ["oblique-coaxial-union","union",{kind:"cylinder",origin:[0,0,0],direction:[.6,0,.8],radiusMm:2,heightMm:3},{kind:"cylinder",origin:[1.2,0,1.6],direction:[.6,0,.8],radiusMm:1,heightMm:3},14*Math.PI,[[-1.6,-2,-1.2],[3.8,2,4.6]]]
 ]){
 const plan=analyzeBooleanChain([{id:"a",kind:"cylinder",cylinder:a},{id:"b",kind:"cylinder",cylinder:b},{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 for(let i=0;i<2;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(plan.expectedBounds[i][j]-expectedBounds[i][j])<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,kind,expected,expectedBounds] of [
 ["parallel-cylinder-lens","intersect",4*(8*Math.PI/3-2*Math.sqrt(3)),[[0,-Math.sqrt(3),0],[2,Math.sqrt(3),4]]],
 ["parallel-cylinder-union","union",32*Math.PI-4*(8*Math.PI/3-2*Math.sqrt(3)),[[-2,-2,0],[4,2,4]]]
 ]){
 const a={id:"a",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,0],direction:[0,0,1],radiusMm:2,heightMm:4}},b={...a,id:"b",cylinder:{...a.cylinder,origin:[2,0,0]}};
 const plan=analyzeBooleanChain([a,b,{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 for(let i=0;i<2;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(plan.expectedBounds[i][j]-expectedBounds[i][j])<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,kind,expected,expectedBounds] of [
 ["crossing-cylinder-intersection","intersect",16/3,[[-1,-1,-1],[1,1,1]]],
 ["crossing-cylinder-union","union",12*Math.PI-16/3,[[-3,-1,-3],[3,1,3]]]
 ]){
 const a={id:"a",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,-3],direction:[0,0,1],radiusMm:1,heightMm:6}},b={id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[-3,0,0],direction:[1,0,0],radiusMm:1,heightMm:6}};
 const plan=analyzeBooleanChain([a,b,{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 for(let i=0;i<2;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(plan.expectedBounds[i][j]-expectedBounds[i][j])<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,kind,expected,expectedBounds] of [
 ["unequal-crossing-intersection","intersect",12.160319905383187,[[-2,-1,-1],[2,1,1]]],
 ["unequal-crossing-hole","subtract",32*Math.PI-12.160319905383187,[[-2,-2,-4],[2,2,4]]]
 ]){
 const a={id:"a",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,-4],direction:[0,0,1],radiusMm:2,heightMm:8}},b={id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[-4,0,0],direction:[1,0,0],radiusMm:1,heightMm:8}};
 const plan=analyzeBooleanChain([a,b,{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 for(let i=0;i<2;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(plan.expectedBounds[i][j]-expectedBounds[i][j])<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
for(const [name,aOrigin,aHeight,kind,expected,expectedBounds] of [
 ["clipped-half-intersection",[0,0,-3],6,"intersect",8/3,[[0,-1,-1],[1,1,1]]],
 ["clipped-quarter-intersection",[0,0,0],3,"intersect",4/3,[[0,-1,0],[1,1,1]]],
 ["clipped-half-union",[0,0,-3],6,"union",9*Math.PI-8/3,[[-1,-1,-3],[3,1,3]]]
 ]){
 const a={id:"a",kind:"cylinder",cylinder:{kind:"cylinder",origin:aOrigin,direction:[0,0,1],radiusMm:1,heightMm:aHeight}},b={id:"b",kind:"cylinder",cylinder:{kind:"cylinder",origin:[0,0,0],direction:[1,0,0],radiusMm:1,heightMm:3}};
 const plan=analyzeBooleanChain([a,b,{id:"r",kind,target:"a",tool:"b"}],"r");
 assert.ok(Math.abs(plan.expectedVolumeMm3-expected)<1e-8);
 for(let i=0;i<2;i++)for(let j=0;j<3;j++)assert.ok(Math.abs(plan.expectedBounds[i][j]-expectedBounds[i][j])<1e-8);
 const result=buildBooleanChain(plan,replicadBooleanKernel(replicad)),imported=await replicad.importSTEP(result.step);
 try{const evidence={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,evidence);
 const mesh=imported.mesh({tolerance:.002,angularTolerance:.05});validateBooleanPreview(plan,Array.from(mesh.vertices),Array.from(mesh.triangles));
 const bytes=Buffer.from(await result.step.arrayBuffer());await writeFile("precision-qualification/"+name+".step",bytes);
 report.push({name,nominalVolumeMm3:expected,kernelVolumeMm3:result.volumeMm3,reimportedVolumeMm3:evidence.volumeMm3,relativeError:Math.abs(evidence.volumeMm3-expected)/expected,operationCount:1,expectedBounds,nativeBounds:result.bounds,importedBounds:evidence.bounds,solidCount:1,stepSha256:createHash("sha256").update(bytes).digest("hex")});console.log(name,"passed");}finally{imported.delete();}
}
await writeFile("precision-qualification/report.json",JSON.stringify({runtime:"replicad 1.2.1 / replicad-opencascadejs 1.2.1",boundsToleranceMm,volumeRelativeTolerance:PRECISION_VOLUME_TOLERANCE,booleanOwnership:"verified-cut-and-fuse",fixtures:report},null,2));

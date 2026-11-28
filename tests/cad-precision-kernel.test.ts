import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,type CadPart} from "../lib/native-cad-part";
import {precisionPlan,buildPrecisionStep,type PrecisionKernel,type PrecisionPrimitive} from "../lib/cad-precision-kernel";
import {replicadKernel,type ReplicadBody,type ReplicadApi} from "../lib/cad-replicad-adapter";
const part:CadPart={...DEFAULT_CAD_PART,holeDiameterMm:4,holes:[{id:"h",xMm:-10,yMm:0,diameterMm:4}],surfaceFeatures:[{id:"b",kind:"boss",xMm:10,yMm:0,diameterMm:6,heightMm:3}]};
test("precision plan preserves center, units, cuts and boss overlap",()=>{
 const p=precisionPlan(part);
 assert.deepEqual(p.base,{kind:"box",min:[-20,-15,0],max:[20,15,8]});
 assert.deepEqual(p.operations.map(x=>x.kind),["cut","cut","fuse"]);
 assert.deepEqual(p.operations[0].tool,{kind:"cylinder",radiusMm:2,heightMm:8.2,origin:[0,0,-.1]});
 assert.ok(Math.abs(p.nominalVolumeMm3-(9600-2*Math.PI*4*8+Math.PI*9*3))<1e-8);
 assert.equal(precisionPlan({...part,suppressedIds:["b"]}).operations.length,2);
 assert.throws(()=>precisionPlan({...DEFAULT_CAD_PART,corner:{kind:"fillet",sizeMm:3}}),/prototype/);
});
test("kernel adapter uses independent handles and disposes them even on failure",()=>{
 let next=0;const created:number[]=[],disposed:number[]=[],calls:string[]=[];
 const create=()=>{const id=++next;created.push(id);return id;};
 const kernel:PrecisionKernel<number>={create:(_p:PrecisionPrimitive)=>create(),cut:()=>{calls.push("cut");return create();},fuse:()=>{calls.push("fuse");return create();},volume:()=>precisionPlan(part).nominalVolumeMm3,step:()=>new Blob(["mock STEP output"]),dispose:id=>{disposed.push(id);}};
 assert.equal(buildPrecisionStep(part,kernel).operationCount,3);
 assert.deepEqual(calls,["cut","cut","fuse"]);assert.deepEqual(disposed,[...created].reverse());
 assert.throws(()=>buildPrecisionStep(part,{...kernel,volume:()=>1}),/volume/);
 assert.equal(disposed.length,created.length);
});
test("Replicad structural adapter delegates volume measurement and releases shape (mock, not WASM)",()=>{
 let released=0,shapeReleased=0;
 const body:ReplicadBody={cut:()=>body,fuse:()=>body,blobSTEP:()=>new Blob(["mock"]),delete:()=>{shapeReleased++;}};
 const api:ReplicadApi={makeBox:()=>body,makeCylinder:()=>body,measureVolume:()=>{released++;return 9600;}};
 const result=buildPrecisionStep(DEFAULT_CAD_PART,replicadKernel(api));
 assert.equal(result.volumeMm3,9600);assert.equal(released,1);assert.equal(shapeReleased,1);
});

test("precision Boolean aliases fail closed and all acquired handles are released",()=>{
 let next=0;const disposed:number[]=[];
 const kernel:PrecisionKernel<number>={create:()=>++next,cut:body=>body,fuse:body=>body,volume:()=>9600,step:()=>new Blob(["mock"]),dispose:id=>{disposed.push(id);}};
 assert.throws(()=>buildPrecisionStep(part,kernel),/previously owned handle/);
 assert.deepEqual(disposed,[2,1]);
});
test("cleanup failure still attempts disposal of all remaining handles",()=>{
 let next=0;const disposed:number[]=[];
 const kernel:PrecisionKernel<number>={create:()=>++next,cut:()=>++next,fuse:()=>++next,volume:()=>precisionPlan(part).nominalVolumeMm3,step:()=>new Blob(["mock"]),dispose:id=>{disposed.push(id);if(id===7)throw Error("mock disposal fault");}};
 assert.throws(()=>buildPrecisionStep(part,kernel),/cleanup failed/);
 assert.deepEqual(disposed,[7,6,5,4,3,2,1]);
});

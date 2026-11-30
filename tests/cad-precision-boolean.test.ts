import {test} from "node:test";
import assert from "node:assert/strict";
import {booleanPlan,buildBooleanStep,checkBooleanEvidence,type BooleanKernel} from "../lib/cad-precision-boolean";
const box=(min:number[],max:number[])=>({kind:"box",min,max});
const a=box([0,0,0],[2,2,2]),b=box([1,1,1],[3,3,3]);
test("independent Boolean volumes and bounds including cut slab",()=>{
 assert.equal(booleanPlan("union",a,b).expectedVolumeMm3,15);
 assert.equal(booleanPlan("subtract",a,b).expectedVolumeMm3,7);
 assert.equal(booleanPlan("intersect",a,b).expectedVolumeMm3,1);
 assert.deepEqual(booleanPlan("subtract",a,box([-1,-1,-1],[1,3,3])).expectedBounds,[[1,0,0],[2,2,2]]);
 assert.throws(()=>booleanPlan("subtract",a,box([.5,-1,-1],[1.5,3,3])),/disconnected/);
 assert.throws(()=>booleanPlan("subtract",a,a),/entire target/);
 assert.throws(()=>booleanPlan("union",a,box([2,0,0],[4,2,2])),/overlap/);
});
test("kernel output validation and ownership are fail closed",()=>{
 const p=booleanPlan("union",a,b),disposed:number[]=[];let id=0;
 const k:BooleanKernel<number>={create:()=>++id,fuse:()=>++id,cut:()=>++id,intersect:()=>++id,volume:s=>s===3?15:8,inspect:()=>({solidCount:1,bounds:p.expectedBounds}),step:()=>new Blob(["step"]),dispose:s=>{disposed.push(s);}};
 assert.equal(buildBooleanStep(p,k).volumeMm3,15);assert.deepEqual(disposed,[3,2,1]);
 assert.throws(()=>checkBooleanEvidence(p,{volumeMm3:15,solidCount:2,bounds:p.expectedBounds}),/single-solid/);
 assert.throws(()=>checkBooleanEvidence(p,{volumeMm3:14,solidCount:1,bounds:p.expectedBounds}),/volume/);
});

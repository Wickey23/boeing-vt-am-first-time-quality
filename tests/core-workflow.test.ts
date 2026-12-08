import {test} from "node:test";
import assert from "node:assert/strict";
import {CORE_FLOW,flowIndex,flowAvailable,flowNext} from "../lib/core-workflow";
test("All nine top-level stages are reachable in declared order; grouped tabs map correctly",()=>{
 const gates=[true,true,true,true];
 for(let i=0;i<CORE_FLOW.length;i++){
 const s=CORE_FLOW[i];assert.equal(flowIndex(s.step,s.tab),i);
 assert.equal(flowAvailable(i,gates),true);
 assert.equal(flowNext(i,gates)?.id,CORE_FLOW[i+1]?.id);
 }
 for(const tab of ["process","layers","thermal","history","assessment"])assert.equal(flowIndex(3,tab),4);
});
test("Required geometry and risk evidence cannot be skipped by Continue",()=>{
 assert.equal(flowNext(0,[false,false,false,false]),null);
 assert.equal(flowNext(1,[true,false,false,false]),null);
 assert.equal(flowNext(2,[true,true,false,false]),null);
 assert.equal(flowNext(3,[true,true,true,false]),null);
 assert.equal(flowAvailable(7,[true,true,true,false]),false);
 assert.equal(flowAvailable(4,[true,true,true,false]),true);
});
test("Optional build and structural analyses need not be fabricated or completed to export",()=>{
 const gates=[true,true,true,true];
 assert.equal(flowNext(4,gates)?.id,"aerospace");
 assert.equal(flowNext(5,gates)?.id,"service");
 assert.equal(flowNext(6,gates)?.id,"export");
 assert.equal(flowNext(7,gates)?.id,"preview");
 assert.equal(flowAvailable(8,[true,true,true,false]),false);
});

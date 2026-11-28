import {test} from "node:test";
import assert from "node:assert/strict";
import {TOUR_STEPS,readTourProgress} from "../lib/workbench-tour";
test("tour includes the released feature groups and limitations",()=>{
 assert.equal(TOUR_STEPS.length,13);
 assert.equal(new Set(TOUR_STEPS.map(s=>s.title)).size,13);
 assert.ok(TOUR_STEPS.every(s=>s.instructions.length>=2&&s.limit.length>20));
});
test("tour restores valid progress and ignores malformed or stale storage",()=>{
 assert.deepEqual(readTourProgress('{"step":5,"completed":false}'),{step:5,completed:false});
 for(const raw of [null,"bad",'{"step":99,"completed":true}','{"step":-1,"completed":false}','{"step":1.5,"completed":false}'])
  assert.deepEqual(readTourProgress(raw),{step:0,completed:false});
});

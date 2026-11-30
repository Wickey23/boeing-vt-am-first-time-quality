import {test} from "node:test";
import assert from "node:assert/strict";
import {TOURS,readTourProgress,tourKey,type TourWorkspace} from "../lib/cad-onboarding";
test("each workspace has unique, actionable onboarding steps and a separate progress key",()=>{
 const keys=Object.keys(TOURS) as TourWorkspace[];
 assert.equal(new Set(keys.map(tourKey)).size,keys.length);
 for(const k of keys){assert.ok(TOURS[k].length>=3);assert.equal(new Set(TOURS[k].map(s=>s.id)).size,TOURS[k].length);assert.ok(TOURS[k].every(s=>s.target&&s.title&&s.body));}
});
test("invalid or outdated progress resets instead of indexing outside the guide",()=>{
 for(const v of [null,{version:0,index:2,status:"completed"},{version:1,index:99,status:"in-progress"},{version:1,index:-1,status:"skipped"}])assert.deepEqual(readTourProgress(v,"part"),{version:1,index:0,status:"in-progress"});
 assert.deepEqual(readTourProgress({version:1,index:2,status:"skipped"},"part"),{version:1,index:2,status:"skipped"});
});

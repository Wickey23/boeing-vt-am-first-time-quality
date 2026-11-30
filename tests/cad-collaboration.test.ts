import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {readCloudSnapshot,nextCloudRevision,cloudConfig} from "../lib/cad-collaboration";
test("review snapshot permits only one verified committed part",()=>{
 const input={schema:"orientai.part-review.v1",document:{schema:2,history:[{...DEFAULT_CAD_PART,attachment:"not shared"}],index:0}};
 const s=readCloudSnapshot(input);assert.equal(s.document.history[0].name,DEFAULT_CAD_PART.name);assert.equal("attachment" in s.document.history[0],false);
 assert.throws(()=>readCloudSnapshot({...input,document:{schema:2,history:[DEFAULT_CAD_PART,DEFAULT_CAD_PART],index:1}}),/single committed/);
 assert.throws(()=>readCloudSnapshot({...input,document:{schema:2,history:[{...DEFAULT_CAD_PART,depthMm:-1}],index:0}}));
});
test("revision sequence and public-only configuration are bounded",()=>{
 assert.deepEqual(nextCloudRevision(0),{revision:1,previous_revision:null});assert.deepEqual(nextCloudRevision(7),{revision:8,previous_revision:7});assert.throws(()=>nextCloudRevision(-1));
 assert.equal(cloudConfig("https://example.supabase.co","sb_secret_test"),null);
 assert.equal(cloudConfig("https://example.com","sb_publishable_test"),null);
 assert.ok(cloudConfig("https://example.supabase.co","sb_publishable_test"));
});

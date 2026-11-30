import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {readCloudSnapshot,nextCloudRevision,cloudConfig,reviewRevisionQuery,readAuthorizedRevision} from "../lib/cad-collaboration";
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

test("nested feature metadata cannot leak in the upload snapshot",()=>{
 const part={...DEFAULT_CAD_PART,
  holes:[{id:"h",xMm:-10,yMm:0,diameterMm:4,attachment:"private-hole"}],
  surfaceFeatures:[{id:"b",kind:"boss",xMm:10,yMm:0,diameterMm:4,heightMm:2,attachment:"private-boss"}],
  patterns:[{id:"p",sourceId:"h",kind:"linear",count:2,dxMm:0,dyMm:8,centerXMm:0,centerYMm:0,angleDeg:0,attachment:"private-pattern"}],
  vertices:[{xMm:0,yMm:0,attachment:"unused"}]};
 const s=readCloudSnapshot({schema:"orientai.part-review.v1",document:{schema:2,history:[part],index:0}});
 assert.doesNotMatch(JSON.stringify(s),/private-|attachment|unused/);
 assert.equal(s.document.history[0].patterns?.length,1);
});
test("revision metadata listing excludes geometry and missing authorization fails closed",()=>{
 const id="00000000-0000-0000-0000-000000000001";
 assert.doesNotMatch(reviewRevisionQuery(id),/snapshot/);
 assert.match(reviewRevisionQuery(id,2),/revision=eq\.2&select=revision,snapshot/);
 assert.throws(()=>reviewRevisionQuery(id+"&bad"),/identity/);
 assert.throws(()=>reviewRevisionQuery(id,0),/revision/);
 assert.throws(()=>readAuthorizedRevision([],2),/access revoked/);
 assert.throws(()=>readAuthorizedRevision([{revision:1,snapshot:{}}],2),/access revoked/);
 const s=readAuthorizedRevision([{revision:2,snapshot:{schema:"orientai.part-review.v1",document:{schema:2,history:[DEFAULT_CAD_PART],index:0}}}],2);
 assert.equal(s.document.history[0].name,DEFAULT_CAD_PART.name);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {DEFAULT_CAD_PART,cadPartStl} from "../lib/native-cad-part";
import {cadRevisionEvidence,compareCadRevisions} from "../lib/cad-revision-evidence";
test("revision evidence identifies actual STL bytes and validated geometry",async()=>{
 const evidence=await cadRevisionEvidence(DEFAULT_CAD_PART);
 assert.equal(evidence.stlSha256,createHash("sha256").update(cadPartStl(DEFAULT_CAD_PART)).digest("hex"));
 assert.match(evidence.definitionSha256,/^[a-f0-9]{64}$/);
 assert.equal(evidence.nominalVolumeMm3,9600);
 assert.equal(evidence.openEdges,0);assert.equal(evidence.nonManifoldEdges,0);assert.equal(evidence.connectedShells,1);
});
test("definition hash ignores object key order but tracks editable changes",async()=>{
 const a=await cadRevisionEvidence(DEFAULT_CAD_PART);
 const b=await cadRevisionEvidence({...DEFAULT_CAD_PART,name:"Renamed"});
 const reordered=Object.fromEntries(Object.entries(DEFAULT_CAD_PART).reverse()) as typeof DEFAULT_CAD_PART;
 assert.equal(a.definitionSha256,(await cadRevisionEvidence(reordered)).definitionSha256);
 assert.notEqual(a.definitionSha256,b.definitionSha256);
 assert.equal(a.stlSha256,b.stlSha256);
});
test("geometry comparison reports volume and area change rather than a printability claim",async()=>{
 const c=await compareCadRevisions(DEFAULT_CAD_PART,{...DEFAULT_CAD_PART,depthMm:12});
 assert.equal(c.delta.volumeMm3,4800);assert.equal(c.delta.volumePercent,50);
 assert.equal(c.sameGeometry,false);assert.equal(c.delta.surfaceAreaMm2,560);
 await assert.rejects(()=>cadRevisionEvidence({...DEFAULT_CAD_PART,depthMm:0}));
});

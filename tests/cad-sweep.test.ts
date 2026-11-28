import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics,cadPartStl,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {SWEEP_EXAMPLE,validateSweep,sweepMetrics,type CadSweep} from "../lib/cad-sweep";
import {auditSTL} from "../lib/stl-mesh-audit";
import {localCadProposal} from "../lib/cad-proposal";
const part=(sweep:CadSweep):CadPart=>({...DEFAULT_CAD_PART,profile:"sweep",sweep});
function check(p:CadPart,expected:number){
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-7);
 const bytes=new TextEncoder().encode(cadPartStl(p));
 const a=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
 assert.ok(Math.abs((a.solidVolumeMm3??0)/expected-1)<.003);
}
test("straight solid and hollow sweeps match cylinder volumes",()=>{
 check(part({...SWEEP_EXAMPLE,kind:"straight",boreMm:0}),Math.PI*25*40);
 check(part({...SWEEP_EXAMPLE,kind:"straight"}),Math.PI*(25-9)*40);
});
test("90 degree hollow elbow preserves bore and nominal arc volume",()=>{
 check(part(SWEEP_EXAMPLE),Math.PI*(25-9)*30*Math.PI/2);
 assert.ok(Math.abs(sweepMetrics(SWEEP_EXAMPLE).pathLengthMm-15*Math.PI)<1e-8);
});
test("180 degree solid bend is one consistently oriented closed shell",()=>{
 check(part({...SWEEP_EXAMPLE,boreMm:0,angleDeg:180}),Math.PI*25*30*Math.PI);
});
test("invalid sweep parameters and incompatible features are rejected",()=>{
 assert.throws(()=>validateSweep({...SWEEP_EXAMPLE,boreMm:10}),/wall/);
 assert.throws(()=>validateSweep({...SWEEP_EXAMPLE,bendRadiusMm:4}),/self-intersection/);
 assert.throws(()=>validateSweep({...SWEEP_EXAMPLE,angleDeg:181}),/range/);
 assert.throws(()=>validateCadPart({...part(SWEEP_EXAMPLE),holeDiameterMm:3}),/circular section/);
 assert.equal(localCadProposal("set depth to 12 mm",part(SWEEP_EXAMPLE)).part,null);
});
test("editable revision retains sweep definition",()=>{
 const d=cadDocument([DEFAULT_CAD_PART,part(SWEEP_EXAMPLE)],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartStl,cadPartMetrics,validateCadPart,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {REVOLVE_EXAMPLE,validateRevolveProfile} from "../lib/cad-revolve";
import {auditSTL} from "../lib/stl-mesh-audit";
const rz=(pairs:number[][])=>pairs.map(([xMm,yMm])=>({xMm,yMm}));
const part=(vertices=REVOLVE_EXAMPLE):CadPart=>({...DEFAULT_CAD_PART,profile:"revolve",vertices});
function check(p:CadPart,expected:number){
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-7);
 const bytes=new TextEncoder().encode(cadPartStl(p));
 const audit=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(audit.openEdges,0);assert.equal(audit.nonManifoldEdges,0);assert.equal(audit.disconnectedShells,1);
 assert.ok(Math.abs((audit.solidVolumeMm3??0)/expected-1)<.001);
}
test("stepped shaft is one closed solid and matches analytical volume",()=>{
 check(part(),Math.PI*(12**2*8+6**2*22));
 check(part([...REVOLVE_EXAMPLE].reverse()),Math.PI*(12**2*8+6**2*22));
});
test("annular bushing preserves inner bore",()=>check(part(rz([[3,0],[8,0],[8,12],[3,12]])),Math.PI*(64-9)*12));
test("cone apex produces a closed solid without degenerate axis walls",()=>check(part(rz([[0,0],[10,0],[0,20]])),Math.PI*100*20/3));
test("invalid radial profiles or incompatible features are rejected",()=>{
 assert.throws(()=>validateRevolveProfile(rz([[-1,0],[5,0],[5,10],[0,10]])),/nonnegative/);
 assert.throws(()=>validateRevolveProfile(rz([[0,0],[5,0],[0,5],[5,10],[0,10]])),/axis/);
 assert.throws(()=>validateCadPart({...part(),holeDiameterMm:4}),/radial section/);
});
test("radial vertices survive editable history round trip",()=>{
 const d=cadDocument([DEFAULT_CAD_PART,part()],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

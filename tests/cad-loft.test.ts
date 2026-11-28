import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics,cadPartStl,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {LOFT_EXAMPLE,validateLoft,type CadLoft} from "../lib/cad-loft";
import {auditSTL} from "../lib/stl-mesh-audit";
import {localCadProposal} from "../lib/cad-proposal";
const part=(loft:CadLoft):CadPart=>({...DEFAULT_CAD_PART,profile:"loft",loft});
function check(p:CadPart,expected:number,tolerance=.001){
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-7);
 const bytes=new TextEncoder().encode(cadPartStl(p));
 const a=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
 assert.ok(Math.abs((a.solidVolumeMm3??0)/expected-1)<tolerance);
}
test("rectangular tapered loft has exact prismoidal volume",()=>{
 check(part(LOFT_EXAMPLE),25*(1200+600+300)/3);
 const shifted={...LOFT_EXAMPLE,sections:LOFT_EXAMPLE.sections.map((s,i)=>({...s,centerXMm:i*8,centerYMm:i*3}))};
 check(part(shifted),17500);
});
test("circular loft approximates an analytical conical frustum",()=>{
 const loft:CadLoft={kind:"circle",sections:[{zMm:0,centerXMm:0,centerYMm:0,widthMm:20,lengthMm:20},{zMm:30,centerXMm:4,centerYMm:2,widthMm:10,lengthMm:10}]};
 check(part(loft),Math.PI*30*(100+50+25)/3);
});
test("multiple sections are connected without internal caps",()=>{
 const loft={...LOFT_EXAMPLE,sections:[...LOFT_EXAMPLE.sections,{...LOFT_EXAMPLE.sections[1],zMm:35}]};
 check(part(loft),20500);
});
test("invalid section ordering, circular dimensions and incompatible features are rejected",()=>{
 assert.throws(()=>validateLoft({...LOFT_EXAMPLE,sections:[LOFT_EXAMPLE.sections[0],{...LOFT_EXAMPLE.sections[1],zMm:0}]}),/increase/);
 assert.throws(()=>validateLoft({...LOFT_EXAMPLE,kind:"circle"}),/diameter/);
 assert.throws(()=>validateCadPart({...part(LOFT_EXAMPLE),holeDiameterMm:3}),/parallel sections/);
 assert.equal(localCadProposal("set depth to 12 mm",part(LOFT_EXAMPLE)).part,null);
});
test("loft revision history preserves editable sections",()=>{
 const d=cadDocument([DEFAULT_CAD_PART,part(LOFT_EXAMPLE)],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartStl,validateCadPart,cadPartMetrics,cadDocument,readCadDocument} from "../lib/native-cad-part";
import {auditSTL} from "../lib/stl-mesh-audit";
import {localCadProposal} from "../lib/cad-proposal";
const h={id:"h1",xMm:-10,yMm:0,diameterMm:5};
const p={...DEFAULT_CAD_PART,holes:[h,{...h,id:"h2",xMm:10}]};
test("multiple positioned holes create one closed solid and reduce nominal volume",()=>{
 const stl=new TextEncoder().encode(cadPartStl(p));
 const a=auditSTL(stl.buffer as ArrayBuffer,1);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
 const expected=(40*30-2*Math.PI*2.5**2)*8;
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-8);
 assert.ok(Math.abs((a.solidVolumeMm3??0)-expected)<2);
});
test("holes touching other holes or the profile boundary are rejected",()=>{
 assert.throws(()=>validateCadPart({...p,holes:[h,{...h,id:"h2",xMm:-5}]}),/overlap/);
 assert.throws(()=>validateCadPart({...p,holes:[{...h,xMm:18}]}),/inside/);
 assert.throws(()=>validateCadPart({...p,holes:[h,h]}),/duplicate/);
 assert.throws(()=>validateCadPart({...p,profile:"circle",diameterMm:20}),/inside/);
 assert.throws(()=>validateCadPart({...p,holeDiameterMm:22}),/overlap/);
});
test("CAD history retains hole identities and local assistant adds features without replacing existing ones",()=>{
 const document=cadDocument([DEFAULT_CAD_PART,p],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(document))),document);
 const result=localCadProposal("add a 5 mm hole at x 0 y -8 mm",p);
 assert.equal(result.part?.holes?.length,3);
 assert.deepEqual(result.part?.holes?.slice(0,2),p.holes);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartMetrics,cadPartStl,validateCadPart,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {expandCadPatterns,type CadPattern} from "../lib/cad-patterns";
import {auditSTL} from "../lib/stl-mesh-audit";
const seed={id:"seed",xMm:-12,yMm:0,diameterMm:4};
const linear:CadPattern={id:"line",sourceId:"seed",kind:"linear",count:4,dxMm:8,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:0};
const part:CadPart={...DEFAULT_CAD_PART,holes:[seed],patterns:[linear]};
test("linear instances remain linked to seed dimensions and contribute to volume",()=>{
 const valid=validateCadPart(part);
 assert.equal(valid.holes?.length,1);
 assert.deepEqual(expandCadPatterns(valid).holes.map(h=>h.xMm),[-12,-4,4,12]);
 const revised={...part,holes:[{...seed,diameterMm:6}]};
 assert.ok(expandCadPatterns(validateCadPart(revised)).holes.every(h=>h.diameterMm===6));
 assert.ok(Math.abs(cadPartMetrics(part).volumeMm3-(1200-4*Math.PI*4)*8)<1e-8);
 const bytes=new TextEncoder().encode(cadPartStl(part));
 const audit=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(audit.openEdges,0);assert.equal(audit.nonManifoldEdges,0);assert.equal(audit.disconnectedShells,1);
});
test("circular patterns rotate seed about chosen center",()=>{
 const p:CadPart={...DEFAULT_CAD_PART,profile:"circle",diameterMm:50,holes:[{...seed,xMm:10}],patterns:[{...linear,kind:"circular",angleDeg:90}]};
 const holes=expandCadPatterns(validateCadPart(p)).holes;
 const positions=holes.map(h=>[Math.round(h.xMm)||0,Math.round(h.yMm)||0]);
 assert.deepEqual(positions,[[10,0],[0,10],[-10,0],[0,-10]]);
});
test("patterned top-face bosses contribute material",()=>{
 const p:CadPart={...DEFAULT_CAD_PART,surfaceFeatures:[{...seed,kind:"boss",heightMm:3}],patterns:[linear]};
 assert.equal(expandCadPatterns(validateCadPart(p)).surfaceFeatures.length,4);
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-(9600+4*Math.PI*4*3))<1e-8);
});
test("missing seeds, overlaps, out-of-bound copies and duplicate angular positions fail closed",()=>{
 assert.throws(()=>validateCadPart({...part,holes:[]}),/source/);
 assert.throws(()=>validateCadPart({...part,patterns:[{...linear,dxMm:2}]}),/overlap/);
 assert.throws(()=>validateCadPart({...part,patterns:[{...linear,dxMm:20}]}),/inside/);
 assert.throws(()=>validateCadPart({...part,patterns:[{...linear,kind:"circular",angleDeg:120}]}),/distinct angles/);
});
test("editable revision retains pattern rather than flattening copies",()=>{
 const d=cadDocument([DEFAULT_CAD_PART,part],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

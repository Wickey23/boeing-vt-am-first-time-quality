import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartStl,cadPartMetrics,validateCadPart,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {auditSTL} from "../lib/stl-mesh-audit";
import type {SurfaceFeature} from "../lib/cad-surface-features";
const boss:SurfaceFeature={id:"boss",kind:"boss",xMm:-10,yMm:0,diameterMm:8,heightMm:4};
const pocket:SurfaceFeature={id:"pocket",kind:"pocket",xMm:10,yMm:0,diameterMm:6,heightMm:3};
function audit(p:CadPart){
 const bytes=new TextEncoder().encode(cadPartStl(p));
 const a=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
 return a;
}
test("additive boss forms one solid without internal shared faces",()=>{
 const p={...DEFAULT_CAD_PART,surfaceFeatures:[boss]};
 const expected=9600+Math.PI*16*4;
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-8);
 assert.ok(Math.abs((audit(p).solidVolumeMm3??0)-expected)<1);
});
test("blind pocket and boss coexist with a through hole",()=>{
 const p={...DEFAULT_CAD_PART,holeDiameterMm:4,surfaceFeatures:[boss,pocket]};
 const expected=9600-Math.PI*4*8+Math.PI*16*4-Math.PI*9*3;
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-expected)<1e-8);
 assert.ok(Math.abs((audit(p).solidVolumeMm3??0)-expected)<1);
 const d=cadDocument([DEFAULT_CAD_PART,p],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});
test("unsupported intersecting and excessive cut features fail closed",()=>{
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,surfaceFeatures:[{...pocket,heightMm:8}]}),/floor/);
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,surfaceFeatures:[boss,{...pocket,xMm:-10}]}),/overlap/);
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,surfaceFeatures:[{...boss,xMm:19}]}),/inside/);
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,holeDiameterMm:16,surfaceFeatures:[boss]}),/overlap/);
});

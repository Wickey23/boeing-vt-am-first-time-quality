import {test} from "node:test";
import assert from "node:assert/strict";
import {rectangleCornerOutline,rectangleCornerArea} from "../lib/cad-corners";
import {polygonArea} from "../lib/cad-polygon";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics,cadPartStl,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {auditSTL} from "../lib/stl-mesh-audit";
const chamfer:CadPart={...DEFAULT_CAD_PART,corner:{kind:"chamfer",sizeMm:3}};
const fillet:CadPart={...DEFAULT_CAD_PART,corner:{kind:"fillet",sizeMm:3}};
test("chamfer and fillet area formulas agree with tessellated outlines",()=>{
 assert.equal(rectangleCornerArea(40,30,chamfer.corner),1182);
 assert.ok(Math.abs(polygonArea(rectangleCornerOutline(40,30,chamfer.corner))-1182)<1e-8);
 const target=1200-(4-Math.PI)*9;
 assert.ok(Math.abs(rectangleCornerArea(40,30,fillet.corner)-target)<1e-8);
 assert.ok(Math.abs(polygonArea(rectangleCornerOutline(40,30,fillet.corner))-target)<.05);
});
test("corner-treated extrusions form closed solids and match nominal volume",()=>{
 for(const p of [chamfer,fillet]){
  const bytes=new TextEncoder().encode(cadPartStl(p));
  const a=auditSTL(bytes.buffer as ArrayBuffer,1);
  assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
  assert.ok(Math.abs((a.solidVolumeMm3??0)-cadPartMetrics(p).volumeMm3)<.5);
 }
});
test("removed corners are excluded from hole and surface feature clearance",()=>{
 const corner={kind:"chamfer",sizeMm:8} as const;
 const h={id:"near-corner",xMm:17,yMm:12,diameterMm:2};
 assert.doesNotThrow(()=>validateCadPart({...DEFAULT_CAD_PART,holes:[h]}));
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,corner,holes:[h]}),/inside/);
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,corner,surfaceFeatures:[{...h,kind:"boss",heightMm:2}]}),/inside/);
});
test("invalid treatments are rejected and saved history retains treatment",()=>{
 assert.throws(()=>validateCadPart({...fillet,corner:{kind:"fillet",sizeMm:15}}),/Corner size/);
 assert.throws(()=>validateCadPart({...fillet,profile:"circle"}),/rectangular/);
 const d=cadDocument([DEFAULT_CAD_PART,fillet,chamfer],2);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

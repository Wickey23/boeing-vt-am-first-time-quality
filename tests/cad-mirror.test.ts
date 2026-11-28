import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics,cadPartStl,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {expandCadPatterns,type CadPattern} from "../lib/cad-patterns";
import {activeCadDefinition} from "../lib/cad-feature-state";
import {auditSTL} from "../lib/stl-mesh-audit";
const seed={id:"seed",xMm:-10,yMm:4,diameterMm:4};
const mirror:CadPattern={id:"mirror",sourceId:"seed",kind:"mirror",count:2,dxMm:0,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:90};
const part:CadPart={...DEFAULT_CAD_PART,holes:[seed],patterns:[mirror]};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8);
test("vertical and horizontal mirror lines reflect the seed coordinates",()=>{
 const vertical=expandCadPatterns(validateCadPart(part)).holes[1];
 close(vertical.xMm,10);close(vertical.yMm,4);
 const horizontal=expandCadPatterns(validateCadPart({...part,patterns:[{...mirror,angleDeg:0}]})).holes[1];
 close(horizontal.xMm,-10);close(horizontal.yMm,-4);
});
test("offset and diagonal mirror lines are supported",()=>{
 const offset=expandCadPatterns(validateCadPart({...part,patterns:[{...mirror,centerXMm:2}]})).holes[1];
 close(offset.xMm,14);close(offset.yMm,4);
 const diagonal=expandCadPatterns(validateCadPart({...part,patterns:[{...mirror,angleDeg:45}]})).holes[1];
 close(diagonal.xMm,4);close(diagonal.yMm,-10);
});
test("mirrored holes make a single solid with correct nominal volume",()=>{
 close(cadPartMetrics(part).volumeMm3,(1200-2*Math.PI*4)*8);
 const bytes=new TextEncoder().encode(cadPartStl(part));
 const a=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);assert.equal(a.disconnectedShells,1);
 const edited={...part,holes:[{...seed,diameterMm:6}]};
 assert.equal(expandCadPatterns(validateCadPart(edited)).holes[1].diameterMm,6);
});
test("mirrored surface features inherit depth and suppression",()=>{
 const p:CadPart={...DEFAULT_CAD_PART,surfaceFeatures:[{...seed,kind:"boss",heightMm:3}],patterns:[mirror]};
 assert.equal(expandCadPatterns(validateCadPart(p)).surfaceFeatures[1].heightMm,3);
 close(cadPartMetrics(p).volumeMm3,9600+2*Math.PI*4*3);
 const suppressed=validateCadPart({...p,suppressedIds:["seed"]});
 assert.equal(activeCadDefinition(suppressed).patterns?.length,0);
 close(cadPartMetrics(suppressed).volumeMm3,9600);
});
test("invalid reflections fail closed and editable documents preserve mirror definitions",()=>{
 assert.throws(()=>validateCadPart({...part,patterns:[{...mirror,count:3}]}),/exactly two/);
 assert.throws(()=>validateCadPart({...part,patterns:[{...mirror,centerXMm:-10}]}),/reflection line/);
 assert.throws(()=>validateCadPart({...part,patterns:[{...mirror,centerXMm:15}]}),/inside/);
 const d=cadDocument([DEFAULT_CAD_PART,part],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {cadPartStl,DEFAULT_CAD_PART,validateCadPart,cadPartFileName,readCadDocument,cadDocument,cadPartMetrics} from "../lib/native-cad-part";
import {auditSTL} from "../lib/stl-mesh-audit";
function mesh(p:Parameters<typeof cadPartStl>[0]){
 const bytes=new TextEncoder().encode(cadPartStl(p));
 return auditSTL(bytes.buffer as ArrayBuffer,1);
}
test("rectangular extrusion creates a closed solid with analytical volume",()=>{
 const p={...DEFAULT_CAD_PART,widthMm:10,lengthMm:20,depthMm:3};
 const a=mesh(p);
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);
 assert.ok(Math.abs((a.solidVolumeMm3??0)-600)<1e-4);
});
test("centered hole removes material and produces a closed solid",()=>{
 const p={...DEFAULT_CAD_PART,widthMm:20,lengthMm:20,depthMm:5,holeDiameterMm:10};
 const a=mesh(p),expected=(400-Math.PI*25)*5;
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);
 assert.ok(Math.abs((a.solidVolumeMm3??0)-expected)<2);
});
test("circular extrusion approximates analytical cylinder volume",()=>{
 const a=mesh({...DEFAULT_CAD_PART,profile:"circle",diameterMm:10,depthMm:5});
 assert.equal(a.openEdges,0);assert.equal(a.nonManifoldEdges,0);
 assert.ok(Math.abs((a.solidVolumeMm3??0)-Math.PI*125)<2);
});
test("invalid dimensions and holes fail closed",()=>{
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,depthMm:0}));
 assert.throws(()=>cadPartStl({...DEFAULT_CAD_PART,holeDiameterMm:30}));
 assert.throws(()=>validateCadPart({...DEFAULT_CAD_PART,widthMm:NaN}));
 assert.equal(cadPartFileName({...DEFAULT_CAD_PART,name:"Test bracket"}),"Test-bracket.stl");
});

test("editable CAD documents preserve revisions, index and legacy imports",()=>{
 const a={...DEFAULT_CAD_PART},b={...a,depthMm:12};
 const d=readCadDocument(JSON.parse(JSON.stringify(cadDocument([a,b],0))));
 assert.deepEqual(d.history,[a,b]);assert.equal(d.index,0);
 assert.deepEqual(readCadDocument(a),{schema:2,history:[a],index:0});
 assert.throws(()=>readCadDocument({schema:2,history:[a],index:2}));
 assert.throws(()=>readCadDocument({schema:2,history:[{...a,depthMm:0}],index:0}));
});
test("nominal volume comparison accounts for material removal",()=>{
 const p={...DEFAULT_CAD_PART,widthMm:20,lengthMm:20,depthMm:5,holeDiameterMm:10};
 const m=cadPartMetrics(p);
 assert.ok(Math.abs(m.volumeMm3-(400-Math.PI*25)*5)<1e-9);
 assert.equal(cadPartMetrics({...p,holeDiameterMm:0}).volumeMm3,2000);
});

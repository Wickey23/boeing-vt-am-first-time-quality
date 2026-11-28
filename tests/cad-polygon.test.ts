import {test} from "node:test";
import assert from "node:assert/strict";
import {validatePolygon,polygonArea,polygonContainsCircle} from "../lib/cad-polygon";
import {DEFAULT_CAD_PART,validateCadPart,cadPartMetrics,cadPartStl,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {auditSTL} from "../lib/stl-mesh-audit";
const points=[[0,0],[30,0],[30,10],[10,10],[10,30],[0,30]].map(([xMm,yMm])=>({xMm,yMm}));
const part:CadPart={...DEFAULT_CAD_PART,profile:"polygon",vertices:points,depthMm:4};
test("concave L profile has analytical area and extrusion volume",()=>{
 assert.equal(polygonArea(validatePolygon(points)),500);
 assert.equal(cadPartMetrics(part).volumeMm3,2000);
 const bytes=new TextEncoder().encode(cadPartStl(part));
 const audit=auditSTL(bytes.buffer as ArrayBuffer,1);
 assert.equal(audit.openEdges,0);assert.equal(audit.nonManifoldEdges,0);assert.ok(Math.abs((audit.solidVolumeMm3??0)-2000)<1e-4);
});
test("crossed, repeated and collinear outlines fail validation",()=>{
 const xy=(pairs:number[][])=>pairs.map(([xMm,yMm])=>({xMm,yMm}));
 assert.throws(()=>validatePolygon(xy([[0,0],[10,10],[0,10],[10,0]])));
 assert.throws(()=>validatePolygon([...points,points[0]]));
 assert.throws(()=>validatePolygon(xy([[0,0],[5,0],[10,0],[10,10],[0,10]])));
});
test("hole containment accounts for concave boundaries",()=>{
 assert.equal(polygonContainsCircle(points,{xMm:5,yMm:20},2),true);
 assert.equal(polygonContainsCircle(points,{xMm:20,yMm:20},2),false);
 assert.equal(polygonContainsCircle(points,{xMm:9,yMm:15},2),false);
 assert.throws(()=>validateCadPart({...part,holes:[{id:"outside",xMm:20,yMm:20,diameterMm:4}]}));
 const drilled=validateCadPart({...part,holes:[{id:"inside",xMm:5,yMm:20,diameterMm:4}]});
 assert.ok(Math.abs(cadPartMetrics(drilled).volumeMm3-(500-Math.PI*4)*4)<1e-8);
});
test("editable document preserves polygon vertices",()=>{
 const d=cadDocument([DEFAULT_CAD_PART,part],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

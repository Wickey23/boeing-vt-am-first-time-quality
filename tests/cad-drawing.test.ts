import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART} from "../lib/native-cad-part";
import {drawingGeometry,drawingSheet,readDrawingSource,type DrawingSource} from "../lib/cad-drawing";
const source:DrawingSource={schema:1,part:{...DEFAULT_CAD_PART,holeDiameterMm:4},revision:2};
test("drawing derives dimensions and active hole schedule from verified revision",()=>{
 const g=drawingGeometry(source);assert.equal(g.widthMm,40);assert.equal(g.lengthMm,30);assert.equal(g.depthMm,8);assert.equal(g.holes.length,1);
 const s=drawingSheet(source,"Engineer","Review only");assert.equal(s.scale,1);assert.match(s.svg,/TOP \(XY\)/);assert.match(s.svg,/FRONT \(XZ\)/);assert.match(s.svg,/RIGHT \(YZ\)/);assert.match(s.svg,/NOT FOR MANUFACTURE/);
 assert.equal(drawingGeometry({...source,part:{...source.part,suppressedIds:["center"]}}).holes.length,0);
});
test("cylinder and large plate select supported scales",()=>{
 assert.equal(drawingGeometry({...source,part:{...DEFAULT_CAD_PART,profile:"circle",diameterMm:20}}).lengthMm,20);
 assert.equal(drawingSheet({...source,part:{...DEFAULT_CAD_PART,widthMm:200,lengthMm:100}}).scale,5);
});
test("unsafe text is escaped, and unsupported profiles fail closed",()=>{
 const s=drawingSheet({...source,part:{...source.part,name:"<script>alert(1)</script>"}},"<x>","a & b").svg;
 assert.doesNotMatch(s,/<script>/);assert.match(s,/&lt;script&gt;/);assert.match(s,/a &amp; b/);
 assert.throws(()=>readDrawingSource({...source,revision:0}),/revision/);
 assert.throws(()=>drawingGeometry({...source,part:{...DEFAULT_CAD_PART,corner:{kind:"fillet",sizeMm:1}}}),/currently supports/);
});

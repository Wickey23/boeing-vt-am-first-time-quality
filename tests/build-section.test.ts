import {test} from "node:test";
import assert from "node:assert/strict";
import {horizontalSectionSegments} from "../lib/build-section";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {createOrientaiBenchmarkStl} from "../lib/orientai-benchmark-parts";
import {Box3,Vector3} from "three";
test("plane intersections retain exact height and linear interpolation",()=>{
 const result=horizontalSectionSegments([0,0,0,4,4,0,0,4,4],2);
 assert.equal(result.length,6);
 assert.deepEqual(result,[2,2,0,0,2,2]);
 assert.deepEqual(horizontalSectionSegments([0,0,0,4,0,0,0,0,4],2),[]);
 assert.deepEqual(horizontalSectionSegments([0,2,0,4,2,0,0,2,4],2),[]);
});
test("source mesh cube section has four sides and exact perimeter",()=>{
 const blob=createOrientaiBenchmarkStl("calibration-cube");
 const geometry=new STLLoader().parse(blob);
 geometry.rotateX(-Math.PI/2);
 geometry.computeBoundingBox();
 const box=geometry.boundingBox!;
 geometry.translate(0,-box.min.y,0);
 const segments=horizontalSectionSegments(geometry.getAttribute("position").array,6.5);
 assert.ok(segments.length>0);
 let perimeter=0;
 const section=new Box3();
 for(let i=0;i<segments.length;i+=6){
  const a=new Vector3(...segments.slice(i,i+3) as [number,number,number]),b=new Vector3(...segments.slice(i+3,i+6) as [number,number,number]);
  assert.equal(a.y,6.5);assert.equal(b.y,6.5);
  section.expandByPoint(a);section.expandByPoint(b);perimeter+=a.distanceTo(b);
 }
 assert.ok(Math.abs(perimeter-80)<1e-5);
 assert.ok(Math.abs(section.max.x-section.min.x-20)<1e-5);
 assert.ok(Math.abs(section.max.z-section.min.z-20)<1e-5);
 geometry.dispose();
});

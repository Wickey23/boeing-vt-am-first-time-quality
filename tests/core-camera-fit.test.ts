import {test} from "node:test";
import assert from "node:assert/strict";
import {Box3,Vector3,PerspectiveCamera} from "three";
import {fitPartBounds} from "../lib/core-camera-fit";
test("Part bounds fit both axes in real perspective for desktop and narrow screens",()=>{
 for(const aspect of [.4,.65,1,1.8,3.2])for(const size of [[60,36,3],[3,80,9],[20,20,20],[.8,30,32]])for(const direction of [[1,.72,1],[0,1,.001],[0,0,1],[1,0,0]]){
  const b=new Box3(new Vector3(-size[0]/2,0,-size[2]/2),new Vector3(size[0]/2,size[1],size[2]/2));
  const fit=fitPartBounds(b,new Vector3(...direction as [number,number,number]),42,aspect,1.16);
  const cam=new PerspectiveCamera(42,aspect,fit.near,fit.far);cam.position.copy(fit.position);cam.up.copy(fit.up);cam.lookAt(fit.center);cam.updateMatrixWorld(true);
  for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
   const p=new Vector3(x,y,z).project(cam);
   assert.ok(Math.abs(p.x)<=1/1.16+1e-7&&Math.abs(p.y)<=1/1.16+1e-7&&Math.abs(p.z)<=1,JSON.stringify({aspect,size,direction,p}));
  }
 }
});
test("Visible section fit is smaller than full-height fit while keeping aspect constraints",()=>{
 const box=new Box3(new Vector3(-5,0,-5),new Vector3(5,80,5));
 const direction=new Vector3(1,.72,1),full=fitPartBounds(box,direction,42,1.4);
 box.max.y=10;const section=fitPartBounds(box,direction,42,1.4);
 assert.ok(section.distance<full.distance);assert.equal(section.center.y,5);
});

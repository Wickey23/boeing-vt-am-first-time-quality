import {Box3,Vector3} from "three";
/** Fit all eight corners into the actual perspective frustum, accounting for depth and aspect. */
export function fitPartBounds(box:Box3,direction:Vector3,fovDeg:number,aspect:number,padding=1.15){
 if(box.isEmpty()||!Number.isFinite(fovDeg)||fovDeg<=0||fovDeg>=179||!Number.isFinite(aspect)||aspect<=0||direction.lengthSq()<1e-16)throw Error("Invalid camera fit bounds");
 const center=box.getCenter(new Vector3()),extent=box.getSize(new Vector3()),radius=Math.max(extent.length()/2,1e-6);
 const back=direction.clone().normalize();
 const upHint=Math.abs(back.y)>1-1e-12?new Vector3(0,0,-1):new Vector3(0,1,0);
 const right=new Vector3().crossVectors(upHint,back).normalize(),up=new Vector3().crossVectors(back,right).normalize();
 const tanY=Math.tan(fovDeg*Math.PI/360),tanX=tanY*aspect,pad=Math.max(1.02,padding);
 let distance=radius*.02;
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
  const p=new Vector3(x,y,z).sub(center),depth=p.dot(back);
  distance=Math.max(distance,depth+pad*Math.abs(p.dot(right))/tanX,depth+pad*Math.abs(p.dot(up))/tanY,depth+radius*.02);
 }
 return {center,position:center.clone().addScaledVector(back,distance),up:upHint,distance,near:Math.max(radius*.001,1e-8),far:distance+radius*30};
}

export type Axis3=[number,number,number];
export type Bounds3={min:Axis3;max:Axis3};
export type Placement={translationMm:Axis3;rotationDeg:Axis3};
export const IDENTITY_PLACEMENT:Placement={translationMm:[0,0,0],rotationDeg:[0,0,0]};
export function validatePlacement(value:unknown):Placement{
 if(!value||typeof value!=="object")throw Error("Invalid component placement.");
 const p=value as Placement;
 for(const [v,cap] of [[p.translationMm,100000],[p.rotationDeg,360]] as const){
  if(!Array.isArray(v)||v.length!==3||v.some(n=>typeof n!=="number"||!Number.isFinite(n)||Math.abs(n)>cap))throw Error("Invalid component translation or rotation.");
 }
 return {translationMm:[...p.translationMm],rotationDeg:[...p.rotationDeg]};
}
/** XYZ Euler convention: R = Rx Ry Rz, then world translation. */
export function placePoint(point:Axis3,placement:Placement):Axis3{
 const [x,y,z]=placement.rotationDeg.map(v=>v*Math.PI/180);
 const [a,b,c]=point,cz=Math.cos(z),sz=Math.sin(z),cy=Math.cos(y),sy=Math.sin(y),cx=Math.cos(x),sx=Math.sin(x);
 const u=cz*a-sz*b,v=sz*a+cz*b,w=c;
 const q=cy*u+sy*w,k=-sy*u+cy*w;
 return [q+placement.translationMm[0],cx*v-sx*k+placement.translationMm[1],sx*v+cx*k+placement.translationMm[2]];
}
export function boundsOfPoints(points:Iterable<Axis3>):Bounds3{
 const min:Axis3=[Infinity,Infinity,Infinity],max:Axis3=[-Infinity,-Infinity,-Infinity];let count=0;
 for(const p of points){if(p.some(v=>!Number.isFinite(v)))throw Error("Invalid assembly vertex.");count++;for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}}
 if(!count)throw Error("Empty assembly geometry.");
 return {min,max};
}
export function boundsPair(a:Bounds3,b:Bounds3,toleranceMm=.0001){
 if(!Number.isFinite(toleranceMm)||toleranceMm<=0)throw Error("Invalid assembly screening tolerance.");
 const overlapMm:Axis3=[0,1,2].map(i=>Math.min(a.max[i],b.max[i])-Math.max(a.min[i],b.min[i])) as Axis3;
 const gapMm=Math.hypot(...overlapMm.map(v=>Math.max(0,-v)));
 const status=overlapMm.some(v=>v< -toleranceMm)?"separated":overlapMm.every(v=>v>toleranceMm)?"possible-interference":"possible-contact";
 return {status,overlapMm,gapMm,overlapBoxVolumeMm3:overlapMm.reduce((v,n)=>v*Math.max(0,n),1)};
}

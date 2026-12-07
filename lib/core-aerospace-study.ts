import * as THREE from "three";
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {auditSTL} from "./stl-mesh-audit";
export const THICKNESS_NOTICE="Sampled inward-normal distances to the first opposing STL face, not a certified minimum wall thickness. Curvature, junctions, inaccessible regions and unsampled triangles may change results. Review against source CAD.";
export type ThicknessResult={sampled:number;totalTriangles:number;valid:number;unresolved:number;minMm:number|null;medianMm:number|null;maxMm:number|null;thresholdMm:number;belowThresholdTriangles:number[];samples:{triangle:number;mm:number}[];notice:string};
export function screenWallThickness(bytes:ArrayBuffer,scale:number,thresholdMm:number):ThicknessResult{
 if(!Number.isFinite(scale)||scale<=0||!Number.isFinite(thresholdMm)||thresholdMm<=0)throw Error("Invalid units or wall threshold.");
 const audit=auditSTL(bytes,scale);if(audit.findings.some(f=>f.level==="blocker"))throw Error("Repair blocking mesh topology before wall screening.");
 const g=new STLLoader().parse(bytes);g.scale(scale,scale,scale);g.computeBoundingBox();
 const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),m=new THREE.Mesh(g,mat);m.updateMatrixWorld(true);
 try{
 const p=g.getAttribute("position"),totalTriangles=p.count/3,extent=g.boundingBox!.getSize(new THREE.Vector3()).length(),eps=Math.max(1e-7,extent*1e-7),stride=Math.max(1,Math.ceil(totalTriangles/Math.min(1000,Math.max(1,Math.floor(3000000/totalTriangles))))),r=new THREE.Raycaster();
 const samples:{triangle:number;mm:number}[]=[],belowThresholdTriangles:number[]=[];let sampled=0;
 for(let id=0;id<totalTriangles;id+=stride){sampled++;
 const a=new THREE.Vector3().fromBufferAttribute(p,id*3),b=new THREE.Vector3().fromBufferAttribute(p,id*3+1),c=new THREE.Vector3().fromBufferAttribute(p,id*3+2);
 const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();if(n.lengthSq()<.5)continue;
 const center=a.add(b).add(c).multiplyScalar(1/3);r.set(center.clone().addScaledVector(n,-eps),n.clone().negate());r.near=eps;r.far=extent+eps;
 const hit=r.intersectObject(m,false).find(h=>h.faceIndex!==id);
 if(!hit||!hit.face||hit.face.normal.dot(n)>-.5)continue;
 const mm=hit.distance+eps;if(!Number.isFinite(mm)||mm<=0)continue;samples.push({triangle:id,mm});if(mm<thresholdMm)belowThresholdTriangles.push(id);
 }
 const sorted=samples.map(s=>s.mm).sort((a,b)=>a-b);
 return {sampled,totalTriangles,valid:samples.length,unresolved:sampled-samples.length,minMm:sorted[0]??null,medianMm:sorted.length?sorted[Math.floor(sorted.length/2)]:null,maxMm:sorted.at(-1)??null,thresholdMm,belowThresholdTriangles,samples,notice:THICKNESS_NOTICE};
 }finally{g.dispose();mat.dispose();}
}
export const STRIP_NOTICE="Idealized axial membrane / simply supported flat-strip elastic buckling calculation. No curvature, stiffener crippling, load redistribution, imperfections, yielding, fatigue, or LPBF residual stress. Free thermal expansion is not predicted build distortion.";
export type StripInput={areaMm2:number;lengthMm:number;thicknessMm:number;bayWidthMm:number;youngModulusMPa:number;poisson:number;compressionN:number;expansionPerK:number;deltaTemperatureC:number};
export function evaluateThinWallStrip(p:StripInput){
 if(![p.areaMm2,p.lengthMm,p.thicknessMm,p.bayWidthMm,p.youngModulusMPa].every(x=>Number.isFinite(x)&&x>0)||!Number.isFinite(p.poisson)||p.poisson<=-1||p.poisson>=.49||!Number.isFinite(p.compressionN)||p.compressionN<0||!Number.isFinite(p.expansionPerK)||p.expansionPerK<0||!Number.isFinite(p.deltaTemperatureC)||p.thicknessMm/p.bayWidthMm>.2)throw Error("Invalid strip assumptions; use a thin strip with thickness/bay width ≤ 0.2.");
 const averageCompressionMPa=p.compressionN/p.areaMm2;
 const idealStripBucklingMPa=4*Math.PI**2*p.youngModulusMPa/(12*(1-p.poisson**2))*(p.thicknessMm/p.bayWidthMm)**2;
 const freeStrain=p.expansionPerK*p.deltaTemperatureC;
 const freeExpansionMm=freeStrain*p.lengthMm;
 if(![averageCompressionMPa,idealStripBucklingMPa,freeStrain,freeExpansionMm].every(Number.isFinite))throw Error("Nonfinite strip calculation.");
 return {input:{...p},averageCompressionMPa,idealStripBucklingMPa,freeStrain,freeExpansionMm,notice:STRIP_NOTICE,provenance:"HYPOTHETICAL_ANALYTICAL_STRIP" as const};
}
export type StripResult=ReturnType<typeof evaluateThinWallStrip>;
export type CoreAerospaceEvidence={identity:string;sourceSha256:string;candidateId:string;thickness:ThicknessResult|null;strip:StripResult|null;supportPreviewRequested:boolean};

/**
 * Deterministic LPBF geometric preflight. No physics, reliability percentages,
 * inferred crack/porosity likelihoods, or universal machine limits.
 * A flagged triangle is a location to review, never a predicted defect.
 */
import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {Euler,Vector3} from "three";
import {auditSTL,type MeshAudit} from "./stl-mesh-audit";

export const LPBF_PREFLIGHT_VERSION="orientai-lpbf-geometric-preflight-v1";
export type Axis3={x:number;y:number;z:number};
export type PreflightSeverity="blocker"|"attention"|"unassessed";
export type PreflightFinding={
 code:string;severity:PreflightSeverity;title:string;observation:string;
 evidence:string;nextAction:string;triangleIds:number[];
};
export type BuildSectionSample={heightMm:number;thicknessMm:number;areaMm2:number;contourLengthMm:number};
export type LpbfPreflight={
 version:typeof LPBF_PREFLIGHT_VERSION;sourceSha256:string;unitScaleToMm:number;
 rotationDeg:Axis3;assumedEnvelopeMm:Axis3;overhangThresholdDeg:number;
 geometry:{triangles:number;boundsMm:Axis3;totalAreaMm2:number;bedFacingAreaMm2:number;
  elevatedDownFacingAreaMm2:number;elevatedDownFacingFraction:number;
  downFacingTriangleCount:number;bedContactAreaProxyMm2:number;
  elevatedSupportProxyMm3:number;lowestVertexOffsetMm:number};
 sections?:{spacingMm:number;samples:BuildSectionSample[];method:"midpoint-plane-intersection";mode:"sampled"|"configured-layer";requestedLayerHeightMm?:number;fallbackReason?:string};
 audit:MeshAudit;findings:PreflightFinding[];
};
const finite=(n:number,lo:number,hi:number)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const fmt=(n:number)=>n.toFixed(n<10?3:1);
/** Cross-section area from oriented STL/plane segments (Green's theorem).
 * Only a single closed, consistently oriented shell is eligible. These are
 * bounded, evenly spaced sample planes, not manufacturing layer toolpaths.
 */
function sampleBuildSections(vertices:Vector3[],bottom:Vector3,top:Vector3,audit:MeshAudit,layerHeightMm?:number):LpbfPreflight["sections"]{
 const height=top.z-bottom.z;
 if(audit.openEdges||audit.nonManifoldEdges||audit.disconnectedShells!==1||
    !audit.solidVolumeMm3||!Number.isFinite(height)||height<=1e-9)return undefined;
 const maxPlanes=2048,maxWork=3000000;
 let count=Math.min(64,Math.max(1,Math.floor(maxWork/(vertices.length/3)))),spacingMm=height/count;
 let mode:"sampled"|"configured-layer"="sampled",fallbackReason:string|undefined;
 if(layerHeightMm!==undefined){
  const requestedCount=Math.max(1,Math.ceil(height/layerHeightMm-1e-10));
  if(requestedCount>maxPlanes)fallbackReason="Requested layer count exceeds the "+maxPlanes+"-plane browser limit.";
  else{
   let work=0;
   for(let i=0;i<vertices.length;i+=3){
    const lo=Math.min(vertices[i].z,vertices[i+1].z,vertices[i+2].z)-bottom.z;
    const hi=Math.max(vertices[i].z,vertices[i+1].z,vertices[i+2].z)-bottom.z;
    if(hi>lo)work+=Math.max(0,Math.min(requestedCount-1,Math.floor(hi/layerHeightMm))-Math.max(0,Math.floor(lo/layerHeightMm))+1);
    if(work>maxWork)break;
   }
   if(work>maxWork)fallbackReason="Requested layer intersections exceed the browser calculation budget.";
   else{count=requestedCount;spacingMm=layerHeightMm;mode="configured-layer";}
  }
 }
 const thickness=(j:number)=>Math.min(spacingMm,height-j*spacingMm);
 const center=(j:number)=>j*spacingMm+thickness(j)/2;
 const area=new Float64Array(count),length=new Float64Array(count);
 for(let i=0;i<vertices.length;i+=3){
  const a=vertices[i],b=vertices[i+1],c=vertices[i+2];
  const lo=Math.min(a.z,b.z,c.z)-bottom.z,hi=Math.max(a.z,b.z,c.z)-bottom.z;
  if(hi<=lo)continue;
  const nx=(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y);
  const ny=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
  const first=Math.max(0,Math.floor(lo/spacingMm));
  const last=Math.min(count-1,Math.floor(hi/spacingMm));
  for(let j=first;j<=last;j++){
   const z=bottom.z+center(j);
   if(z<bottom.z+lo||z>=bottom.z+hi)continue;
   const hits:{x:number;y:number}[]=[];
   for(const [u,v] of [[a,b],[b,c],[c,a]]){
    // Half-open edge rule avoids counting an exact vertex twice.
    if(!((u.z<=z&&v.z>z)||(v.z<=z&&u.z>z)))continue;
    const t=(z-u.z)/(v.z-u.z);
    hits.push({x:u.x-bottom.x+(v.x-u.x)*t,y:u.y-bottom.y+(v.y-u.y)*t});
   }
   if(hits.length!==2)continue;
   const [u,v]=hits,dx=v.x-u.x,dy=v.y-u.y;
   const sign=dx*(-ny)+dy*nx>=0?1:-1;
   area[j]+=sign*(u.x*v.y-v.x*u.y)/2;
   length[j]+=Math.hypot(dx,dy);
  }
 }
 const samples=Array.from(area,(a,i)=>({heightMm:center(i),thicknessMm:thickness(i),areaMm2:Math.abs(a),contourLengthMm:length[i]}));
 if(samples.some(x=>!Number.isFinite(x.areaMm2)||!Number.isFinite(x.contourLengthMm)))return undefined;
 return {spacingMm,samples,method:"midpoint-plane-intersection",mode,requestedLayerHeightMm:layerHeightMm,fallbackReason};
}
export function screenLpbfPreflight(data:ArrayBuffer,scale:number,
 rotationDeg:Axis3,envelopeMm:Axis3,overhangThresholdDeg:number,
 sourceSha256:string,layerHeightMm?:number):LpbfPreflight{
 if(!/^[a-f0-9]{64}$/.test(sourceSha256))throw Error("A verified STL hash is required.");
 if(!(data instanceof ArrayBuffer)||!data.byteLength||data.byteLength>20*1024*1024)throw Error("The STL must be 1–20 MB.");
 if(!finite(scale,.001,10000))throw Error("Confirm a valid STL unit-to-mm scale.");
 if(!finite(overhangThresholdDeg,0,89))throw Error("Invalid down-facing screening angle.");
 if(layerHeightMm!==undefined&&!finite(layerHeightMm,.001,1))throw Error("Configured layer height must be 0.001–1 mm.");
 for(const k of ["x","y","z"] as const){
  if(!finite(rotationDeg[k],-360,360))throw Error("Invalid build rotation "+k+".");
  if(!finite(envelopeMm[k],1,20000))throw Error("Invalid configured build envelope "+k+".");
 }
 const audit=auditSTL(data,scale);
 const mesh=new STLLoader().parse(data),position=mesh.getAttribute("position");
 if(!position||!position.count||position.count%3!==0||position.count>900000)
  throw Error("Invalid or excessively large STL triangles.");
 const initialMin=new Vector3(Infinity,Infinity,Infinity);
 const initialMax=new Vector3(-Infinity,-Infinity,-Infinity);
 for(let i=0;i<position.count;i++){
  const p=new Vector3(position.getX(i)*scale,position.getY(i)*scale,position.getZ(i)*scale);
  if(![p.x,p.y,p.z].every(Number.isFinite))throw Error("Nonfinite STL coordinates.");
  initialMin.min(p);initialMax.max(p);
 }
 const pivot=initialMin.clone().add(initialMax).multiplyScalar(.5);
 const e=new Euler(rotationDeg.x*Math.PI/180,rotationDeg.y*Math.PI/180,
  rotationDeg.z*Math.PI/180,"XYZ");
 const bottom=new Vector3(Infinity,Infinity,Infinity),top=new Vector3(-Infinity,-Infinity,-Infinity);
 const rotated:Vector3[]=[];
 for(let i=0;i<position.count;i++){
  const p=new Vector3(position.getX(i)*scale,position.getY(i)*scale,position.getZ(i)*scale)
   .sub(pivot).applyEuler(e).add(pivot);
  rotated.push(p);bottom.min(p);top.max(p);
 }
 const height=top.z-bottom.z,tol=Math.max(.02,Math.min(.2,height*.0005));
 const limit=-Math.sin(overhangThresholdDeg*Math.PI/180);
 let total=0,down=0,elevated=0,nearBed=0,contact=0,support=0,flagCount=0;
 const highlighted:number[]=[];
 for(let i=0;i<rotated.length;i+=3){
  const a=rotated[i],b=rotated[i+1],c=rotated[i+2];
  const normal=b.clone().sub(a).cross(c.clone().sub(a));
  const magnitude=normal.length(),area=magnitude/2;
  if(!Number.isFinite(area)||area<1e-12)continue;
  normal.divideScalar(magnitude);total+=area;
  const centroidZ=(a.z+b.z+c.z)/3;
  if(normal.z<limit){
   down+=area;
   if(centroidZ-bottom.z>tol){
    elevated+=area;flagCount++;
    support+=area*Math.abs(normal.z)*(centroidZ-bottom.z);
    if(highlighted.length<25000)highlighted.push(i/3);
   }else nearBed+=area;
  }
  if(normal.z<-.9&&Math.max(a.z,b.z,c.z)-bottom.z<=tol)contact+=area;
 }
 const bounds={x:top.x-bottom.x,y:top.y-bottom.y,z:height};
 const findings:PreflightFinding[]=[];
 const add=(code:string,severity:PreflightSeverity,title:string,observation:string,evidence:string,nextAction:string,triangleIds:number[]=[])=>
  findings.push({code,severity,title,observation,evidence,nextAction,triangleIds});
 if(audit.openEdges||audit.nonManifoldEdges)
  add("MESH_NOT_MANIFOLD","blocker","Repair STL topology before solid-mesh calculations",
   audit.openEdges+" open edges and "+audit.nonManifoldEdges+" non-manifold/inconsistently oriented edges detected.",
   "Measured edge incidences from the supplied STL; this can invalidate watertight slicing.",
   "Repair, re-export and re-upload the mesh. Re-run the topology audit.");
 for(const finding of audit.findings.filter(f=>["DEGENERATE_TRIANGLES","VERTEX_TOPOLOGY","NONADJACENT_INTERSECTION","INTERSECTION_SCREEN_INCOMPLETE"].includes(f.code)))
  add(finding.code,"blocker","Repair invalid STL geometry",finding.message,"Shared STL topology and bounded nonadjacent triangle intersection audit.","Repair and re-export the geometry before solid-mesh analysis.");
 if(audit.disconnectedShells>1)
  add("MULTI_SHELL","attention","Review disconnected mesh shells",
   audit.disconnectedShells+" disconnected mesh shells are present.",
   "Vertex-connected shells from uploaded STL (may represent intentional multi-body geometry).",
   "Confirm whether separate shells require fusion, supports or deliberate multi-part processing.");
 const overflow=(["x","y","z"] as const).filter(k=>bounds[k]>envelopeMm[k]+1e-6);
 if(overflow.length) add("ENVELOPE_FIT","blocker","Part exceeds configured build envelope",
  overflow.map(k=>k.toUpperCase()+" "+fmt(bounds[k])+" mm > "+fmt(envelopeMm[k])+" mm").join("; ")+".",
  "Axis-aligned rotated STL bounding dimensions versus user-configured envelope.",
  "Verify the real machine envelope, change orientation or select a larger machine.");
 if(elevated>Math.max(.05,total*1e-6))
  add("ELEVATED_DOWNFACES","attention","Elevated down-facing surfaces require support/process review",
   fmt(elevated)+" mm² of down-facing triangles lie above the lowest part vertex ("+
   (100*elevated/Math.max(total,1e-12)).toFixed(1)+"% of nondegenerate surface area).",
   "Triangle normals at the selected build orientation. Screening angle "+
    overhangThresholdDeg+"°; bottom-contact triangles excluded. "+
    flagCount+" triangles identified. Area is geometric, not unsupported-span verification.",
   "Inspect highlighted regions, choose support/anchoring and heat-extraction strategy, and compare orientations.",
   highlighted);
 if(contact<=Math.max(.01,total*1e-8))
  add("PLATE_CONTACT_PROXY","attention","No flat downward-facing plate contact detected",
   "No triangles satisfy the near-horizontal down-facing and lowest-Z proximity test.",
   "Only direct model-to-plate geometric contact is screened; an intentionally supported part may have none.",
   "Determine the actual build-plate/support connection, anchoring and heat-transfer path.");
 if(audit.smallestEdgeMm>0&&audit.smallestEdgeMm<.2)
  add("SMALL_MESH_EDGES","attention","Small triangle edges need resolution review",
   "Minimum triangle edge "+fmt(audit.smallestEdgeMm)+" mm.",
   "Edge size is not wall thickness or feature size; meshing resolution may be insufficient.",
   "Inspect thin walls, passages and details against the selected machine and layer/slice resolution.");
 add("PHYSICS_NOT_CALIBRATED","unassessed","Porosity, cracking and distortion cannot yet be predicted",
  "No measured process thermal history, validated defect model or distortion solver was applied.",
  "STL triangle geometry and a support proxy cannot estimate defect probability.",
  "Provide machine/material/parameter evidence and benchmarked model data before assessing these failure mechanisms.");
 add("MACHINE_PROCESS_DATA","unassessed","Actual machine, material and support setup require confirmation",
  "Envelope and overhang angle are configuration inputs, not qualified machine limits.",
  "No approved machine parameter envelope, supports, powder lot, atmosphere or inspection acceptance was checked.",
  "Confirm machine/build platform, alloy/condition, layer height, power/speed/hatch, supports and acceptance criteria.");
 return {
  version:LPBF_PREFLIGHT_VERSION,sourceSha256,unitScaleToMm:scale,
  rotationDeg:{...rotationDeg},assumedEnvelopeMm:{...envelopeMm},overhangThresholdDeg,
  geometry:{triangles:position.count/3,boundsMm:bounds,totalAreaMm2:total,
   bedFacingAreaMm2:nearBed,elevatedDownFacingAreaMm2:elevated,
   elevatedDownFacingFraction:elevated/Math.max(total,1e-12),
   downFacingTriangleCount:flagCount,bedContactAreaProxyMm2:contact,
   elevatedSupportProxyMm3:support,lowestVertexOffsetMm:bottom.z},
  sections:sampleBuildSections(rotated,bottom,top,audit,layerHeightMm),audit,findings};
}

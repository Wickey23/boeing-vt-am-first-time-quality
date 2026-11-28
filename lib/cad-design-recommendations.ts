import type {CadPart} from "./native-cad-part";
import {verifiedCadExport} from "./cad-mesh-verification";
import {screenLpbfPreflight,type Axis3,type LpbfPreflight} from "./lpbf-risk-preflight";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
export type DesignReviewAction={code:string;title:string;measuredEvidence:string;action:string;requiresReview:string};
export function preflightDesignActions(result:Pick<LpbfPreflight,"findings"|"geometry">):DesignReviewAction[]{
 const g=result.geometry,codes=new Set(result.findings.map(f=>f.code)),out:DesignReviewAction[]=[];
 if(codes.has("ENVELOPE_FIT"))out.push({code:"ENVELOPE_FIT",title:"Check envelope fit before redesign",measuredEvidence:`Rotated bounds: ${g.boundsMm.x.toFixed(2)} × ${g.boundsMm.y.toFixed(2)} × ${g.boundsMm.z.toFixed(2)} mm.`,action:"Compare alternative build orientations or an approved larger build envelope. If neither fits, review permitted dimensional changes or part segmentation.",requiresReview:"Machine clearance, functional dimensions and joining requirements."});
 if(codes.has("ELEVATED_DOWNFACES"))out.push({code:"ELEVATED_DOWNFACES",title:"Review elevated down-facing surfaces",measuredEvidence:`${g.elevatedDownFacingAreaMm2.toFixed(2)} mm² (${(100*g.elevatedDownFacingFraction).toFixed(2)}%) flagged.`,action:"Inspect the highlighted regions in the engineering workbench. Consider an inclined transition, self-supporting profile or revised orientation; screen the new revision using identical assumptions.",requiresReview:"Load paths, mating surfaces, minimum thickness and actual support strategy."});
 if(codes.has("PLATE_CONTACT_PROXY"))out.push({code:"PLATE_CONTACT_PROXY",title:"Review build anchoring",measuredEvidence:`Direct flat contact proxy: ${g.bedContactAreaProxyMm2.toFixed(2)} mm².`,action:"Compare orientations with a broader base or plan a qualified support/anchoring interface. Do not add sacrificial geometry without approval.",requiresReview:"Support removal, heat extraction and surface finish."});
 if(codes.has("SMALL_MESH_EDGES"))out.push({code:"SMALL_MESH_EDGES",title:"Review mesh resolution",measuredEvidence:"The preflight detected a small triangle edge.",action:"Inspect tessellation and actual wall thickness separately. Refine mesh or adjust geometry only if the physical dimension is insufficient.",requiresReview:"A mesh edge is not a physical feature dimension."});
 return out;
}
const orientations:Axis3[]=[{x:0,y:0,z:0},{x:90,y:0,z:0},{x:-90,y:0,z:0},{x:180,y:0,z:0},{x:0,y:90,z:0},{x:0,y:-90,z:0}];
function row(result:LpbfPreflight){
 const g=result.geometry;
 return {rotationDeg:result.rotationDeg,buildHeightMm:g.boundsMm.z,boundsMm:g.boundsMm,elevatedDownFacingAreaMm2:g.elevatedDownFacingAreaMm2,bedContactAreaProxyMm2:g.bedContactAreaProxyMm2,elevatedSupportProxyMm3:g.elevatedSupportProxyMm3,blockerCodes:result.findings.filter(f=>f.severity==="blocker").map(f=>f.code)};
}
type Candidate=ReturnType<typeof row>;
function dominates(a:Candidate,b:Candidate){
 const x=[a.buildHeightMm,a.elevatedDownFacingAreaMm2,a.elevatedSupportProxyMm3,-a.bedContactAreaProxyMm2],y=[b.buildHeightMm,b.elevatedDownFacingAreaMm2,b.elevatedSupportProxyMm3,-b.bedContactAreaProxyMm2],eps=1e-6;
 return x.every((v,i)=>v<=y[i]+eps)&&x.some((v,i)=>v<y[i]-eps);
}
/** Bounded cardinal orientation experiment; not a global optimizer or physical simulation. */
export async function screenCadOrientations(part:CadPart,settings:CadPreflightSettings){
 const {stl}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const applied={envelopeMm:{...settings.envelopeMm},overhangThresholdDeg:settings.overhangThresholdDeg};
 const rotations=[{...settings.rotationDeg},...orientations].filter((v,i,a)=>a.findIndex(p=>p.x===v.x&&p.y===v.y&&p.z===v.z)===i);
 const results=rotations.map(rotation=>screenLpbfPreflight(bytes.buffer as ArrayBuffer,1,rotation,applied.envelopeMm,applied.overhangThresholdDeg,hash));
 const rows=results.map(row),feasible=rows.filter(r=>!r.blockerCodes.length);
 return {schema:1 as const,sourceSha256:hash,engine:results[0].version,settings:applied,baseline:rows[0],candidates:rows.map(r=>({...r,paretoCandidate:!r.blockerCodes.length&&!feasible.some(other=>dominates(other,r))})),reviewActions:preflightDesignActions(results[0]),limitation:"Six cardinal poses plus the selected orientation; no continuous optimization. Non-dominated candidates trade off geometric proxies, not actual support volume, thermal response, print time or defect probability. No CAD changes or orientation changes are applied."};
}

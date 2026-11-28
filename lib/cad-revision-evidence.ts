import {validateCadPart,type CadPart} from "./native-cad-part";
import {verifiedCadExport,CAD_VOLUME_RELATIVE_TOLERANCE} from "./cad-mesh-verification";
import {activeCadDefinition} from "./cad-feature-state";
import {expandCadPatterns} from "./cad-patterns";
async function sha256(text:string){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
function stable(value:unknown):unknown{
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,stable(v)]));
 return value;
}
export async function cadRevisionEvidence(part:CadPart){
 const validated=validateCadPart(part),{stl,verification}=verifiedCadExport(validated);
 const active=activeCadDefinition(validated),expanded=expandCadPatterns(active);
 return {
  schema:1 as const,engine:"orientai-tessellated-cad",units:"mm",
  name:validated.name,profile:validated.profile,
  definitionSha256:await sha256(JSON.stringify(stable(validated))),
  stlSha256:await sha256(stl),
  nominalVolumeMm3:verification.nominalVolumeMm3,
  meshVolumeMm3:verification.mesh.solidVolumeMm3!,
  surfaceAreaMm2:verification.mesh.surfaceAreaMm2!,
  triangles:verification.mesh.triangles,
  openEdges:verification.mesh.openEdges,
  nonManifoldEdges:verification.mesh.nonManifoldEdges,
  degenerateTriangles:verification.mesh.degenerateTriangles??0,
  nonManifoldVertices:verification.mesh.nonManifoldVertices??0,
  intersectionScreen:verification.mesh.intersectionScreen,
  connectedShells:verification.mesh.disconnectedShells,
  relativeVolumeError:verification.relativeVolumeError,
  relativeVolumeTolerance:CAD_VOLUME_RELATIVE_TOLERANCE,
  activeThroughHoles:expanded.holes.length+(active.holeDiameterMm>0?1:0),
  activeSurfaceFeatures:expanded.surfaceFeatures.length,
  reviewFindings:verification.mesh.findings,
  limitation:"Edge and vertex topology, bounded nonadjacent intersection screen and nominal volume checks only; no complete self-intersection certification or manufacturing, material, structural or certification conclusion."
 };
}
export async function compareCadRevisions(baseline:CadPart,candidate:CadPart){
 const [before,after]=await Promise.all([cadRevisionEvidence(baseline),cadRevisionEvidence(candidate)]);
 return {
  schema:1 as const,before,after,
  delta:{volumeMm3:after.nominalVolumeMm3-before.nominalVolumeMm3,volumePercent:100*(after.nominalVolumeMm3/before.nominalVolumeMm3-1),surfaceAreaMm2:after.surfaceAreaMm2-before.surfaceAreaMm2,triangles:after.triangles-before.triangles},
  sameGeometry:before.stlSha256===after.stlSha256,
  limitation:"Comparison is geometric only. It does not predict print time, cost, defect risk or strength."
 };
}

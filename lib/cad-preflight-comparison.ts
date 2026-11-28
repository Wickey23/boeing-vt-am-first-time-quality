import {verifiedCadExport} from "./cad-mesh-verification";
import type {CadPart} from "./native-cad-part";
import {screenLpbfPreflight,type Axis3,type LpbfPreflight} from "./lpbf-risk-preflight";
export type CadPreflightSettings={rotationDeg:Axis3;envelopeMm:Axis3;overhangThresholdDeg:number;layerHeightMm?:number};
export const DEFAULT_CAD_PREFLIGHT:CadPreflightSettings={rotationDeg:{x:0,y:0,z:0},envelopeMm:{x:250,y:250,z:300},overhangThresholdDeg:45,layerHeightMm:.04};
async function screen(part:CadPart,settings:CadPreflightSettings){
 const {stl}=verifiedCadExport(part),bytes=new TextEncoder().encode(stl);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 return screenLpbfPreflight(bytes.buffer as ArrayBuffer,1,settings.rotationDeg,settings.envelopeMm,settings.overhangThresholdDeg,hash,settings.layerHeightMm);
}
function summarize(result:LpbfPreflight){
 const sections=result.sections;
 return {sourceSha256:result.sourceSha256,geometry:result.geometry,
 findings:result.findings.map(({triangleIds,...finding})=>({...finding,highlightedTriangleCount:triangleIds.length})),
 sections:sections?{mode:sections.mode,spacingMm:sections.spacingMm,requestedLayerHeightMm:sections.requestedLayerHeightMm,fallbackReason:sections.fallbackReason,count:sections.samples.length,peakAreaMm2:Math.max(...sections.samples.map(s=>s.areaMm2)),integratedVolumeMm3:sections.samples.reduce((sum,s)=>sum+s.areaMm2*s.thicknessMm,0)}:null};
}
export async function compareCadPreflight(baseline:CadPart,candidate:CadPart,settings:CadPreflightSettings){
 const applied={rotationDeg:{...settings.rotationDeg},envelopeMm:{...settings.envelopeMm},overhangThresholdDeg:settings.overhangThresholdDeg,layerHeightMm:settings.layerHeightMm};
 const a=await screen(baseline,applied),b=await screen(candidate,applied);
 const before=summarize(a),after=summarize(b),x=before.geometry,y=after.geometry;
 const comparableSections=before.sections?.mode==="configured-layer"&&after.sections?.mode==="configured-layer"&&before.sections.spacingMm===after.sections.spacingMm;
 const codes=(r:LpbfPreflight)=>r.findings.filter(f=>f.severity!=="unassessed").map(f=>f.code);
 return {schema:1 as const,engine:a.version,settings:applied,before,after,
 delta:{buildHeightMm:y.boundsMm.z-x.boundsMm.z,elevatedDownFacingAreaMm2:y.elevatedDownFacingAreaMm2-x.elevatedDownFacingAreaMm2,elevatedDownFacingPercentagePoints:100*(y.elevatedDownFacingFraction-x.elevatedDownFacingFraction),bedContactAreaProxyMm2:y.bedContactAreaProxyMm2-x.bedContactAreaProxyMm2,elevatedSupportProxyMm3:y.elevatedSupportProxyMm3-x.elevatedSupportProxyMm3,peakSectionAreaMm2:comparableSections?after.sections!.peakAreaMm2-before.sections!.peakAreaMm2:null},
 addedFindingCodes:codes(b).filter(c=>!codes(a).includes(c)),removedFindingCodes:codes(a).filter(c=>!codes(b).includes(c)),
 limitation:"Controlled geometric LPBF screening only. Support proxy is not support volume or print time. No calibrated defect probability, thermal or structural predictions. Layer peak comparisons are withheld unless both use the same configured pitch."};
}

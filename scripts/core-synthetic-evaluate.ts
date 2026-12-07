import {createHash} from "node:crypto";
import {SYNTHETIC_SCENARIOS,scenarioBytes,SYNTHETIC_DATA_NOTICE,type SyntheticScenario} from "../lib/core-synthetic-scenarios";
import {requestFor} from "../lib/analysis-workspace";
import {analyzeOrientations} from "../lib/orientation-engine";
import {screenLpbfPreflight} from "../lib/lpbf-risk-preflight";
export function evaluateSyntheticScenario(s:SyntheticScenario){
 const bytes=scenarioBytes(s),sha256=createHash("sha256").update(Buffer.from(bytes)).digest("hex");
 const run=analyzeOrientations(bytes,requestFor(s.settings));
 const original=run.candidates.find(c=>c.id==="O01")!;
 const best=run.candidates.find(c=>c.feasible)??null;
 const preflight=screenLpbfPreflight(bytes,s.settings.unitScale,original.rotation,{x:s.settings.x,y:s.settings.y,z:s.settings.z},s.angle,sha256);
 const actual={originalDimensionsMm:original.dimensions,originalEnvelopeFits:original.fitsEnvelope,anyOrientationFits:!!best,originalElevatedDownFacingAreaMm2:preflight.geometry.elevatedDownFacingAreaMm2,nominalVolumeMm3:preflight.audit.solidVolumeMm3};
 const checks={dimensions:(["x","y","z"] as const).every(k=>Math.abs(actual.originalDimensionsMm[k]-s.expected.originalDimensionsMm[k])<.001),originalEnvelope:actual.originalEnvelopeFits===s.expected.originalEnvelopeFits,anyOrientation:actual.anyOrientationFits===s.expected.anyOrientationFits,downFacing:Math.abs(actual.originalElevatedDownFacingAreaMm2-s.expected.originalElevatedDownFacingAreaMm2)<.001,volume:typeof actual.nominalVolumeMm3==="number"&&Math.abs(actual.nominalVolumeMm3-s.expected.nominalVolumeMm3)/s.expected.nominalVolumeMm3<.00001,mesh:!preflight.audit.findings.some(f=>f.level==="blocker")};
 return {scenarioId:s.id,provenance:s.provenance,sourceSha256:sha256,settings:s.settings,expected:s.expected,actual,checks,allChecksPassed:Object.values(checks).every(Boolean),original,topFeasible:best,findings:preflight.findings.map(f=>({code:f.code,severity:f.severity})),notice:SYNTHETIC_DATA_NOTICE};
}
export function evaluateSyntheticDataset(){return SYNTHETIC_SCENARIOS.map(evaluateSyntheticScenario);}

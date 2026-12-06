/** Deterministic, public synthetic LPBF scenarios. No measured process or defect data. */
import {ORIENTAI_BENCHMARKS,createOrientaiBenchmarkStl,type BenchmarkPart} from "./orientai-benchmark-parts";
import {DEFAULT_SETTINGS,type Settings} from "./analysis-workspace";
export type SyntheticPreset="ample"|"low-height"|"undersized";
const PRESETS={
 ample:{name:"Ample envelope",envelope:{x:100,y:100,z:100}},
 "low-height":{name:"Height-limited envelope",envelope:{x:100,y:100,z:25}},
 undersized:{name:"Undersized envelope",envelope:{x:10,y:10,z:10}},
} as const;
const DIMENSIONS:Record<BenchmarkPart,{x:number;y:number;z:number}>={"calibration-cube":{x:20,y:20,z:20},"thin-walled-sleeve":{x:24,y:24,z:32},"l-bracket":{x:30,y:18,z:34},"unsupported-bridge":{x:40,y:15,z:24}};
export type SyntheticScenario={id:string;part:BenchmarkPart;name:string;preset:SyntheticPreset;angle:number;settings:Settings;expected:{originalDimensionsMm:{x:number;y:number;z:number};originalEnvelopeFits:boolean;anyOrientationFits:boolean;originalElevatedDownFacingAreaMm2:number;nominalVolumeMm3:number};provenance:"SYNTHETIC_GEOMETRY_AND_HYPOTHETICAL_SETTINGS"};
export const SYNTHETIC_SCENARIOS:SyntheticScenario[]=ORIENTAI_BENCHMARKS.flatMap(part=>(Object.keys(PRESETS) as SyntheticPreset[]).flatMap(preset=>[35,45].map(angle=>{
 const {envelope,name}=PRESETS[preset],d=DIMENSIONS[part.id];
 return {id:part.id+"--"+preset+"--"+angle,part:part.id,name:part.name+" / "+name,preset,angle,settings:{...DEFAULT_SETTINGS,...envelope,overhangDeg:angle,material:"Unspecified (synthetic geometry study)",searchSamples:72},expected:{originalDimensionsMm:d,originalEnvelopeFits:d.x<=envelope.x&&d.y<=envelope.y&&d.z<=envelope.z,anyOrientationFits:preset!=="undersized",originalElevatedDownFacingAreaMm2:part.id==="unsupported-bridge"?420:0,nominalVolumeMm3:part.nominalVolumeMm3},provenance:"SYNTHETIC_GEOMETRY_AND_HYPOTHETICAL_SETTINGS" as const};
})));
export const syntheticFilename=(s:SyntheticScenario)=>"synthetic-"+s.id+".stl";
export const scenarioFromFilename=(name:string)=>SYNTHETIC_SCENARIOS.find(s=>syntheticFilename(s)===name);
export const scenarioBytes=(s:SyntheticScenario)=>createOrientaiBenchmarkStl(s.part);
export function matchingScenarioSettings(s:SyntheticScenario,settings:Settings){return (["x","y","z","overhangDeg","unitScale","searchSamples","support","height","contact"] as const).every(k=>s.settings[k]===settings[k])&&settings.criticalFaces.trim()==="";}
export const SYNTHETIC_DATA_NOTICE="Synthetic engineering fixture; machine settings are hypothetical. Expected values are geometry-based test oracles, not measured print outcomes or defect labels.";

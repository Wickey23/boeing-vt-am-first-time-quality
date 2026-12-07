import {assessLpbfProcessWindow,emptyProcessQualityInput,type ProcessQualityInput} from "./lpbf-process-quality";
import type {PhysicalSliceResult} from "./lpbf-physical-slicer";
import type {LayerIslandReview} from "./lpbf-layer-island-review";
export const CORE_LPBF_NOTICE="Hypothetical LPBF settings, not a qualified recipe. Energy density is a scalar diagnostic only. No melt-pool or defect prediction.";
export const CORE_MATERIALS=[{id:"custom",name:"Unspecified / custom alloy",conductivity:10,density:4500,heatCapacity:550,expansion:9e-6},{id:"ti-example",name:"Ti alloy teaching example",conductivity:7,density:4430,heatCapacity:560,expansion:9e-6},{id:"ni-example",name:"Ni alloy teaching example",conductivity:12,density:8200,heatCapacity:450,expansion:13e-6}] as const;
export type CoreProcessInput={material:string;powerW:number;speedMmS:number;hatchMm:number;layerMm:number;preheatC:number;conductivity:number;density:number;heatCapacity:number;expansion:number};
export const defaultCoreProcess=(layerMm:number):CoreProcessInput=>({material:CORE_MATERIALS[0].name,powerW:200,speedMmS:800,hatchMm:.1,layerMm,preheatC:80,conductivity:10,density:4500,heatCapacity:550,expansion:9e-6});
export function validCoreProcess(p:CoreProcessInput){return p.material.trim().length>0&&[p.powerW,p.speedMmS,p.hatchMm,p.layerMm,p.conductivity,p.density,p.heatCapacity,p.expansion].every(n=>Number.isFinite(n)&&n>0)&&Number.isFinite(p.preheatC)&&p.preheatC>=-273.15&&p.preheatC<=2000&&p.layerMm>=.01&&p.layerMm<=1;}
export function calculateCoreProcess(p:CoreProcessInput){
 if(!validCoreProcess(p))throw Error("Enter valid positive finite LPBF parameters.");
 const setup:ProcessQualityInput={...emptyProcessQualityInput(),machine:"Hypothetical machine",material:p.material,parameterSet:"Synthetic teaching example",values:{powerW:p.powerW,speedMmS:p.speedMmS,hatchMm:p.hatchMm,layerMm:p.layerMm}};
 const assessment=assessLpbfProcessWindow(setup);
 if(Object.values(assessment.indicators).some(v=>v===null||!Number.isFinite(v)))throw Error("Energy-density arithmetic exceeds numerical range.");
 return {input:{...p},assessment,thermalDiffusivityM2S:p.conductivity/(p.density*p.heatCapacity),provenance:"HYPOTHETICAL_LPBF_INPUTS" as const,notice:CORE_LPBF_NOTICE};
}
export type CoreProcessEvidence=ReturnType<typeof calculateCoreProcess>;
export type CoreLayerEvidence={identity:string;sourceSha256:string;candidateId:string;configuredLayerMm:number;slices:PhysicalSliceResult;islands:LayerIslandReview;notice:string};
export const CORE_LAYER_NOTICE="Bounded sampled STL geometry only; coarse slices are not actual LPBF layers. Candidate islands use sampled previous-slice overlap, not verified support connectivity, toolpaths or recoater clearance.";

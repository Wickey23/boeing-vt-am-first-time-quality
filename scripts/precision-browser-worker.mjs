// Experimental browser-only entry, built by scripts/build-precision-browser.mjs.
import * as replicad from "replicad";
import initOC from "replicad-opencascadejs";
import {buildPrecisionStep,precisionPlan,PRECISION_VOLUME_TOLERANCE} from "../lib/cad-precision-kernel.ts";
import {replicadKernel} from "../lib/cad-replicad-adapter.ts";

let runtime;
const initialize=()=>runtime??=(async()=>{
 const init=initOC.default??initOC;
 const wasmURL=new URL("replicad_single.wasm",self.location.href);
 if(wasmURL.origin!==self.location.origin)throw Error("Precision assets must be same-origin.");
 const response=await fetch(wasmURL);
 if(!response.ok)throw Error("Precision WASM asset unavailable.");
 const oc=await init({wasmBinary:await response.arrayBuffer(),locateFile:()=>wasmURL.href});
 replicad.setOC(oc);
 return replicadKernel(replicad);
})();
self.onmessage=async({data})=>{
 const id=data?.id;
 if(typeof id!=="string"||data?.type!=="qualify")return;
 try{
  const plan=precisionPlan(data.part);
  const kernel=await initialize();
  const result=buildPrecisionStep(data.part,kernel);
  const raw=await result.step.text();
  if(!/^\s*ISO-10303-21;/i.test(raw)||!/END-ISO-10303-21;\s*$/i.test(raw))throw Error("STEP framing invalid.");
  const imported=await replicad.importSTEP(result.step);
  let reimportedVolumeMm3,solidCount;
  try{
   reimportedVolumeMm3=replicad.measureVolume(imported);
   const solids=imported.solids;
   try{solidCount=solids.length;}finally{for(const solid of solids)if(solid!==imported)solid.delete();}
   if(solidCount!==1||!Number.isFinite(reimportedVolumeMm3)||Math.abs(reimportedVolumeMm3-plan.nominalVolumeMm3)/plan.nominalVolumeMm3>PRECISION_VOLUME_TOLERANCE)throw Error("Browser STEP round-trip verification failed.");
  }finally{imported.delete();}
  const evidence={id,type:"result",volumeMm3:result.volumeMm3,reimportedVolumeMm3,solidCount,operationCount:result.operationCount,stepBytes:result.step.size};
  if(data.includeStep===true){const bytes=await result.step.arrayBuffer();self.postMessage({...evidence,bytes},[bytes]);}else self.postMessage(evidence);
 }catch(e){self.postMessage({id,type:"error",message:e instanceof Error?e.message:"Precision runtime failed."});}
};

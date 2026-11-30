// Experimental browser-only entry, built by scripts/build-precision-browser.mjs.
import * as replicad from "replicad";
import initOC from "replicad-opencascadejs";
import {buildPrecisionStep,precisionPlan,PRECISION_VOLUME_TOLERANCE} from "../lib/cad-precision-kernel.ts";
import {buildBooleanStep,booleanPlan,checkBooleanEvidence} from "../lib/cad-precision-boolean.ts";
import {analyzeBooleanChain,buildBooleanChain} from "../lib/cad-boolean-chain.ts";
import {replicadBooleanKernel,inspectBooleanBody} from "../lib/cad-replicad-boolean.ts";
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
 if(typeof id!=="string"||!["qualify","boolean","boolean-chain"].includes(data?.type))return;
 try{
  if(data.type==="boolean"||data.type==="boolean-chain"){
   await initialize();const chained=data.type==="boolean-chain",plan=chained?analyzeBooleanChain(data.plan.nodes,data.plan.root):booleanPlan(data.plan.kind,data.plan.a,data.plan.b),result=chained?buildBooleanChain(plan,replicadBooleanKernel(replicad)):buildBooleanStep(plan,replicadBooleanKernel(replicad));
   const imported=await replicad.importSTEP(result.step);
   let roundTrip,vertices,triangles;try{roundTrip={volumeMm3:replicad.measureVolume(imported),...inspectBooleanBody(imported)};checkBooleanEvidence(plan,roundTrip);
   const mesh=imported.mesh(chained&&plan.curved?{tolerance:.002,angularTolerance:.05}:{tolerance:.01,angularTolerance:10});
   if(mesh.vertices.length>270000||mesh.triangles.length>90000)throw Error("Boolean preview exceeds triangle budget.");
   vertices=Float64Array.from(mesh.vertices);triangles=Uint32Array.from(mesh.triangles);
   }finally{imported.delete();}
   const bytes=await result.step.arrayBuffer();
   self.postMessage({id,type:"boolean-result",volumeMm3:result.volumeMm3,solidCount:result.solidCount,bounds:result.bounds,roundTrip,stepBytes:bytes.byteLength,bytes,vertices,triangles},[bytes,vertices.buffer,triangles.buffer]);return;
  }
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

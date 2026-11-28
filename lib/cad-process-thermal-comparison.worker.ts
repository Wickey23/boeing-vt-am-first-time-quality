import {compareCadProcessThermal} from "./cad-process-thermal-comparison";
import type {CadPart} from "./native-cad-part";
import type {LpbfInputs} from "./lpbf-transient";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
const scope=self as unknown as {onmessage:((e:MessageEvent<{baseline:CadPart;candidate:CadPart;inputs:LpbfInputs;settings:CadPreflightSettings}>)=>void)|null;postMessage:(v:unknown)=>void};
scope.onmessage=async e=>{
 try{const {baseline,candidate,inputs,settings}=e.data;const result=await compareCadProcessThermal(baseline,candidate,inputs,settings,(stage,done,total)=>scope.postMessage({type:"progress",stage,done,total}));scope.postMessage({type:"result",result});}
 catch(e){scope.postMessage({type:"error",error:e instanceof Error?e.message:"Process thermal comparison failed."});}
};

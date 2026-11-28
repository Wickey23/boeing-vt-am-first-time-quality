import {compareCadMovingThermal} from "./cad-moving-thermal-comparison";
import type {CadPart} from "./native-cad-part";
import type {MovingInputs} from "./lpbf-moving-source";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
const scope=self as unknown as {onmessage:((e:MessageEvent<{baseline:CadPart;candidate:CadPart;inputs:MovingInputs;settings:CadPreflightSettings}>)=>void)|null;postMessage:(v:unknown)=>void};
scope.onmessage=async e=>{
 try{const {baseline,candidate,inputs,settings}=e.data;const result=await compareCadMovingThermal(baseline,candidate,inputs,settings,(stage,done,total)=>scope.postMessage({type:"progress",stage,done,total}));scope.postMessage({type:"result",result});}
 catch(e){scope.postMessage({type:"error",error:e instanceof Error?e.message:"Generated moving-source comparison failed."});}
};

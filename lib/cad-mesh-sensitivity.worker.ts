import {evaluateCadMeshSensitivity,type MeshSensitivityLimits} from "./cad-mesh-sensitivity";
import type {CadServiceInputs} from "./cad-service-comparison";
import type {CadPart} from "./native-cad-part";
const scope=self as unknown as {onmessage:((e:MessageEvent<{baseline:CadPart;candidate:CadPart;inputs:CadServiceInputs;limits:MeshSensitivityLimits}>)=>void)|null;postMessage:(v:unknown)=>void};
scope.onmessage=async e=>{
 try{
  const {baseline,candidate,inputs,limits}=e.data;
  const before=await evaluateCadMeshSensitivity(baseline,inputs,limits);
  const after=await evaluateCadMeshSensitivity(candidate,inputs,limits);
  scope.postMessage({ok:true,result:{schema:1, before,after,bothWithinTolerance:before.assessment.withinSelectedTolerance&&after.assessment.withinSelectedTolerance}});
 }catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Mesh sensitivity failed."});}
};

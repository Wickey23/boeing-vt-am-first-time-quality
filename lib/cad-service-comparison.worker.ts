import {compareCadService,type CadServiceInputs} from "./cad-service-comparison";
import type {CadPart} from "./native-cad-part";
const scope=self as unknown as {onmessage:((e:MessageEvent<{baseline:CadPart;candidate:CadPart;inputs:CadServiceInputs}>)=>void)|null;postMessage:(v:unknown)=>void};
scope.onmessage=async e=>{try{const {baseline,candidate,inputs}=e.data;scope.postMessage({ok:true,result:await compareCadService(baseline,candidate,inputs)});}catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Service comparison failed."});}};

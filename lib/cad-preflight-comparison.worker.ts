import {compareCadPreflight,type CadPreflightSettings} from "./cad-preflight-comparison";
import type {CadPart} from "./native-cad-part";
type Request={baseline:CadPart;candidate:CadPart;settings:CadPreflightSettings};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(value:unknown)=>void};
scope.onmessage=async e=>{
 try{const result=await compareCadPreflight(e.data.baseline,e.data.candidate,e.data.settings);scope.postMessage({ok:true,result});}
 catch(error){scope.postMessage({ok:false,error:error instanceof Error?error.message:"Preflight comparison failed."});}
};

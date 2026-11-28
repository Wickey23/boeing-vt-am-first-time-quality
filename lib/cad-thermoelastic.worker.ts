import {compareCadThermoelastic,type ThermoelasticInputs} from "./cad-thermoelastic";
import type {CadPart} from "./native-cad-part";
const scope=self as unknown as {onmessage:((e:MessageEvent<{baseline:CadPart;candidate:CadPart;input:ThermoelasticInputs}>)=>void)|null;postMessage:(v:unknown)=>void};
scope.onmessage=async e=>{
 try{const {baseline,candidate,input}=e.data;scope.postMessage({ok:true,result:await compareCadThermoelastic(baseline,candidate,input)});}
 catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Thermoelastic comparison failed."});}
};

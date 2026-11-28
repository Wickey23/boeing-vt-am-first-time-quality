import {evaluateCadVariants,type VariantBounds} from "./cad-variant-experiment";
import type {VariantServiceConstraints} from "./cad-variant-service-constraints";
import type {LpbfInputs} from "./lpbf-transient";
import type {CadPart} from "./native-cad-part";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
const scope=self as unknown as {onmessage:((event:MessageEvent<{part:CadPart;bounds:VariantBounds;secondBounds?:VariantBounds;settings:CadPreflightSettings;serviceConstraints?:VariantServiceConstraints;processInputs?:LpbfInputs}>)=>void)|null;postMessage:(value:unknown)=>void};
scope.onmessage=async event=>{
 try{const {part,bounds,secondBounds,settings,serviceConstraints,processInputs}=event.data;scope.postMessage({ok:true,result:await evaluateCadVariants(part,bounds,settings,serviceConstraints,secondBounds,processInputs)});}
 catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Design experiment failed."});}
};

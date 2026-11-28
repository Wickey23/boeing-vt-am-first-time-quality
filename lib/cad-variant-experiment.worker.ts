import {evaluateCadVariants,type VariantBounds} from "./cad-variant-experiment";
import type {VariantServiceConstraints} from "./cad-variant-service-constraints";
import type {CadPart} from "./native-cad-part";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
const scope=self as unknown as {onmessage:((event:MessageEvent<{part:CadPart;bounds:VariantBounds;settings:CadPreflightSettings;serviceConstraints?:VariantServiceConstraints}>)=>void)|null;postMessage:(value:unknown)=>void};
scope.onmessage=async event=>{
 try{const {part,bounds,settings,serviceConstraints}=event.data;scope.postMessage({ok:true,result:await evaluateCadVariants(part,bounds,settings,serviceConstraints)});}
 catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Design experiment failed."});}
};

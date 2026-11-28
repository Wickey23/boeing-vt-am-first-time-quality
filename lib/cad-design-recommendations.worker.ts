import {screenCadOrientations} from "./cad-design-recommendations";
import type {CadPreflightSettings} from "./cad-preflight-comparison";
import type {CadPart} from "./native-cad-part";
const scope=self as unknown as {onmessage:((event:MessageEvent<{part:CadPart;settings:CadPreflightSettings}>)=>void)|null;postMessage:(value:unknown)=>void};
scope.onmessage=async event=>{
 try{scope.postMessage({ok:true,result:await screenCadOrientations(event.data.part,event.data.settings)});}
 catch(e){scope.postMessage({ok:false,error:e instanceof Error?e.message:"Orientation screening failed."});}
};

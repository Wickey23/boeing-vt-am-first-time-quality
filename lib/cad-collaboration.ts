import {readCadDocument,type CadDocument} from "./native-cad-part";
import {verifiedCadExport} from "./cad-mesh-verification";
export const COLLAB_HANDOFF="orientai-collaboration-handoff-v1";
export type CloudSnapshot={schema:"orientai.part-review.v1";document:CadDocument};
export function readCloudSnapshot(value:unknown):CloudSnapshot{
 const s=value as CloudSnapshot;
 if(!s||s.schema!=="orientai.part-review.v1")throw Error("Invalid shared review snapshot.");
 const document=readCadDocument(s.document);
 if(document.history.length!==1||document.index!==0)throw Error("Only a single committed part snapshot may be shared.");
 const p=document.history[0];
 // Retain known CAD fields only, dropping unexpected attachment or metadata properties.
 const {schema,name,profile,widthMm,lengthMm,diameterMm,depthMm,holeDiameterMm,vertices,corner,holes,surfaceFeatures,patterns,suppressedIds,loft,sweep}=p;
 const clean=readCadDocument({schema,name,profile,widthMm,lengthMm,diameterMm,depthMm,holeDiameterMm,vertices,corner,holes,surfaceFeatures,patterns,suppressedIds,loft,sweep});
 verifiedCadExport(clean.history[0]);
 return {schema:"orientai.part-review.v1",document:clean};
}
export function nextCloudRevision(latest:number){if(!Number.isSafeInteger(latest)||latest<0||latest>=10000)throw Error("Invalid cloud revision.");return {revision:latest+1,previous_revision:latest===0?null:latest};}
export function validUuid(s:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);}
export function cloudConfig(url:string|undefined,key:string|undefined){
 if(!url||!key||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return null;
 try{const parsed=new URL(url);if(parsed.protocol!=="https:"||!/^[-a-z0-9]+\.supabase\.co$/.test(parsed.hostname)||parsed.port||parsed.pathname!=="/"||parsed.search||parsed.hash||parsed.username||parsed.password)return null;return {url:parsed.origin,key};}catch{return null;}
}

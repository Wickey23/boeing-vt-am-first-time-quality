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
 const clean=readCadDocument({schema,name,profile,widthMm,lengthMm,diameterMm,depthMm,holeDiameterMm,
  ...(profile==="polygon"||profile==="revolve"?{vertices:vertices?.map(({xMm,yMm})=>({xMm,yMm}))}:{}),
  ...(profile==="rectangle"&&corner?{corner:{kind:corner.kind,sizeMm:corner.sizeMm}}:{}),
  ...(holes?{holes:holes.map(({id,xMm,yMm,diameterMm})=>({id,xMm,yMm,diameterMm}))}:{}),
  ...(surfaceFeatures?{surfaceFeatures:surfaceFeatures.map(({id,kind,xMm,yMm,diameterMm,heightMm})=>({id,kind,xMm,yMm,diameterMm,heightMm}))}:{}),
  ...(patterns?{patterns:patterns.map(({id,sourceId,kind,count,dxMm,dyMm,centerXMm,centerYMm,angleDeg})=>({id,sourceId,kind,count,dxMm,dyMm,centerXMm,centerYMm,angleDeg}))}:{}),
  ...(suppressedIds?{suppressedIds:[...suppressedIds]}:{}),
  ...(profile==="loft"&&loft?{loft:{kind:loft.kind,sections:loft.sections.map(({zMm,centerXMm,centerYMm,widthMm,lengthMm})=>({zMm,centerXMm,centerYMm,widthMm,lengthMm}))}}:{}),
  ...(profile==="sweep"&&sweep?{sweep:{kind:sweep.kind,diameterMm:sweep.diameterMm,boreMm:sweep.boreMm,lengthMm:sweep.lengthMm,bendRadiusMm:sweep.bendRadiusMm,angleDeg:sweep.angleDeg}}:{})
 });
 verifiedCadExport(clean.history[0]);
 return {schema:"orientai.part-review.v1",document:clean};
}
export function nextCloudRevision(latest:number){if(!Number.isSafeInteger(latest)||latest<0||latest>=10000)throw Error("Invalid cloud revision.");return {revision:latest+1,previous_revision:latest===0?null:latest};}
export function validUuid(s:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);}
export function cloudConfig(url:string|undefined,key:string|undefined){
 if(!url||!key||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))return null;
 try{const parsed=new URL(url);if(parsed.protocol!=="https:"||!/^[-a-z0-9]+\.supabase\.co$/.test(parsed.hostname)||parsed.port||parsed.pathname!=="/"||parsed.search||parsed.hash||parsed.username||parsed.password)return null;return {url:parsed.origin,key};}catch{return null;}
}

/** No geometry in list responses. Every download is a fresh authorized query. */
export function reviewRevisionQuery(documentId:string,revision?:number){
 if(!validUuid(documentId))throw Error("Invalid shared document identity.");
 const prefix="/rest/v1/orientai_shared_revisions?document_id=eq."+documentId;
 if(revision===undefined)return prefix+"&select=revision,created_at&order=revision.desc&limit=100";
 if(!Number.isSafeInteger(revision)||revision<1||revision>10000)throw Error("Invalid shared revision.");
 return prefix+"&revision=eq."+revision+"&select=revision,snapshot&limit=1";
}
export function readAuthorizedRevision(value:unknown,revision:number):CloudSnapshot{
 if(!Array.isArray(value)||value.length!==1||value[0]?.revision!==revision)throw Error("Revision unavailable or access revoked. Refresh shared documents.");
 return readCloudSnapshot(value[0].snapshot);
}

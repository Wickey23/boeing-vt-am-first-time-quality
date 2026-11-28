import type {CadPart} from "./native-cad-part";
export type FeatureState="active"|"suppressed"|"suppressed-by-seed"|"missing-seed";
export function cadFeatureStates(p:CadPart):Record<string,FeatureState>{
 const entries=[...(p.holeDiameterMm>0?["center"]:[]),...(p.holes??[]).map(h=>h.id),...(p.surfaceFeatures??[]).map(f=>f.id)];
 const ids=new Set([...entries,...(p.patterns??[]).map(x=>x.id)]);
 const suppressed=p.suppressedIds??[];
 if(!Array.isArray(suppressed)||suppressed.length>57||new Set(suppressed).size!==suppressed.length||
    suppressed.some(id=>typeof id!=="string"||!ids.has(id)))throw Error("Suppression references an unknown or duplicate feature.");
 const states:Record<string,FeatureState>=Object.create(null);
 for(const id of entries)states[id]=suppressed.includes(id)?"suppressed":"active";
 const seeds=new Set(entries);
 for(const pattern of p.patterns??[]){
  states[pattern.id]=!seeds.has(pattern.sourceId)?"missing-seed":suppressed.includes(pattern.id)?"suppressed":states[pattern.sourceId]==="suppressed"?"suppressed-by-seed":"active";
 }
 return states;
}
export function activeCadDefinition(p:CadPart):CadPart{
 const states=cadFeatureStates(p);
 if(Object.values(states).includes("missing-seed"))throw Error("Pattern source is missing.");
 const {suppressedIds,...base}=p;
 return {...base,holeDiameterMm:states.center==="suppressed"?0:p.holeDiameterMm,
  holes:(p.holes??[]).filter(h=>states[h.id]==="active"),
  surfaceFeatures:(p.surfaceFeatures??[]).filter(f=>states[f.id]==="active"),
  patterns:(p.patterns??[]).filter(x=>states[x.id]==="active")};
}
export function removeCadFeature(p:CadPart,id:string):CadPart{
 const removed=new Set([id,...(p.patterns??[]).filter(x=>x.sourceId===id).map(x=>x.id)]);
 return {...p,holeDiameterMm:id==="center"?0:p.holeDiameterMm,
  holes:(p.holes??[]).filter(h=>!removed.has(h.id)),
  surfaceFeatures:(p.surfaceFeatures??[]).filter(f=>!removed.has(f.id)),
  patterns:(p.patterns??[]).filter(x=>!removed.has(x.id)),
  suppressedIds:(p.suppressedIds??[]).filter(x=>!removed.has(x))};
}

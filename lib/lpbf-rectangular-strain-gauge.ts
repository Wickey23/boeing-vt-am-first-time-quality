/** Synthetic observation operator for axis-aligned, nonoverlapping piecewise
 * constant elastic strain cells. Not a calibrated diffraction kernel.
 * Requires complete rectangular gauge coverage; never fills missing solid. */
export type Strain6=readonly [number,number,number,number,number,number];
export type Point3=readonly [number,number,number];
export type ElasticCell={id:string;minMm:Point3;maxMm:Point3;elasticStrain:Strain6};
export type RectGauge={centerMm:Point3;sizeMm:Point3};
function validPoint(p:Point3){return Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);}
function volume(lo:Point3,hi:Point3){return (hi[0]-lo[0])*(hi[1]-lo[1])*(hi[2]-lo[2]);}
function overlap(a:Point3,b:Point3,c:Point3,d:Point3){return [0,1,2].reduce((v,i)=>v*Math.max(0,Math.min(b[i],d[i])-Math.max(a[i],c[i])),1);}
export function rectangularGaugeElasticStrain(cells:readonly ElasticCell[],g:RectGauge){
 if(!Array.isArray(cells)||!cells.length||cells.length>1000||!validPoint(g.centerMm)||!validPoint(g.sizeMm)||g.sizeMm.some(v=>v<=0))throw Error("Invalid bounded gauge request.");
 const lo=g.centerMm.map((v,i)=>v-g.sizeMm[i]/2) as unknown as Point3;
 const hi=g.centerMm.map((v,i)=>v+g.sizeMm[i]/2) as unknown as Point3;
 const gaugeVolume=volume(lo,hi);
 if(!Number.isFinite(gaugeVolume)||gaugeVolume<=0)throw Error("Invalid gauge volume.");
 const ids=new Set<string>();
 const active:{cell:ElasticCell;weight:number;lo:Point3;hi:Point3}[]=[];
 for(const c of cells as readonly ElasticCell[]){
  if(!c.id||ids.has(c.id)||!validPoint(c.minMm)||!validPoint(c.maxMm)||c.minMm.some((v,i)=>v>=c.maxMm[i])||!Array.isArray(c.elasticStrain)||c.elasticStrain.length!==6||!c.elasticStrain.every(Number.isFinite))throw Error("Invalid or duplicate elastic cell.");
  ids.add(c.id);
  const weight=overlap(lo,hi,c.minMm,c.maxMm);
  if(weight>0)active.push({cell:c,weight,lo:lo.map((v,i)=>Math.max(v,c.minMm[i])) as unknown as Point3,hi:hi.map((v,i)=>Math.min(v,c.maxMm[i])) as unknown as Point3});
 }
 const epsilon=gaugeVolume*1e-10;
 for(let i=0;i<active.length;i++)for(let j=0;j<i;j++)if(overlap(active[i].lo,active[i].hi,active[j].lo,active[j].hi)>0)throw Error("Overlapping elastic cells in gauge volume.");
 const covered=active.reduce((s,c)=>s+c.weight,0);
 if(Math.abs(covered-gaugeVolume)>epsilon)throw Error("Incomplete gauge-volume coverage; no extrapolation into voids.");
 const elastic=Array.from({length:6},(_,i)=>active.reduce((s,c)=>s+c.weight*c.cell.elasticStrain[i],0)/covered) as unknown as Strain6;
 if(!elastic.every(Number.isFinite))throw Error("Nonfinite observation.");
 return {scope:"SYNTHETIC_RECTANGULAR_GAUGE_ONLY" as const,elasticStrain:elastic,xx:elastic[0],zz:elastic[2],gaugeVolumeMm3:gaugeVolume,coveredVolumeMm3:covered,weights:active.map(c=>({cellId:c.cell.id,volumeMm3:c.weight})),validationEstablished:false as const,productionActivationAuthorized:false as const};
}

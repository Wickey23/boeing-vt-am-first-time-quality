/** Independent bounded nonlinear mechanical benchmark; no production solver changes. */
import * as THREE from "three";
import {initialJ2State,updateJ2Research,type J2Material,type J2State,type Tensor6} from "./lpbf-j2-material-research";
import {createMechanicalPropertyTable,type MechanicalPropertyTable} from "./lpbf-mechanical-property-table";
type V=[number,number,number];
type Cell={x:number;y:number;layer:number;temperatureC:number;referenceTemperatureC:number};
type ThermalMeshInput={cells:Cell[];pitchMm:number;layerHeightMm:number;youngsModulusMPa:number;poissonRatio:number;thermalExpansionPerK:number;yieldStressMPa:number;sourceLabel:string;constraint:"clamped-base"|"rigid-motion-pins"};
const pattern=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
const dot=(a:Float64Array,b:Float64Array)=>a.reduce((s,v,i)=>s+v*b[i],0);
export type PlasticMeshHistoryInput={cells:Omit<Cell,"temperatureC">[];pitchMm:number;layerHeightMm:number;material:J2Material;propertyTable?:MechanicalPropertyTable;frames:{timeSeconds:number;temperaturesC:number[];constraint:ThermalMeshInput["constraint"]}[]};
function solveStep(input:ThermalMeshInput,material:J2Material,previous:J2State[],table?:ReturnType<typeof createMechanicalPropertyTable>){
 const {cells,pitchMm:h,layerHeightMm:dz,youngsModulusMPa:E,poissonRatio:nu,thermalExpansionPerK:alpha,yieldStressMPa:yieldMPa}=input;
 if(!Array.isArray(cells)||cells.length<1||cells.length>32||
 ![h,dz].every(v=>Number.isFinite(v)&&v>=.01&&v<=5)||!Number.isFinite(E)||E<100||E>1e6||
 !Number.isFinite(nu)||nu<=-.9||nu>=.49||!Number.isFinite(alpha)||alpha<0||alpha>1e-3||
 !Number.isFinite(yieldMPa)||yieldMPa<=0||yieldMPa>=E*.05||!input.sourceLabel.trim())
  throw Error("Invalid bounded nonlinear thermal research inputs.");
 const index=new Map<string,number>(),eigen:number[]=[],localMaterials:J2Material[]=[];
 for(const [i,c] of cells.entries()){
  if(![c.x,c.y,c.layer].every(v=>Number.isInteger(v)&&v>=0&&v<=150)||
   ![c.temperatureC,c.referenceTemperatureC].every(t=>Number.isFinite(t)&&t> -273.15&&t<=3000))
   throw Error("Invalid registered cell or temperature.");
  const key=[c.x,c.y,c.layer].join(",");
  if(index.has(key))throw Error("Duplicate thermal mesh cell.");
  index.set(key,i);
  const strain=table?table.expansion(c.referenceTemperatureC,c.temperatureC):alpha*(c.temperatureC-c.referenceTemperatureC);
  localMaterials.push(table?table.at(c.temperatureC):material);
  if(Math.abs(strain)>.02)throw Error("Thermal small-strain bound exceeded.");
  eigen.push(strain);
 }
 const seen=new Set([0]),queue=[0];
 while(queue.length){const c=cells[queue.pop()!];
  for(let a=0;a<3;a++)for(const s of [-1,1]){const v=[c.x,c.y,c.layer];v[a]+=s;const j=index.get(v.join(","));
   if(j!==undefined&&!seen.has(j)){seen.add(j);queue.push(j);}
  }
 }
 if(seen.size!==cells.length)throw Error("Thermal mesh requires full-face connectivity.");
 const nodes:V[]=[],nodeMap=new Map<string,number>();
 const hex=cells.map(c=>Array.from({length:8},(_,i)=>{
  const v:V=[c.x+(i&1),c.y+((i>>1)&1),c.layer+((i>>2)&1)],key=v.join(",");
  if(!nodeMap.has(key)){nodeMap.set(key,nodes.length);nodes.push([v[0]*h,v[1]*h,v[2]*dz]);}
  return nodeMap.get(key)!;
 }));
 const fixed=new Uint8Array(nodes.length*3),base=Math.min(...cells.map(c=>c.layer));
 if(input.constraint==="clamped-base"){
  nodes.forEach((n,i)=>{if(Math.abs(n[2]-base*dz)<1e-10)fixed.fill(1,3*i,3*i+3);});
 }else if(input.constraint==="rigid-motion-pins"){
  // Three corner nodes of one bottom cell: 3+2+1 constraints remove
  // only rigid-body modes. No fictitious all-face restraint.
  const a=hex[cells.findIndex(c=>c.layer===base)];
  fixed.fill(1,3*a[0],3*a[0]+3);
  fixed[3*a[1]+1]=1;fixed[3*a[1]+2]=1;fixed[3*a[2]+2]=1;
 }else throw Error("Unsupported thermal mesh constraint.");
 const free=new Int32Array(fixed.length).fill(-1);let count=0;
 for(let i=0;i<fixed.length;i++)if(!fixed[i])free[i]=count++;
 const rows=Array.from({length:count},()=>new Map<number,number>()),rhs=new Float64Array(count);
 
 const elements:{ids:number[];grads:number[][];volume:number;cell:number}[]=[];
 for(let ci=0;ci<hex.length;ci++)for(const pat of pattern){
  const {youngsModulusMPa:e,poissonRatio:v}=localMaterials[ci];
  const lambda=e*v/((1+v)*(1-2*v)),mu=e/(2*(1+v)),bulkFactor=3*lambda+2*mu;
  const ids=pat.map(i=>hex[ci][i]),p=ids.map(i=>nodes[i]);
  const m=new THREE.Matrix3().set(p[1][0]-p[0][0],p[2][0]-p[0][0],p[3][0]-p[0][0],p[1][1]-p[0][1],p[2][1]-p[0][1],p[3][1]-p[0][1],p[1][2]-p[0][2],p[2][2]-p[0][2],p[3][2]-p[0][2]);
  const volume=Math.abs(m.determinant())/6;m.invert();const a=m.elements;
  const grads=[[0,0,0],[a[0],a[3],a[6]],[a[1],a[4],a[7]],[a[2],a[5],a[8]]];
  for(let d=0;d<3;d++)grads[0][d]=-grads[1][d]-grads[2][d]-grads[3][d];
  elements.push({ids,grads,volume,cell:ci});
  for(let na=0;na<4;na++)for(let i=0;i<3;i++){
   const r=free[3*ids[na]+i];if(r<0)continue;
   rhs[r]+=volume*bulkFactor*eigen[ci]*grads[na][i];
   for(let nb=0;nb<4;nb++)for(let j=0;j<3;j++){
    const c=free[3*ids[nb]+j];if(c<0)continue;
    const ga=grads[na],gb=grads[nb],d=ga.reduce((s,v,k)=>s+v*gb[k],0);
    const value=volume*(lambda*ga[i]*gb[j]+mu*ga[j]*gb[i]+(i===j?mu*d:0));
    rows[r].set(c,(rows[r].get(c)??0)+value);
   }
  }
 }
 const sparse=rows.map(r=>({indices:Int32Array.from(r.keys()),values:Float64Array.from(r.values())}));
 const diag=Float64Array.from(rows,(r,i)=>r.get(i)??0);
 if(diag.some(v=>!(v>0)))throw Error("Unconstrained thermal stiffness.");
 const apply=(v:Float64Array)=>Float64Array.from(sparse,row=>row.indices.reduce((s,j,k)=>s+row.values[k]*v[j],0));

 // Elastic stiffness is a fixed positive-definite preconditioner for the
 // nonlinear equilibrium residual. The local return map always starts from
 // the previous converged state, never from a rejected trial iteration.
 if(previous.length!==elements.length)throw Error("Element history identity mismatch.");
 function correction(b:Float64Array){
  const u=new Float64Array(count),r=b.slice(),z=Float64Array.from(r,(v,i)=>v/diag[i]),p=z.slice();
  const norm=Math.sqrt(dot(b,b));let rz=dot(r,z),relative=norm===0?0:1;
  for(let i=0;i<2000&&relative>1e-10;i++){
   const ap=apply(p),den=dot(p,ap);if(!(den>0))throw Error("Nonlinear correction stiffness is singular.");
   const a=rz/den;for(let j=0;j<count;j++){u[j]+=a*p[j];r[j]-=a*ap[j];}
   relative=Math.sqrt(dot(r,r))/norm;if(relative<=1e-10)break;
   for(let j=0;j<count;j++)z[j]=r[j]/diag[j];
   const next=dot(r,z),beta=next/rz;for(let j=0;j<count;j++)p[j]=z[j]+beta*p[j];rz=next;
  }
  if(!Number.isFinite(relative)||relative>1e-10)throw Error("Nonlinear correction failed.");
  return u;
 }
 function evaluate(u:Float64Array){
  const displacement=nodes.map((_,n)=>[0,1,2].map(d=>fixed[3*n+d]?0:u[free[3*n+d]]) as V);
  const internal=new Float64Array(fixed.length);
  const fields=elements.map(({ids,grads,volume,cell},i)=>{
   const g=Array.from({length:3},()=>[0,0,0]);
   for(let a=0;a<4;a++)for(let d=0;d<3;d++)for(let j=0;j<3;j++)g[d][j]+=displacement[ids[a]][d]*grads[a][j];
   if(g.flat().some(v=>Math.abs(v)>.05))throw Error("Nonlinear displacement gradient exceeds research bound.");
   const strain:Tensor6=[g[0][0],g[1][1],g[2][2],(g[0][1]+g[1][0])/2,(g[1][2]+g[2][1])/2,(g[0][2]+g[2][0])/2];
   const c=cells[cell],q=updateJ2Research(localMaterials[cell],previous[i],strain,c.temperatureC,c.referenceTemperatureC,eigen[cell]);
   const [xx,yy,zz,xy,yz,xz]=q.stressMPa,s=[[xx,xy,xz],[xy,yy,yz],[xz,yz,zz]];
   for(let a=0;a<4;a++)for(let d=0;d<3;d++)internal[3*ids[a]+d]+=volume*s[d].reduce((sum,v,j)=>sum+v*grads[a][j],0);
   return {element:i,cell,volumeMm3:volume,state:q.state,stressMPa:q.stressMPa,vonMisesMPa:q.vonMisesMPa,yieldStressMPa:q.yieldStressMPa,plasticIncrement:q.plasticIncrement,thermalStrain:q.thermalStrain,material:localMaterials[cell],plasticDissipationNmm:volume*q.plasticDissipationMPa};
  });
  const residual=new Float64Array(count);for(let i=0;i<free.length;i++)if(free[i]>=0)residual[free[i]]=-internal[i];
  return {displacement,internal,fields,residual,norm:Math.sqrt(dot(residual,residual))};
 }
 let u=correction(rhs),current=evaluate(u);
 const tolerance=1e-9*Math.max(1,Math.sqrt(dot(rhs,rhs)),current.norm);
 let iterations=0;
 for(;iterations<600&&current.norm>tolerance;iterations++){
  const du=correction(current.residual);let accepted=false;
  for(let j=0;j<16;j++){
   const factor=2**(-j),trial=Float64Array.from(u,(v,k)=>v+factor*du[k]);
   let next:ReturnType<typeof evaluate>;
   try{next=evaluate(trial);}catch{continue;}
   if(next.norm<current.norm||next.norm<=tolerance){u=trial;current=next;accepted=true;break;}
  }
  if(!accepted)throw Error("Nonlinear equilibrium line search failed; no history committed.");
 }
 if(current.norm>tolerance||!Number.isFinite(current.norm))throw Error("Nonlinear equilibrium iteration limit; no history committed.");
 const reactionForceN:V=[0,0,0],reactionMomentNmm:V=[0,0,0];
 nodes.forEach((n,i)=>{
  const f=n.map((_,d)=>fixed[3*i+d]?current.internal[3*i+d]:0);
  for(let d=0;d<3;d++)reactionForceN[d]+=f[d];
  reactionMomentNmm[0]+=n[1]*f[2]-n[2]*f[1];reactionMomentNmm[1]+=n[2]*f[0]-n[0]*f[2];reactionMomentNmm[2]+=n[0]*f[1]-n[1]*f[0];
 });
 const length=Math.max(1,...nodes.map(n=>Math.hypot(...n)));
 if(Math.hypot(...reactionForceN)>Math.sqrt(count)*tolerance*2||Math.hypot(...reactionMomentNmm)>Math.sqrt(count)*tolerance*length*2)
  throw Error("Nonlinear global force or moment balance failed.");
 return {nodes,displacement:current.displacement,elements:current.fields,maxVonMisesMPa:Math.max(...current.fields.map(f=>f.vonMisesMPa)),
 maxDisplacementMm:Math.max(...current.displacement.map(v=>Math.hypot(...v))),plasticDissipationNmm:current.fields.reduce((s,f)=>s+f.plasticDissipationNmm,0),
 equilibrium:{iterations,residualNormN:current.norm,toleranceN:tolerance,reactionForceN,reactionMomentNmm}};
}
export function runPlasticMeshHistoryResearch(input:PlasticMeshHistoryInput){
 const {cells,frames,material}=input;
 if(!Array.isArray(cells)||cells.length<1||cells.length>32||!Array.isArray(frames)||frames.length<2||frames.length>20||
 !Number.isFinite(material.hardeningMPa)||material.hardeningMPa<100)throw Error("Bounded nonlinear history requires 1–32 cells, 2–20 frames and positive hardening of at least 100 MPa.");
 if(frames[0].timeSeconds!==0||frames[0].temperaturesC.length!==cells.length||frames[0].temperaturesC.some((t,i)=>t!==cells[i].referenceTemperatureC))
  throw Error("Nonlinear history must start at explicit stress-free reference.");
 const table=input.propertyTable?createMechanicalPropertyTable(input.propertyTable):undefined;
 let previous=Array.from({length:cells.length*6},initialJ2State),last=-1;
 const steps=frames.map((frame,i)=>{
  const prior=frames[i-1];
  const releaseAtSameTime=prior&&frame.timeSeconds===last&&prior.constraint==="clamped-base"&&frame.constraint==="rigid-motion-pins"&&frame.temperaturesC.every((t,j)=>t===prior.temperaturesC[j]);
  if(!Number.isFinite(frame.timeSeconds)||frame.timeSeconds<last||(frame.timeSeconds===last&&!releaseAtSameTime)||frame.temperaturesC.length!==cells.length)throw Error("Invalid nonlinear history chronology.");
  last=frame.timeSeconds;
  const result=solveStep({cells:cells.map((c,i)=>({...c,temperatureC:frame.temperaturesC[i]})),pitchMm:input.pitchMm,layerHeightMm:input.layerHeightMm,
   youngsModulusMPa:material.youngsModulusMPa,poissonRatio:material.poissonRatio,thermalExpansionPerK:material.thermalExpansionPerK,
   yieldStressMPa:material.initialYieldMPa,sourceLabel:material.sourceLabel,constraint:frame.constraint},material,previous,table);
  previous=result.elements.map(e=>e.state);
  return {...result,timeSeconds:frame.timeSeconds,constraint:frame.constraint};
 });
 return {scope:"UNVALIDATED_3D_J2_THERMAL_HISTORY" as const,productionActivationAuthorized:false as const,steps,material:{...material},...(table?{propertyTable:table.parameters}:{}),
 limitations:[table?"Prescribed post-deposition temperatures, small-strain temperature-tabulated isotropic hardening, full rectangular cells only. No phase-dependent plasticity or thermodynamic energy balance.":"Prescribed post-deposition temperatures, small-strain constant-property isotropic hardening, full rectangular cells only.",
 "Fixed elastic stiffness iteration with bounded line search; failure withholds the entire history. No consistent tangent, adaptive increments or experimental validation.",
 "Idealized release removes constraints only; no deposition mechanics, support geometry, creep or actual print distortion qualification."]};
}

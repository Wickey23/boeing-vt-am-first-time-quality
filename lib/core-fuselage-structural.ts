import {STLLoader} from "three/examples/jsm/loaders/STLLoader.js";
import {createFuselagePanelStl,fuselageProfile,FUSELAGE_PANEL} from "./orientai-benchmark-parts";
import {elasticSolve,type StructuralField} from "./voxel-structural";
import {oppositeFace,type ServiceSetup} from "./service-load";
import {auditSTL} from "./stl-mesh-audit";
type Vec=[number,number,number];
export function isExactFuselageFixture(bytes:ArrayBuffer){
 const a=new Uint8Array(bytes),b=new Uint8Array(createFuselagePanelStl());
 return a.length===b.length&&a.every((v,i)=>v===b[i]);
}
/** Structured conforming mesh of the exact faceted skin and integral ribs.
 * Logical axes: angle, extrusion, thickness. Physical axes: original STL XYZ. */
export function buildFuselageSolidMesh(scale:number,resolution:number){
 if(!Number.isFinite(scale)||scale<=0||!Number.isInteger(resolution)||resolution<6||resolution>12)throw Error("Invalid skin mesh inputs.");
 const profile=fuselageProfile(),n=profile.length/2;
 const radial=2,axial=resolution;
 function node([a,y,r]:Vec):Vec{
  const outer=profile[a],inner=profile[profile.length-1-a],f=r/radial;
  return [scale*(outer[0]*(1-f)+inner[0]*f),scale*FUSELAGE_PANEL.axialLengthMm*y/axial,scale*(outer[1]*(1-f)+inner[1]*f)];
 }
 const cells:Vec[]=[];
 for(let a=0;a<n-1;a++)for(let y=0;y<axial;y++)for(let r=0;r<radial;r++)cells.push([a,y,r]);
 return {cells,node,axial,radial,angular:n-1};
}
export function solveFuselageStructural(bytes:ArrayBuffer,scale:number,input:ServiceSetup){
 if(!isExactFuselageFixture(bytes))throw Error("Conforming skin mesh is available only for the exact generated fuselage fixture.");
 if(input.fixedFace!=="y-min"&&input.fixedFace!=="y-max")throw Error("The conforming skin mesh supports axial end clamps (y-min or y-max). Select either original extrusion end.");
 const {cells,node,axial,radial,angular}=buildFuselageSolidMesh(scale,input.resolution);
 const audit=auditSTL(bytes,scale),nominal=audit.solidVolumeMm3;
 if(typeof nominal!=="number"||nominal<=0||audit.findings.some(f=>f.level==="blocker"))throw Error("Invalid source geometry.");
 const r=elasticSolve(cells,1,input,undefined,node);
 const volumeDeviation=Math.abs(r.volumeMm3-nominal)/nominal;
 if(volumeDeviation>1e-5)throw Error("Conforming mesh failed the source-volume check.");
 if(r.relativeResidual>1e-8||r.relativeForceImbalance>1e-4||![r.maxDisplacementMm,r.maxVonMisesMPa,r.relativeForceImbalance,r.relativeResidual].every(Number.isFinite))throw Error("Conforming structural equilibrium failed.");
 // Project cell averages to nearest actual cell centroid. This preserves STL ordering.
 const centers=cells.map(([a,y,t])=>{const sum=[0,0,0];for(let j=0;j<8;j++){const p=node([a+(j&1),y+((j>>1)&1),t+((j>>2)&1)]);for(let k=0;k<3;k++)sum[k]+=p[k]/8;}return sum;});
 const g=new STLLoader().parse(bytes);
 let indices:number[];try{const p=g.getAttribute("position");indices=Array.from({length:p.count},(_,i)=>{let best=-1,d=Infinity;const v=[p.getX(i)*scale,p.getY(i)*scale,p.getZ(i)*scale];centers.forEach((c,j)=>{const q=c.reduce((s,x,k)=>s+(x-v[k])**2,0);if(q<d){best=j;d=q;}});return best;});}finally{g.dispose();}
 const field:StructuralField={stress:{values:indices.map(i=>r.cellStress[i]),min:Math.min(...r.cellStress),max:Math.max(...r.cellStress),units:"MPa"},displacement:{values:indices.map(i=>r.cellDisplacement[i]),min:Math.min(...r.cellDisplacement),max:Math.max(...r.cellDisplacement),units:"mm"},input:{...input},mesh:{cells:cells.length,nodes:r.nodes,tetrahedra:r.tetrahedra,cellSizeMm:scale*FUSELAGE_PANEL.axialLengthMm/axial},solver:{coordinateFrame:"original-part",fixedFace:input.fixedFace,loadedFace:oppositeFace(input.fixedFace),appliedForceN:r.appliedForceN,reactionForceN:r.reactionForceN,relativeForceImbalance:r.relativeForceImbalance,version:"conforming-skin-tet-0.1",model:"Faceted source-conforming structured tetrahedral solid mesh; two cells through skin and integral ribs; axial end fully clamped, area-weighted uniform traction on opposite end.",relativeResidual:r.relativeResidual,iterations:r.iterations,maxDisplacementMm:r.maxDisplacementMm,maxVonMisesMPa:r.maxVonMisesMPa},limitations:["Exact synthetic geometry only. Constant isotropic linear elasticity; no fatigue, buckling, plasticity or residual stress.","Nearest-cell surface averages; peak element stress separately reported. Numerical checks and volume agreement do not establish mesh convergence.","Artificial end fixture and hypothetical material and loading. Not aircraft qualification."]};
 return {field,volumeDeviation,meshMethod:"CONFORMING_SYNTHETIC_SKIN" as const,meshDetails:{axial,radial,angular,loadedAreaMm2:r.loadedAreaMm2,representedVolumeMm3:r.volumeMm3}};
}

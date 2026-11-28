import {SCAN_PLAN_VERSION,validateScanPlan,type ScanSegment,type ScanPlan,type ScanPlanBounds} from "./lpbf-scan-plan";
import {voxelizePart} from "./voxel-thermal";
import {validateMovingInputs,type MovingInputs} from "./lpbf-moving-source";
export const GENERATED_VOXEL_SCAN_VERSION="orientai-occupied-voxel-raster-v1";
/** One powered traversal per occupied X run in each voxel Y row.
 * Empty gaps and row transitions use explicit zero-power travel.
 * This deliberately does not approximate every physical hatch or layer.
 */
export function occupiedVoxelSegments(cells:Array<[number,number,number]>,h:number,bounds:ScanPlanBounds,powerW:number,speedMmS:number){
 if(!Number.isFinite(h)||h<=0||!Number.isFinite(powerW)||powerW<=0||powerW>1000||!Number.isFinite(speedMmS)||speedMmS<10||speedMmS>5000)throw Error("Invalid generated scan conditions.");
 const layers=[...new Set(cells.map(c=>c[2]))].sort((a,b)=>a-b),segments:ScanSegment[]=[];
 for(const [slab,z] of layers.entries()){
  const rows=new Map<number,number[]>();
  for(const [x,y,k] of cells)if(k===z){const list=rows.get(y)??[];list.push(x);rows.set(y,list);}
  let previous:{x:number;y:number}|null=null;
  for(const [rowIndex,y] of [...rows.keys()].sort((a,b)=>a-b).entries()){
   const xs=[...new Set(rows.get(y)!)].sort((a,b)=>a-b),runs:{lo:number;hi:number}[]=[];
   for(const x of xs){const tail=runs.at(-1);if(tail&&x===tail.hi+1)tail.hi=x;else runs.push({lo:x,hi:x});}
   const reverse=rowIndex%2===1;
   if(reverse)runs.reverse();
   const yMm=bounds.minY+(y+.5)*h;
   if(yMm>=bounds.maxY)throw Error("Voxel row center outside part bounds.");
   for(const run of runs){
    const left=bounds.minX+run.lo*h,right=Math.min(bounds.maxX,bounds.minX+(run.hi+1)*h);
    const start={x:reverse?right:left,y:yMm},end={x:reverse?left:right,y:yMm};
    const emit=(a:{x:number;y:number},b:{x:number;y:number},power:number)=>{
     if(Math.hypot(a.x-b.x,a.y-b.y)<=1e-9)return;
     segments.push({slab,x0Mm:a.x,y0Mm:a.y,x1Mm:b.x,y1Mm:b.y,powerW:power,speedMmS});
     if(segments.length>2000)throw Error("Generated voxel raster exceeds 2,000-segment limit.");
    };
    if(previous)emit(previous,start,0);
    emit(start,end,powerW);previous=end;
   }
  }
 }
 validateScanPlan({version:SCAN_PLAN_VERSION,segments},layers.length,bounds);
 return segments;
}
export async function generateOccupiedVoxelScan(buffer:ArrayBuffer,inputs:MovingInputs){
 validateMovingInputs(inputs);
 if(buffer.byteLength>2*1024*1024)throw Error("Generated scan limited to 2 MB STL.");
 const mesh=voxelizePart(buffer,{x:0,y:0,z:0},1,inputs.resolution);
 if(mesh.vertices.length/3>6000||mesh.cells.length>5000)throw Error("Generated scan exceeds bounded mesh size.");
 const bounds={minX:mesh.box.min.x,maxX:mesh.box.max.x,minY:mesh.box.min.y,maxY:mesh.box.max.y};
 const segments=occupiedVoxelSegments(mesh.cells,mesh.h,bounds,inputs.laserPowerW,inputs.scanSpeedMmS);
 const canonical=JSON.stringify({generator:GENERATED_VOXEL_SCAN_VERSION,segments});
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical))),b=>b.toString(16).padStart(2,"0")).join("");
 const plan:ScanPlan={version:SCAN_PLAN_VERSION,segments,sourceName:"generated-occupied-voxel-raster",sha256};
 const powered=segments.filter(s=>s.powerW>0);
 return {plan,generator:GENERATED_VOXEL_SCAN_VERSION,voxelPitchMm:mesh.h,poweredSegmentCount:powered.length,travelSegmentCount:segments.length-powered.length,poweredDistanceMm:powered.reduce((n,s)=>n+Math.hypot(s.x1Mm-s.x0Mm,s.y1Mm-s.y0Mm),0),limitation:"One scan per occupied voxel row and virtual slab. Empty voxel gaps use laser-off travel. Voxel pitch, not physical hatch spacing, defines row spacing. No actual machine path or physical layer repetition."};
}

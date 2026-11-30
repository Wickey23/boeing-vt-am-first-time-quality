import {verifyCadMesh} from "./cad-mesh-verification";
import {boundsOfPoints,type Axis3} from "./assembly-placement";
import {checkBooleanEvidence,type BooleanPlan} from "./cad-precision-boolean";
/** Accept only bounded indexed tessellation from the precision worker. Verify the
 * actual displayed float32 triangles, not just the STEP's analytic properties. */
export function validateBooleanPreview(plan:Pick<BooleanPlan,"expectedVolumeMm3"|"expectedBounds">&{curved?:boolean},vertices:unknown,triangles:unknown){
 if(!(Array.isArray(vertices)||vertices instanceof Float32Array||vertices instanceof Float64Array)||!(Array.isArray(triangles)||triangles instanceof Uint32Array||triangles instanceof Int32Array))throw Error("Invalid Boolean tessellation arrays.");
 if(vertices.length<12||vertices.length>270000||vertices.length%3||triangles.length<12||triangles.length>90000||triangles.length%3)throw Error("Boolean tessellation exceeds preview budget.");
 if(Array.from(vertices).some(v=>typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>3000))throw Error("Invalid Boolean preview vertex.");
 const positions=new Float32Array(triangles.length*3),points:Axis3[]=[];
 for(let i=0;i<triangles.length;i++){
  const n=triangles[i];if(!Number.isInteger(n)||n<0||n>=vertices.length/3)throw Error("Invalid Boolean triangle index.");
  positions.set([vertices[n*3],vertices[n*3+1],vertices[n*3+2]],i*3);
  points.push([positions[i*3],positions[i*3+1],positions[i*3+2]]);
 }
 const bounds=boundsOfPoints(points);
 if(plan.curved){
  // Tessellated curved extrema need not coincide with analytical extrema; retain a separate absolute mesh tolerance.
  for(const [i,b] of [bounds.min,bounds.max].entries())if(b.some((v,j)=>Math.abs(v-plan.expectedBounds[i][j])>.02))throw Error("Curved preview bounds verification failed.");
 }else checkBooleanEvidence(plan,{volumeMm3:plan.expectedVolumeMm3,solidCount:1,bounds:[bounds.min,bounds.max]});
 const lines=["solid boolean"];
 for(let i=0;i<points.length;i+=3){lines.push("facet normal 0 0 0","outer loop",...points.slice(i,i+3).map(p=>"vertex "+p.join(" ")),"endloop","endfacet");}
 lines.push("endsolid boolean");
 const verification=verifyCadMesh(lines.join("\n"),plan.expectedVolumeMm3);
 if(!verification.pass)throw Error("Boolean preview mesh rejected: "+verification.reasons.join(" "));
 return {positions,bounds,triangles:points.length/3};
}

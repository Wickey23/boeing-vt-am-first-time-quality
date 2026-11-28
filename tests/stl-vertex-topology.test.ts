import {test} from "node:test";
import assert from "node:assert/strict";
import {auditSTL} from "../lib/stl-mesh-audit";
import {voxelizePart} from "../lib/voxel-thermal";
import {screenLpbfPreflight} from "../lib/lpbf-risk-preflight";
import {verifyCadMesh} from "../lib/cad-mesh-verification";
type P=[number,number,number];
const face=(a:P,b:P,c:P)=>"facet normal 0 0 0\nouter loop\n"+[a,b,c].map(p=>"vertex "+p.join(" ")).join("\n")+"\nendloop\nendfacet\n";
const tetra=(sign:number)=>{
 const a:P=[0,0,0],b:P=[sign,0,0],c:P=[0,sign,0],d:P=[0,0,sign];
 const faces:[P,P,P][]=[[a,c,b],[a,b,d],[a,d,c],[b,c,d]];
 return faces.map(([a,b,c])=>sign>0?face(a,b,c):face(a,c,b)).join("");
};
const stl=(facets:string)=>"solid test\n"+facets+"endsolid test\n";
const bytes=(s:string)=>new TextEncoder().encode(s).buffer as ArrayBuffer;
test("closed tetrahedron has valid edges, vertex links and volume",()=>{
 const result=auditSTL(bytes(stl(tetra(1))));
 assert.equal(result.degenerateTriangles,0);
 assert.equal(result.nonManifoldVertices,0);
 assert.equal(result.openEdges,0);
 assert.equal(result.nonManifoldEdges,0);
 assert.ok(Math.abs(result.solidVolumeMm3!-1/6)<1e-9);
});
test("point-contact shells fail vertex manifold checks despite closed edges",()=>{
 const input=stl(tetra(1)+tetra(-1)),audit=auditSTL(bytes(input));
 assert.equal(audit.openEdges,0);
 assert.equal(audit.nonManifoldEdges,0);
 assert.equal(audit.nonManifoldVertices,1);
 assert.equal(audit.disconnectedShells,1);
 assert.equal(audit.solidVolumeMm3,null);
 assert.ok(audit.findings.some(f=>f.code==="VERTEX_TOPOLOGY"&&f.level==="blocker"));
 assert.equal(verifyCadMesh(input,1/3).pass,false);
});
test("collinear and collapsed triangles invalidate geometry",()=>{
 const input=stl(tetra(1)+face([0,0,0],[1,0,0],[2,0,0])+face([0,0,0],[0,0,0],[0,1,0]));
 const audit=auditSTL(bytes(input));
 assert.equal(audit.degenerateTriangles,2);
 assert.equal(audit.solidVolumeMm3,null);
 assert.ok(audit.findings.some(f=>f.code==="DEGENERATE_TRIANGLES"&&f.level==="blocker"));
 assert.match(verifyCadMesh(input,1/6).reasons.join(" "),/zero-area/);
});

test("preflight and voxel solvers enforce the same vertex-manifold gate",()=>{
 const input=bytes(stl(tetra(1)+tetra(-1)));
 const result=screenLpbfPreflight(input,1,{x:0,y:0,z:0},{x:10,y:10,z:10},45,"a".repeat(64));
 assert.ok(result.findings.some(f=>f.code==="VERTEX_TOPOLOGY"&&f.severity==="blocker"));
 assert.equal(result.sections,undefined);
 assert.throws(()=>voxelizePart(input,{x:0,y:0,z:0},1,6),/manifold STL/);
});
test("empty or invalid unit inputs are rejected before voxelization",()=>{
 assert.throws(()=>auditSTL(bytes(stl(""))),/Invalid or empty/);
 assert.throws(()=>voxelizePart(bytes(stl(tetra(1))),{x:0,y:0,z:0},0,6),/units or orientation/);
});

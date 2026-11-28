import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartStl,type CadPart} from "../lib/native-cad-part";
import {verifyCadMesh,verifiedCadExport} from "../lib/cad-mesh-verification";
import {REVOLVE_EXAMPLE} from "../lib/cad-revolve";
import {LOFT_EXAMPLE} from "../lib/cad-loft";
import {SWEEP_EXAMPLE} from "../lib/cad-sweep";
test("generated CAD profiles pass the same gate used by analysis and export",()=>{
 const parts:CadPart[]=[
  DEFAULT_CAD_PART,
  {...DEFAULT_CAD_PART,profile:"circle",holeDiameterMm:8},
  {...DEFAULT_CAD_PART,corner:{kind:"fillet",sizeMm:3}},
  {...DEFAULT_CAD_PART,holes:[{id:"h",xMm:-10,yMm:0,diameterMm:4}],patterns:[{id:"m",sourceId:"h",kind:"mirror",count:2,dxMm:0,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:90}]},
  {...DEFAULT_CAD_PART,surfaceFeatures:[{id:"b",kind:"boss",xMm:-10,yMm:0,diameterMm:8,heightMm:4},{id:"p",kind:"pocket",xMm:10,yMm:0,diameterMm:6,heightMm:3}]},
  {...DEFAULT_CAD_PART,profile:"revolve",vertices:REVOLVE_EXAMPLE},
  {...DEFAULT_CAD_PART,profile:"loft",loft:LOFT_EXAMPLE},
  {...DEFAULT_CAD_PART,profile:"sweep",sweep:SWEEP_EXAMPLE}
 ];
 for(const part of parts)assert.equal(verifiedCadExport(part).verification.pass,true,part.profile);
});
test("incorrect nominal volume and open geometry fail the CAD gate",()=>{
 const stl=cadPartStl(DEFAULT_CAD_PART);
 const mismatch=verifyCadMesh(stl,4800);
 assert.equal(mismatch.pass,false);
 assert.match(mismatch.reasons.join(" "),/volume/);
 const open=stl.replace(/facet normal[\s\S]*?endfacet/,"");
 assert.notEqual(open,stl);
 const missing=verifyCadMesh(open,9600);
 assert.equal(missing.pass,false);
 assert.ok(missing.mesh.openEdges>0);
 assert.throws(()=>verifyCadMesh(stl,0),/positive/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {createFailureDemoStl,createOrientaiBenchmarkStl,FAILURE_DEMO} from "../lib/orientai-benchmark-parts";
import {screenLpbfPreflight} from "../lib/lpbf-risk-preflight";
import {screenWallThickness} from "../lib/core-aerospace-study";
import {assessBuildFailure} from "../lib/core-failure-screen";
const sha="a".repeat(64),rotation={x:0,y:0,z:0},envelope={x:250,y:250,z:300};
test("Thin-web cantilever triggers independent geometric risks, not fabricated observed defects",()=>{
 const bytes=createFailureDemoStl();
 const risk=screenLpbfPreflight(bytes,1,rotation,envelope,45,sha);
 assert.equal(risk.audit.openEdges,0);assert.equal(risk.audit.nonManifoldEdges,0);
 assert.ok(risk.geometry.elevatedDownFacingAreaMm2>338);
 const thickness=screenWallThickness(bytes,1,FAILURE_DEMO.reviewWallMm);
 assert.ok(Math.abs(thickness.minMm!-.8)<.0001);
 const result=assessBuildFailure(risk,thickness,null,null,null);
 assert.equal(result.decision,"REVIEW_BEFORE_BUILD");
 for(const code of ["ELEVATED_DOWNFACES","THIN_WALL"]){const f=result.findings.find(f=>f.code===code)!;assert.equal(f.status,"review");assert.ok(f.triangleIds.length>0);}
 assert.equal(result.findings.find(f=>f.code==="DEFECT_MODEL")?.status,"unassessed");
 const rotated=screenLpbfPreflight(bytes,1,{x:0,y:90,z:0},envelope,45,sha);
 assert.notEqual(rotated.geometry.elevatedDownFacingAreaMm2,risk.geometry.elevatedDownFacingAreaMm2);
});
test("Cube is not assigned demo risks; envelope violation is a separate real blocker",()=>{
 const bytes=createOrientaiBenchmarkStl("calibration-cube");
 const thickness=screenWallThickness(bytes,1,1.5);
 const normal=assessBuildFailure(screenLpbfPreflight(bytes,1,rotation,envelope,45,sha),thickness,null,null,null);
 assert.equal(normal.decision,"NO_TRIGGERED_RULES");assert.ok(normal.unassessed>0);
 const blocked=assessBuildFailure(screenLpbfPreflight(bytes,1,rotation,{x:10,y:10,z:10},45,sha),thickness,null,null,null);
 assert.equal(blocked.decision,"BLOCKED_BY_SCREEN");assert.ok(blocked.findings.some(f=>f.code==="ENVELOPE_FIT"));
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartMetrics,type CadPart} from "../lib/native-cad-part";
import {graphFromPart,replayFeatureGraph,graphNodeStates} from "../lib/cad-feature-graph";
import {verifiedCadExport} from "../lib/cad-mesh-verification";
const source:CadPart={...DEFAULT_CAD_PART,holes:[{id:"h1",xMm:-10,yMm:0,diameterMm:4}],patterns:[{id:"p1",sourceId:"h1",kind:"linear",count:2,dxMm:10,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:0}]};
test("canonical graph replays base, seed, and linked pattern without modifying the source",()=>{
 const before=JSON.stringify(source),g=graphFromPart(source);
 assert.deepEqual(g.nodes.map(n=>n.kind),["base","hole","pattern"]);
 assert.deepEqual(g.nodes[2].dependsOn,[g.nodes[1].key]);
 const base=replayFeatureGraph(g,1),seed=replayFeatureGraph(g,2),full=replayFeatureGraph(g);
 assert.equal(cadPartMetrics(base).volumeMm3,9600);
 assert.ok(cadPartMetrics(seed).volumeMm3<9600);
 assert.equal(cadPartMetrics(full).volumeMm3,cadPartMetrics(source).volumeMm3);
 assert.equal(verifiedCadExport(full).verification.pass,true);
 assert.equal(JSON.stringify(source),before);
});
test("suppressed seeds propagate to dependent patterns on replay",()=>{
 const g=graphFromPart({...source,suppressedIds:["h1"]});
 const states=graphNodeStates(g);
 assert.equal(states[g.nodes[1].key],"suppressed");
 assert.equal(states[g.nodes[2].key],"suppressed-by-seed");
 assert.equal(cadPartMetrics(replayFeatureGraph(g)).volumeMm3,9600);
});
test("invalid order, dependencies and rollback position are rejected",()=>{
 const g=graphFromPart(source);
 assert.throws(()=>replayFeatureGraph({...g,nodes:[g.nodes[0],g.nodes[2],g.nodes[1]]}),/dependency/);
 assert.throws(()=>replayFeatureGraph({...g,nodes:[g.nodes[0],{...g.nodes[1],dependsOn:[]},g.nodes[2]]}),/dependency mismatch/);
 assert.throws(()=>replayFeatureGraph(g,0),/rollback/);
});

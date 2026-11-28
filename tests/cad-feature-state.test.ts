import {test} from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_CAD_PART,cadPartMetrics,validateCadPart,cadDocument,readCadDocument,type CadPart} from "../lib/native-cad-part";
import {cadFeatureStates,activeCadDefinition,removeCadFeature} from "../lib/cad-feature-state";
const part:CadPart={...DEFAULT_CAD_PART,holes:[{id:"seed",xMm:-10,yMm:0,diameterMm:4}],patterns:[{id:"line",sourceId:"seed",kind:"linear",count:3,dxMm:10,dyMm:0,centerXMm:0,centerYMm:0,angleDeg:0}]};
test("suppressing a seed suppresses dependent patterns without deleting definitions",()=>{
 const p=validateCadPart({...part,suppressedIds:["seed"]});
 assert.equal(cadFeatureStates(p).seed,"suppressed");
 assert.equal(cadFeatureStates(p).line,"suppressed-by-seed");
 assert.equal(activeCadDefinition(p).patterns?.length,0);
 assert.equal(cadPartMetrics(p).volumeMm3,9600);
 assert.equal(p.holes?.length,1);
 assert.equal(p.patterns?.length,1);
 assert.ok(cadPartMetrics({...p,suppressedIds:[]}).volumeMm3<9600);
});
test("suppressing only the pattern preserves the seed",()=>{
 const p=validateCadPart({...part,suppressedIds:["line"]});
 assert.equal(cadFeatureStates(p).seed,"active");
 assert.ok(Math.abs(cadPartMetrics(p).volumeMm3-(9600-Math.PI*4*8))<1e-8);
});
test("suppressed out-of-bound geometry is withheld until restoration",()=>{
 const p={...part,holes:[{id:"seed",xMm:30,yMm:0,diameterMm:4}],suppressedIds:["seed"]};
 assert.doesNotThrow(()=>validateCadPart(p));
 assert.throws(()=>validateCadPart({...p,suppressedIds:[]}),/inside/);
});
test("feature deletion removes dependent patterns and suppression references",()=>{
 const p=removeCadFeature({...part,suppressedIds:["seed","line"]},"seed");
 assert.deepEqual(p.holes,[]);assert.deepEqual(p.patterns,[]);assert.deepEqual(p.suppressedIds,[]);
 assert.doesNotThrow(()=>validateCadPart(p));
 assert.throws(()=>validateCadPart({...part,suppressedIds:["missing"]}),/unknown/);
});
test("revision documents retain suppression state",()=>{
 const d=cadDocument([part,{...part,suppressedIds:["seed"]}],1);
 assert.deepEqual(readCadDocument(JSON.parse(JSON.stringify(d))),d);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {SYNTHETIC_SCENARIOS,scenarioFromFilename,syntheticFilename,matchingScenarioSettings} from "../lib/core-synthetic-scenarios";
import {evaluateSyntheticScenario} from "../scripts/core-synthetic-evaluate";
test("24 distinct synthetic scenarios retain explicit provenance and expected settings",()=>{
 assert.equal(SYNTHETIC_SCENARIOS.length,24);
 assert.equal(new Set(SYNTHETIC_SCENARIOS.map(s=>s.id)).size,24);
 for(const s of SYNTHETIC_SCENARIOS){assert.equal(scenarioFromFilename(syntheticFilename(s)),s);assert.ok(matchingScenarioSettings(s,s.settings));assert.ok(!matchingScenarioSettings(s,{...s.settings,z:s.settings.z+1}));}
});
for(const s of SYNTHETIC_SCENARIOS)test("Synthetic geometric oracle: "+s.id,()=>{
 const result=evaluateSyntheticScenario(s);
 assert.ok(result.allChecksPassed,JSON.stringify(result.checks));
 assert.equal(result.sourceSha256.length,64);
 assert.equal(result.provenance,"SYNTHETIC_GEOMETRY_AND_HYPOTHETICAL_SETTINGS");
});
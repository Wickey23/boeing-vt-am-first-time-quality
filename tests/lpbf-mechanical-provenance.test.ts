import {test} from "node:test";
import assert from "node:assert/strict";
import {createMechanicalPropertyTable,type MechanicalPropertyTable} from "../lib/lpbf-mechanical-property-table";
import {MECHANICAL_FIELDS,auditMechanicalProvenance,type MechanicalProvenance,type MechanicalContext} from "../lib/lpbf-mechanical-provenance";
const context:MechanicalContext={alloy:"IN718",process:"PBF-LB/M",condition:"Synthetic fixture condition",orientation:"Isotropic idealization",loadingRegime:"Synthetic quasi-static"};
const points=[20,100].map(temperatureC=>({temperatureC,youngsModulusMPa:200000,poissonRatio:.3,initialYieldMPa:400,hardeningMPa:50000,thermalExpansionPerK:1e-5}));
const provenance:MechanicalProvenance={target:context,fields:MECHANICAL_FIELDS.map(field=>({field,context:{...context},sourceUrl:"https://example.invalid/synthetic-test",sourceSha256:"a".repeat(64),locator:"Synthetic unit test only",method:"Synthetic normalized fixture",reviewed:true,convention:field==="hardeningMPa"?"reviewed-j2-hardening-fit":field==="thermalExpansionPerK"?"instantaneous-cte":"direct",values:points.map(p=>({temperatureC:p.temperatureC,value:p[field]}))}))};
const table:MechanicalPropertyTable={materialLabel:"IN718",sourceLabel:"Synthetic test of reviewed-data gate; not IN718 data",sourceKind:"reviewed-user-data",expansionConvention:"instantaneous-cte",points,provenance};
test("M11 reviewed material declarations require compatible evidence for every table field",()=>{
 const t=createMechanicalPropertyTable(table);
 assert.equal(t.audit?.status,"REVIEWED_DECLARATIONS_ONLY");
 assert.equal(t.audit?.productionActivationAuthorized,false);
 assert.throws(()=>createMechanicalPropertyTable({...table,provenance:undefined}),/provenance blocked/);
 assert.throws(()=>createMechanicalPropertyTable({...table,provenance:{...provenance,fields:provenance.fields.slice(0,-1)}}),/missing or ambiguous/);
 const altered=structuredClone(provenance);altered.fields[0].context.condition="Different heat treatment";
 assert.throws(()=>createMechanicalPropertyTable({...table,provenance:altered}),/incompatible material/);
});
test("M11 reviewed material evidence cannot silently fill changed data or conventions",()=>{
 const altered=structuredClone(provenance);altered.fields[0].values[0].value=100000;
 assert.throws(()=>createMechanicalPropertyTable({...table,provenance:altered}),/does not match table/);
 const wrong=structuredClone(provenance);wrong.fields.find(f=>f.field==="hardeningMPa")!.convention="direct";
 assert.throws(()=>createMechanicalPropertyTable({...table,provenance:wrong}),/incompatible constitutive convention/);
 assert.equal(auditMechanicalProvenance(points,"Ti-6Al-4V",provenance).status,"BLOCKED");
});

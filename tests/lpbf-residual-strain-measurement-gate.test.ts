import {test} from "node:test";
import assert from "node:assert/strict";
import {assessResidualStrainCompatibility,type ResidualStrainManifest,type ResidualStrainModelManifest} from "../lib/lpbf-residual-strain-measurement-gate";
const mask="b".repeat(64);
const m:ResidualStrainManifest={datasetDoi:"10.18434/mds2-2711",sourceSha256:"a".repeat(64),partId:"AMB2022-718-AMMT-B7-P3",buildId:"B7",observable:"diffraction-volume-averaged-elastic-strain",components:["XX","ZZ"],strainUnit:"mm/mm",condition:"as-built-attached",coordinateRegistrationReviewed:true,gaugeVolumeOperatorReviewed:true,latticeReferenceReviewed:true,measurementUncertaintyReviewed:true,exclusionMaskSha256:mask,exclusionMaskReviewed:true};
const p:ResidualStrainModelManifest={partId:m.partId,buildId:m.buildId,geometrySha256:"c".repeat(64),condition:m.condition,depositionHistoryResolved:true,coolingHistoryResolved:true,fullPartAndPlateResolved:true,materialConditionReviewed:true,elasticTensorAvailable:true,observationOperatorApplied:true,exclusionMaskSha256:mask,independentOfValidationData:true};
test("residual strain gate permits review, never validation or production",()=>{
 const r=assessResidualStrainCompatibility(m,p);assert.equal(r.status,"REVIEW_REQUIRED_FOR_NUMERICAL_COMPARISON");assert.equal(r.validationEstablished,false);assert.equal(r.productionActivationAuthorized,false);
});
test("residual strain gate rejects synthetic reset, scalar contours and missing mask",()=>{
 const r=assessResidualStrainCompatibility({...m,exclusionMaskSha256:undefined},{...p,depositionHistoryResolved:false,elasticTensorAvailable:false});
 assert.equal(r.status,"BLOCKED_INCOMPATIBLE_MEASUREMENT");assert.equal(r.blockers.length,3);
});
test("residual strain gate rejects point strain and mismatched released geometry",()=>{
 const r=assessResidualStrainCompatibility({...m,observable:"point-elastic-strain"},{...p,condition:"fully-released",independentOfValidationData:false});assert.equal(r.blockers.length,3);
});

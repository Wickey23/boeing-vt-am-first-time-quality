/** Fail-closed AM Bench residual elastic strain comparison prerequisites.
 * A passed declaration audit does not establish physical validation.
 */
export type ResidualStrainManifest={
 datasetDoi:string;sourceSha256:string;partId:string;buildId:string;
 observable:"diffraction-volume-averaged-elastic-strain"|"point-elastic-strain"|"total-strain"|"von-mises-stress"|"plastic-strain";
 components:("XX"|"ZZ")[];strainUnit:"mm/mm"|"microstrain";
 condition:"as-built-attached"|"partially-cut"|"fully-released";
 coordinateRegistrationReviewed:boolean;gaugeVolumeOperatorReviewed:boolean;
 latticeReferenceReviewed:boolean;measurementUncertaintyReviewed:boolean;
 exclusionMaskSha256?:string;exclusionMaskReviewed:boolean;
};
export type ResidualStrainModelManifest={
 partId:string;buildId:string;geometrySha256:string;condition:ResidualStrainManifest["condition"];
 depositionHistoryResolved:boolean;coolingHistoryResolved:boolean;
 fullPartAndPlateResolved:boolean;materialConditionReviewed:boolean;
 elasticTensorAvailable:boolean;observationOperatorApplied:boolean;
 exclusionMaskSha256?:string;independentOfValidationData:boolean;
};
const hash=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
export function assessResidualStrainCompatibility(m:ResidualStrainManifest,p:ResidualStrainModelManifest){
 const blockers:string[]=[];
 if(!/^10\.\d{4,9}\/\S+$/.test(m.datasetDoi)||!hash(m.sourceSha256)||!m.partId.trim()||!m.buildId.trim())blockers.push("Measurement source and specimen/build identity required.");
 if(m.observable!=="diffraction-volume-averaged-elastic-strain"||m.components.length!==2||!m.components.includes("XX")||!m.components.includes("ZZ")||!["mm/mm","microstrain"].includes(m.strainUnit))blockers.push("Match XX and ZZ diffraction elastic strain and explicit units; point strain, total strain and stress are not substitutes.");
 if(m.partId!==p.partId||m.buildId!==p.buildId||m.condition!==p.condition||!hash(p.geometrySha256))blockers.push("Model geometry, build, part and mechanical condition must match.");
 if(!m.coordinateRegistrationReviewed||!m.gaugeVolumeOperatorReviewed||!m.latticeReferenceReviewed||!m.measurementUncertaintyReviewed)blockers.push("Coordinate transform, diffraction observation operator, lattice reference and uncertainty require review.");
 if(!m.exclusionMaskReviewed||!hash(m.exclusionMaskSha256)||m.exclusionMaskSha256!==p.exclusionMaskSha256)blockers.push("Verified benchmark exclusion mask must be shared.");
 if(!p.depositionHistoryResolved||!p.coolingHistoryResolved||!p.fullPartAndPlateResolved||!p.materialConditionReviewed)blockers.push("Compatible full-part deposition, cooling, material and restraint history required; stress-free reset is insufficient.");
 if(!p.elasticTensorAvailable||!p.observationOperatorApplied)blockers.push("Volume-averaged elastic tensor projections must be calculated, not inferred from scalar contours.");
 if(!p.independentOfValidationData)blockers.push("Prediction must be frozen independently of held-out measurements.");
 return {status:blockers.length?"BLOCKED_INCOMPATIBLE_MEASUREMENT":"REVIEW_REQUIRED_FOR_NUMERICAL_COMPARISON",blockers,
 validationEstablished:false as const,productionActivationAuthorized:false as const};
}

# IN718 mechanical evidence screening — research only

Target: solid-state, isotropic J2 approximation for PBF-LB/M IN718 in a specifically declared material condition. No qualified card is approved.

## Source inventory

- BAM version 1.1 (2025-01-08), DOI https://doi.org/10.5281/zenodo.14617176. Public record lists IN718_final.xlsx, MD5 413bc87cb7eba605bdff446f2f55670b; the record covers dynamic elastic and shear modulus from room temperature to 800 C, PBF-LB/M and hot-rolled bar. File bytes have not been retrieved or verified. Do not represent publisher MD5 as a locally verified SHA-256.
- Associated article https://doi.org/10.1038/s41597-023-02387-6, IN718 methods: specimens at 0/45/90 degrees, heat-treated before resonance tests. Dynamic moduli cannot automatically substitute for quasi-static elastic data; isotropic reduction from E/G needs a reviewed justification. No complete yield, hardening or instantaneous CTE dataset.
- Metals 2024 https://doi.org/10.3390/met14111210 Appendix B Table A2: compiled E, yield and expansion coefficient; constant Poisson ratio assumed. Missing entries, upstream provenance, expansion convention and J2 hardening fit require independent review. No silent gap filling or merging with BAM.

## Gate

Reviewed-user-data tables require exactly one evidence record for each of E, nu, initial yield, isotropic hardening and instantaneous CTE. Each must match the declared alloy, manufacturing route, material condition, orientation and loading regime, provide source URL, declared SHA-256, locator, method, explicit review and compatible convention. Normalized evidence must match each table knot. Source authenticity, correct normalization, uncertainty, fit quality, and physical appropriateness still require engineering review; a declaration is not proof. No production activation. Synthetic tests exercise the gate using fictional metadata; they are not alloy data.

## Next
Acquire versioned raw files and verify checksums, separate material conditions and orientations, identify compatible tensile curves and expansion convention, fit J2 hardening against measured plastic strain, and record uncertainties and independently reviewed transformations. Keep all missing properties explicitly blocked. Do not use heat-treated elastic data as an as-built constitutive card.

## Source acquisition and candidate tensile evidence
The BAM v1.1 workbook and cover sheet are now pinned in `scripts/audit-bam-in718.py` and the isolated BAM IN718 source audit workflow. Both must match the publisher MD5 before workbook inspection; compute SHA-256 locally and retain unchanged bytes and sheet inventory as a workflow artifact. The cover sheet's publisher MD5 is 906add6d87d4151b5857c48f49305d53. Direct retrieval in the development environment failed (network/DNS); workflow verification is pending, not a successful acquisition claim. The script records raw headers and cell types rather than assuming sheet layout or units. No material card output.

NIST dataset https://data.nist.gov/od/id/mds2-3083 (as-built IN718, one build, three studies) includes Paper2 tensile raw data ZIP and modulus.txt. Three distinct conditions are 0 degrees / 38 J/mm3, 0 degrees / 62 J/mm3, and 60 degrees / 62 J/mm3. Keep these separate; porosity and orientation affect properties. The raw tensile archive is a candidate for condition-specific hardening fits, not a temperature-dependent card. The 2024 paper https://pmc.ncbi.nlm.nih.gov/articles/PMC11312763/ reports as-built, solution-treated and solution-treated/direct-aged tensile results including 650 C; these conditions must not be pooled. Elevated-temperature tensile and instantaneous CTE data for compatible conditions remain unverified. All candidates remain blocked from material-card activation.

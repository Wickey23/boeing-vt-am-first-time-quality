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

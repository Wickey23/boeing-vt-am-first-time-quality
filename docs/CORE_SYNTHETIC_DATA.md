# Core synthetic data v1

All cases are **synthetic geometry and hypothetical machine settings**. They contain no physical print, inspection, supplier, customer or Boeing production data and no real defect labels.

## Design of experiments
4 deterministic STL fixtures (cube, annular sleeve, L-bracket, bridge) × 3 envelope presets (100×100×100, 100×100×25, 10×10×10 mm) × 2 down-facing screening angles (35°, 45°) = 24 cases. Each uses 72 arbitrary-angle samples plus 24 orthogonal poses. Every scenario has a unique ID, reproducible geometry hash, settings and predeclared geometry-only expectations. Material is unspecified.

## Expected outcomes
- All source meshes are closed; nominal dimensions and volume are known from construction.
- The original bridge has a 420 mm² elevated downward-facing roof; other original poses have zero elevated down-facing area.
- The low-height envelope blocks the original sleeve and L-bracket but alternative orientations fit.
- The 10 mm cube envelope is too small for all four components, so there must not be a recommended feasible orientation.

The oracle is defined independently of the runtime result. Computed measurements, findings and per-check comparisons are recorded separately. Passing means the limited deterministic geometry rules agree with the synthetic oracle, **not** successful LPBF manufacturing or defect-prediction accuracy.

## Use
Open the Core app, expand "Run a synthetic manufacturing scenario (24 cases)", choose a case and load. Review and confirm units, run orientation screening, inspect risks, export PDF and JSON. The app verifies the generated STL by SHA-256 before applying scenario provenance; changed settings suppress the original oracle. Unknown user-supplied geometry is not assumed real or synthetic.

Run `node --import tsx scripts/generate-core-synthetic-data.ts` from the repository root after npm ci. The outputs are `artifacts/core-synthetic/scenarios.json` and `scenarios.csv`. The Core acceptance workflow publishes them as a CI artifact and fails if any scenario checks fail. The full regression suite is retained.

## Next phases (not implemented here)
Add deliberately invalid mesh cases, units changes, variable wall dimensions and verified analytic geometry. Later, add explicitly simulated process responses or seeded defect labels for pipeline exercises only; separate from real measured data. Train/test split by geometry family, not repeated parameter rows, and reserve independently measured builds for external predictive validation. No synthetic labels may be reported as actual defects, production yield, empirical model performance or Boeing outcomes.

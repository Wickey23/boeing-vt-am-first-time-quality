# ORIENTAI Core v1 — controlled prototype scope

## Product statement
ORIENTAI is a browser-local LPBF pre-build geometric screening and evidence tool. It does not certify printability, predict defects or approve aerospace production.

## Default workflow
1. Import a nonempty STL (up to 20 MB) or a public synthetic benchmark.
2. Review original dimensions, declare coordinate units and inspect mesh topology. Blocking geometry prevents progression.
3. Compare a finite deterministic orientation search using illustrative envelope, down-facing area, height, support-volume proxy and plate contact. No global optimum or physical quality claim.
4. Review localized geometric preflight findings, source-triangle highlights, suggested actions and sampled cross-section geometry. Separate unassessed physical mechanisms from observed geometry.
5. Export a PDF summary and source-hashed JSON with input settings, mesh audit, orientation candidates, findings and limitations.

## Retained research, not part of Core v1
Native CAD creation/assembly; STEP/3MF import; DED deposition path planning; thermal and structural simulation; scan-path and layer-resolved physics; process-window qualification; ML defect prediction; assistant/LLM integrations; production cost/time estimates; automated design redesign. Existing code and research routes remain accessible for internal work but are not exposed in the core interface.

## Release gates
- All core-targeted numerical tests pass (benchmark meshes, orientation engine, mesh audit, LPBF preflight, physical section and source identity).
- Typecheck and production build pass.
- Browser smoke test runs the bridge and L-bracket from import through both exports, verifies dimension confirmation and candidate selection, verifies that mesh blockers prevent progress, and checks source and selected orientation in evidence JSON.
- No known stale-result, incorrect-unit, incorrect-source or misleading-claim defect.
- Any newly exposed capability needs explicit inputs, verified calculation, documented limits, a repeatable test fixture, browser acceptance and a clear place in the workflow. Add one module at a time; do not relax failing tests to ship.
- No proprietary or controlled Boeing geometry in public demos.

## Evidence as of 2026-12-06
Existing full CI run 47705388083 reported 323 passing and 19 failing tests, including CAD geometry, moving-thermal and voxel-related failures. Existing benchmark/mesh/orientation/preflight tests had passing cases; this is component evidence, not end-to-end acceptance of the new UI. Re-run the full suite and focused core tests after each change. Core is not yet independently qualified.

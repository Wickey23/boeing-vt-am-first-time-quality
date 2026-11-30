# Precision CAD kernel migration (experimental)
 
Status: adapter and deterministic feature translation committed; OpenCascade runtime not yet installed or verified. No STEP control is enabled in production.
 
## Candidate
Replicad with replicad-opencascadejs, hosted locally in a dedicated worker. References:
- https://replicad.pages.dev/docs/use-as-a-library/
- https://replicad.pages.dev/docs/api/functions/makeBox/
- https://replicad.pages.dev/docs/api/functions/makeCylinder/
- https://replicad.pages.dev/docs/api/classes/3DShape/
- https://replicad.pages.dev/docs/api/functions/measureVolume/
 
Before dependency installation, review the published versions and license terms (Replicad MIT; its customized OpenCascade package LGPL-2.1-only as listed by npm), including redistribution obligations. Pin compatible versions and commit the generated npm lockfile. Do not use remote CDN code or transmit engineering geometry off device.
 
## Initial feature mapping
lib/cad-precision-kernel.ts translates validated CAD definitions into analytic boxes/cylinders, cylindrical subtraction and union operations. It resolves suppression and linked patterns first. Unsupported modes and rounded corners reject explicitly. lib/cad-replicad-adapter.ts maps this contract to Replicad methods. Neither module loads WASM.
 
## Release gates
1. Build the pinned dependencies with the actual Next.js bundler and initialize WASM in a same-origin worker.
2. Run an actual kernel benchmark with base box, cylinder, through-hole, pocket, boss and linked mirrored features. Compare nominal and kernel volume; prototype threshold 1e-5 relative error, not manufacturing tolerance.
3. Verify solid topology and STEP re-import, volume, dimensional agreement and interoperability in an independent CAD system. A nonempty Blob alone is not a valid STEP proof.
4. Test worker cancellation, errors, memory use, resource disposal, browser/mobile compatibility, and self-hosted asset loading.
5. Enable STEP export only for verified supported modes; retain the existing validated STL route for engineering analysis. No silent faceted substitution.
6. Extend supported operations after benchmark success; arbitrary Boolean editing and persistent face/edge identities remain separate work.
 
The isolated qualification script checks real cut/fuse operand ownership, analytic volume (1e-5 relative), one solid, all six bounding coordinates (1e-4 mm), STEP re-import and output SHA-256 for each fixture. Bounding and volume agreement are necessary but not sufficient for full B-rep validity or interoperability. The public Replicad source indicates cut/fuse return new shapes; actual pinned-package behavior must pass the runtime test. The runtime qualification remains unexecuted in the current development environment because npm registry access is unavailable and no CI run was returned. Mock tests do not prove actual OpenCascade behavior. STEP export remains disabled until the real runtime and independent CAD checks succeed.

## Pull-request runtime gate
The isolated workflow now also runs on pull requests changing the precision qualification files. It installs the exact experimental versions without changing the production manifest, checks seven independent analytical fixture volumes, bounds, Boolean ownership and STEP round trips, and retains partial evidence if a later fixture fails. This is an experimental Node runtime qualification, not a browser integration or independent CAD verification. STEP stays disabled until the actual runtime, pinned production dependencies, browser worker lifecycle, independent import and full engineering regression suite pass. Do not interpret unrelated failing STL or thermal regressions as successful CAD validation.

## Runtime qualification result and regression repair
GitHub Actions run 46330154276 (commit 70d4e15d3c3eb0a2db4ced1c47173ef05d795f22) passed all seven experimental Node runtime fixtures, including native and reimported volume/bounds and Boolean ownership. Maximum logged relative round-trip volume error was 1.583e-15. This is same-kernel STEP round-trip evidence, not independent interoperability or browser release approval. The broader 363-test suite reported 344 passes and 19 failures before the repairs in this branch. The repair replaces near-duplicate planar circle closure sampling with shared rings, keeps the topology and intersection gates, selects the least-overlap broad-phase axis, excludes boundary-only voxel centers, aligns thermal version checks, normalizes malformed STL errors, and allows only roundoff-level numerical tolerance in the section-area regression test. Exact-head CI must confirm the impact; no test pass count is inferred from these changes.

The subsequent regression run 46331672780 at commit 1d117538e745041f6ba2d25aac85b675d54daa60 passed 361 of 363 tests; precision qualification run 46331672727 also passed. The two remaining failures involve the intersection screening budget on a hollow elbow sweep. The next patch replaces the one-axis broad phase with a median-split bounding-volume hierarchy and retains explicit bounded traversal, tolerance, shared-vertex exclusions and the same triangle SAT. This is an optimization, not a relaxation of the geometry gate. New CI evidence is needed before claiming a full pass or enabling browser precision CAD.

## Experimental browser lab
A separate browser CI job generates the pinned Replicad worker bundle and WASM locally, builds Next with NEXT_PUBLIC_EXPERIMENTAL_PRECISION=1, and runs a Chromium Part Studio qualification. The normal build does not generate these assets or enable the UI. The lab accepts only supported clean committed geometry, terminates workers on completion/cancel/revision changes, imposes a 60-second timeout, and reports kernel and same-kernel reimport volume and single-solid evidence without exposing STEP bytes. No geometry is sent to an external service. Browser runtime, distribution license review, independent CAD interoperability and release regression approval are still required; the experimental build is not a production delivery.

## Cross-runtime STEP import and experimental download gate
The native-import job consumes the exact hashed STEP artifacts from the Node qualification job and uses cadquery-ocp 7.8.1.1.post1 (Python 3.11) to check independent analytical dimensions, volume, single solid and BRepCheck validity. This is a second OCCT build, not a different kernel family or a commercial CAD compatibility test. The isolated Chromium job now depends on native-import and tests a separate NEXT_PUBLIC_EXPERIMENTAL_STEP_EXPORT flag; normal production builds enable neither experimental flag. The worker returns transferable STEP bytes only on explicit request, after same-kernel import validation. The UI checks evidence, payload size and framing and retains the bytes only for the current committed revision. No STEP import/edit, cross-kernel verification, manufacturing qualification or production release is claimed. Distribution licensing and pinned production dependency lockfile remain unresolved.

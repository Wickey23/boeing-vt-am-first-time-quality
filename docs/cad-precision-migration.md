# Precision CAD kernel migration (experimental)
 
Status: adapter and deterministic feature translation committed; OpenCascade runtime not yet installed or verified. No STEP control is enabled in production.
 
## Candidate
Replicad with replicad-opencascadejs, hosted locally in a dedicated worker. References:
- https://replicad.pages.dev/docs/use-as-a-library/
- https://replicad.pages.dev/docs/api/functions/makeBox/
- https://replicad.pages.dev/docs/api/functions/makeCylinder/
- https://replicad.pages.dev/docs/api/classes/3DShape/
- https://replicad.pages.dev/docs/api/functions/measureShapeVolumeProperties/
 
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
 
Existing tests use mock kernel handles and do not prove OpenCascade initialization, Boolean success or STEP validity.

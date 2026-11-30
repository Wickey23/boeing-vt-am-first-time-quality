# CAD integration and release gates

Baseline: PR #39 head 96b4667b8a6e2ead3cc590217c5cd7b319cff414, main b11700940db0be68f00159c7b20eaffaf47326f0. 110 changed files; mergeable per GitHub at inspection. Standard verification: 395 tests passing, build and typecheck successful; native STEP, experimental browser precision and disposable PostgreSQL access-isolation jobs passed. Latest engineering suite remained in progress at inspection. Initial roadmap coverage is not feature parity or production readiness.

## Release sequencing
1. Harden collaboration transport and data minimization; leave provider configuration disabled pending live authorization and qualification.
2. Verify all browser suites, review changes against main and run synthetic end-to-end handoffs from Part Studio to assembly, drawing and engineering workbench.
3. Unify document navigation, source provenance and draft protection; check responsive layout and accessibility.
4. Qualify engineering analyses independently, retain evidence and uncertainty, and avoid manufacturing approval claims.
5. Review production dependency licensing and lockfiles, independent CAD interoperability, access controls and data governance. Obtain approval before enabling experimental external services or deploying.

## Known limitations
Precision remains experimental; persistent references are semantic, not B-rep topology; multi-body geometry is independently previewed; joints use fixed references and broad-phase screening; drawings cover limited extrusion geometry; cloud review is not live co-editing. Do not claim production readiness from test counts.

# Part Studio parity audit and next implementation sequence

Reference: Onshape official help, Sketch Tools, Sketch Basics, Working with Constraints, Extrude, Revolve, Sweep, Boolean and Feature Basics (reviewed 2026-11-29).
- https://cad.onshape.com/help/Content/Sketch/sketch_tools.htm
- https://cad.onshape.com/help/Content/Sketch/sketch_basics.htm
- https://cad.onshape.com/help/Content/Sketch/working_with_constraints.htm
- https://cad.onshape.com/help/Content/PartStudio/extrude.htm
- https://cad.onshape.com/help/Content/PartStudio/revolve.htm
- https://cad.onshape.com/help/Content/PartStudio/sweep.htm
- https://cad.onshape.com/help/Content/PartStudio/boolean.htm
- https://cad.onshape.com/help/Content/PartStudio/feature_basics.htm

The existing CAD model is a restricted single-base definition plus specialized features; its ordered graph is derived, not general editable feature history. Do not claim parity. The separate multi-body workspace lacks shared-scene placement and Boolean operations. The experimental Replicad/OCCT build has limited analytical fixture qualification; no general feature kernel is shipped.

## Priority backlog (acceptance must exercise real geometry)
1. Sketch regions: outer + internal circles implemented in this commit, exact validation and mesh verification. Next: arbitrary closed curves/inner loops, off-center circles, selectable nested/disjoint regions, region persistence.
2. Sketch editing: selection, drag, trim/extend/split, offset, mirror, patterns, spline/ellipse/conic, dimensional tools, tangent/concentric/symmetry constraints, degrees-of-freedom/conflict diagnostics.
3. Unified Part Studio: multiple persistent sketches on XY/XZ/YZ and reference planes/faces, shared positioned body scene, actual dependency graph and per-feature editor, associative regeneration.
4. Precision kernel: qualify pinned browser runtime and licenses, persistent body/face/edge references, general exact solid Booleans, face/edge selection and failure-safe feature replay.
5. Extrude/revolve/sweep/loft: new/add/remove/intersect, selected regions, end conditions, both directions, axes, paths, profiles, draft, thin/surface modes.
6. Feature operations: edge fillet/chamfer, shell, draft, split, transform, mirror and patterns, rib, hole variants, threads, direct face edits, reference geometry.
7. Specialized features: curves/surfaces, sheet metal, weldments/frames, configurations/variables, custom features, robust CAD import/export, drawings and assembly integration.
8. Usability: sketch tool ribbon and selection, modal feature dialogs with preview/check/cancel, rollback, tree grouping, menus, shortcuts, visual regression tests; no nonfunctional toolbar placeholders.

## Current implementation acceptance
Nested circular regions are interpreted as through cutouts for one outer polygon or one origin-centered circle; containment and overlap are validated by the same solid engine, with final mesh verification before draft transfer. Existing downstream features are replaced only after user confirmation; old committed revision remains. Linked-body regeneration removes stale sketch-derived holes. Arcs, polygonal interior loops and multiple disconnected regions remain unsupported. No claim of exact B-rep curve generation in the production mesh. Browser and unit tests pending.

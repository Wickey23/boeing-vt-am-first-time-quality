# LPBF aerospace demonstration increment

The default Core workbench now offers a **Fuselage-inspired stiffened skin** example. This is a synthetic curved panel with a 60 mm outer radius, 60-degree arc, 36 mm axial length, 2.5 mm nominal radial skin thickness and three integral longitudinal ribs extending 4 mm inward. The ribs and skin form one extruded solid profile, not intersecting separate meshes. It is inspired by thin-wall load-bearing aerospace design requirements, not a Boeing part, a structural qualification, or a claim that LPBF is suitable for a full-size fuselage.

The four original benchmark fixtures and 24 synthetic cases remain unchanged. The new fixture is checked for deterministic STL bytes, closed topology, nominal volume, orientation and sampled cross sections.

## Demonstration workflow
1. Choose the featured aerospace demonstration, verify the units and dimensions.
2. Run orientation comparison; select original or alternative pose.
3. Review localized geometric concerns and support proxy.
4. Optionally open LPBF process/material inputs and calculate nominal line, area and volumetric energy indicators. Defaults are hypothetical. Material properties are recorded, not yet coupled automatically to the separate steady conduction model.
5. Optionally inspect sampled layer cross sections, set XY pitch and sample thickness, and review candidate island overlap and raster-volume deviation. Coarse sample slices must not be represented as actual 40-micron process layers. The bounded browser raster may reject oversized settings. Final partial slices use their actual midpoint.
6. Optionally run the steady conduction study. The thin wall may be unresolved by the coarse voxel grid; no field should be presented if solver checks fail.
7. Export PDF/JSON evidence with provenance, geometry, selected pose, optional process and layer studies and any valid thermal result.

Load-bearing performance, fatigue, buckling, thin-wall thickness mapping for arbitrary STL, transient laser heating, residual stress, support geometry, recoater interference and physical defects remain unassessed. A load-bearing study requires explicitly defined fixtures, loading, verified material data and appropriate mesh resolution.

## Verification
Dedicated Core acceptance tests include process arithmetic, analytic cube and bridge layer checks, fuselage mesh and sampled-section checks, and browser integration. Earlier Core constraint/thermal acceptance run 47855001789 passed; the new increment needs its own passing run before being described as verified.

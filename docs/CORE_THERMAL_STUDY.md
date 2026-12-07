# Core v1 optional temperature study

Scope: part-specific, steady, isotropic heat conduction on actual uploaded STL in the selected geometrically feasible orientation. No LPBF moving laser, melting, layer activation, transient history, convection, radiation, phase change, stress or quality prediction. The geometry-only workflow remains usable without temperature analysis.

## Synthetic inputs
| Case | Fixed bottom °C | Uniform inward top flux W/m² | Conductivity W/m/K | Resolution |
|---|---:|---:|---:|---:|
| Zero heating | 80 | 0 | 10 | 12 |
| Moderate heating | 80 | 10000 | 10 | 12 |
| Higher heating | 80 | 25000 | 10 | 12 |

These values are hypothetical, not Boeing specifications or measured material properties. Constant conductivity, globally highest occupied voxel plane heated, globally lowest occupied plane fixed at its bottom face, other boundaries insulated. Output is a numerical cell-centered field projected onto original STL triangles. It is not a measured surface temperature.

## Analytic check
For a 20 mm cube under moderate heating, T(z)=80+10000 z/10 (z in meters). At 12 cells along the height, minimum cell-center temperature is 80.833333 °C and maximum 99.166667 °C; continuum top boundary reaches 100 °C. Zero flux gives 80 °C everywhere. Refinement moves the top cell center closer to the boundary. Higher heating gives maximum cell-center temperature 127.916667 °C. The solver must meet relative residual <=1e-8 and energy imbalance <=1e-6; numerical balance is not validation of real manufacturing physics. The test suite verifies these values, projection length, bridge calculation and rejection of bad inputs.

## UI and evidence
Import → verify dimensions → run orientation → Review risks → expand optional temperature analysis → select/confirm hypothetical inputs → calculate → visualize → optionally refine → export. All evidence identifies STL hash, orientation, unit scale, exact inputs, solver diagnostics, temperature array and limitations. Changing the orientation, part or thermal inputs invalidates stale fields. A temperature study is optional and does not affect orientation ranking or risk pass/fail. If the solver fails, no temperature field is issued.

## Next increments
First pass the dedicated Core thermal numerical, TypeScript, build and browser gates. Then compare equal-input candidate orientations using a consistent color range. Only after verification add a simplified transient cooling study with explicit initial and boundary conditions, then calibrated layer/laser models with independent measured data. Synthetic temperature outputs may exercise software pipelines but do not validate LPBF prediction.

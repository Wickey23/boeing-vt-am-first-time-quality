/** Explicit user-operated coach targets; no synthetic clicks or solver approvals. */
export type TourTarget={label:string;selector:string;observedSelector?:string;observedAttribute?:string;observedValue?:string;hint:string};
export const TOUR_TARGETS:Readonly<Record<number,readonly TourTarget[]>>={
 1:[{label:"Import STL",selector:'[data-tour-target="import"],[data-tour-target="import-empty"]',hint:"Choose an STL or use the practice cube. A loaded model is required before confirming dimensions."},
 {label:"Confirm dimensions",selector:"#ps-units-confirmation",hint:"Check the original units and dimensions yourself before pressing the confirmation button."}],
 2:[{label:"Top view",selector:'[data-tour-target="top-view"]',observedAttribute:"aria-pressed",observedValue:"true",hint:"Choose Top view to inspect the model from above."}],
 3:[{label:"Measure",selector:'[data-tour-target="measure"]',observedSelector:'output[aria-label="Point distance"]',hint:"Confirm units, select Measure, then pick two points. The actual distance output is the practice checkpoint."},
 {label:"Section",selector:'[data-tour-target="section"]',observedAttribute:"aria-pressed",observedValue:"true",hint:"Close Measure and select Section; then move the clipping plane."}],
 4:[{label:"Orient",selector:'[data-tour-target="orient"]',observedAttribute:"aria-pressed",observedValue:"true",hint:"Open the temporary XYZ rotation preview. It does not change the approved analysis candidate."},
 {label:"Run screening",selector:'[data-tour-target="screen"]',hint:"Confirm dimensions before running geometry screening. Read its evidence and limitations."}],
 5:[{label:"Engineering context",selector:'[data-tour-target="context"]',hint:"Enter only known requirements, assembly information and reviewed references."}],
 6:[{label:"Manufacturing context",selector:'[data-tour-target="context"]',hint:"Find the process settings in Engineering Context. Use the actual material, machine and documented parameter ranges."}],
 7:[{label:"Simulate",selector:'[data-tour-target="simulate"]',observedSelector:'aside[aria-label="Sandbox simulation setup"]',hint:"Open the existing service solver. Review every input; the guide never authorizes or runs it."}],
 8:[{label:"Risks",selector:'[data-tour-target="risks"]',hint:"Open Risks and inspect its evidence. Geometric screening is not a measured defect forecast."}],
 9:[{label:"Engineering assistant",selector:'[data-tour-target="assistant"]',observedAttribute:"aria-expanded",observedValue:"true",hint:"Expand the assistant to ask about engineering findings. External AI requires separate authorization."}],
 10:[{label:"Report export",selector:"details.psDecisionExport > summary",hint:"Open the report export disclosure after reviewing findings. Export requires sufficient inputs."}]
};

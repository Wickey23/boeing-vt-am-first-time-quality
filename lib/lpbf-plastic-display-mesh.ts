import type {prepareRegisteredPlasticMeshHistory} from "./lpbf-registered-plastic-mesh-history";
type History=ReturnType<typeof prepareRegisteredPlasticMeshHistory>;
export function preparePlasticDisplayMesh(history:History,stepIndex:number){
 const s=history.steps[stepIndex];
 if(!s||!Number.isInteger(stepIndex))throw Error("Invalid nonlinear mechanical step.");
 const cellResults=history.cells.map((c,i)=>{
  const elements=s.elements.filter(e=>e.cell===i);
  if(elements.length!==6||new Set(elements.map(e=>e.element)).size!==6||elements.some(e=>!Number.isFinite(e.volumeMm3)||e.volumeMm3<=0||!Number.isFinite(e.vonMisesMPa)||e.vonMisesMPa<0||!Number.isFinite(e.state.equivalentPlasticStrain)||e.state.equivalentPlasticStrain<0))throw Error("Incomplete or invalid nonlinear element field.");
  const volume=elements.reduce((sum,e)=>sum+e.volumeMm3,0);
  return {...c,temperatureC:s.temperaturesC[i],meanVonMisesMPa:elements.reduce((sum,e)=>sum+e.volumeMm3*e.vonMisesMPa,0)/volume,
   meanEquivalentPlasticStrain:elements.reduce((sum,e)=>sum+e.volumeMm3*e.state.equivalentPlasticStrain,0)/volume};
 });
 if(s.elements.length!==6*history.cells.length||s.temperaturesC.length!==history.cells.length)throw Error("Nonlinear field does not match sampled mesh.");
 return {nodes:s.nodes,displacement:s.displacement,cellResults,maxVonMisesMPa:s.maxVonMisesMPa,maxDisplacementMm:s.maxDisplacementMm,
  maxEquivalentPlasticStrain:Math.max(...s.elements.map(e=>e.state.equivalentPlasticStrain))};
}

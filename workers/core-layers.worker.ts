import {slicePhysicalStl} from "../lib/lpbf-physical-slicer";
import {reviewPhysicalLayerIslands} from "../lib/lpbf-layer-island-review";
self.onmessage=async e=>{try{const {file,options}=e.data;const slices=await slicePhysicalStl(file,options);const islands=reviewPhysicalLayerIslands(slices);self.postMessage({ok:true,slices,islands});}catch(err){self.postMessage({ok:false,error:err instanceof Error?err.message:"Layer calculation failed"});}};

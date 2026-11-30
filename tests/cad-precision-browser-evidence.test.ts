import {test} from "node:test";
import assert from "node:assert/strict";
import {validateBrowserPrecisionEvidence} from "../lib/cad-precision-browser-evidence";
const result={volumeMm3:9600,reimportedVolumeMm3:9600,solidCount:1,operationCount:0,stepBytes:1000};
test("browser evidence accepts only expected volume, topology and operation count",()=>{
 assert.deepEqual(validateBrowserPrecisionEvidence(result,9600,0),result);
 for(const patch of [{volumeMm3:NaN},{reimportedVolumeMm3:9500},{solidCount:2},{operationCount:1},{stepBytes:0}]){
  assert.throws(()=>validateBrowserPrecisionEvidence({...result,...patch},9600,0),/Invalid precision/);
 }
});

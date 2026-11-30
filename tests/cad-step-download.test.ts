import {test} from "node:test";
import assert from "node:assert/strict";
import {validateStepDownload} from "../lib/cad-step-download";
const bytes=new TextEncoder().encode("ISO-10303-21;\nHEADER;ENDSEC;\nDATA;ENDSEC;\nEND-ISO-10303-21;").buffer as ArrayBuffer;
test("STEP payload validation rejects wrong size, invalid framing and nonbinary input",()=>{
 assert.equal(validateStepDownload(bytes,bytes.byteLength),bytes);
 assert.throws(()=>validateStepDownload(bytes,bytes.byteLength+1),/size/);
 assert.throws(()=>validateStepDownload("step",4),/size/);
 assert.throws(()=>validateStepDownload(new ArrayBuffer(64),64),/framing/);
});

/** Reject malformed, oversized or mismatched STEP payloads before download. */
export function validateStepDownload(bytes:unknown,expectedSize:number):ArrayBuffer{
 if(!(bytes instanceof ArrayBuffer)||!Number.isSafeInteger(expectedSize)||bytes.byteLength!==expectedSize||expectedSize<32||expectedSize>20*1024*1024)throw Error("Invalid STEP payload size.");
 const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
 if(!/^\s*ISO-10303-21;/i.test(text)||!/END-ISO-10303-21;\s*$/i.test(text)||!(/\bDATA\s*;/i.test(text)))throw Error("Invalid STEP payload framing.");
 return bytes;
}

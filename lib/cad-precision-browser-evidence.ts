import {PRECISION_VOLUME_TOLERANCE} from "./cad-precision-kernel";
export type BrowserPrecisionEvidence={volumeMm3:number;reimportedVolumeMm3:number;solidCount:number;operationCount:number;stepBytes:number};
export function validateBrowserPrecisionEvidence(value:unknown,nominal:number,operationCount:number):BrowserPrecisionEvidence{
 const v=value as BrowserPrecisionEvidence;
 if(!v||!Number.isFinite(nominal)||nominal<=0||!Number.isInteger(operationCount)||operationCount<0||
  ![v.volumeMm3,v.reimportedVolumeMm3].every(n=>Number.isFinite(n)&&n>0&&Math.abs(n-nominal)/nominal<=PRECISION_VOLUME_TOLERANCE)||
  v.solidCount!==1||v.operationCount!==operationCount||!Number.isSafeInteger(v.stepBytes)||v.stepBytes<=0)throw Error("Invalid precision worker evidence.");
 return {volumeMm3:v.volumeMm3,reimportedVolumeMm3:v.reimportedVolumeMm3,solidCount:v.solidCount,operationCount:v.operationCount,stepBytes:v.stepBytes};
}

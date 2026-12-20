export type LiquifyQualityRoute={
 venue:string;inputMint:string;outputMint:string;inAmount:string;outAmount:string;
 observedAt:string;cacheAgeMs:number;router:string;priceSource:string;state:"indicative-quote";
};
export type LiquifyQualityResult={
 routes:LiquifyQualityRoute[];rejected:string[];best:LiquifyQualityRoute|null;
 inspectedAt:string;note:string;
};
export const LIQUIFY_QUOTE_MAX_AGE_MS:number;
export const LIQUIFY_QUOTE_MAX_FUTURE_MS:number;
export const LIQUIFY_QUOTE_CACHE_MAX_MS:number;
export function assessLiquifyComparison(payload:unknown,request:{
 inputMint:string;outputMint:string;amount:string;
},now?:number):LiquifyQualityResult;

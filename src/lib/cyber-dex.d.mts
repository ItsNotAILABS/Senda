export type CyberToken="WETH"|"USDC"|"DAI";
export type CyberRequest={input:CyberToken;output:CyberToken;amount:string;slippageBps:number;gasPriceWei:string};
export type CyberLeg={venue:string;router:string;path:string[];amountIn:string;amountOut:string;minOut:string};
export type CyberPlan={legs:CyberLeg[];amountOut:string;minOut:string;estimatedGasUnits:number;estimatedGasCostWei:string;estimatedNetWeth?:string};
export type CyberQuote={analytics:{singlePlans:number;splitPlans:number;bestSingleGross:string|null;bestSplitGross:string|null;grossDelta:string|null;grossDeltaBps:string|null;netDeltaWeth:string|null};schema:"senda.cyber.quote.v1";chainId:1;input:CyberToken;output:CyberToken;amountIn:string;block:string;blockHash:string;observedAt:number;expiresAt:number;latencyMs:number;gasPriceWei:string;gasSource:"eth_gasPrice"|"caller-assumption";ranking:string;plans:CyberPlan[];executionEnabled:false};
export function validateCyberRequest(x:unknown):CyberRequest;
export function validateCyberQuote(raw:unknown,request:CyberRequest,now?:number):CyberQuote;
export function fetchCyberQuote(input:CyberRequest,options?:{env?:Record<string,string|undefined>;request?:typeof fetch;now?:()=>number}):Promise<CyberQuote>;

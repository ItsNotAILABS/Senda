export type PretradeOrder={
 requestId:string;tenantId:string;agentId:string;venue:string;mint:string;
 side:"buy"|"sell"|"long"|"short"|"close"|"reduce";
 notionalUsd:number;leverage:number;priceImpactBps:number;slippageBps:number
};
export type PretradeReview={
 schema:"parralax.pretrade.response.v1";
 requestId:string;decision:"DENY"|"APPROVAL_REQUIRED";
 executionAuthorized:false;reason?:string;code?:string;
 kind:"non-executing-review";signed:false;filled:false
};
export declare function createPretradeClient(config:{
 origin:string;serviceToken:string;fetchImpl?:typeof fetch;timeoutMs?:number
}):Readonly<{
 review(input:{order:PretradeOrder;quoteId:string;principal:string}):Promise<PretradeReview>
}>;

export type MoneyCorridor = Readonly<{
 id:string;from:string;to:string;input:string;output:string;rail:string;provider:string;
 class:string;availability:string;requires:string[];payoutConnected:boolean;
 providerQuoteAvailable:boolean;note:string;
}>;
export declare const CORRIDORS:readonly {
 id:string;from:string;to:string;input:string;output:string;rail:string;provider:string;
 class:string;availability:string;requires:readonly string[];
}[];
export declare function listCorridors(filter?:{from?:string;to?:string}):MoneyCorridor[];
export declare function inspectTransferQuote(input?:{
 corridorId:string;transferId:string;
 quote?:Record<string,unknown>;entitlement?:Record<string,unknown>;
 customer?:Record<string,unknown>;
},now?:number):{
 schema?:string;corridorId?:string;status:"BLOCKED"|"REVIEW_REQUIRED";
 reasons:string[];canSubmit:false;requiresIndependentApproval?:boolean;requiresAtomicIdempotency?:boolean;
 note?:string;
};

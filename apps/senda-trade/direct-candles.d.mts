export type Sample={pool:string;mint:string;baseDecimals:number;prints:unknown[];requested:number;rejected:number;receivedAt:number};
export function collectDirect(args:{rpc:(method:string,params:unknown[])=>Promise<any>;pool:string;mint:string;limit?:number}):Promise<Sample>;
export function directBars(sample:Sample,tf:string):unknown;

export type SettlementContext={signature:string;owner:string;inputMint:string;outputMint:string};
export type SettlementResult=
 | {state:"observed";reason:"NET_WALLET_SPL_TOKEN_DELTAS";inputSpentRaw:string;outputReceivedRaw:string;slot:number}
 | {state:"unavailable";reason:string;inputSpentRaw:null;outputReceivedRaw:null;slot?:number};
export function reconcileLiquifySettlement(ctx:SettlementContext,tx:unknown):SettlementResult;

export function assessObservedMinimum(actualOutputRaw:string|null,minimumOutputRaw:string|null):"not-assessable"|"below-minimum"|"met";

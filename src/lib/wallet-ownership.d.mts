export type OwnershipQuery=(sql:string,params?:unknown[])=>Promise<any[]>;
export type ReceiptCursor={slot:number;signature:string};
export declare function walletLinkMessage(input:{
 wallet:string;userId:string;nonce:string;expiresAt:number;domain?:string
}):string;
export declare function verifyWalletMessage(input:{wallet:string;message:string;signatureHex:string}):boolean;
export declare function issueWalletLink(input:{
 query:OwnershipQuery;userId:string;wallet:string;domain?:string;now?:()=>number;
 nonceFactory?:()=>string;idFactory?:()=>string;
}):Promise<{challengeId:string;wallet:string;message:string;expiresAt:number;network:string;authority:string}>;
export declare function confirmWalletLink(input:{
 query:OwnershipQuery;userId:string;challengeId:string;signatureHex:string;now?:()=>number;
}):Promise<{linked:boolean;wallet:string;network:string;authority:string;spendingAuthorized:boolean}>;
export declare function listOwnedWallets(input:{
 query:OwnershipQuery;userId:string
}):Promise<Array<{wallet_address:string;network:string;verified_at:string}>>;
export declare function readOwnedReceiptPage(input:{
 query:OwnershipQuery;userId:string;wallet:string;limit?:number;cursor?:ReceiptCursor|null
}):Promise<{rows:Array<{signature:string;status:string;slot:string;block_time:string|null;delta_usdc_raw:string|null;checked_at:number}>;nextCursor:ReceiptCursor|null;hasMore:boolean;
 wallet:string;network:string;spendingAuthorized:boolean;scope:string}>;

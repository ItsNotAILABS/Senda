type Status="pending"|"confirmed"|"finalized"|"failed";
type Query=(text:string,params:unknown[])=>Promise<Record<string,unknown>[]>;
type Evidence={err:unknown;confirmationStatus?:string|null;slot:number};
export type HistoryRow={requestId:string;signature:string;recordedStatus:Status;createdAt:string};
export const HISTORY_LIMIT:12;
export function receiptHistoryEnabled(env:Record<string,string|undefined>):boolean;
export function listReceiptHistory(query:Query,subject:string):Promise<HistoryRow[]>;
export function findReceiptForSubject(query:Query,subject:string,requestId:string):Promise<{
 request_id:string;signature:string;status:Status;slot:number|string|null;
}>;
export function readReceiptHistoryEvidence(
 rpc:(method:string,params:unknown[])=>Promise<unknown>,
 entry:{request_id:string;signature:string;status:Status;slot:number|string|null},
):Promise<{value:Array<Evidence|null>}>;

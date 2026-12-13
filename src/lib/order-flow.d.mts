export type FlowPrint={id:string;signature:string;slot:number;index:number;event:number;t:number;side:"buy"|"sell";baseRaw:string;quoteRaw:string};
export type FlowResult={count:number;baseRaw:string;buyRaw:string;sellRaw:string;quoteRaw:string;deltaRaw:string;vwapNumerator:string;vwapDenominator:string;vwapAtoms:string|null;imbalanceBps:number|null;tickAtoms:string;levels:{priceAtoms:string;buyRaw:string;sellRaw:string;deltaRaw:string;trades:number}[];replay:{id:string;priceAtoms:string;deltaRaw:string}[]};
export function flow(prints:FlowPrint[],decimals:number,count?:number):FlowResult;
export function formatAtoms(value:string,decimals:number):string;
export function reconcile(result:FlowResult,expected:{trades:number;baseRaw:string;quoteRaw:string;buyRaw:string;sellRaw:string}|null):"UNKNOWN"|"MATCH"|"MISMATCH";

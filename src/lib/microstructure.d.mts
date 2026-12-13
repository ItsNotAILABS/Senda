import type {FlowPrint} from "./order-flow.mjs";
export function microstructure(prints:FlowPrint[],decimals:number,seconds:number):{count:number;tradesPerMinute:number;realizedLogVariationPct:number|null;weightedPriceDeviation:number|null;absoluteMoveBps:number|null;signedMoveBps:number|null};

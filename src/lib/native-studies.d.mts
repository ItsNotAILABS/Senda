type Bar={t:number;o:number;h:number;l:number;c:number};
type Point={time:number;value:number};
export function studies(bars:Bar[],step:number,period?:number,now?:number):Record<"sma"|"ema"|"upper"|"lower"|"atr"|"rsi",Point[]>;
export function mergeHistory<T extends {t:number}>(older:T[],newer:T[],limit?:number):T[];

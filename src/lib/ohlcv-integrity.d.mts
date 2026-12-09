export type ObservedBar={time:number;open:number;high:number;low:number;close:number;volume?:number};
export function strictBar(row:unknown,now?:number):ObservedBar|null;
export function strictSeries(rows:unknown[],now?:number):ObservedBar[];
export function freshTail(rows:ObservedBar[],step:number,now?:number):boolean;
export function epochSeconds(value:unknown):number;
export function contiguousTail(rows:ObservedBar[],step:number,count?:number):boolean;

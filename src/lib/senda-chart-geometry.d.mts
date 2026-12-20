export type View={start:number;end:number;step:number;count:number};
export function viewport(times:number[],step:number,count?:number,right?:number|null):View|null;
export function zoomView(view:View,anchor:number,factor:number):{count:number;right:number};
export function priceBounds(rows:{low:number;high:number}[],log?:boolean):{low:number;high:number}|null;
export function contiguousSegments<T extends {time:number}>(rows:T[],step:number):T[][];
export function fitView(times:number[],step:number):{count:number;right:null};
export function studyAt(points:{time:number;value:number}[],time:number|undefined):number|undefined;

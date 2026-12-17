export class HistoryError extends Error {
 constructor(status,code){super(code);this.status=status;this.code=code;}
}
export async function merchantHistory(action,args,{env={},query,principal}={}){
 const events=action==='payments.events.list';
 const invoices=action==='payments.invoice.list';
 if(!events&&!invoices)throw new HistoryError(400,'INVALID_HISTORY');
 const scope=events?'invoices:events':'invoices:read';
 if(principal?.scope!==scope||typeof principal.keyHash!=='string'||!/^[a-f0-9]{64}$/.test(principal.keyHash))throw new HistoryError(403,'SCOPE_DENIED');
 if(env.SENDA_MERCHANT_ENABLED!=='true'||typeof query!=='function')throw new HistoryError(503,'MERCHANT_UNAVAILABLE');
 const invalid=()=>{throw new HistoryError(400,'INVALID_HISTORY');};
 if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['after','limit'].includes(k)))invalid();
 const after=args.after??(events?'0':''),limit=args.limit??50;
 if(typeof after!=='string'||!Number.isSafeInteger(limit)||limit<1||limit>100)invalid();
 if(events?(!/^(0|[1-9][0-9]{0,18})$/.test(after)||BigInt(after)>9223372036854775807n):(after!==''&&!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(after)))invalid();
 let rows;
 try{rows=await query('SELECT public.senda_merchant_history($1,$2,$3,$4) AS items',[principal.keyHash,events?'events':'invoices',after,limit]);}
 catch(e){throw new HistoryError(e.code==='42501'?403:503,e.code==='42501'?'INVOICE_ACCESS_DENIED':'INVOICE_STORE_UNAVAILABLE');}
 const items=rows?.[0]?.items;
 if(rows?.length!==1||!Array.isArray(items)||items.length>limit)throw new HistoryError(503,'INVOICE_STORE_UNAVAILABLE');
 let cursor=after;
 for(const item of items){
  const next=events?item?.eventId:item?.invoiceId;
  if(typeof next!=='string'||(events?(!/^[1-9][0-9]{0,18}$/.test(next)||BigInt(next)>9223372036854775807n||BigInt(next)!==BigInt(cursor)+1n||item.type!=='invoice.reconciled'):(!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(next)||next<=cursor)))throw new HistoryError(503,'INVOICE_STORE_UNAVAILABLE');
  cursor=next;
 }
 return {items,nextCursor:cursor,mayHaveMore:items.length===limit,delivery:events?'replayable-pull':'keyset-scan',financialExecution:false};
}

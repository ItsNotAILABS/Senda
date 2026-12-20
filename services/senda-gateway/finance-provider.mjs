import {calculate} from './finance-contract.mjs';
// Reference calculation is pinned to the Services on Solana release documented in the runbook.
export async function financeService(id,input,{env={},request=fetch}={}){
 const expected=calculate(id,input);
 if(env.SENDA_FINANCE_ENABLED!=='true'||!env.SENDA_FINANCE_ORIGIN)throw Error('FINANCE_NOT_CONFIGURED');
 const origin=new URL(env.SENDA_FINANCE_ORIGIN);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/'||origin.port)throw Error('FINANCE_ORIGIN_INVALID');
 const response=await request(new URL('/api/tools/'+id+'/run',origin),{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(5000),redirect:'error',cache:'no-store'});
 if(!response.ok||!response.body)throw Error('FINANCE_UPSTREAM_UNAVAILABLE');
 const reader=response.body.getReader(),chunks=[];let bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>4096)throw Error('FINANCE_RESPONSE_TOO_LARGE');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const result=JSON.parse(Buffer.concat(chunks).toString('utf8')).result;
 if(!result||typeof result!=='object'||Array.isArray(result)||Object.keys(result).length!==Object.keys(expected).length||Object.entries(expected).some(([k,v])=>result[k]!==v))throw Error('FINANCE_RESPONSE_MISMATCH');
 return {schema:'senda.finance.calculation.v1',source:'services-on-solana',calculation:id,result:expected,financialExecution:false};
}

// Commercial entitlements, not invoices or balances.
export function validatePlan({tenantId,monthlyLimit,active}={}){
 if(typeof tenantId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(tenantId)||
 !Number.isSafeInteger(monthlyLimit)||monthlyLimit<1||monthlyLimit>10000000||
 typeof active!=="boolean")throw Error("INVALID_API_PLAN");
 return {tenantId,monthlyLimit,active};
}
export async function setCommercialPlan(query,input){
 const p=validatePlan(input);
 if(typeof query!=="function")throw Error("ADMIN_QUERY_REQUIRED");
 await query("INSERT INTO public.senda_api_plans (tenant_id,monthly_limit,active) VALUES ($1,$2,$3) ON CONFLICT (tenant_id) DO UPDATE SET monthly_limit=EXCLUDED.monthly_limit,active=EXCLUDED.active",
 [p.tenantId,p.monthlyLimit,p.active]);
 return p;
}
export async function readCommercialUsage(query,keyHash){
 if(typeof query!=="function"||typeof keyHash!=="string"||!/^[a-f0-9]{64}$/.test(keyHash))throw Error("USAGE_UNAVAILABLE");
 const rows=await query("SELECT month_utc,monthly_limit,admitted,active FROM public.senda_gateway_usage($1)",[keyHash]);
 if(rows.length!==1)return null;
 const r=rows[0];
 if(typeof r.month_utc!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(r.month_utc)||
 !Number.isSafeInteger(r.monthly_limit)||r.monthly_limit<1||r.monthly_limit>10000000||
 !Number.isSafeInteger(r.admitted)||r.admitted<0||r.admitted>10000000||typeof r.active!=="boolean")throw Error("USAGE_UNAVAILABLE");
 return {schema:"senda.usage.v1",monthUtc:r.month_utc,monthlyLimit:r.monthly_limit,admitted:r.admitted,
 remaining:Math.max(0,r.monthly_limit-r.admitted),active:r.active,unit:"admitted-non-usage-request",billingEnabled:false};
}

-- Additive commercial entitlements. Not a charging or money movement ledger.
-- Enroll the tenant before issuing external keys. Suspend rather than delete.
CREATE TABLE public.senda_api_plans (
 tenant_id text PRIMARY KEY CHECK (tenant_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
 monthly_limit integer NOT NULL CHECK (monthly_limit BETWEEN 1 AND 10000000),
 active boolean NOT NULL DEFAULT true
);
CREATE TABLE public.senda_api_monthly_usage (
 tenant_id text NOT NULL REFERENCES public.senda_api_plans(tenant_id) ON DELETE RESTRICT,
 month_utc date NOT NULL CHECK (extract(day from month_utc)=1),
 admitted integer NOT NULL CHECK (admitted BETWEEN 0 AND 10000000),
 PRIMARY KEY(tenant_id,month_utc)
);
REVOKE ALL ON public.senda_api_plans,public.senda_api_monthly_usage FROM PUBLIC;

-- Preserve existing function signature and runtime grants.
CREATE OR REPLACE FUNCTION public.senda_gateway_admit(p_hash text,p_scope text,p_limit integer)
RETURNS TABLE(tenant_id text,result_code text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$
DECLARE
 cred public.senda_service_credentials%ROWTYPE;
 plan public.senda_api_plans%ROWTYPE;
 enrolled boolean;
 admitted_at timestamptz;
 period date;
 used integer;
 consumed integer;
BEGIN
 IF p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR p_scope IS NULL
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 60 THEN
  RAISE EXCEPTION 'INVALID_ADMISSION_INPUT' USING ERRCODE='22023';
 END IF;
 SELECT c.* INTO cred FROM public.senda_service_credentials c
 WHERE c.key_sha256=p_hash::char(64) FOR UPDATE;
 IF NOT FOUND THEN RETURN QUERY SELECT NULL::text,'UNAUTHORIZED'::text; RETURN; END IF;
 admitted_at:=clock_timestamp();
 IF cred.revoked_at IS NOT NULL OR (cred.expires_at IS NOT NULL AND cred.expires_at<=admitted_at) THEN
  RETURN QUERY SELECT NULL::text,'UNAUTHORIZED'::text; RETURN;
 END IF;
 IF NOT COALESCE(p_scope=ANY(cred.scopes),false) THEN
  RETURN QUERY SELECT NULL::text,'SCOPE_DENIED'::text; RETURN;
 END IF;
 -- Serialize all admitted requests from this commercial tenant, across keys.
 SELECT p.* INTO plan FROM public.senda_api_plans p WHERE p.tenant_id=cred.tenant_id FOR UPDATE;
 enrolled:=FOUND;
 admitted_at:=clock_timestamp();
 IF cred.expires_at IS NOT NULL AND cred.expires_at<=admitted_at THEN
  RETURN QUERY SELECT NULL::text,'UNAUTHORIZED'::text; RETURN;
 END IF;
 period:=date_trunc('month',admitted_at AT TIME ZONE 'UTC')::date;
 IF enrolled AND p_scope<>'usage:read' THEN
  IF NOT plan.active THEN RETURN QUERY SELECT NULL::text,'PLAN_SUSPENDED'::text; RETURN; END IF;
  SELECT u.admitted INTO used FROM public.senda_api_monthly_usage u
   WHERE u.tenant_id=cred.tenant_id AND u.month_utc=period;
  IF COALESCE(used,0)>=plan.monthly_limit THEN
   RETURN QUERY SELECT NULL::text,'MONTHLY_QUOTA_EXCEEDED'::text; RETURN;
  END IF;
 END IF;
 INSERT INTO public.senda_service_quota AS q(key_sha256,window_minute,request_count)
 VALUES(cred.key_sha256,date_trunc('minute',admitted_at),1)
 ON CONFLICT(key_sha256,window_minute) DO UPDATE SET request_count=q.request_count+1
 WHERE q.request_count<p_limit RETURNING request_count INTO consumed;
 IF NOT FOUND THEN RETURN QUERY SELECT NULL::text,'RATE_LIMITED'::text; RETURN; END IF;
 IF enrolled AND p_scope<>'usage:read' THEN
  INSERT INTO public.senda_api_monthly_usage AS u(tenant_id,month_utc,admitted)
  VALUES(cred.tenant_id,period,1)
  ON CONFLICT ON CONSTRAINT senda_api_monthly_usage_pkey DO UPDATE SET admitted=u.admitted+1;
 END IF;
 RETURN QUERY SELECT cred.tenant_id,'OK'::text;
END;
$$;
REVOKE ALL ON FUNCTION public.senda_gateway_admit(text,text,integer) FROM PUBLIC;

-- Credential-bound report. No caller-provided tenant identifier.
CREATE FUNCTION public.senda_gateway_usage(p_hash text)
RETURNS TABLE(month_utc text,monthly_limit integer,admitted integer,active boolean)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp
AS $$
 SELECT to_char(date_trunc('month',clock_timestamp() AT TIME ZONE 'UTC'),'YYYY-MM-DD'),
 p.monthly_limit,COALESCE(u.admitted,0),p.active
 FROM public.senda_service_credentials c
 JOIN public.senda_api_plans p ON p.tenant_id=c.tenant_id
 LEFT JOIN public.senda_api_monthly_usage u ON u.tenant_id=c.tenant_id
 AND u.month_utc=date_trunc('month',clock_timestamp() AT TIME ZONE 'UTC')::date
 WHERE c.key_sha256=p_hash::char(64) AND p_hash ~ '^[a-f0-9]{64}$'
 AND c.revoked_at IS NULL AND (c.expires_at IS NULL OR c.expires_at>clock_timestamp())
 AND 'usage:read'=ANY(c.scopes);
$$;
REVOKE ALL ON FUNCTION public.senda_gateway_usage(text) FROM PUBLIC;
-- Grant EXECUTE on usage to the existing restricted gateway role explicitly.

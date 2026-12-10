-- Serialize admission and revocation on the same credential row.
-- Apply only through the normal transactional migration process.
-- The function owner must be a trusted migration role, not a web-facing role.
CREATE FUNCTION public.senda_gateway_admit(p_hash text, p_scope text, p_limit integer)
RETURNS TABLE (tenant_id text, result_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  cred public.senda_service_credentials%ROWTYPE;
  admitted_at timestamptz;
  consumed integer;
BEGIN
  IF p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$'
     OR p_scope IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'INVALID_ADMISSION_INPUT' USING ERRCODE = '22023';
  END IF;
  SELECT c.* INTO cred
    FROM public.senda_service_credentials c
    WHERE c.key_sha256 = p_hash::char(64)
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::text, 'UNAUTHORIZED'::text;
    RETURN;
  END IF;
  -- Evaluate time AFTER acquiring the lock, not at transaction start.
  admitted_at := clock_timestamp();
  IF cred.revoked_at IS NOT NULL
     OR (cred.expires_at IS NOT NULL AND cred.expires_at <= admitted_at) THEN
    RETURN QUERY SELECT NULL::text, 'UNAUTHORIZED'::text;
    RETURN;
  END IF;
  IF NOT COALESCE(p_scope = ANY(cred.scopes), false) THEN
    RETURN QUERY SELECT NULL::text, 'SCOPE_DENIED'::text;
    RETURN;
  END IF;
  INSERT INTO public.senda_service_quota AS q (key_sha256, window_minute, request_count)
    VALUES (cred.key_sha256, date_trunc('minute', admitted_at), 1)
    ON CONFLICT (key_sha256, window_minute)
    DO UPDATE SET request_count = q.request_count + 1
    WHERE q.request_count < p_limit
    RETURNING request_count INTO consumed;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::text, 'RATE_LIMITED'::text;
    RETURN;
  END IF;
  RETURN QUERY SELECT cred.tenant_id, 'OK'::text;
END;
$$;
REVOKE ALL ON FUNCTION public.senda_gateway_admit(text,text,integer) FROM PUBLIC;
-- A separate trusted operator grants EXECUTE to the dedicated runtime role.
-- No direct credential SELECT/UPDATE or quota write grant is required.

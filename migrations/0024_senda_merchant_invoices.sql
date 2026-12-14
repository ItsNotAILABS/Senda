-- Non-custodial merchant accounting; no transfer, custody, or withdrawal.
CREATE TABLE public.senda_merchant_invoices (
 tenant_id text NOT NULL,
 invoice_id text NOT NULL CHECK (invoice_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$'),
 recipient text NOT NULL CHECK (recipient ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
 reference text NOT NULL UNIQUE CHECK (reference ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
 cents integer NOT NULL CHECK (cents BETWEEN 1 AND 1000000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 signature text UNIQUE CHECK (signature ~ '^[1-9A-HJ-NP-Za-km-z]{64,88}$'),
 finalized_slot bigint CHECK (finalized_slot > 0),
 reconciled_at timestamptz,
 PRIMARY KEY(tenant_id,invoice_id),
 CHECK ((signature IS NULL AND finalized_slot IS NULL AND reconciled_at IS NULL)
 OR (signature IS NOT NULL AND finalized_slot IS NOT NULL AND reconciled_at IS NOT NULL))
);
REVOKE ALL ON public.senda_merchant_invoices FROM PUBLIC;

-- Only the trusted service runtime may call this function. The runtime verifies
-- chain evidence before 'reconcile'; SQL cannot independently verify Solana.
CREATE FUNCTION public.senda_merchant_invoice(
 p_hash text,p_op text,p_id text,p_recipient text,p_cents integer,p_reference text,
 p_signature text,p_slot bigint
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 cred public.senda_service_credentials%ROWTYPE;
 rowdata public.senda_merchant_invoices%ROWTYPE;
 plan_active boolean;
 needed text;
BEGIN
 needed:=CASE p_op WHEN 'create' THEN 'invoices:write' WHEN 'get' THEN 'invoices:read'
 WHEN 'reconcile' THEN 'invoices:reconcile' WHEN 'reconcile-read' THEN 'invoices:reconcile' ELSE NULL END;
 IF needed IS NULL OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$'
 OR p_id IS NULL OR p_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$' THEN
  RAISE EXCEPTION 'INVALID_INVOICE_INPUT' USING ERRCODE='22023';
 END IF;
 SELECT c.* INTO cred FROM public.senda_service_credentials c WHERE c.key_sha256=p_hash::char(64) FOR UPDATE;
 IF NOT FOUND OR cred.revoked_at IS NOT NULL OR NOT coalesce(needed=ANY(cred.scopes),false)
 OR (cred.expires_at IS NOT NULL AND cred.expires_at<=clock_timestamp()) THEN
  RAISE EXCEPTION 'INVOICE_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT p.active INTO plan_active FROM public.senda_api_plans p WHERE p.tenant_id=cred.tenant_id FOR SHARE;
 IF NOT coalesce(plan_active,false) OR (cred.expires_at IS NOT NULL AND cred.expires_at<=clock_timestamp()) THEN
  RAISE EXCEPTION 'INVOICE_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_op='create' THEN
  IF p_recipient IS NULL OR p_cents IS NULL OR p_reference IS NULL OR p_signature IS NOT NULL OR p_slot IS NOT NULL THEN
   RAISE EXCEPTION 'INVALID_INVOICE_INPUT' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.senda_merchant_invoices(tenant_id,invoice_id,recipient,cents,reference)
  VALUES(cred.tenant_id,p_id,p_recipient,p_cents,p_reference)
  ON CONFLICT(tenant_id,invoice_id) DO NOTHING;
 END IF;
 SELECT i.* INTO rowdata FROM public.senda_merchant_invoices i
 WHERE i.tenant_id=cred.tenant_id AND i.invoice_id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_op='create' AND (rowdata.recipient<>p_recipient OR rowdata.cents<>p_cents) THEN
  RAISE EXCEPTION 'INVOICE_TERMS_CONFLICT' USING ERRCODE='23505';
 END IF;
 IF p_op='reconcile' THEN
  IF p_signature IS NULL OR p_slot IS NULL OR p_slot<=0 OR p_recipient IS DISTINCT FROM rowdata.recipient
    OR p_cents IS DISTINCT FROM rowdata.cents OR p_reference IS DISTINCT FROM rowdata.reference THEN
   RAISE EXCEPTION 'INVALID_INVOICE_EVIDENCE' USING ERRCODE='22023';
  END IF;
  IF rowdata.signature IS NOT NULL THEN
   IF rowdata.signature<>p_signature OR rowdata.finalized_slot<>p_slot THEN
    RAISE EXCEPTION 'INVOICE_ALREADY_RECONCILED' USING ERRCODE='23505';
   END IF;
  ELSE
   UPDATE public.senda_merchant_invoices i SET signature=p_signature,finalized_slot=p_slot,reconciled_at=clock_timestamp()
   WHERE i.tenant_id=cred.tenant_id AND i.invoice_id=p_id RETURNING i.* INTO rowdata;
  END IF;
 END IF;
 RETURN jsonb_build_object('invoiceId',rowdata.invoice_id,'recipient',rowdata.recipient,
 'reference',rowdata.reference,'cents',rowdata.cents,'createdAt',rowdata.created_at,
 'signature',rowdata.signature,'slot',rowdata.finalized_slot::text,'reconciledAt',rowdata.reconciled_at);
END;
$$;
REVOKE ALL ON FUNCTION public.senda_merchant_invoice(text,text,text,text,integer,text,text,bigint) FROM PUBLIC;
-- Explicit EXECUTE grant to the restricted runtime role; never grant table access.

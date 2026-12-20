-- Transactional payment event stream. Cursors are tenant-local, commit-ordered.
-- Apply in one transaction (standard Senda migration runner).
LOCK TABLE public.senda_merchant_invoices IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE public.senda_merchant_event_counters (
 tenant_id text PRIMARY KEY, last_seq bigint NOT NULL CHECK(last_seq>0)
);
CREATE TABLE public.senda_merchant_events (
 tenant_id text NOT NULL, seq bigint NOT NULL CHECK(seq>0),
 invoice_id text NOT NULL, signature text NOT NULL UNIQUE,
 payload jsonb NOT NULL,
 PRIMARY KEY(tenant_id,seq), UNIQUE(tenant_id,invoice_id),
 FOREIGN KEY(tenant_id,invoice_id) REFERENCES public.senda_merchant_invoices(tenant_id,invoice_id)
);
REVOKE ALL ON public.senda_merchant_events, public.senda_merchant_event_counters FROM PUBLIC;

CREATE FUNCTION public.senda_merchant_capture_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE n bigint;
BEGIN
 IF NEW.signature IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF OLD.signature IS NOT NULL THEN RETURN NEW; END IF;
 END IF;
 -- Counter row serializes publication within each tenant until commit.
 INSERT INTO public.senda_merchant_event_counters AS c(tenant_id,last_seq)
 VALUES(NEW.tenant_id,1) ON CONFLICT(tenant_id) DO UPDATE SET last_seq=c.last_seq+1
 RETURNING last_seq INTO n;
 INSERT INTO public.senda_merchant_events(tenant_id,seq,invoice_id,signature,payload)
 VALUES(NEW.tenant_id,n,NEW.invoice_id,NEW.signature,jsonb_build_object(
 'type','invoice.reconciled','eventId',n::text,'invoiceId',NEW.invoice_id,
 'network','solana-mainnet','asset','USDC','cents',NEW.cents,
 'recipient',NEW.recipient,'reference',NEW.reference,'signature',NEW.signature,
 'slot',NEW.finalized_slot::text,'reconciledAt',NEW.reconciled_at));
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.senda_merchant_capture_event() FROM PUBLIC;
-- Backfill historical reconciliations in deterministic order before enabling the trigger.
WITH numbered AS (
 SELECT i.*,row_number() OVER(PARTITION BY tenant_id ORDER BY reconciled_at,invoice_id COLLATE "C") AS n
 FROM public.senda_merchant_invoices i WHERE signature IS NOT NULL
)
INSERT INTO public.senda_merchant_events(tenant_id,seq,invoice_id,signature,payload)
SELECT tenant_id,n,invoice_id,signature,jsonb_build_object(
 'type','invoice.reconciled','eventId',n::text,'invoiceId',invoice_id,
 'network','solana-mainnet','asset','USDC','cents',cents,
 'recipient',recipient,'reference',reference,'signature',signature,
 'slot',finalized_slot::text,'reconciledAt',reconciled_at) FROM numbered;
INSERT INTO public.senda_merchant_event_counters SELECT tenant_id,max(seq) FROM public.senda_merchant_events GROUP BY tenant_id;
CREATE TRIGGER senda_merchant_event_capture AFTER INSERT OR UPDATE OF signature
 ON public.senda_merchant_invoices FOR EACH ROW EXECUTE FUNCTION public.senda_merchant_capture_event();

CREATE FUNCTION public.senda_merchant_history(p_hash text,p_kind text,p_after text,p_limit integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE cred public.senda_service_credentials%ROWTYPE; needed text; enabled boolean; result jsonb;
BEGIN
 needed:=CASE p_kind WHEN 'events' THEN 'invoices:events' WHEN 'invoices' THEN 'invoices:read' ELSE NULL END;
 IF needed IS NULL OR p_hash IS NULL OR p_hash !~ '^[a-f0-9]{64}$' OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
 OR p_after IS NULL THEN RAISE EXCEPTION 'INVALID_HISTORY' USING ERRCODE='22023'; END IF;
 SELECT c.* INTO cred FROM public.senda_service_credentials c WHERE c.key_sha256=p_hash::char(64) FOR UPDATE;
 IF NOT FOUND OR cred.revoked_at IS NOT NULL OR NOT coalesce(needed=ANY(cred.scopes),false)
 OR (cred.expires_at IS NOT NULL AND cred.expires_at<=clock_timestamp()) THEN
 RAISE EXCEPTION 'HISTORY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 SELECT p.active INTO enabled FROM public.senda_api_plans p WHERE p.tenant_id=cred.tenant_id FOR SHARE;
 IF NOT coalesce(enabled,false) OR (cred.expires_at IS NOT NULL AND cred.expires_at<=clock_timestamp()) THEN
 RAISE EXCEPTION 'HISTORY_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 IF p_kind='events' THEN
  IF p_after !~ '^(0|[1-9][0-9]{0,18})$' OR p_after::numeric>9223372036854775807 THEN
   RAISE EXCEPTION 'INVALID_CURSOR' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(e.payload ORDER BY e.seq),'[]'::jsonb) INTO result FROM
   (SELECT seq,payload FROM public.senda_merchant_events WHERE tenant_id=cred.tenant_id AND seq>p_after::bigint ORDER BY seq LIMIT p_limit) e;
 ELSE
  IF p_after<>'' AND p_after !~ '^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$' THEN
   RAISE EXCEPTION 'INVALID_CURSOR' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('invoiceId',i.invoice_id,'recipient',i.recipient,
    'reference',i.reference,'cents',i.cents,'createdAt',i.created_at,'signature',i.signature,
    'slot',i.finalized_slot::text,'reconciledAt',i.reconciled_at) ORDER BY i.invoice_id COLLATE "C"),'[]'::jsonb) INTO result FROM
   (SELECT * FROM public.senda_merchant_invoices WHERE tenant_id=cred.tenant_id
    AND invoice_id COLLATE "C">p_after COLLATE "C" ORDER BY invoice_id COLLATE "C" LIMIT p_limit) i;
 END IF;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.senda_merchant_history(text,text,text,integer) FROM PUBLIC;

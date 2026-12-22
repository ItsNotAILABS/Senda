-- Accept both legacy Solana base58 signatures (80-90 chars) and v2 64-char lowercase hex transaction IDs.
-- Required for Solana v2 transactions (both Ed25519 and ML-DSA-44 post-quantum signers).
DO $$
DECLARE
  c RECORD;
BEGIN
  IF to_regclass('public.wallet_chain_receipt') IS NOT NULL THEN
    FOR c IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.wallet_chain_receipt'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%signature%'
    LOOP
      EXECUTE format('ALTER TABLE wallet_chain_receipt DROP CONSTRAINT %I', c.conname);
    END LOOP;
    ALTER TABLE wallet_chain_receipt
      ADD CONSTRAINT wallet_chain_receipt_signature_check
      CHECK (
        signature ~ '^[1-9A-HJ-NP-Za-km-z]{80,90}$'
        OR signature ~ '^[0-9a-f]{64}$'
      );
  END IF;

  IF to_regclass('public.liquify_execution') IS NOT NULL THEN
    FOR c IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.liquify_execution'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%signature%'
    LOOP
      EXECUTE format('ALTER TABLE liquify_execution DROP CONSTRAINT %I', c.conname);
    END LOOP;
    ALTER TABLE liquify_execution
      ADD CONSTRAINT liquify_execution_signature_check
      CHECK (
        signature ~ '^[1-9A-HJ-NP-Za-km-z]{80,90}$'
        OR signature ~ '^[0-9a-f]{64}$'
      );
  END IF;
END $$;

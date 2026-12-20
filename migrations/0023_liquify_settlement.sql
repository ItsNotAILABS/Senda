-- Exact net SPL-token movement is separate from provider quote/chain confirmation.
-- Columns remain nullable when Solana transaction evidence is missing.
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS minimum_output_raw TEXT;
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS actual_input_raw TEXT;
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS actual_output_raw TEXT;
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS settlement_slot BIGINT;
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS settlement_source TEXT;
ALTER TABLE liquify_execution ADD COLUMN IF NOT EXISTS settlement_observed_at TIMESTAMPTZ;
DO $liquify$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint WHERE conname = 'liquify_settlement_amounts_valid'
  AND conrelid = 'liquify_execution'::regclass
 ) THEN
  ALTER TABLE liquify_execution ADD CONSTRAINT liquify_settlement_amounts_valid
  CHECK (
   (minimum_output_raw IS NULL OR minimum_output_raw ~ '^[1-9][0-9]*$')
   AND (actual_input_raw IS NULL OR actual_input_raw ~ '^[1-9][0-9]*$')
   AND (actual_output_raw IS NULL OR actual_output_raw ~ '^[1-9][0-9]*$')
   AND (settlement_slot IS NULL OR settlement_slot > 0)
  );
 END IF;
END
$liquify$;

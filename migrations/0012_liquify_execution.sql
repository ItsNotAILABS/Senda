-- Durable one-shot Jupiter V2 submission (NOT custody or a bank/customer ledger).
-- Do not store wallet secrets, transaction bytes or unsigned orders.
CREATE TABLE IF NOT EXISTS liquify_execution (
 request_id TEXT PRIMARY KEY CHECK (char_length(request_id) BETWEEN 8 AND 150),
 user_id TEXT NOT NULL,
 owner TEXT NOT NULL CHECK(char_length(owner) BETWEEN 32 AND 44),
 signature TEXT NOT NULL UNIQUE CHECK(char_length(signature) BETWEEN 80 AND 90),
 message_hash TEXT NOT NULL CHECK(char_length(message_hash)=64),
 network TEXT NOT NULL CHECK(network='mainnet-beta'),
 input_mint TEXT NOT NULL,
 output_mint TEXT NOT NULL,
 input_raw TEXT NOT NULL CHECK(input_raw ~ '^[1-9][0-9]*$'),
 quoted_output_raw TEXT NOT NULL CHECK(quoted_output_raw ~ '^[1-9][0-9]*$'),
 router TEXT NOT NULL,
 fee_bps INTEGER NOT NULL CHECK(fee_bps BETWEEN 0 AND 100),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','finalized','failed')),
 provider_state TEXT NOT NULL DEFAULT 'unknown',
 provider_input_raw TEXT NULL,
 provider_output_raw TEXT NULL,
 slot BIGINT NULL CHECK(slot>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS liquify_execution_owner_history_idx ON liquify_execution(user_id,owner,created_at DESC);

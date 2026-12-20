-- Account-bound, opt-in Solana wallet link proof. Additive and non-custodial.
-- Never persist a wallet private key or grant financial authorization.
CREATE TABLE IF NOT EXISTS senda_wallet_link_challenge (
 id UUID PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 wallet_address TEXT NOT NULL CHECK (char_length(wallet_address) BETWEEN 32 AND 44),
 message TEXT NOT NULL CHECK (char_length(message) BETWEEN 100 AND 1024),
 expires_at TIMESTAMPTZ NOT NULL,
 consumed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS senda_wallet_challenge_user
 ON senda_wallet_link_challenge(user_id,expires_at DESC);
CREATE TABLE IF NOT EXISTS senda_wallet_owner_link (
 network TEXT NOT NULL DEFAULT 'mainnet-beta' CHECK (network='mainnet-beta'),
 wallet_address TEXT NOT NULL CHECK (char_length(wallet_address) BETWEEN 32 AND 44),
 user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 challenge_id UUID NOT NULL REFERENCES senda_wallet_link_challenge(id),
 verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (network,wallet_address)
);
CREATE INDEX IF NOT EXISTS senda_wallet_owner_link_user
 ON senda_wallet_owner_link(user_id,verified_at DESC);
-- Challenges are consumed atomically and should be expired/deleted by a private retention job.
-- A wallet cannot be claimed by a different Senda account unless a separate
-- authenticated unlink and re-link procedure is explicitly developed.

-- Atomic per-account 5-minute issuance quota; no ephemeral process counters.
CREATE TABLE IF NOT EXISTS senda_wallet_link_quota (
 user_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 window_start TIMESTAMPTZ NOT NULL,
 issued_count INTEGER NOT NULL CHECK (issued_count BETWEEN 1 AND 5),
 PRIMARY KEY(user_id,window_start)
);
-- Expired challenge and quota rows are removed by private scheduled retention.

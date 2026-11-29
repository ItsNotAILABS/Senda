-- Trusted market/portfolio snapshots are inserted ONLY by a separately authenticated
-- ingestion service. User-facing server functions must never write these tables.
CREATE TABLE IF NOT EXISTS agent_trade_market_evidence (
 user_id text NOT NULL,
 agent_id text NOT NULL,
 quote_id text NOT NULL,
 venue text NOT NULL,
 mint text NOT NULL,
 source_id text NOT NULL,
 source_receipt_sha256 text NOT NULL CHECK (length(source_receipt_sha256)=64),
 quote_observed_at timestamptz NOT NULL,
 oracle_observed_at timestamptz NOT NULL,
 spread_bps numeric(12,4) NOT NULL CHECK(spread_bps >= 0),
 liquidity_usd numeric(20,2) NOT NULL CHECK(liquidity_usd >= 0),
 oracle_healthy boolean NOT NULL,
 market_halted boolean NOT NULL,
 reduce_only_verified boolean NOT NULL DEFAULT false,
 verified_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,agent_id,quote_id),
 FOREIGN KEY(user_id,agent_id) REFERENCES agent_trade_governance(user_id,agent_id)
);
CREATE INDEX IF NOT EXISTS agent_market_evidence_fresh_idx
 ON agent_trade_market_evidence(user_id,agent_id,quote_observed_at DESC);
CREATE TABLE IF NOT EXISTS agent_trade_portfolio_evidence (
 user_id text NOT NULL,
 agent_id text NOT NULL,
 equity_usd numeric(20,2) NOT NULL CHECK(equity_usd > 0),
 day_start_equity_usd numeric(20,2) NOT NULL CHECK(day_start_equity_usd > 0),
 peak_equity_usd numeric(20,2) NOT NULL CHECK(peak_equity_usd > 0),
 exposure_usd numeric(20,2) NOT NULL CHECK(exposure_usd >= 0),
 daily_turnover_usd numeric(20,2) NOT NULL CHECK(daily_turnover_usd >= 0),
 reserved_usd numeric(20,2) NOT NULL CHECK(reserved_usd >= 0),
 open_orders integer NOT NULL CHECK(open_orders >= 0),
 source_receipt_sha256 text NOT NULL CHECK (length(source_receipt_sha256)=64),
 reconciled_at timestamptz NOT NULL,
 PRIMARY KEY(user_id,agent_id),
 FOREIGN KEY(user_id,agent_id) REFERENCES agent_trade_governance(user_id,agent_id)
);

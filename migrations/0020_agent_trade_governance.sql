-- Durable per-user agent governance. This never authorizes money movement.
-- Production use requires DATABASE_URL and authenticated server functions.
CREATE TABLE IF NOT EXISTS agent_trade_governance (
  user_id text NOT NULL,
  agent_id text NOT NULL,
  name text NOT NULL,
  mode text NOT NULL DEFAULT 'observe' CHECK (mode IN ('observe','propose','paused')),
  allowed_venue text NOT NULL DEFAULT 'jupiter',
  allowed_mint text NOT NULL,
  max_order_usd numeric(16,2) NOT NULL CHECK (max_order_usd > 0 AND max_order_usd <= 1000),
  max_daily_turnover_usd numeric(16,2) NOT NULL CHECK (max_daily_turnover_usd > 0 AND max_daily_turnover_usd <= 10000),
  live_execution_enabled boolean NOT NULL DEFAULT false CHECK (live_execution_enabled = false),
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,agent_id)
);
CREATE INDEX IF NOT EXISTS agent_trade_governance_user_idx ON agent_trade_governance(user_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS agent_trade_decision (
  user_id text NOT NULL,
  request_id text NOT NULL,
  agent_id text NOT NULL,
  quote_id text NOT NULL,
  side text NOT NULL CHECK (side IN ('buy','sell','long','short','close','reduce')),
  venue text NOT NULL,
  mint text NOT NULL,
  notional_usd numeric(16,2) NOT NULL CHECK (notional_usd > 0),
  decision text NOT NULL CHECK (decision IN ('DENY','APPROVAL_REQUIRED','UPSTREAM_UNAVAILABLE')),
  reason_code text NOT NULL,
  policy_revision integer NOT NULL,
  evidence_sha256 text NOT NULL CHECK (length(evidence_sha256)=64),
  confirmed_execution boolean NOT NULL DEFAULT false CHECK (confirmed_execution = false),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,request_id),
  FOREIGN KEY (user_id,agent_id) REFERENCES agent_trade_governance(user_id,agent_id)
);
CREATE INDEX IF NOT EXISTS agent_trade_decision_user_idx ON agent_trade_decision(user_id,created_at DESC);

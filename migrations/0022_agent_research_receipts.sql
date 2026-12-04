-- Immutable market research observations. A research receipt is not a fill.
CREATE TABLE IF NOT EXISTS agent_trade_research_receipt (
 user_id text NOT NULL,
 request_id text NOT NULL,
 agent_id text NOT NULL,
 quote_id text NOT NULL,
 status text NOT NULL CHECK(status IN ('REVIEW','HOLD','DENY','UNAVAILABLE')),
 response jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,request_id),
 FOREIGN KEY(user_id,agent_id) REFERENCES agent_trade_governance(user_id,agent_id)
);
CREATE INDEX IF NOT EXISTS agent_trade_research_user_idx ON agent_trade_research_receipt(user_id,created_at DESC);

-- Senda service gateway. No wallet keys, bank details, beneficiary PII or raw API tokens.
-- Private operators provision SHA-256-hashed bearer credentials offline.
CREATE TABLE IF NOT EXISTS senda_service_credentials (
 key_sha256 CHAR(64) PRIMARY KEY CHECK (key_sha256 ~ '^[a-f0-9]{64}$'),
 tenant_id TEXT NOT NULL CHECK (tenant_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$'),
 label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 100),
 scopes TEXT[] NOT NULL CHECK (array_length(scopes,1) BETWEEN 1 AND 20),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ,
 revoked_at TIMESTAMPTZ,
 CHECK (expires_at IS NULL OR expires_at>created_at)
);
CREATE INDEX IF NOT EXISTS senda_service_credentials_tenant
 ON senda_service_credentials(tenant_id,created_at DESC);
CREATE TABLE IF NOT EXISTS senda_service_quota (
 key_sha256 CHAR(64) NOT NULL REFERENCES senda_service_credentials(key_sha256) ON DELETE CASCADE,
 window_minute TIMESTAMPTZ NOT NULL,
 request_count INTEGER NOT NULL CHECK (request_count>=0 AND request_count<=10000),
 PRIMARY KEY (key_sha256,window_minute)
);
CREATE INDEX IF NOT EXISTS senda_service_quota_retention
 ON senda_service_quota(window_minute);
CREATE TABLE IF NOT EXISTS senda_service_audit (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 tenant_id TEXT NOT NULL,
 key_suffix CHAR(12) NOT NULL,
 action TEXT NOT NULL CHECK (length(action) BETWEEN 3 AND 80),
 request_id TEXT NOT NULL CHECK (length(request_id) BETWEEN 8 AND 128),
 result_code TEXT NOT NULL CHECK (length(result_code) BETWEEN 2 AND 60),
 elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms>=0 AND elapsed_ms<=120000)
);
CREATE INDEX IF NOT EXISTS senda_service_audit_by_tenant
 ON senda_service_audit(tenant_id,occurred_at DESC);
-- Recommended: revoke grants to PUBLIC, grant SELECT/INSERT/UPDATE only to
-- explicitly named private runtime roles; run scheduled retention cleanup.
-- No row contains quote inputs, wallet keys or raw credentials.

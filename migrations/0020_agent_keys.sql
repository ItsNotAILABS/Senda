-- A harness key can be named, rotated, and revoked. The secret is not stored.

alter table agent_harness add column if not exists name text not null default '';
alter table agent_harness add column if not exists prefix text not null default '';
alter table agent_harness add column if not exists revoked_at timestamptz;
alter table agent_harness add column if not exists rotated_at timestamptz;
alter table agent_harness add column if not exists last_used_at timestamptz;

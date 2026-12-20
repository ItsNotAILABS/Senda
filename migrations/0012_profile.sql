create table if not exists profile_span (
  id text primary key,
  created_at timestamptz not null default now(),
  name text not null,
  ms integer not null,
  ok boolean not null,
  symbol text not null default ''
);

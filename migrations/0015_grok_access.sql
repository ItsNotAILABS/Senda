create table if not exists grok_access (
  user_id text primary key,
  bought_cents integer not null default 0,
  spent_cents integer not null default 0
);

create table if not exists grok_payment (
  id text primary key,
  user_id text not null,
  cents integer not null,
  kind text not null
);

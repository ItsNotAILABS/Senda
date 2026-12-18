-- A login owns what it paid for. The wallet is only how they paid.
create table if not exists user_wallet (
  user_id text not null,
  wallet text not null,
  primary key (user_id, wallet)
);

create table if not exists user_hold (
  user_id text not null,
  product text not null,
  bought_cents integer not null default 0,
  spent_cents integer not null default 0,
  primary key (user_id, product)
);

create table if not exists user_receipt (
  id text primary key,
  user_id text not null,
  product text not null,
  rail text not null,
  payer text not null default '',
  destination text not null,
  cents integer not null,
  at timestamptz not null default now()
);

create index if not exists user_receipt_user on user_receipt (user_id, at desc);

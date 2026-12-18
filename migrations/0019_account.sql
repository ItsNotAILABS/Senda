-- One login, the addresses it may sign with, and the profile that is not stuck on one phone.
-- No keys. The wallet still signs.

create table if not exists account_address (
  user_id text primary key,
  address text not null default '',
  evm text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists account_profile (
  user_id text primary key,
  display_name text not null default '',
  badge text not null default '',
  stickers text not null default '[]',
  updated_at timestamptz not null default now()
);

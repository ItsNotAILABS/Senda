-- The account is the wallet. A second phone with this address reads this row.
-- The Grok login is a separate table. This one does not need it.

create table if not exists wallet_account (
  wallet text primary key,
  display_name text not null default '',
  lang text not null default 'en',
  updated_at timestamptz not null default now()
);

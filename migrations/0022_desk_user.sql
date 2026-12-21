-- One row per wallet. The phone is not the user. Many wallets, many users.
create table if not exists desk_user (
  wallet text primary key,
  lang text not null default 'en',
  opened_at timestamptz not null default now()
);

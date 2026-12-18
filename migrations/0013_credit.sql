-- Credit belongs to a wallet. A card receipt is applied once. A founder is not metered.
create table if not exists wallet_credit (
  wallet text primary key,
  kind text not null default 'metered',
  bought_cents integer not null default 0,
  spent_cents integer not null default 0
);

create table if not exists credit_receipt (
  session text primary key,
  wallet text not null,
  cents integer not null
);

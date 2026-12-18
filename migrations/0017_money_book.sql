create table if not exists money_book (
  id text primary key,
  door text not null,
  user_id text not null default '',
  payer text not null default '',
  destination text not null,
  cents integer not null,
  opens text not null,
  at timestamptz not null default now()
);

create index if not exists money_book_user on money_book (user_id, at desc);

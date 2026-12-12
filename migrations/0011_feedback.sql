create table if not exists feedback_note (
  id text primary key,
  created_at timestamptz not null default now(),
  body text not null,
  shot text not null default '',
  reply text not null default '',
  wallet text not null default ''
);

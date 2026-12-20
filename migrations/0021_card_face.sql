-- A card an agent posts onto the home scroll for one wallet. The image is a public https URL.

create table if not exists card_face (
  id text primary key,
  owner text not null,
  name text not null,
  src text not null,
  href text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists card_face_owner_idx on card_face (owner, created_at desc);

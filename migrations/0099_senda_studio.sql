create table if not exists senda_studio_projects (
 user_id text not null, slot integer not null check(slot between 1 and 20),
 name text not null check(length(name) between 1 and 80),
 files jsonb not null, revision integer not null default 1 check(revision>0),
 updated_at timestamptz not null default now(), primary key(user_id,slot)
);
create table if not exists senda_studio_model_quota (
 scope text not null, day date not null, calls integer not null check(calls>0), primary key(scope,day)
);
create table if not exists senda_studio_proposals (
 user_id text not null, id text not null, slot integer not null, revision integer not null,
 path text not null, replacement text not null, summary text not null, model text not null,
 created_at timestamptz not null default now(), primary key(user_id,id),
 foreign key(user_id,slot) references senda_studio_projects(user_id,slot)
);
create table if not exists senda_studio_release_drafts (
 user_id text not null, slot integer not null, revision integer not null, digest text not null,
 manifest jsonb not null, evidence jsonb not null, created_at timestamptz not null default now(),
 primary key(user_id,slot,revision,digest),
 foreign key(user_id,slot) references senda_studio_projects(user_id,slot)
);

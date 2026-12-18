alter table grok_payment add column if not exists rail text;
alter table grok_payment add column if not exists payer text;
alter table grok_payment add column if not exists destination text;
alter table grok_payment add column if not exists received_cents integer;
alter table grok_payment add column if not exists at timestamptz not null default now();

update grok_payment
set rail = coalesce(rail, kind),
    received_cents = coalesce(received_cents, cents)
where rail is null or received_cents is null;

alter table wallet_credit add column if not exists spend_secret text not null default '';

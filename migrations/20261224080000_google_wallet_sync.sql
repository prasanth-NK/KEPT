-- Track Google Wallet saved passes, sync retries, and 24-hour alert limits.
alter table cards add column if not exists google_saved_ms double precision;
alter table cards add column if not exists google_synced_version integer not null default 0;

create table if not exists google_sync_jobs (
  card_serial text primary key references cards(serial) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  notify boolean not null default false,
  notification_header text,
  notification_body text,
  next_try_ms double precision,
  sending_ms double precision,
  last_error text,
  updated_ms double precision not null
);

create index if not exists google_sync_jobs_due_idx
  on google_sync_jobs (status, next_try_ms);

create table if not exists google_wallet_alerts (
  id text primary key,
  card_serial text not null references cards(serial) on delete cascade,
  sent_ms double precision not null
);

create index if not exists google_wallet_alerts_serial_idx
  on google_wallet_alerts (card_serial, sent_ms desc);

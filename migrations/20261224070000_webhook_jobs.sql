-- Persist outbound shop webhooks as claimable jobs with retries.
alter table webhook_deliveries
  add column if not exists status text not null default 'sent'
    check (status in ('pending', 'sending', 'sent', 'failed'));
alter table webhook_deliveries
  add column if not exists payload jsonb not null default '{}'::jsonb;
alter table webhook_deliveries
  add column if not exists attempts integer not null default 0;
alter table webhook_deliveries
  add column if not exists next_try_ms double precision;
alter table webhook_deliveries
  add column if not exists sending_ms double precision;
alter table webhook_deliveries
  add column if not exists sent_ms double precision;

create index if not exists webhook_deliveries_due_idx
  on webhook_deliveries (status, next_try_ms);

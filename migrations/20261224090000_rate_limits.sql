-- Store rate-limit counters and login lockouts in Postgres across processes.
create table if not exists rate_limits (
  bucket_key text primary key,
  count integer not null default 1,
  reset_ms double precision not null
);

create index if not exists rate_limits_reset_idx
  on rate_limits (reset_ms);

-- Idempotency ledger for paid wallet actions (charges, memberships, visit packs, top-ups).
create table if not exists wallet_requests (
  request_key text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  intent text not null,
  response jsonb,
  created_ms double precision not null
);

create index if not exists wallet_requests_created_idx
  on wallet_requests (created_ms);

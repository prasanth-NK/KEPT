-- Customer marketing opt-in, consent history, and silent pass update flag.
-- Add-only: existing cards keep marketing_opt_in_ms = null (marketing off)
-- and silent_update = false.

alter table public.cards
  add column if not exists marketing_opt_in_ms bigint;

alter table public.cards
  add column if not exists silent_update boolean not null default false;

create table if not exists public.marketing_consent_events (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  card_serial text not null references public.cards(serial) on delete cascade,
  opted_in boolean not null,
  changed_ms bigint not null,
  source text not null check (source in ('join_form', 'card_page')),
  wording_version text not null
);

create index if not exists marketing_consent_events_card_idx
  on public.marketing_consent_events (card_serial, changed_ms desc);
create index if not exists marketing_consent_events_shop_idx
  on public.marketing_consent_events (shop_id, changed_ms desc);

alter table public.marketing_consent_events enable row level security;

-- init kept schema
-- Creates all Kept loyalty platform tables in public with RLS enabled.
-- Tables are intentionally NOT granted to anon or authenticated: Kept server code
-- queries Postgres directly via @aws-amplifygen3/db-js as amplify_admin and enforces
-- staff session and tenant scoping at the server boundary.

create table if not exists public.cards (
  serial text primary key,
  pass_type text not null,
  version integer not null default 1,
  auth_token text not null,
  content jsonb not null,
  updated_ms double precision not null,
  shop_id text,
  member_code text,
  code_secret text,
  code_token text,
  last_step double precision not null default 0,
  last_stamp_ms double precision not null default 0,
  created_ms double precision,
  visits integer not null default 0,
  birthday_month integer,
  birthday_day integer,
  birthday_year integer,
  last_winback_ms double precision not null default 0,
  card_type text not null default 'stamps',
  referral_code text,
  join_source text not null default 'direct',
  last_second_visit_ms double precision not null default 0,
  scratch_revealed_ms double precision not null default 0
);

create table if not exists public.rendered (
  serial text primary key,
  version integer not null,
  base_url text not null,
  bytes text not null,
  build_ms double precision not null,
  built_ms double precision not null
);

create table if not exists public.registrations (
  device_id text not null,
  pass_type_id text not null,
  card_serial text not null,
  push_token text not null,
  created_ms double precision not null,
  primary key (device_id, card_serial)
);

create table if not exists public.events (
  id text primary key,
  kind text not null,
  message text not null,
  card_serial text,
  created_ms double precision not null
);

create table if not exists public.shops (
  id text primary key,
  slug text not null unique,
  name text not null,
  reward text not null,
  stamps_needed integer not null default 8,
  colors jsonb not null,
  code_secret text not null,
  created_ms double precision not null,
  welcome_stamp boolean not null default true,
  quiet_start integer not null default 22,
  quiet_end integer not null default 8,
  messages_per_week integer not null default 2,
  timezone text not null default 'Asia/Kolkata',
  halfway_gift boolean not null default true,
  birthday_bonus boolean not null default true,
  winback boolean not null default true,
  google_review_url text,
  review_after_visits integer not null default 5,
  referral_stamps integer not null default 1,
  card_type text not null default 'stamps',
  card_config jsonb not null default '{}'::jsonb,
  second_visit_booster boolean not null default true,
  avg_visit_cents integer not null default 0,
  double_stamps boolean not null default false,
  webhook_url text,
  webhook_secret text,
  happy_hour jsonb
);

create table if not exists public.locations (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  radius integer not null default 250,
  created_ms double precision not null
);

create table if not exists public.staff (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  email text not null unique,
  name text not null,
  role text not null default 'staff',
  password_hash text not null,
  created_ms double precision not null,
  email_verified_ms double precision,
  invited_by text
);

-- The token column holds a SHA-256 hash of the cookie value, never the raw session token.
create table if not exists public.sessions (
  token text primary key,
  staff_id text not null references public.staff(id) on delete cascade,
  created_ms double precision not null,
  expires_ms double precision not null
);

create table if not exists public.stamps (
  id text primary key,
  shop_id text not null,
  card_serial text not null,
  staff_id text,
  step double precision not null,
  code text not null,
  created_ms double precision not null,
  location_id text,
  before_content jsonb,
  before_visits integer,
  voided_ms double precision
);

create table if not exists public.campaigns (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  text text not null,
  audience text not null,
  send_at_ms double precision not null,
  status text not null default 'scheduled',
  created_ms double precision not null,
  sent_ms double precision,
  staff_id text,
  sending_ms double precision,
  total integer not null default 0,
  sent integer not null default 0,
  skipped integer not null default 0,
  next_try_ms double precision,
  started_ms double precision,
  failed integer not null default 0
);

create table if not exists public.message_sends (
  id text primary key,
  shop_id text not null,
  campaign_id text,
  serial text not null,
  kind text not null,
  text text not null,
  sent_ms double precision not null
);

create table if not exists public.campaign_deliveries (
  campaign_id text not null references public.campaigns(id) on delete cascade,
  serial text not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  updated_ms double precision not null,
  last_error text,
  primary key (campaign_id, serial)
);

create table if not exists public.review_invites (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  card_serial text not null references public.cards(serial) on delete cascade,
  token text not null unique,
  visits integer not null,
  created_ms double precision not null,
  expires_ms double precision not null,
  used_ms double precision
);

create table if not exists public.reviews (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  card_serial text not null references public.cards(serial) on delete cascade,
  invite_id text not null unique references public.review_invites(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  google_clicked_ms double precision,
  created_ms double precision not null
);

create table if not exists public.referrals (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  referrer_serial text not null references public.cards(serial) on delete cascade,
  referred_serial text not null unique references public.cards(serial) on delete cascade,
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'void')),
  created_ms double precision not null,
  settled_ms double precision
);

create table if not exists public.offers (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  title text not null,
  details text not null,
  starts_ms double precision not null,
  ends_ms double precision not null,
  created_ms double precision not null,
  created_by text,
  campaign_id text references public.campaigns(id) on delete set null,
  check (ends_ms > starts_ms)
);

create table if not exists public.redemptions (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  card_serial text not null references public.cards(serial) on delete cascade,
  reward text not null,
  stamps integer not null,
  staff_id text,
  redeemed_ms double precision not null,
  detail jsonb
);

create table if not exists public.offer_claims (
  id text primary key,
  offer_id text not null references public.offers(id) on delete cascade,
  card_serial text not null references public.cards(serial) on delete cascade,
  used_ms double precision not null,
  used_by text,
  unique (offer_id, card_serial)
);

create table if not exists public.shop_billing (
  shop_id text primary key references public.shops(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'unlimited')),
  status text not null default 'none'
    check (status in ('none', 'active', 'past_due', 'cancelled', 'expired')),
  provider text not null default 'none',
  customer_id text,
  subscription_id text,
  price_id text,
  current_period_end_ms double precision,
  grace_until_ms double precision,
  cancel_at_period_end boolean not null default false,
  comped boolean not null default false,
  updated_ms double precision not null
);

create table if not exists public.webhook_deliveries (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  event text not null,
  target_url text not null,
  status_code integer,
  ok boolean not null,
  error text,
  created_ms double precision not null
);

create table if not exists public.app_migrations (
  id text primary key,
  applied_ms double precision not null
);

create table if not exists public.billing_events (
  id text primary key,
  provider text not null,
  event_id text not null,
  kind text not null,
  shop_id text,
  payload jsonb not null,
  created_ms double precision not null,
  unique (provider, event_id)
);

create table if not exists public.visit_tombstones (
  shop_id text primary key references public.shops(id) on delete cascade,
  visits integer not null default 0,
  updated_ms double precision not null
);

create table if not exists public.shop_assets (
  shop_id text not null references public.shops(id) on delete cascade,
  kind text not null check (kind in ('logo', 'photo')),
  png_base64 text not null,
  width integer not null,
  height integer not null,
  updated_ms double precision not null,
  primary key (shop_id, kind)
);

create table if not exists public.design_requests (
  id text primary key,
  shop_name text not null,
  contact_name text not null,
  email text not null,
  shop_kind text not null,
  instagram text,
  reward text,
  notes text,
  status text not null default 'new' check (status in ('new', 'done')),
  assets jsonb not null default '[]'::jsonb,
  created_ms double precision not null,
  done_ms double precision
);

create table if not exists public.staff_tokens (
  id text primary key,
  shop_id text not null references public.shops(id) on delete cascade,
  staff_id text references public.staff(id) on delete cascade,
  email text not null,
  kind text not null check (kind in ('verify', 'reset', 'invite')),
  token_hash text not null unique,
  name text,
  role text not null default 'staff',
  created_ms double precision not null,
  expires_ms double precision not null,
  used_ms double precision
);

create table if not exists public.email_outbox (
  id text primary key,
  to_email text not null,
  subject text not null,
  text text not null,
  kind text not null,
  created_ms double precision not null,
  sent_ms double precision,
  error text
);

create unique index if not exists shop_billing_subscription_idx
  on public.shop_billing (subscription_id) where subscription_id is not null;
create index if not exists design_requests_created_idx
  on public.design_requests (status, created_ms desc);
create index if not exists staff_tokens_email_idx
  on public.staff_tokens (email, kind, created_ms desc);
create index if not exists staff_tokens_staff_idx
  on public.staff_tokens (staff_id, kind, created_ms desc);
create index if not exists email_outbox_created_idx on public.email_outbox (created_ms desc);
create index if not exists billing_events_shop_idx on public.billing_events (shop_id, created_ms desc);
create unique index if not exists cards_shop_referral_idx
  on public.cards (shop_id, referral_code) where referral_code is not null;
create index if not exists review_invites_card_idx on public.review_invites (card_serial, created_ms desc);
create index if not exists review_invites_shop_idx on public.review_invites (shop_id, created_ms desc);
create index if not exists reviews_shop_idx on public.reviews (shop_id, created_ms desc);
create index if not exists referrals_shop_idx on public.referrals (shop_id, created_ms desc);
create index if not exists referrals_referrer_idx on public.referrals (referrer_serial, created_ms desc);
create index if not exists offers_shop_idx on public.offers (shop_id, ends_ms desc);
create unique index if not exists offers_campaign_idx
  on public.offers (campaign_id) where campaign_id is not null;
create index if not exists offer_claims_card_idx on public.offer_claims (card_serial, used_ms desc);
create index if not exists redemptions_shop_idx on public.redemptions (shop_id, redeemed_ms desc);
create index if not exists cards_shop_created_idx on public.cards (shop_id, created_ms);
create index if not exists campaigns_shop_idx on public.campaigns (shop_id, created_ms desc);
create index if not exists campaigns_due_idx on public.campaigns (status, send_at_ms);
create index if not exists message_sends_serial_idx on public.message_sends (serial, sent_ms desc);
create index if not exists message_sends_shop_idx on public.message_sends (shop_id, sent_ms desc);
create index if not exists message_sends_campaign_idx on public.message_sends (campaign_id, sent_ms desc);
create index if not exists campaigns_retry_idx on public.campaigns (status, next_try_ms);
create index if not exists campaign_deliveries_status_idx
  on public.campaign_deliveries (campaign_id, status);
create index if not exists campaign_deliveries_serial_idx
  on public.campaign_deliveries (serial);
create unique index if not exists message_sends_campaign_serial_idx
  on public.message_sends (campaign_id, serial)
  where campaign_id is not null;
create index if not exists events_created_idx on public.events (created_ms desc);
create index if not exists registrations_card_idx on public.registrations (card_serial);
create index if not exists locations_shop_idx on public.locations (shop_id);
create unique index if not exists locations_shop_name_idx on public.locations (shop_id, name);
create index if not exists staff_shop_idx on public.staff (shop_id);
create index if not exists sessions_expiry_idx on public.sessions (expires_ms);
create index if not exists stamps_shop_idx on public.stamps (shop_id, created_ms desc);
create unique index if not exists cards_shop_code_idx on public.cards (shop_id, member_code);

insert into public.app_migrations (id, applied_ms)
values
  ('message_sends_dedupe_v1', extract(epoch from now()) * 1000),
  ('sessions_hashed_v1', extract(epoch from now()) * 1000),
  ('email_outbox_redact_v1', extract(epoch from now()) * 1000)
on conflict do nothing;

-- Enable Row Level Security on every Kept table without granting anon/authenticated Data API access.
alter table public.cards enable row level security;
alter table public.rendered enable row level security;
alter table public.registrations enable row level security;
alter table public.events enable row level security;
alter table public.shops enable row level security;
alter table public.locations enable row level security;
alter table public.staff enable row level security;
alter table public.sessions enable row level security;
alter table public.stamps enable row level security;
alter table public.campaigns enable row level security;
alter table public.message_sends enable row level security;
alter table public.campaign_deliveries enable row level security;
alter table public.review_invites enable row level security;
alter table public.reviews enable row level security;
alter table public.referrals enable row level security;
alter table public.offers enable row level security;
alter table public.redemptions enable row level security;
alter table public.offer_claims enable row level security;
alter table public.shop_billing enable row level security;
alter table public.webhook_deliveries enable row level security;
alter table public.app_migrations enable row level security;
alter table public.billing_events enable row level security;
alter table public.visit_tombstones enable row level security;
alter table public.shop_assets enable row level security;
alter table public.design_requests enable row level security;
alter table public.staff_tokens enable row level security;
alter table public.email_outbox enable row level security;

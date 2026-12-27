import { mkdirSync } from "node:fs";
import path from "node:path";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import { Pool } from "pg";

/**
 * One embedded Postgres for the app. It speaks real Postgres SQL, so the same
 * queries run on a managed Postgres later: only this file changes.
 *
 * The schema is created on boot with IF NOT EXISTS.
 */
const SCHEMA = `
create table if not exists cards (
  serial text primary key,
  pass_type text not null,
  version integer not null default 1,
  auth_token text not null,
  content jsonb not null,
  updated_ms double precision not null
);

create table if not exists rendered (
  serial text primary key,
  version integer not null,
  base_url text not null,
  bytes text not null,
  build_ms double precision not null,
  built_ms double precision not null
);

create table if not exists registrations (
  device_id text not null,
  pass_type_id text not null,
  card_serial text not null,
  push_token text not null,
  created_ms double precision not null,
  primary key (device_id, card_serial)
);

create table if not exists events (
  id text primary key,
  kind text not null,
  message text not null,
  card_serial text,
  created_ms double precision not null
);

create table if not exists shops (
  id text primary key,
  slug text not null unique,
  name text not null,
  reward text not null,
  stamps_needed integer not null default 8,
  colors jsonb not null,
  code_secret text not null,
  created_ms double precision not null
);

create table if not exists locations (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  radius integer not null default 250,
  created_ms double precision not null
);

create table if not exists staff (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  email text not null unique,
  name text not null,
  role text not null default 'staff',
  password_hash text not null,
  created_ms double precision not null
);

-- The token column holds a SHA-256 hash of the cookie value, never the raw
-- session token.
create table if not exists sessions (
  token text primary key,
  staff_id text not null references staff(id) on delete cascade,
  created_ms double precision not null,
  expires_ms double precision not null
);

create table if not exists stamps (
  id text primary key,
  shop_id text not null,
  card_serial text not null,
  staff_id text,
  step double precision not null,
  code text not null,
  created_ms double precision not null
);

alter table cards add column if not exists shop_id text;
alter table cards add column if not exists member_code text;
alter table cards add column if not exists code_secret text;
alter table cards add column if not exists code_token text;
alter table cards add column if not exists last_step double precision not null default 0;
alter table cards add column if not exists last_stamp_ms double precision not null default 0;
alter table cards add column if not exists created_ms double precision;
alter table cards add column if not exists visits integer not null default 0;
alter table cards add column if not exists birthday_month integer;
alter table cards add column if not exists birthday_day integer;
alter table cards add column if not exists birthday_year integer;
alter table cards add column if not exists last_winback_ms double precision not null default 0;
alter table shops add column if not exists welcome_stamp boolean not null default true;
alter table shops add column if not exists quiet_start integer not null default 22;
alter table shops add column if not exists quiet_end integer not null default 8;
alter table shops add column if not exists messages_per_week integer not null default 2;
alter table shops add column if not exists timezone text not null default 'Europe/London';
-- add column if not exists leaves the old default in place on existing
-- databases, so set it again. Existing shop rows are not changed.
alter table shops alter column timezone set default 'Europe/London';
alter table shops add column if not exists halfway_gift boolean not null default true;
alter table shops add column if not exists birthday_bonus boolean not null default true;
alter table shops add column if not exists winback boolean not null default true;
alter table shops add column if not exists google_review_url text;
alter table shops add column if not exists review_after_visits integer not null default 5;
alter table shops add column if not exists referral_stamps integer not null default 1;
alter table shops add column if not exists card_type text not null default 'stamps';
alter table shops add column if not exists card_config jsonb not null default '{}'::jsonb;
alter table cards add column if not exists card_type text not null default 'stamps';
alter table cards add column if not exists referral_code text;
alter table cards add column if not exists join_source text not null default 'direct';
alter table shops add column if not exists second_visit_booster boolean not null default true;
alter table shops add column if not exists avg_visit_cents integer not null default 0;
alter table shops add column if not exists double_stamps boolean not null default false;
alter table shops add column if not exists webhook_url text;
alter table shops add column if not exists webhook_secret text;
alter table cards add column if not exists last_second_visit_ms double precision not null default 0;
alter table cards add column if not exists scratch_revealed_ms double precision not null default 0;
alter table shops add column if not exists happy_hour jsonb;
alter table stamps add column if not exists location_id text;

create table if not exists campaigns (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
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
  skipped integer not null default 0
);

create table if not exists message_sends (
  id text primary key,
  shop_id text not null,
  campaign_id text,
  serial text not null,
  kind text not null,
  text text not null,
  sent_ms double precision not null
);

-- One row for each card in a campaign. The worker writes progress here, and a
-- retry only touches cards that are pending or failed. The primary key is the
-- one-send-per-card guarantee, even when two workers race.
create table if not exists campaign_deliveries (
  campaign_id text not null references campaigns(id) on delete cascade,
  serial text not null,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  updated_ms double precision not null,
  last_error text,
  primary key (campaign_id, serial)
);

create table if not exists review_invites (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  token text not null unique,
  visits integer not null,
  created_ms double precision not null,
  expires_ms double precision not null,
  used_ms double precision
);

create table if not exists reviews (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  invite_id text not null unique references review_invites(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  google_clicked_ms double precision,
  created_ms double precision not null
);

create table if not exists referrals (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  referrer_serial text not null references cards(serial) on delete cascade,
  referred_serial text not null unique references cards(serial) on delete cascade,
  code text not null,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'void')),
  created_ms double precision not null,
  settled_ms double precision
);

create table if not exists offers (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  title text not null,
  details text not null,
  starts_ms double precision not null,
  ends_ms double precision not null,
  created_ms double precision not null,
  created_by text,
  campaign_id text references campaigns(id) on delete set null,
  check (ends_ms > starts_ms)
);

create table if not exists redemptions (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  reward text not null,
  stamps integer not null,
  staff_id text,
  redeemed_ms double precision not null
);

-- Phase 7 wallet kinds add a detail object. It must come after the table, so a
-- brand new database (a deploy) can run the whole schema in one pass.
alter table redemptions add column if not exists detail jsonb;

create table if not exists offer_claims (
  id text primary key,
  offer_id text not null references offers(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  used_ms double precision not null,
  used_by text,
  unique (offer_id, card_serial)
);

create table if not exists shop_billing (
  shop_id text primary key references shops(id) on delete cascade,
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

create table if not exists webhook_deliveries (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  event text not null,
  target_url text not null,
  status_code integer,
  ok boolean not null,
  error text,
  created_ms double precision not null
);

create table if not exists app_migrations (
  id text primary key,
  applied_ms double precision not null
);

create table if not exists billing_events (
  id text primary key,
  provider text not null,
  event_id text not null,
  kind text not null,
  shop_id text,
  payload jsonb not null,
  created_ms double precision not null,
  unique (provider, event_id)
);

-- Visits that belonged to a card the member deleted. The card and its PII are
-- gone, but the shop's free allowance must not get the visit back.
create table if not exists visit_tombstones (
  shop_id text primary key references shops(id) on delete cascade,
  visits integer not null default 0,
  updated_ms double precision not null
);

create unique index if not exists shop_billing_subscription_idx
  on shop_billing (subscription_id) where subscription_id is not null;
create table if not exists shop_assets (
  shop_id text not null references shops(id) on delete cascade,
  kind text not null check (kind in ('logo', 'photo')),
  png_base64 text not null,
  width integer not null,
  height integer not null,
  updated_ms double precision not null,
  primary key (shop_id, kind)
);

create table if not exists design_requests (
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

create index if not exists design_requests_created_idx
  on design_requests (status, created_ms desc);

-- Staff email flows. Logins created before this release are marked verified
-- once, so the demo team is not locked out. New logins start unverified.
alter table offers add column if not exists campaign_id text references campaigns(id) on delete set null;
alter table campaigns add column if not exists sending_ms double precision;
alter table campaigns add column if not exists next_try_ms double precision;
alter table campaigns add column if not exists started_ms double precision;
alter table campaigns add column if not exists failed integer not null default 0;
alter table staff add column if not exists email_verified_ms double precision;
alter table staff add column if not exists invited_by text;
update staff set email_verified_ms = created_ms
  where email_verified_ms is null and created_ms < 1797206400000;

create table if not exists staff_tokens (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  staff_id text references staff(id) on delete cascade,
  email text not null,
  kind text not null check (kind in ('verify', 'reset', 'invite')),
  token_hash text not null unique,
  name text,
  role text not null default 'staff',
  created_ms double precision not null,
  expires_ms double precision not null,
  used_ms double precision
);

create index if not exists staff_tokens_email_idx
  on staff_tokens (email, kind, created_ms desc);
create index if not exists staff_tokens_staff_idx
  on staff_tokens (staff_id, kind, created_ms desc);

create table if not exists email_outbox (
  id text primary key,
  to_email text not null,
  subject text not null,
  text text not null,
  kind text not null,
  created_ms double precision not null,
  sent_ms double precision,
  error text
);

create index if not exists email_outbox_created_idx on email_outbox (created_ms desc);

-- A staff visit can be undone for a short time. The snapshot is the card
-- before the write, so an undo restores the exact count and visit state.
alter table stamps add column if not exists before_content jsonb;
alter table stamps add column if not exists before_visits integer;
alter table stamps add column if not exists voided_ms double precision;
create index if not exists billing_events_shop_idx on billing_events (shop_id, created_ms desc);
create unique index if not exists cards_shop_referral_idx
  on cards (shop_id, referral_code) where referral_code is not null;
create index if not exists review_invites_card_idx on review_invites (card_serial, created_ms desc);
create index if not exists review_invites_shop_idx on review_invites (shop_id, created_ms desc);
create index if not exists reviews_shop_idx on reviews (shop_id, created_ms desc);
create index if not exists referrals_shop_idx on referrals (shop_id, created_ms desc);
create index if not exists referrals_referrer_idx on referrals (referrer_serial, created_ms desc);
create index if not exists offers_shop_idx on offers (shop_id, ends_ms desc);
create unique index if not exists offers_campaign_idx
  on offers (campaign_id) where campaign_id is not null;
create index if not exists offer_claims_card_idx on offer_claims (card_serial, used_ms desc);
create index if not exists redemptions_shop_idx on redemptions (shop_id, redeemed_ms desc);
create index if not exists cards_shop_created_idx on cards (shop_id, created_ms);
create index if not exists campaigns_shop_idx on campaigns (shop_id, created_ms desc);
create index if not exists campaigns_due_idx on campaigns (status, send_at_ms);
create index if not exists message_sends_serial_idx on message_sends (serial, sent_ms desc);
create index if not exists message_sends_shop_idx on message_sends (shop_id, sent_ms desc);
create index if not exists message_sends_campaign_idx on message_sends (campaign_id, sent_ms desc);
create index if not exists campaigns_retry_idx on campaigns (status, next_try_ms);
create index if not exists campaign_deliveries_status_idx
  on campaign_deliveries (campaign_id, status);
create index if not exists campaign_deliveries_serial_idx
  on campaign_deliveries (serial);

-- An old failed test could write the same card twice. Keep the first row, then
-- add the index that makes a second row impossible. The marker means the scan
-- runs once, not on every boot.
delete from message_sends
 where not exists (select 1 from app_migrations where id = 'message_sends_dedupe_v1')
   and id in (
     select id from (
       select id,
              row_number() over (
                partition by campaign_id, serial order by sent_ms asc, id asc
              ) as step
         from message_sends
        where campaign_id is not null
     ) repeated
     where step > 1
   );
insert into app_migrations (id, applied_ms)
select 'message_sends_dedupe_v1', extract(epoch from now()) * 1000
 where not exists (select 1 from app_migrations where id = 'message_sends_dedupe_v1')
on conflict do nothing;
create unique index if not exists message_sends_campaign_serial_idx
  on message_sends (campaign_id, serial)
  where campaign_id is not null;

-- One-time: sessions created before hashing held the raw cookie token.
delete from sessions
 where not exists (select 1 from app_migrations where id = 'sessions_hashed_v1');
insert into app_migrations (id, applied_ms)
select 'sessions_hashed_v1', extract(epoch from now()) * 1000
 where not exists (select 1 from app_migrations where id = 'sessions_hashed_v1')
on conflict do nothing;

-- One-time: old outbox rows may hold live reset or verify links.
update email_outbox
   set text = regexp_replace(text, '([?&]token=)[^[:space:]&]+', '\\1[redacted]', 'gi')
 where not exists (select 1 from app_migrations where id = 'email_outbox_redact_v1');
insert into app_migrations (id, applied_ms)
select 'email_outbox_redact_v1', extract(epoch from now()) * 1000
 where not exists (select 1 from app_migrations where id = 'email_outbox_redact_v1')
on conflict do nothing;

create index if not exists events_created_idx on events (created_ms desc);
create index if not exists registrations_card_idx on registrations (card_serial);
create index if not exists locations_shop_idx on locations (shop_id);
create unique index if not exists locations_shop_name_idx on locations (shop_id, name);
create index if not exists staff_shop_idx on staff (shop_id);
create index if not exists sessions_expiry_idx on sessions (expires_ms);
create index if not exists stamps_shop_idx on stamps (shop_id, created_ms desc);
create unique index if not exists cards_shop_code_idx on cards (shop_id, member_code);
-- Outbound shop webhooks run as claimable jobs so restarts do not lose events.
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

-- Customer marketing choice, consent history, and silent pass update flag.
alter table cards add column if not exists marketing_opt_in_ms bigint;
alter table cards add column if not exists silent_update boolean not null default false;

create table if not exists marketing_consent_events (
  id text primary key,
  shop_id text not null references shops(id) on delete cascade,
  card_serial text not null references cards(serial) on delete cascade,
  opted_in boolean not null,
  changed_ms bigint not null,
  source text not null check (source in ('join_form', 'card_page')),
  wording_version text not null
);

create index if not exists marketing_consent_events_card_idx
  on marketing_consent_events (card_serial, changed_ms desc);
create index if not exists marketing_consent_events_shop_idx
  on marketing_consent_events (shop_id, changed_ms desc);

-- Google Wallet sync state, retry queue, and 24-hour alert cap tracking.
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

-- Shared fixed-window buckets and login lockouts across server processes.
create table if not exists rate_limits (
  bucket_key text primary key,
  count integer not null default 1,
  reset_ms double precision not null
);

create index if not exists rate_limits_reset_idx
  on rate_limits (reset_ms);

-- Idempotency keys for charges, memberships, visit packs, and top-ups.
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

create index if not exists stamps_card_created_idx on stamps (card_serial, created_ms desc);
create index if not exists webhook_deliveries_shop_created_idx on webhook_deliveries (shop_id, created_ms desc);
create index if not exists sessions_staff_idx on sessions (staff_id);
create index if not exists shop_billing_customer_idx on shop_billing (customer_id) where customer_id is not null;
create index if not exists redemptions_card_idx on redemptions (card_serial, redeemed_ms desc);
create index if not exists stamps_location_idx on stamps (location_id) where location_id is not null;
create index if not exists billing_events_created_idx on billing_events (created_ms desc);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cards_shop_id_fkey') then
    alter table cards add constraint cards_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stamps_shop_id_fkey') then
    alter table stamps add constraint stamps_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stamps_card_serial_fkey') then
    alter table stamps add constraint stamps_card_serial_fkey
      foreign key (card_serial) references cards(serial) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stamps_staff_id_fkey') then
    alter table stamps add constraint stamps_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'stamps_location_id_fkey') then
    alter table stamps add constraint stamps_location_id_fkey
      foreign key (location_id) references locations(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'message_sends_shop_id_fkey') then
    alter table message_sends add constraint message_sends_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'message_sends_campaign_id_fkey') then
    alter table message_sends add constraint message_sends_campaign_id_fkey
      foreign key (campaign_id) references campaigns(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'message_sends_serial_fkey') then
    alter table message_sends add constraint message_sends_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'campaign_deliveries_serial_fkey') then
    alter table campaign_deliveries add constraint campaign_deliveries_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'registrations_card_serial_fkey') then
    alter table registrations add constraint registrations_card_serial_fkey
      foreign key (card_serial) references cards(serial) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'rendered_serial_fkey') then
    alter table rendered add constraint rendered_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'redemptions_staff_id_fkey') then
    alter table redemptions add constraint redemptions_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'campaigns_staff_id_fkey') then
    alter table campaigns add constraint campaigns_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'offers_created_by_fkey') then
    alter table offers add constraint offers_created_by_fkey
      foreign key (created_by) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'offer_claims_used_by_fkey') then
    alter table offer_claims add constraint offer_claims_used_by_fkey
      foreign key (used_by) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'staff_invited_by_fkey') then
    alter table staff add constraint staff_invited_by_fkey
      foreign key (invited_by) references staff(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'billing_events_shop_id_fkey') then
    alter table billing_events add constraint billing_events_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete set null;
  end if;
end $$;
`;

/** The pool or a transaction. Both can run a query. */
export type Queryable = {
  query: <T>(sql: string, params?: unknown[]) => Promise<{ rows: T[] }>;
};

/** Shared database handle supporting queries and explicit transactions across Postgres and PGlite. */
export type Database = Queryable & {
  transaction: <T>(fn: (tx: Queryable) => Promise<T>) => Promise<T>;
};

type Holder = { promise: Promise<Database> };
const holder = globalThis as unknown as { __keptDb?: Holder };

function isLoopbackUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const { hostname } = new URL(raw);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0.0.0.0" ||
      hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function useAmplifyPostgres(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_BRANCH_ARN?.trim() ||
      process.env.AMPLIFY_DATABASE_HOST?.trim() ||
      isLoopbackUrl(process.env.AMPLIFY_BACKEND_URL?.trim()),
  );
}

function wrapPgPool(pool: Pool): Database {
  return {
    query: <T>(sql: string, params?: unknown[]) =>
      pool.query(sql, params) as unknown as Promise<{ rows: T[] }>,
    transaction: async <T>(fn: (tx: Queryable) => Promise<T>) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn({
          query: <R>(sql: string, params?: unknown[]) =>
            client.query(sql, params) as unknown as Promise<{ rows: R[] }>,
        });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

function attachPoolLifecycle(pool: Pool, label: string) {
  pool.on("error", (error) => {
    console.error(`postgres pool error (${label}):`, error);
    // Drop the cached database handle so the next request creates a fresh pool.
    holder.__keptDb = undefined;
  });
}

async function open(): Promise<Database> {
  if (useAmplifyPostgres()) {
    const connector = createDatabaseConnector();
    const pool = new Pool(await connector.pgConfig());
    attachPoolLifecycle(pool, "amplify");
    await pool.query("select 1");
    return wrapPgPool(pool);
  }

  if (process.env.DATABASE_URL?.trim()) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL.trim() });
    attachPoolLifecycle(pool, "url");
    await pool.query("select 1");
    await pool.query(SCHEMA);
    return wrapPgPool(pool);
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "PostgreSQL is not configured for production. Set Amplify database variables or DATABASE_URL; refusing to fall back to a temporary database.",
    );
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.resolve(process.env.DATABASE_DIR || "./.data/pg");
  // The database holds password hashes and member data. Keep the folder
  // private. PGlite creates the last folder, not the parents.
  mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const client = new PGlite(dir);
  await client.waitReady;
  await client.exec(SCHEMA);
  return client as unknown as Database;
}

export function db(): Promise<Database> {
  if (!holder.__keptDb) {
    holder.__keptDb = {
      promise: open().catch((error) => {
        // Let the next request try again instead of caching a broken client.
        holder.__keptDb = undefined;
        throw error;
      }),
    };
  }
  return holder.__keptDb.promise;
}

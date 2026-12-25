-- Missing query/foreign-key indexes
create index if not exists stamps_card_created_idx
  on stamps (card_serial, created_ms desc);
create index if not exists webhook_deliveries_shop_created_idx
  on webhook_deliveries (shop_id, created_ms desc);
create index if not exists sessions_staff_idx
  on sessions (staff_id);
create index if not exists shop_billing_customer_idx
  on shop_billing (customer_id) where customer_id is not null;
create index if not exists redemptions_card_idx
  on redemptions (card_serial, redeemed_ms desc);
create index if not exists stamps_location_idx
  on stamps (location_id) where location_id is not null;
create index if not exists billing_events_created_idx
  on billing_events (created_ms desc);

-- Clean up any theoretical orphaned rows before validating foreign keys.
delete from rendered
 where not exists (select 1 from cards c where c.serial = rendered.serial);
delete from registrations
 where not exists (select 1 from cards c where c.serial = registrations.card_serial);
delete from campaign_deliveries
 where not exists (select 1 from cards c where c.serial = campaign_deliveries.serial);
delete from message_sends
 where not exists (select 1 from shops s where s.id = message_sends.shop_id)
    or not exists (select 1 from cards c where c.serial = message_sends.serial);
update message_sends
   set campaign_id = null
 where campaign_id is not null
   and not exists (select 1 from campaigns cmp where cmp.id = message_sends.campaign_id);
delete from stamps
 where not exists (select 1 from shops s where s.id = stamps.shop_id)
    or not exists (select 1 from cards c where c.serial = stamps.card_serial);
update stamps
   set staff_id = null
 where staff_id is not null
   and not exists (select 1 from staff st where st.id = stamps.staff_id);
update stamps
   set location_id = null
 where location_id is not null
   and not exists (select 1 from locations l where l.id = stamps.location_id);
delete from cards
 where shop_id is not null
   and not exists (select 1 from shops s where s.id = cards.shop_id);
update redemptions
   set staff_id = null
 where staff_id is not null
   and not exists (select 1 from staff st where st.id = redemptions.staff_id);
update campaigns
   set staff_id = null
 where staff_id is not null
   and not exists (select 1 from staff st where st.id = campaigns.staff_id);
update offers
   set created_by = null
 where created_by is not null
   and not exists (select 1 from staff st where st.id = offers.created_by);
update offer_claims
   set used_by = null
 where used_by is not null
   and not exists (select 1 from staff st where st.id = offer_claims.used_by);
update staff
   set invited_by = null
 where invited_by is not null
   and not exists (select 1 from staff st where st.id = staff.invited_by);
update billing_events
   set shop_id = null
 where shop_id is not null
   and not exists (select 1 from shops s where s.id = billing_events.shop_id);

-- Add foreign keys safely with NOT VALID -> VALIDATE CONSTRAINT.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cards_shop_id_fkey') then
    alter table cards add constraint cards_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade not valid;
    alter table cards validate constraint cards_shop_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'stamps_shop_id_fkey') then
    alter table stamps add constraint stamps_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade not valid;
    alter table stamps validate constraint stamps_shop_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'stamps_card_serial_fkey') then
    alter table stamps add constraint stamps_card_serial_fkey
      foreign key (card_serial) references cards(serial) on delete cascade not valid;
    alter table stamps validate constraint stamps_card_serial_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'stamps_staff_id_fkey') then
    alter table stamps add constraint stamps_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null not valid;
    alter table stamps validate constraint stamps_staff_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'stamps_location_id_fkey') then
    alter table stamps add constraint stamps_location_id_fkey
      foreign key (location_id) references locations(id) on delete set null not valid;
    alter table stamps validate constraint stamps_location_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'message_sends_shop_id_fkey') then
    alter table message_sends add constraint message_sends_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete cascade not valid;
    alter table message_sends validate constraint message_sends_shop_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'message_sends_campaign_id_fkey') then
    alter table message_sends add constraint message_sends_campaign_id_fkey
      foreign key (campaign_id) references campaigns(id) on delete set null not valid;
    alter table message_sends validate constraint message_sends_campaign_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'message_sends_serial_fkey') then
    alter table message_sends add constraint message_sends_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade not valid;
    alter table message_sends validate constraint message_sends_serial_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'campaign_deliveries_serial_fkey') then
    alter table campaign_deliveries add constraint campaign_deliveries_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade not valid;
    alter table campaign_deliveries validate constraint campaign_deliveries_serial_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'registrations_card_serial_fkey') then
    alter table registrations add constraint registrations_card_serial_fkey
      foreign key (card_serial) references cards(serial) on delete cascade not valid;
    alter table registrations validate constraint registrations_card_serial_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'rendered_serial_fkey') then
    alter table rendered add constraint rendered_serial_fkey
      foreign key (serial) references cards(serial) on delete cascade not valid;
    alter table rendered validate constraint rendered_serial_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'redemptions_staff_id_fkey') then
    alter table redemptions add constraint redemptions_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null not valid;
    alter table redemptions validate constraint redemptions_staff_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'campaigns_staff_id_fkey') then
    alter table campaigns add constraint campaigns_staff_id_fkey
      foreign key (staff_id) references staff(id) on delete set null not valid;
    alter table campaigns validate constraint campaigns_staff_id_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'offers_created_by_fkey') then
    alter table offers add constraint offers_created_by_fkey
      foreign key (created_by) references staff(id) on delete set null not valid;
    alter table offers validate constraint offers_created_by_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'offer_claims_used_by_fkey') then
    alter table offer_claims add constraint offer_claims_used_by_fkey
      foreign key (used_by) references staff(id) on delete set null not valid;
    alter table offer_claims validate constraint offer_claims_used_by_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'staff_invited_by_fkey') then
    alter table staff add constraint staff_invited_by_fkey
      foreign key (invited_by) references staff(id) on delete set null not valid;
    alter table staff validate constraint staff_invited_by_fkey;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'billing_events_shop_id_fkey') then
    alter table billing_events add constraint billing_events_shop_id_fkey
      foreign key (shop_id) references shops(id) on delete set null not valid;
    alter table billing_events validate constraint billing_events_shop_id_fkey;
  end if;
end $$;

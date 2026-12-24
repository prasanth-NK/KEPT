-- UK pilot: new shops start on UK time.
-- Changes only the default for shops created from now on. Existing shops keep
-- the timezone they already have.

alter table public.shops alter column timezone set default 'Europe/London';

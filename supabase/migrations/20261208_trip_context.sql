-- Trip context: home city on the profile, and origin / travel scope / legs on the trip.
-- Run once in the Supabase SQL Editor.
--
-- Does not read or write trip_itinerary_days, trip_booking_status, or any
-- saved day plan. Existing trips keep nulls here until the app fills them.
-- No backfill.

alter table public.profiles
  add column if not exists home_city text,
  add column if not exists home_lat double precision,
  add column if not exists home_lng double precision,
  add column if not exists home_country text;

-- A before-update trigger already stamps new.updated_at. The column was missing,
-- so every profile update failed. Keep the trigger; add the column it writes.
alter table public.profiles
  add column if not exists updated_at timestamptz not null default now();

comment on column public.profiles.home_city is
  'Display name of the traveler home city. Plan Trip prefills from this; a trip can override it.';

alter table public.trips
  add column if not exists origin_city text,
  add column if not exists origin_lat double precision,
  add column if not exists origin_lng double precision,
  add column if not exists origin_country text,
  add column if not exists travel_scope text,
  add column if not exists legs jsonb;

alter table public.trips
  drop constraint if exists trips_travel_scope_check;

alter table public.trips
  add constraint trips_travel_scope_check
  check (travel_scope is null or travel_scope in ('local', 'domestic', 'international'));

comment on column public.trips.travel_scope is
  'Derived: local (same metro as home), domestic (same country), international. Not the plan style (stay-local / multi-city).';

comment on column public.trips.legs is
  'How you get between home and each stop: mode, gateway airport, short note. Null until suggested or overridden. Local trips store an empty array.';

-- Add the context a Book click was missing: trip type, page, and destination.
-- Also allow insurance clicks. The old check only allowed flight, hotel, tour, and car.
-- Run once in the Supabase SQL editor. Safe to run again.

alter table public.affiliate_clicks
  add column if not exists trip_type text,
  add column if not exists page text,
  add column if not exists destination text;

-- Drop whichever check currently limits item_type, then allow insurance.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.affiliate_clicks'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%item_type%'
  loop
    execute format('alter table public.affiliate_clicks drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.affiliate_clicks
  add constraint affiliate_clicks_item_type_check
  check (item_type in ('flight', 'hotel', 'tour', 'car', 'insurance'));

comment on column public.affiliate_clicks.trip_type is
  'single, multi-city, multi-country, or stay-local.';
comment on column public.affiliate_clicks.page is
  'Path the click happened on, such as /my-trip/{id}.';
comment on column public.affiliate_clicks.destination is
  'Place sent to the partner search.';

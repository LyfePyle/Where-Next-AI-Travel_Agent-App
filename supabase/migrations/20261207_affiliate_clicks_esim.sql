-- Allow eSIM clicks (Airalo) in the affiliate click log.
-- Run once in the Supabase SQL editor. Safe to run again.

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
  check (item_type in ('flight', 'hotel', 'tour', 'car', 'insurance', 'esim'));

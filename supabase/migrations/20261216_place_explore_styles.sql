-- Shared explore style per city. One row is reused by every trip and every user.
-- Run once in the Supabase SQL editor. The server writes it with the service role.

create table if not exists public.place_explore_styles (
  place_key text primary key,
  city text not null,
  country text not null,
  explore_style text not null check (explore_style in ('city_walk', 'town_stroll', 'day_outing', 'none')),
  created_at timestamptz not null default now()
);

alter table public.place_explore_styles enable row level security;

drop policy if exists "place_explore_styles_read" on public.place_explore_styles;
create policy "place_explore_styles_read"
  on public.place_explore_styles
  for select
  to authenticated
  using (true);

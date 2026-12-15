-- Things to do: shared city suggestions, per-user generation cap, and a checklist per stop.
-- Run once in the Supabase SQL editor.

create table if not exists public.place_thing_suggestions (
  place_key text primary key,
  city text not null,
  country text not null,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.place_thing_suggestions enable row level security;

drop policy if exists "place_thing_suggestions_read" on public.place_thing_suggestions;
create policy "place_thing_suggestions_read"
  on public.place_thing_suggestions
  for select
  to authenticated
  using (true);

create table if not exists public.place_suggestion_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  place_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists place_suggestion_generations_user_day_idx
  on public.place_suggestion_generations (user_id, created_at desc);

alter table public.place_suggestion_generations enable row level security;

-- No client policies. The server writes this log with the service role,
-- which bypasses RLS. Signed-in users cannot read or change the counter.

create table if not exists public.trip_things (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  stop_id text not null,
  title text not null,
  done boolean not null default false,
  details jsonb,
  source text not null default 'custom' check (source in ('suggestion', 'custom')),
  book_ahead boolean not null default false,
  day_index integer,
  block_id text,
  itinerary_day_id uuid references public.trip_itinerary_days(id) on delete set null,
  time_of_day text check (time_of_day is null or time_of_day in ('morning', 'afternoon', 'evening')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trip_things_trip_idx
  on public.trip_things (trip_id, stop_id);

alter table public.trip_things enable row level security;

drop policy if exists "trip_things_select_own" on public.trip_things;
create policy "trip_things_select_own"
  on public.trip_things for select
  using (
    exists (
      select 1 from public.trips t
      where t.id = trip_things.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trip_things_insert_own" on public.trip_things;
create policy "trip_things_insert_own"
  on public.trip_things for insert
  with check (
    exists (
      select 1 from public.trips t
      where t.id = trip_things.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trip_things_update_own" on public.trip_things;
create policy "trip_things_update_own"
  on public.trip_things for update
  using (
    exists (
      select 1 from public.trips t
      where t.id = trip_things.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "trip_things_delete_own" on public.trip_things;
create policy "trip_things_delete_own"
  on public.trip_things for delete
  using (
    exists (
      select 1 from public.trips t
      where t.id = trip_things.trip_id and t.user_id = auth.uid()
    )
  );

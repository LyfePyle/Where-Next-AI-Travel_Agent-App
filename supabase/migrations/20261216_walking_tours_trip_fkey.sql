-- walking_tours.trip_id currently points at saved_trips, so a tour for a
-- trip in public.trips cannot be saved on that column. Clear any ids that
-- are not in public.trips, then point the column at public.trips.
-- Safe to re-run once the new constraint is in place (the drop uses IF EXISTS).

update public.walking_tours
set trip_id = null
where trip_id is not null
  and not exists (
    select 1 from public.trips where trips.id = walking_tours.trip_id
  );

alter table public.walking_tours drop constraint if exists walking_tours_trip_id_fkey;

alter table public.walking_tours
  add constraint walking_tours_trip_id_fkey
  foreign key (trip_id) references public.trips(id) on delete set null;

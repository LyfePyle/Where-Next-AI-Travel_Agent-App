-- Bookings tab: status, checklist ticks, and confirmation files.
-- Run once in the Supabase SQL Editor before deploy.

create table if not exists public.trip_booking_status (
  trip_id uuid not null references public.trips(id) on delete cascade,
  item_key text not null check (char_length(item_key) between 1 and 160),
  status text not null default 'to_book' check (status in ('to_book', 'booked', 'done')),
  title text check (title is null or char_length(title) <= 120),
  day_label text check (day_label is null or char_length(day_label) <= 40),
  file_name text,
  storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (trip_id, item_key)
);

create index if not exists trip_booking_status_trip_id_idx
  on public.trip_booking_status (trip_id);

alter table public.trip_booking_status enable row level security;

drop policy if exists "booking_status_select_own" on public.trip_booking_status;
create policy "booking_status_select_own" on public.trip_booking_status
  for select using (
    exists (
      select 1 from public.trips t
      where t.id = trip_booking_status.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "booking_status_insert_own" on public.trip_booking_status;
create policy "booking_status_insert_own" on public.trip_booking_status
  for insert with check (
    exists (
      select 1 from public.trips t
      where t.id = trip_booking_status.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "booking_status_update_own" on public.trip_booking_status;
create policy "booking_status_update_own" on public.trip_booking_status
  for update using (
    exists (
      select 1 from public.trips t
      where t.id = trip_booking_status.trip_id and t.user_id = auth.uid()
    )
  );

drop policy if exists "booking_status_delete_own" on public.trip_booking_status;
create policy "booking_status_delete_own" on public.trip_booking_status
  for delete using (
    exists (
      select 1 from public.trips t
      where t.id = trip_booking_status.trip_id and t.user_id = auth.uid()
    )
  );

comment on table public.trip_booking_status is
  'Per-trip booking rows, custom rows (item_key custom:{uuid}), and prep checklist ticks.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trip-documents',
  'trip-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "trip_documents_select_own" on storage.objects;
create policy "trip_documents_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'trip-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trip_documents_insert_own" on storage.objects;
create policy "trip_documents_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'trip-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trip_documents_update_own" on storage.objects;
create policy "trip_documents_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'trip-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "trip_documents_delete_own" on storage.objects;
create policy "trip_documents_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'trip-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

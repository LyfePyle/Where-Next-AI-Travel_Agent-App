-- Saved trip-suggestion cards, keyed by the search that produced them.
-- Reload, back, and shared links read this row instead of calling the model again.
-- Rows older than 7 days are ignored so weather and prices can refresh.
-- Run once in the Supabase SQL editor. The server reads and writes with the service role.

create table if not exists public.suggestion_cache (
  cache_key text primary key,
  suggestions jsonb not null default '[]'::jsonb,
  compare_summary jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.suggestion_cache enable row level security;

-- No client policies. The server uses the service role, which bypasses RLS.

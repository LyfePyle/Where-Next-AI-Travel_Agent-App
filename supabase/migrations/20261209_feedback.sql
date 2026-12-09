-- Tester feedback. Run once in the Supabase SQL Editor.
-- Additive: safe to run twice. Does not touch trips or profiles.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  message text not null,
  rating smallint,
  page_url text,
  screen_width integer,
  screen_height integer,
  user_id uuid references auth.users(id) on delete set null,
  email text
);

alter table public.feedback
  drop constraint if exists feedback_rating_check;

alter table public.feedback
  add constraint feedback_rating_check
  check (rating is null or rating between 1 and 5);

alter table public.feedback enable row level security;

drop policy if exists feedback_insert on public.feedback;

-- Guests send a row with no user. Signed-in people can only attach their own id.
create policy feedback_insert
  on public.feedback for insert
  to anon, authenticated
  with check (user_id is null or auth.uid() = user_id);

revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;

alter table public.feedback
  drop constraint if exists feedback_message_length_check;

alter table public.feedback
  add constraint feedback_message_length_check
  check (char_length(message) between 1 and 5000);

comment on table public.feedback is
  'Notes from the Feedback button: what happened, an optional 1-5 rating, the page, and the screen size.';

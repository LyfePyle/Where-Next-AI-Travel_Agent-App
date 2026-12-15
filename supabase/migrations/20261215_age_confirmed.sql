-- Run once in the Supabase SQL editor.
--
-- This file only ADDS profiles.age_confirmed_at.
-- It does not replace public.handle_new_user() and it does not touch the
-- auth.users trigger. Email signup stores age_confirmed on the auth user;
-- the app writes age_confirmed_at the first time that person signs in.
-- Google and older accounts confirm once on /auth/confirm-age.

alter table public.profiles
  add column if not exists age_confirmed_at timestamptz;

comment on column public.profiles.age_confirmed_at is
  'When the person confirmed they are 18 or older. No birthdate is stored.';

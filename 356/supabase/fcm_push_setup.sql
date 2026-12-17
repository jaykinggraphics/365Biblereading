-- Native Firebase Cloud Messaging device registrations for 365 Daily Word.
-- Run once in the Supabase SQL Editor before deploying the updated broadcast-push function.

create table if not exists public.daily_word_fcm_tokens (
  id uuid primary key default gen_random_uuid(),
  fcm_token text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  user_agent text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.daily_word_fcm_tokens enable row level security;

drop policy if exists "Devices can register FCM tokens" on public.daily_word_fcm_tokens;
create policy "Devices can register FCM tokens"
on public.daily_word_fcm_tokens for insert to anon, authenticated
with check (true);

drop policy if exists "Devices can refresh FCM tokens" on public.daily_word_fcm_tokens;
create policy "Devices can refresh FCM tokens"
on public.daily_word_fcm_tokens for update to anon, authenticated
using (true) with check (true);

drop policy if exists "Active admins can view FCM tokens" on public.daily_word_fcm_tokens;
create policy "Active admins can view FCM tokens"
on public.daily_word_fcm_tokens for select to authenticated
using (exists (
  select 1 from public.daily_word_admins a
  where a.user_id = auth.uid() and a.active = true
));

create index if not exists daily_word_fcm_tokens_enabled_idx
on public.daily_word_fcm_tokens(enabled) where enabled = true;

-- DAILY WORD ADMINISTRATION SETUP
-- Run this in Supabase SQL Editor after creating the two administrator Auth users.
-- Replace the two UUID placeholders with the Auth user IDs. Do not put passwords here.

create table if not exists public.daily_word_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','admin')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists daily_word_one_super_admin
  on public.daily_word_admins ((role)) where role = 'super_admin';
create unique index if not exists daily_word_one_admin
  on public.daily_word_admins ((role)) where role = 'admin';

alter table public.daily_word_admins enable row level security;
drop policy if exists "Admins can read own admin record" on public.daily_word_admins;
create policy "Admins can read own admin record" on public.daily_word_admins
for select to authenticated using (user_id = auth.uid());

create or replace function public.is_daily_word_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.daily_word_admins
    where user_id = auth.uid() and active = true
  );
$$;

create or replace function public.is_daily_word_super_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.daily_word_admins
    where user_id = auth.uid() and active = true and role = 'super_admin'
  );
$$;

-- Admin-only read access for platform administration. Existing member policies remain intact.
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','attendance','reading_progress','notes','quiz_attempts',
    'reflections','reflection_likes','daily_verse_likes',
    'daily_verse_comments','daily_verse_comment_likes','daily_verse_shares',
    'daily_verse_artworks'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "Daily Word admins read %I" on public.%I', t, t);
      execute format('create policy "Daily Word admins read %I" on public.%I for select to authenticated using (public.is_daily_word_admin())', t, t);
    end if;
  end loop;
end $$;

-- Admin-only management for comments and public reflection visibility/moderation.
drop policy if exists "Daily Word admins delete verse comments" on public.daily_verse_comments;
create policy "Daily Word admins delete verse comments" on public.daily_verse_comments
for delete to authenticated using (public.is_daily_word_admin());

drop policy if exists "Daily Word admins update reflections" on public.reflections;
create policy "Daily Word admins update reflections" on public.reflections
for update to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

drop policy if exists "Daily Word admins update profiles" on public.profiles;
create policy "Daily Word admins update profiles" on public.profiles
for update to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

create table if not exists public.daily_verse_overrides (
  verse_date date primary key,
  reference text not null,
  verse_text text not null,
  version text not null default 'NKJV',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.daily_verse_overrides enable row level security;
drop policy if exists "Admins manage daily verse overrides" on public.daily_verse_overrides;
create policy "Admins manage daily verse overrides" on public.daily_verse_overrides
for all to authenticated using (public.is_daily_word_admin())
with check (public.is_daily_word_admin());
drop policy if exists "Public can read daily verse overrides" on public.daily_verse_overrides;
create policy "Public can read daily verse overrides" on public.daily_verse_overrides
for select to anon, authenticated using (true);

-- Create the two Auth users privately in Supabase Dashboard > Authentication > Users,
-- then insert their UUIDs here. Never add a public sign-up route to the admin app.
-- insert into public.daily_word_admins(user_id, role) values
-- ('SUPER_ADMIN_AUTH_UUID','super_admin'),
-- ('ADMIN_AUTH_UUID','admin');

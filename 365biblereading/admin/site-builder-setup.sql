-- DAILY WORD — VISUAL SITE EDITOR SETUP
-- Run once in Supabase SQL Editor, AFTER setup.sql and homepage-image-setup.sql
-- (it reuses public.is_daily_word_admin() and the 'daily-word-site-assets' bucket).

-- Published page content (read by the public site).
create table if not exists public.site_pages (
  page_key text primary key,
  title text not null default '',
  url text,
  is_custom boolean not null default false,
  html text,
  css text not null default '',
  styles jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  published_at timestamptz not null default now(),
  published_by uuid references auth.users(id) on delete set null
);

-- Work-in-progress drafts (admins only).
create table if not exists public.site_page_drafts (
  page_key text primary key,
  title text not null default '',
  url text,
  is_custom boolean not null default false,
  html text,
  css text not null default '',
  styles jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  updated_by_email text
);

-- Every publish is kept so any earlier version can be restored.
create table if not exists public.site_page_revisions (
  id bigserial primary key,
  page_key text not null,
  html text,
  css text not null default '',
  styles jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_by_email text
);
create index if not exists site_page_revisions_page_idx on public.site_page_revisions (page_key, created_at desc);

-- Site-wide colours and fonts.
create table if not exists public.site_global (
  id int primary key default 1 check (id = 1),
  vars jsonb not null default '{}'::jsonb,
  fonts jsonb not null default '{}'::jsonb,
  css text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.site_global (id) values (1) on conflict (id) do nothing;

-- "Someone else is editing this page" warnings.
create table if not exists public.site_page_locks (
  page_key text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text,
  heartbeat_at timestamptz not null default now()
);

alter table public.site_pages enable row level security;
alter table public.site_page_drafts enable row level security;
alter table public.site_page_revisions enable row level security;
alter table public.site_global enable row level security;
alter table public.site_page_locks enable row level security;

drop policy if exists "Public reads published pages" on public.site_pages;
create policy "Public reads published pages" on public.site_pages
for select to anon, authenticated using (true);
drop policy if exists "Admins manage published pages" on public.site_pages;
create policy "Admins manage published pages" on public.site_pages
for all to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

drop policy if exists "Public reads global styles" on public.site_global;
create policy "Public reads global styles" on public.site_global
for select to anon, authenticated using (true);
drop policy if exists "Admins manage global styles" on public.site_global;
create policy "Admins manage global styles" on public.site_global
for all to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

drop policy if exists "Admins manage drafts" on public.site_page_drafts;
create policy "Admins manage drafts" on public.site_page_drafts
for all to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

drop policy if exists "Admins read revisions" on public.site_page_revisions;
create policy "Admins read revisions" on public.site_page_revisions
for select to authenticated using (public.is_daily_word_admin());
drop policy if exists "Admins add revisions" on public.site_page_revisions;
create policy "Admins add revisions" on public.site_page_revisions
for insert to authenticated with check (public.is_daily_word_admin() and created_by = auth.uid());
-- Only the Super Admin may prune history.
drop policy if exists "Super admin deletes revisions" on public.site_page_revisions;
create policy "Super admin deletes revisions" on public.site_page_revisions
for delete to authenticated using (public.is_daily_word_super_admin());

drop policy if exists "Admins manage locks" on public.site_page_locks;
create policy "Admins manage locks" on public.site_page_locks
for all to authenticated using (public.is_daily_word_admin()) with check (public.is_daily_word_admin());

-- Allow SVG and GIF uploads in the media library as well as JPG/PNG/WEBP.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/svg+xml']
where id = 'daily-word-site-assets';

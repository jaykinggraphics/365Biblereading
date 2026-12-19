-- =========================================================
-- DAILY WORD — SITE STUDIO (VISUAL EDITOR + GRAPESJS PAGES)
-- Run once in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
--
-- What this sets up:
--   1. public.site_settings — stores draft_config and
--      published_config (theme colors, fonts, announcement bar,
--      homepage copy, section visibility, custom CSS).
--   2. public.custom_pages — stores GrapesJS drag-and-drop
--      pages (slug, title, HTML, CSS, editable gjs_data JSON,
--      draft/published status, show_in_nav toggle).
--   3. Safe public RPCs so visitors only ever read PUBLISHED
--      data while drafts stay private to active admins.
-- =========================================================

-- 1. Global site settings (draft vs published)
create table if not exists public.site_settings (
  id text primary key default 'global' check (id = 'global'),
  draft_config jsonb not null default '{}'::jsonb,
  published_config jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

insert into public.site_settings (id, draft_config, published_config)
values ('global', '{}'::jsonb, '{}'::jsonb)
on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "Active admins can read site settings" on public.site_settings;
create policy "Active admins can read site settings"
  on public.site_settings for select to authenticated
  using (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  );

drop policy if exists "Active admins can insert site settings" on public.site_settings;
create policy "Active admins can insert site settings"
  on public.site_settings for insert to authenticated
  with check (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  );

drop policy if exists "Active admins can update site settings" on public.site_settings;
create policy "Active admins can update site settings"
  on public.site_settings for update to authenticated
  using (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  )
  with check (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  );

-- Public read-only RPC returning ONLY published_config (draft stays private)
create or replace function public.get_published_site_config()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(
    (select s.published_config from public.site_settings s where s.id = 'global' limit 1),
    '{}'::jsonb
  );
$$;

grant execute on function public.get_published_site_config() to anon, authenticated;

-- 2. Custom GrapesJS pages
create table if not exists public.custom_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  description text not null default '',
  html_content text not null default '',
  css_content text not null default '',
  gjs_data jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'published')),
  show_in_nav boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists custom_pages_status_idx
  on public.custom_pages (status, updated_at desc);

alter table public.custom_pages enable row level security;

drop policy if exists "Public can read published custom pages" on public.custom_pages;
create policy "Public can read published custom pages"
  on public.custom_pages for select to anon, authenticated
  using (status = 'published');

drop policy if exists "Active admins can manage custom pages" on public.custom_pages;
create policy "Active admins can manage custom pages"
  on public.custom_pages for all to authenticated
  using (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  )
  with check (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  );

-- Public read RPC for a single published custom page
create or replace function public.get_published_custom_page(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p.id,
    'slug', p.slug,
    'title', p.title,
    'description', p.description,
    'html_content', p.html_content,
    'css_content', p.css_content,
    'show_in_nav', p.show_in_nav,
    'updated_at', p.updated_at,
    'published_at', p.published_at
  )
  from public.custom_pages p
  where p.slug = lower(btrim(coalesce(p_slug, '')))
    and p.status = 'published'
  limit 1;
$$;

grant execute on function public.get_published_custom_page(text) to anon, authenticated;

-- Public read RPC for navigation links to published pages
create or replace function public.get_published_nav_pages()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object('slug', p.slug, 'title', p.title)
      order by p.title
    ),
    '[]'::jsonb
  )
  from public.custom_pages p
  where p.status = 'published'
    and p.show_in_nav = true;
$$;

grant execute on function public.get_published_nav_pages() to anon, authenticated;

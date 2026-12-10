-- Daily Word: homepage hero image settings and public image storage
-- Run once in Supabase SQL Editor.

create table if not exists public.daily_word_site_settings (
  setting_key text primary key,
  setting_value text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.daily_word_site_settings enable row level security;

drop policy if exists "Public can read Daily Word site settings" on public.daily_word_site_settings;
create policy "Public can read Daily Word site settings"
on public.daily_word_site_settings for select
to anon, authenticated
using (true);

drop policy if exists "Admins can insert Daily Word site settings" on public.daily_word_site_settings;
create policy "Admins can insert Daily Word site settings"
on public.daily_word_site_settings for insert
to authenticated
with check (public.is_daily_word_admin());

drop policy if exists "Admins can update Daily Word site settings" on public.daily_word_site_settings;
create policy "Admins can update Daily Word site settings"
on public.daily_word_site_settings for update
to authenticated
using (public.is_daily_word_admin())
with check (public.is_daily_word_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('daily-word-site-assets', 'daily-word-site-assets', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public = true,
  file_size_limit = 8388608,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view Daily Word site images" on storage.objects;
create policy "Public can view Daily Word site images"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'daily-word-site-assets');

drop policy if exists "Admins can upload Daily Word site images" on storage.objects;
create policy "Admins can upload Daily Word site images"
on storage.objects for insert
to authenticated
with check (bucket_id = 'daily-word-site-assets' and public.is_daily_word_admin());

drop policy if exists "Admins can update Daily Word site images" on storage.objects;
create policy "Admins can update Daily Word site images"
on storage.objects for update
to authenticated
using (bucket_id = 'daily-word-site-assets' and public.is_daily_word_admin())
with check (bucket_id = 'daily-word-site-assets' and public.is_daily_word_admin());

drop policy if exists "Admins can delete Daily Word site images" on storage.objects;
create policy "Admins can delete Daily Word site images"
on storage.objects for delete
to authenticated
using (bucket_id = 'daily-word-site-assets' and public.is_daily_word_admin());

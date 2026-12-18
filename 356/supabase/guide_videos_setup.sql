-- Allow Daily Word tutorial videos (MP4, WebM, MOV up to 50 MB) alongside
-- website/guide images inside the `daily-word-site-assets` storage bucket.
-- Run once in the Supabase SQL Editor if video uploads fail with MIME type,
-- file size, or storage permission errors.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'daily-word-site-assets',
  'daily-word-site-assets',
  true,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update set
  public = true,
  file_size_limit = greatest(coalesce(storage.buckets.file_size_limit, 0), 52428800),
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ];

drop policy if exists "Active admins upload site assets" on storage.objects;
create policy "Active admins upload site assets"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'daily-word-site-assets'
  and exists (
    select 1 from public.daily_word_admins a
    where a.user_id = auth.uid() and a.active = true
  )
);

drop policy if exists "Active admins update site assets" on storage.objects;
create policy "Active admins update site assets"
on storage.objects for update to authenticated
using (
  bucket_id = 'daily-word-site-assets'
  and exists (
    select 1 from public.daily_word_admins a
    where a.user_id = auth.uid() and a.active = true
  )
)
with check (
  bucket_id = 'daily-word-site-assets'
  and exists (
    select 1 from public.daily_word_admins a
    where a.user_id = auth.uid() and a.active = true
  )
);

drop policy if exists "Public can view site assets" on storage.objects;
create policy "Public can view site assets"
on storage.objects for select to public
using (bucket_id = 'daily-word-site-assets');

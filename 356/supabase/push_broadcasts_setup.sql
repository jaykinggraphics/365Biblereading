-- Daily Word Broadcast Notifications
-- Run once in Supabase SQL Editor after deploying broadcast-push.

create table if not exists public.daily_word_push_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  image_url text,
  click_action text not null default 'none' check (click_action in ('none','open')),
  target_url text not null default '/',
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft','scheduled','sending','sent','failed','cancelled')),
  sent_at timestamptz,
  sent_count integer not null default 0,
  failed_count integer not null default 0,
  error_message text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists daily_word_push_broadcasts_due_idx
  on public.daily_word_push_broadcasts(status, scheduled_at);

alter table public.daily_word_push_broadcasts enable row level security;

drop policy if exists "Active admins manage push broadcasts" on public.daily_word_push_broadcasts;
create policy "Active admins manage push broadcasts"
on public.daily_word_push_broadcasts for all to authenticated
using (exists (
  select 1 from public.daily_word_admins a
  where a.user_id = auth.uid() and a.active = true
))
with check (exists (
  select 1 from public.daily_word_admins a
  where a.user_id = auth.uid() and a.active = true
));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('push-broadcast-images', 'push-broadcast-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Active admins upload broadcast images" on storage.objects;
create policy "Active admins upload broadcast images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'push-broadcast-images'
  and exists (select 1 from public.daily_word_admins a where a.user_id = auth.uid() and a.active = true)
);

drop policy if exists "Active admins update broadcast images" on storage.objects;
create policy "Active admins update broadcast images"
on storage.objects for update to authenticated
using (
  bucket_id = 'push-broadcast-images'
  and exists (select 1 from public.daily_word_admins a where a.user_id = auth.uid() and a.active = true)
)
with check (
  bucket_id = 'push-broadcast-images'
  and exists (select 1 from public.daily_word_admins a where a.user_id = auth.uid() and a.active = true)
);

drop policy if exists "Public can view broadcast images" on storage.objects;
create policy "Public can view broadcast images"
on storage.objects for select to public
using (bucket_id = 'push-broadcast-images');

-- Enable the scheduler extensions in Supabase if they are not already enabled.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Store the same random secret in Supabase Vault and as the Edge Function secret PUSH_CRON_SECRET.
-- Replace the value below with a long random secret before running this block.
-- select vault.create_secret('REPLACE_WITH_LONG_RANDOM_SECRET', 'push_cron_secret');
-- Also store the project URL:
-- select vault.create_secret('https://rziqsnbvitjjhxqofvrb.supabase.co', 'project_url');

-- Add the two Vault secrets first, then run this file again to activate the scheduler:
-- select vault.create_secret('YOUR_LONG_RANDOM_SECRET', 'push_cron_secret');
-- select vault.create_secret('https://rziqsnbvitjjhxqofvrb.supabase.co', 'project_url');
-- Also add the same YOUR_LONG_RANDOM_SECRET as the Edge Function secret PUSH_CRON_SECRET.

do $$
begin
  if exists (select 1 from vault.decrypted_secrets where name = 'project_url')
     and exists (select 1 from vault.decrypted_secrets where name = 'push_cron_secret') then
    perform cron.unschedule(jobid)
      from cron.job
      where jobname = 'daily-word-process-push-broadcasts';

    perform cron.schedule(
      'daily-word-process-push-broadcasts',
      '* * * * *',
      $job$
        select net.http_post(
          url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
                 || '/functions/v1/broadcast-push',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-push-cron-secret',
            (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
          ),
          body := '{"action":"process_due"}'::jsonb
        );
      $job$
    );
  else
    raise notice 'Scheduler not activated. Add project_url and push_cron_secret to Supabase Vault, then run this SQL file again.';
  end if;
end
$$;

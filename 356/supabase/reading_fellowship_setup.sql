-- =========================================================
-- DAILY WORD — READING FELLOWSHIP (COMMUNITY PROGRESS)
-- Run once in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
--
-- Privacy guarantee:
--   • Only exposes username, avatar_url, days completed,
--     streak, completed_today, and cheer counts.
--   • Never exposes email, phone number, real name, or notes.
--   • Members can hide themselves anytime via Profile Settings
--     (profiles.show_on_leaderboard = false).
-- =========================================================

-- 1. Opt-out privacy column on profiles (visible by default)
alter table public.profiles
  add column if not exists show_on_leaderboard boolean not null default true;

-- 2. Helpful indexes for fast leaderboard calculation
create index if not exists reading_progress_completed_user_date_idx
  on public.reading_progress (user_id, study_date)
  where completed = true;

create index if not exists attendance_user_date_idx
  on public.attendance (user_id, study_date);

-- 3. Daily encouragement ("cheers") table
create table if not exists public.reading_cheers (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references auth.users(id) on delete cascade,
  to_user_id uuid not null references auth.users(id) on delete cascade,
  cheer_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  created_at timestamptz not null default now(),
  constraint reading_cheers_no_self check (from_user_id <> to_user_id),
  constraint reading_cheers_once_per_day unique (from_user_id, to_user_id, cheer_date)
);

create index if not exists reading_cheers_to_user_idx
  on public.reading_cheers (to_user_id, cheer_date);

alter table public.reading_cheers enable row level security;

drop policy if exists "Authenticated members can view cheers" on public.reading_cheers;
create policy "Authenticated members can view cheers"
  on public.reading_cheers for select to authenticated
  using (true);

drop policy if exists "Members can send cheers as themselves" on public.reading_cheers;
create policy "Members can send cheers as themselves"
  on public.reading_cheers for insert to authenticated
  with check (from_user_id = auth.uid() and to_user_id <> auth.uid());

drop policy if exists "Members can remove their own cheers" on public.reading_cheers;
create policy "Members can remove their own cheers"
  on public.reading_cheers for delete to authenticated
  using (from_user_id = auth.uid());

-- 4. Safe read RPC returning username + progress + streak + cheers
create or replace function public.get_reading_fellowship(
  p_plan_start date default date '2027-01-01',
  p_today date default ((now() at time zone 'Africa/Lagos')::date)
)
returns table (
  user_id uuid,
  username text,
  avatar_url text,
  days_completed integer,
  current_streak integer,
  completed_today boolean,
  cheers_count integer,
  cheers_received_today integer,
  cheered_by_me_today boolean,
  rank_position integer,
  is_self boolean,
  is_visible boolean
)
language sql
security definer
set search_path = public
as $$
  with viewer as (
    select
      auth.uid() as uid,
      lower(coalesce((select u.email from auth.users u where u.id = auth.uid()), '')) = 'joshuaiyanu249@gmail.com' as is_tester
  ),
  bounds as (
    select
      case
        when (select is_tester from viewer) then least(coalesce(p_plan_start, date '2026-01-01'), date '2027-01-01')
        else greatest(coalesce(p_plan_start, date '2027-01-01'), date '2027-01-01')
      end as plan_start,
      least(coalesce(p_today, (now() at time zone 'Africa/Lagos')::date), date '2027-12-31') as upper_date
  ),
  member_base as (
    select
      p.id,
      coalesce(nullif(btrim(p.username), ''), 'Reader') as username,
      nullif(btrim(coalesce(p.avatar_url, '')), '') as avatar_url,
      coalesce(p.show_on_leaderboard, true) as is_visible
    from public.profiles p
    where coalesce(p.show_on_leaderboard, true) = true
       or p.id = (select uid from viewer)
  ),
  activity_dates as (
    select distinct
      rp.user_id,
      rp.study_date::date as study_date
    from public.reading_progress rp, bounds b
    where rp.completed = true
      and rp.study_date::date >= b.plan_start
      and rp.study_date::date <= b.upper_date
    union
    select distinct
      a.user_id,
      a.study_date::date as study_date
    from public.attendance a, bounds b
    where a.study_date::date >= b.plan_start
      and a.study_date::date <= b.upper_date
  ),
  progress_stats as (
    select
      ad.user_id,
      count(*)::integer as days_completed
    from activity_dates ad
    group by ad.user_id
  ),
  today_flags as (
    select
      ad.user_id,
      bool_or(ad.study_date = p_today) as has_today,
      bool_or(ad.study_date = (p_today - 1)) as has_yesterday
    from activity_dates ad
    group by ad.user_id
  ),
  streak_groups as (
    select
      ad.user_id,
      ad.study_date,
      ad.study_date - (row_number() over (partition by ad.user_id order by ad.study_date))::integer as grp
    from activity_dates ad
  ),
  active_streaks as (
    select
      sg.user_id,
      count(*)::integer as streak_len,
      max(sg.study_date) as latest_date
    from streak_groups sg
    group by sg.user_id, sg.grp
  ),
  current_streak_stats as (
    select
      tf.user_id,
      coalesce(tf.has_today, false) as completed_today,
      case
        when coalesce(tf.has_today, false) then
          coalesce((select s.streak_len from active_streaks s where s.user_id = tf.user_id and s.latest_date = p_today limit 1), 0)
        when coalesce(tf.has_yesterday, false) then
          coalesce((select s.streak_len from active_streaks s where s.user_id = tf.user_id and s.latest_date = (p_today - 1) limit 1), 0)
        else 0
      end::integer as current_streak
    from today_flags tf
  ),
  cheer_stats as (
    select
      rc.to_user_id as user_id,
      count(*)::integer as cheers_count,
      count(*) filter (where rc.cheer_date = p_today)::integer as cheers_received_today,
      coalesce(bool_or(rc.cheer_date = p_today and rc.from_user_id = (select uid from viewer)), false) as cheered_by_me_today
    from public.reading_cheers rc
    group by rc.to_user_id
  ),
  combined as (
    select
      m.id as user_id,
      m.username,
      m.avatar_url,
      coalesce(ps.days_completed, 0) as days_completed,
      coalesce(cs.current_streak, 0) as current_streak,
      coalesce(cs.completed_today, false) as completed_today,
      coalesce(ch.cheers_count, 0) as cheers_count,
      coalesce(ch.cheers_received_today, 0) as cheers_received_today,
      coalesce(ch.cheered_by_me_today, false) as cheered_by_me_today,
      (m.id = (select uid from viewer)) as is_self,
      m.is_visible
    from member_base m
    left join progress_stats ps on ps.user_id = m.id
    left join current_streak_stats cs on cs.user_id = m.id
    left join cheer_stats ch on ch.user_id = m.id
  ),
  ranked as (
    select
      c.*,
      case
        when c.is_visible then
          row_number() over (
            partition by c.is_visible
            order by c.days_completed desc, c.current_streak desc, c.cheers_count desc, lower(c.username) asc
          )::integer
        else null
      end as rank_position
    from combined c
  )
  select
    r.user_id,
    r.username,
    r.avatar_url,
    r.days_completed,
    r.current_streak,
    r.completed_today,
    r.cheers_count,
    r.cheers_received_today,
    r.cheered_by_me_today,
    r.rank_position,
    r.is_self,
    r.is_visible
  from ranked r
  order by
    r.is_visible desc,
    r.rank_position asc nulls last,
    lower(r.username) asc;
$$;

-- 5. Atomic daily encouragement RPC (prevents duplicates, returns fresh counts)
create or replace function public.send_reading_cheer(
  p_target_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_inserted integer := 0;
  v_total integer := 0;
  v_today_count integer := 0;
begin
  if v_sender is null then
    raise exception 'Authentication required';
  end if;

  if p_target_user_id is null or p_target_user_id = v_sender then
    raise exception 'You cannot encourage yourself';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = p_target_user_id
      and coalesce(p.show_on_leaderboard, true) = true
  ) then
    raise exception 'This reader is not visible on the Reading Fellowship board';
  end if;

  insert into public.reading_cheers (from_user_id, to_user_id, cheer_date)
  values (v_sender, p_target_user_id, v_today)
  on conflict (from_user_id, to_user_id, cheer_date) do nothing;

  get diagnostics v_inserted = row_count;

  select
    count(*)::integer,
    count(*) filter (where cheer_date = v_today)::integer
  into v_total, v_today_count
  from public.reading_cheers
  where to_user_id = p_target_user_id;

  return jsonb_build_object(
    'ok', true,
    'already_cheered', (v_inserted = 0),
    'cheers_count', coalesce(v_total, 0),
    'cheers_received_today', coalesce(v_today_count, 0)
  );
end;
$$;

revoke all on function public.get_reading_fellowship(date, date) from public;
grant execute on function public.get_reading_fellowship(date, date) to authenticated;

revoke all on function public.send_reading_cheer(uuid) from public;
grant execute on function public.send_reading_cheer(uuid) to authenticated;

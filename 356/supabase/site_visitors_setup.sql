-- =========================================================
-- DAILY WORD — WEBSITE VISITORS ANALYTICS (DAY / MONTH / YEAR)
-- Run once in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
--
-- What this sets up:
--   1. public.site_daily_visits — one row per unique anonymous
--      visitor per day (Africa/Lagos), tracking page_views,
--      first_page, device_type, and optional user_id.
--   2. public.record_site_visit(...) — public RPC called silently
--      by the Daily Word website/app to record a visit (ignores /admin).
--   3. public.get_site_visitor_stats(p_year, p_month) — admin-only
--      RPC returning unique visitors & page views for:
--        • Today (Africa/Lagos)
--        • Selected Month (+ daily breakdown series)
--        • Selected Year (+ 12-month breakdown series)
--        • All-time totals
--        • Device breakdown & Top pages
-- =========================================================

create table if not exists public.site_daily_visits (
  id bigserial primary key,
  visit_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  visitor_id text not null check (char_length(btrim(visitor_id)) between 6 and 128),
  user_id uuid references auth.users(id) on delete set null,
  first_page text not null default '/',
  device_type text not null default 'desktop'
    check (device_type in ('mobile', 'tablet', 'desktop', 'android_app')),
  page_views integer not null default 1 check (page_views >= 1),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint site_daily_visits_unique_day_visitor unique (visit_date, visitor_id)
);

create index if not exists site_daily_visits_date_idx
  on public.site_daily_visits (visit_date desc);

create index if not exists site_daily_visits_visitor_idx
  on public.site_daily_visits (visitor_id);

create index if not exists site_daily_visits_page_idx
  on public.site_daily_visits (visit_date, first_page);

alter table public.site_daily_visits enable row level security;

drop policy if exists "Active admins can read site visits" on public.site_daily_visits;
create policy "Active admins can read site visits"
  on public.site_daily_visits for select to authenticated
  using (
    exists (
      select 1
      from public.daily_word_admins a
      where a.user_id = auth.uid()
        and a.active = true
    )
  );

-- Record a visit (unique per visitor_id per Africa/Lagos day; increments page_views)
create or replace function public.record_site_visit(
  p_visitor_id text,
  p_page text default '/',
  p_device_type text default 'desktop'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visitor_id text;
  v_page text;
  v_device text;
  v_today date;
  v_uid uuid;
begin
  v_visitor_id := left(btrim(coalesce(p_visitor_id, '')), 128);
  if char_length(v_visitor_id) < 6 then
    return;
  end if;

  v_page := left(btrim(coalesce(p_page, '/')), 180);
  if v_page = '' then
    v_page := '/';
  end if;
  if left(v_page, 1) <> '/' then
    v_page := '/' || v_page;
  end if;

  -- Never count admin workspace visits
  if v_page = '/admin' or v_page like '/admin/%' then
    return;
  end if;

  v_device := lower(btrim(coalesce(p_device_type, 'desktop')));
  if v_device not in ('mobile', 'tablet', 'desktop', 'android_app') then
    v_device := 'desktop';
  end if;

  v_today := (now() at time zone 'Africa/Lagos')::date;
  v_uid := auth.uid();

  insert into public.site_daily_visits (
    visit_date,
    visitor_id,
    user_id,
    first_page,
    device_type,
    page_views,
    first_seen_at,
    last_seen_at
  )
  values (
    v_today,
    v_visitor_id,
    v_uid,
    v_page,
    v_device,
    1,
    now(),
    now()
  )
  on conflict (visit_date, visitor_id) do update
  set
    page_views = public.site_daily_visits.page_views + 1,
    last_seen_at = now(),
    user_id = coalesce(public.site_daily_visits.user_id, excluded.user_id),
    device_type = case
      when excluded.device_type = 'android_app' then 'android_app'
      else public.site_daily_visits.device_type
    end;
end;
$$;

grant execute on function public.record_site_visit(text, text, text) to anon, authenticated;

-- Admin-only analytics RPC returning unique visitors & views per day, month, and year
create or replace function public.get_site_visitor_stats(
  p_year integer default null,
  p_month integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
  v_today date;
  v_year integer;
  v_month integer;
  v_month_start date;
  v_month_end date;
  v_year_start date;
  v_year_end date;
  v_result jsonb;
begin
  select exists (
    select 1
    from public.daily_word_admins a
    where a.user_id = auth.uid()
      and a.active = true
  ) into v_is_admin;

  if not coalesce(v_is_admin, false) then
    raise exception 'Not authorised to view visitor analytics.'
      using errcode = '42501';
  end if;

  v_today := (now() at time zone 'Africa/Lagos')::date;
  v_year := coalesce(p_year, extract(year from v_today)::integer);
  v_month := coalesce(p_month, extract(month from v_today)::integer);

  if v_year < 2020 or v_year > 2100 then
    v_year := extract(year from v_today)::integer;
  end if;
  if v_month < 1 or v_month > 12 then
    v_month := extract(month from v_today)::integer;
  end if;

  v_month_start := make_date(v_year, v_month, 1);
  v_month_end := (v_month_start + interval '1 month')::date;
  v_year_start := make_date(v_year, 1, 1);
  v_year_end := make_date(v_year + 1, 1, 1);

  select jsonb_build_object(
    'today_iso', to_char(v_today, 'YYYY-MM-DD'),
    'selected_year', v_year,
    'selected_month', v_month,
    'today_visitors', (
      select count(distinct visitor_id)::integer
      from public.site_daily_visits
      where visit_date = v_today
    ),
    'today_views', (
      select coalesce(sum(page_views), 0)::integer
      from public.site_daily_visits
      where visit_date = v_today
    ),
    'month_visitors', (
      select count(distinct visitor_id)::integer
      from public.site_daily_visits
      where visit_date >= v_month_start and visit_date < v_month_end
    ),
    'month_views', (
      select coalesce(sum(page_views), 0)::integer
      from public.site_daily_visits
      where visit_date >= v_month_start and visit_date < v_month_end
    ),
    'year_visitors', (
      select count(distinct visitor_id)::integer
      from public.site_daily_visits
      where visit_date >= v_year_start and visit_date < v_year_end
    ),
    'year_views', (
      select coalesce(sum(page_views), 0)::integer
      from public.site_daily_visits
      where visit_date >= v_year_start and visit_date < v_year_end
    ),
    'all_time_visitors', (
      select count(distinct visitor_id)::integer
      from public.site_daily_visits
    ),
    'all_time_views', (
      select coalesce(sum(page_views), 0)::integer
      from public.site_daily_visits
    ),
    'daily_series', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', to_char(d.dt, 'YYYY-MM-DD'),
          'day', extract(day from d.dt)::integer,
          'visitors', coalesce(s.visitors, 0),
          'views', coalesce(s.views, 0)
        ) order by d.dt
      ), '[]'::jsonb)
      from generate_series(v_month_start, (v_month_end - interval '1 day')::date, interval '1 day') as d(dt)
      left join (
        select
          visit_date,
          count(distinct visitor_id)::integer as visitors,
          coalesce(sum(page_views), 0)::integer as views
        from public.site_daily_visits
        where visit_date >= v_month_start and visit_date < v_month_end
        group by visit_date
      ) s on s.visit_date = d.dt::date
    ),
    'monthly_series', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'month', m.mo,
          'visitors', coalesce(s.visitors, 0),
          'views', coalesce(s.views, 0)
        ) order by m.mo
      ), '[]'::jsonb)
      from generate_series(1, 12) as m(mo)
      left join (
        select
          extract(month from visit_date)::integer as mo,
          count(distinct visitor_id)::integer as visitors,
          coalesce(sum(page_views), 0)::integer as views
        from public.site_daily_visits
        where visit_date >= v_year_start and visit_date < v_year_end
        group by extract(month from visit_date)::integer
      ) s on s.mo = m.mo
    ),
    'available_years', (
      select coalesce(jsonb_agg(y.yr order by y.yr desc), jsonb_build_array(v_year))
      from (
        select distinct extract(year from visit_date)::integer as yr
        from public.site_daily_visits
        union
        select extract(year from v_today)::integer
        union
        select v_year
      ) y
    ),
    'device_breakdown', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'device_type', s.device_type,
          'visitors', s.visitors,
          'views', s.views
        ) order by s.visitors desc, s.device_type
      ), '[]'::jsonb)
      from (
        select
          device_type,
          count(distinct visitor_id)::integer as visitors,
          coalesce(sum(page_views), 0)::integer as views
        from public.site_daily_visits
        where visit_date >= v_month_start and visit_date < v_month_end
        group by device_type
      ) s
    ),
    'top_pages', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'page', s.first_page,
          'visitors', s.visitors,
          'views', s.views
        ) order by s.visitors desc, s.views desc, s.first_page
      ), '[]'::jsonb)
      from (
        select
          first_page,
          count(distinct visitor_id)::integer as visitors,
          coalesce(sum(page_views), 0)::integer as views
        from public.site_daily_visits
        where visit_date >= v_month_start and visit_date < v_month_end
        group by first_page
        order by visitors desc, views desc
        limit 10
      ) s
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke execute on function public.get_site_visitor_stats(integer, integer) from public, anon;
grant execute on function public.get_site_visitor_stats(integer, integer) to authenticated;

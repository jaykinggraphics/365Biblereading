-- Daily Word: admin-managed quizzes and AI fallback content
create table if not exists public.daily_quizzes (
  quiz_date date primary key,
  chapter_reference text not null,
  questions jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  auto_generated boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint daily_quizzes_questions_array check (jsonb_typeof(questions) = 'array')
);
alter table public.daily_quizzes enable row level security;
drop policy if exists "Daily Word admins manage daily quizzes" on public.daily_quizzes;
create policy "Daily Word admins manage daily quizzes" on public.daily_quizzes
for all to authenticated using (public.is_daily_word_admin())
with check (public.is_daily_word_admin());
drop policy if exists "Everyone can read published daily quizzes" on public.daily_quizzes;
create policy "Everyone can read published daily quizzes" on public.daily_quizzes
for select to anon, authenticated using (published = true);
grant select on public.daily_quizzes to anon, authenticated;
grant insert, update, delete on public.daily_quizzes to authenticated;
alter table public.daily_studies add column if not exists auto_generated boolean not null default false;

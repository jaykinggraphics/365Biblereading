# Daily Word Admin

A separate administration application under `/admin/`. It does not modify the public member site.

## Current capabilities
- Private Supabase Auth login; no admin registration.
- Role registry with one `super_admin` and one `admin`.
- Overview counts for profiles, daily verse likes, comments and reflections.
- Member list, profile editing, email update and password-reset request.
- Daily verse override editor by date.
- Daily verse comment archive with comment-like totals and moderation.
- Public reflection review and visibility toggle.
- Platform reading progress and attendance totals, with optional member filtering.
- Date-filtered verse engagement: likes, shares, comments and comment-like totals.
- Private Bible study note review and quiz-attempt performance, with optional member UUID filtering.

## Setup sequence
1. Create the two administrator Auth users manually in Supabase Dashboard > Authentication > Users. Disable public registration for this admin route; do not add a signup page.
2. Run `setup.sql` in Supabase SQL Editor. Insert the two Auth UUIDs in the commented seed statement: one `super_admin`, one `admin`.
3. Deploy the Edge Function in `supabase/functions/admin-users/index.ts` as `admin-users`.
4. Configure Edge Function secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key must remain a server-side secret and must never be placed in browser code or committed to GitHub.
5. Review Supabase Auth email settings and configure the password-reset redirect to the member site's reset-password page. Set `PASSWORD_RESET_REDIRECT` if needed.
6. Deploy the existing Pages project. The admin entry will be at `/admin/`.

## Roles and protection
- Both roles can sign in and use routine admin screens.
- The Edge Function limits Auth user listing and permanent account deletion to the Super Admin.
- Only the Super Admin should be able to maintain the admin registry. Keep the two admin UUIDs private.
- Admin passwords are never readable. Use the password reset action instead.

## Important integration note
The verse editor saves date-specific records to `daily_verse_overrides`. The public homepage and dashboard currently calculate the verse from the reading plan. A separate member-site integration is still required before overrides appear on the public site. The current quiz questions are generated from the daily Bible chapter in `js/features/quiz.js`; there is not yet a stored question bank for administrators to edit. The new quiz screen therefore reports attempts and scores, not editable questions.

## Schema compatibility
The admin UI uses the table/column names found in the current repository code: `profiles`, `attendance`, `reading_progress`, `notes`, `quiz_attempts`, `reflections`, `reflection_likes`, `daily_verse_likes`, `daily_verse_comments`, `daily_verse_comment_likes`, `daily_verse_shares`, and `daily_verse_artworks`. Apply the SQL setup only after checking your existing policies and database backup. The setup adds admin read policies and does not replace member policies.

## Redesign + Bulk upload (Dec 2026)
- New grouped sidebar (Overview, Content, People, Insights) and a mobile slide-out menu.
- **Bulk upload** page: paste or load a JSON list to save many daily studies (each study's key verse is also that day's Verse of the Day) or daily quizzes in one go. Download the template on that page, fill it in, then press Check and Upload. Existing dates are overwritten. Rows are saved in batches of 25.
- Install: replace the site's `/admin/` folder with this one. It reads `../js/bible/reading-plan.js` from the main site, so keep it in the same project.

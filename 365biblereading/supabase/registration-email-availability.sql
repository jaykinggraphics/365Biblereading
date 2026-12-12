-- Daily Word registration availability check
-- Run this once in Supabase Dashboard → SQL Editor.
-- This checks Supabase Auth users without exposing the auth.users table directly.

CREATE OR REPLACE FUNCTION public.is_email_available(candidate_email text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT
    candidate_email IS NOT NULL
    AND btrim(candidate_email) <> ''
    AND NOT EXISTS (
      SELECT 1
      FROM auth.users AS existing_user
      WHERE lower(existing_user.email) = lower(btrim(candidate_email))
    );
$$;

REVOKE ALL ON FUNCTION public.is_email_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_email_available(text) TO anon, authenticated;

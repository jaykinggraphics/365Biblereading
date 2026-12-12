-- Daily Word account security fields
-- Run once in Supabase SQL Editor.
ALTER TABLE public.private_profiles
ADD COLUMN IF NOT EXISTS phone_number text;

-- Ensure members can read and update only their own private profile row.
ALTER TABLE public.private_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own private profile" ON public.private_profiles;
CREATE POLICY "Users can read their own private profile"
ON public.private_profiles FOR SELECT
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own private profile" ON public.private_profiles;
CREATE POLICY "Users can insert their own private profile"
ON public.private_profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own private profile" ON public.private_profiles;
CREATE POLICY "Users can update their own private profile"
ON public.private_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

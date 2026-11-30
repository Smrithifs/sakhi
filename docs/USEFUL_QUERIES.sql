-- =============================================================
-- Sakhi — Useful Supabase SQL Queries (placeholders only)
-- Run in Dashboard → SQL Editor. No real data/secrets here.
-- =============================================================

-- 1. Check that all app tables exist
SELECT t.name AS table_name, to_regclass('public.' || t.name) IS NOT NULL AS exists
FROM (VALUES ('profiles'), ('services'), ('bookings'), ('reviews'),
             ('emergency_contacts'), ('safety_events'), ('admin_users'),
             ('provider_verifications')) AS t(name);

-- 2. Verify RLS is enabled on every public table
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 3. List triggers on bookings and provider_verifications
SELECT event_object_table AS table_name, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE event_object_schema = 'public'
  AND event_object_table IN ('bookings', 'provider_verifications')
ORDER BY event_object_table, trigger_name;

-- 4. Row counts (demo data sanity check)
SELECT 'auth.users' AS what, count(*) FROM auth.users
UNION ALL SELECT 'profiles', count(*) FROM public.profiles
UNION ALL SELECT 'services', count(*) FROM public.services
UNION ALL SELECT 'bookings', count(*) FROM public.bookings
UNION ALL SELECT 'reviews', count(*) FROM public.reviews;

-- 5. Make yourself an admin (replace <your email>)
insert into public.admin_users (user_id)
select id from auth.users where email = '<your email>'
on conflict do nothing;

-- 6. Remove an admin
DELETE FROM public.admin_users
WHERE user_id = (SELECT id FROM auth.users WHERE email = '<email>');

-- 7. Manually confirm a user's email (replace <email>)
UPDATE auth.users SET email_confirmed_at = now() WHERE email = '<email>';

-- 8. Manually verify / unverify a provider (replace <provider uuid>)
UPDATE public.profiles SET is_verified = true  WHERE id = '<provider uuid>';
UPDATE public.profiles SET is_verified = false WHERE id = '<provider uuid>';

-- 9. List providers with their UUIDs (for verification/booking checks)
SELECT id, full_name, role, is_verified
FROM public.profiles
WHERE role = 'provider'
ORDER BY full_name;

-- 10. Check provider trust scores
SELECT provider_id, trust_score, tier, completed_bookings, review_count
FROM public.provider_trust_scores
ORDER BY trust_score DESC;

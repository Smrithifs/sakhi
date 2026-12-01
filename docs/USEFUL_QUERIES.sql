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

-- 11. Task 9 checks: also_booked function + recurrence columns exist
SELECT 'also_booked' AS object, to_regprocedure('public.also_booked(uuid,integer)') IS NOT NULL AS exists
UNION ALL
SELECT 'bookings.recurrence_group_id', EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND table_name='bookings' AND column_name='recurrence_group_id')
UNION ALL
SELECT 'bookings.recurrence_index', EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND table_name='bookings' AND column_name='recurrence_index')
UNION ALL
SELECT 'bookings.recurrence_total', EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND table_name='bookings' AND column_name='recurrence_total');

-- 12. List recurring booking series
SELECT recurrence_group_id,
       count(*) AS bookings,
       count(*) FILTER (WHERE status='pending')   AS pending,
       count(*) FILTER (WHERE status='confirmed') AS confirmed,
       count(*) FILTER (WHERE status='completed') AS completed,
       count(*) FILTER (WHERE status='cancelled') AS cancelled
FROM public.bookings
WHERE recurrence_group_id IS NOT NULL
GROUP BY recurrence_group_id
ORDER BY max(created_at) DESC;

-- 13. Task 10 checks: new tables/columns exist
SELECT 'service_packages', to_regclass('public.service_packages') IS NOT NULL
UNION ALL SELECT 'service_addons', to_regclass('public.service_addons') IS NOT NULL
UNION ALL SELECT 'provider_availability', to_regclass('public.provider_availability') IS NOT NULL
UNION ALL SELECT 'provider_time_off', to_regclass('public.provider_time_off') IS NOT NULL
UNION ALL SELECT 'bookings.package_id', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='package_id')
UNION ALL SELECT 'bookings.addon_ids', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='addon_ids')
UNION ALL SELECT 'bookings.price_breakdown', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='price_breakdown');

-- 14. List a provider's availability
SELECT weekday, slot FROM public.provider_availability
WHERE provider_id = '<provider uuid>' ORDER BY weekday, slot;

-- 15. Monthly earnings per provider (completed bookings)
SELECT provider_id,
       to_char(booking_date::date, 'YYYY-MM') AS month,
       sum(total_price) AS earnings,
       count(*) AS bookings
FROM public.bookings
WHERE status = 'completed'
GROUP BY provider_id, to_char(booking_date::date, 'YYYY-MM')
ORDER BY provider_id, month;

-- 16. Task 11 checks: tables/functions/columns exist
SELECT 'platform_settings', to_regclass('public.platform_settings') IS NOT NULL
UNION ALL SELECT 'provider_subscriptions', to_regclass('public.provider_subscriptions') IS NOT NULL
UNION ALL SELECT 'platform_payments', to_regclass('public.platform_payments') IS NOT NULL
UNION ALL SELECT 'provider_plan()', to_regprocedure('public.provider_plan(uuid)') IS NOT NULL
UNION ALL SELECT 'demo_upgrade_to_pro()', to_regprocedure('public.demo_upgrade_to_pro()') IS NOT NULL
UNION ALL SELECT 'bookings.platform_fee', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='platform_fee')
UNION ALL SELECT 'bookings.provider_net', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='bookings' AND column_name='provider_net')
UNION ALL SELECT 'services.featured_until', EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='services' AND column_name='featured_until');

-- 17. Platform revenue by month (admin view is function-gated; this shows raw view to postgres role)
SELECT * FROM public.platform_revenue_by_month ORDER BY month DESC;

-- 18. A provider's plan
SELECT provider_id, plan, expires_at FROM public.provider_subscriptions;
SELECT public.provider_plan('<provider uuid>') AS plan;

-- 19. Make a provider Pro manually (demo)
INSERT INTO public.provider_subscriptions (provider_id, plan, started_at, expires_at)
VALUES ('<provider uuid>', 'pro', now(), now() + interval '30 days')
ON CONFLICT (provider_id) DO UPDATE SET plan='pro', expires_at=EXCLUDED.expires_at;

-- 20. Read / reset platform settings
SELECT * FROM public.platform_settings;
UPDATE public.platform_settings SET fee_pct_single=3, fee_pct_recurring=1.5, fee_min=5, fee_max=29,
  commission_pct_free=12, commission_pct_pro=8, pro_price_monthly=299, boost_price_weekly=99 WHERE id=1;

-- 21. Task 12 lockdown checks: view must NOT be selectable by app roles
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' AND table_name='platform_revenue_by_month';
-- Expect: no rows for anon/authenticated.

-- 22. platform_settings must have no direct write path for app roles
SELECT grantee, privilege_type FROM information_schema.role_table_grants
WHERE table_schema='public' AND table_name='platform_settings'
  AND privilege_type IN ('INSERT','UPDATE','DELETE');
-- Expect: no rows for anon/authenticated.

-- 23. Verify fee trigger exists and booking fee columns populated
SELECT trigger_name FROM information_schema.triggers
WHERE event_object_schema='public' AND event_object_table='bookings'
  AND trigger_name IN ('trg_z_bookings_set_fees','trg_bookings_fees_immutable');
SELECT count(*) FILTER (WHERE platform_fee IS NOT NULL) AS with_fees, count(*) AS total
FROM public.bookings;

-- =============================================================
-- Sakhi — Table Grants (Permission Fix)
-- =============================================================
-- The live site returned "permission denied for table services".
-- Supabase grants table privileges to the anon/authenticated
-- roles explicitly; RLS still controls which ROWS are visible.
-- Safe to run multiple times (GRANT is idempotent).
-- Run AFTER complete_setup.sql.
-- =============================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.services, public.profiles, public.reviews TO anon, authenticated;
GRANT SELECT ON public.provider_rating_stats TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.bookings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reviews TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- ── Task 8 grants ──
GRANT SELECT, INSERT, UPDATE, DELETE ON public.emergency_contacts TO authenticated;
GRANT SELECT, INSERT ON public.safety_events TO authenticated;
-- admin_users intentionally has NO grant to authenticated:
-- is_admin() is SECURITY DEFINER and admins are managed via SQL Editor.
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.provider_verifications TO authenticated;
GRANT SELECT ON public.provider_trust_scores TO anon, authenticated;

-- ── Task 9 grants ──
GRANT EXECUTE ON FUNCTION public.also_booked(UUID, INTEGER) TO anon, authenticated;

-- ── Task 10 grants ──
GRANT SELECT ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO authenticated;

-- =============================================================
-- Sakhi — TASK 8 DEMO DATA (safety, trust, verification)
-- =============================================================
-- ⚠️  DEMO DATA ONLY.
-- 1. Stamps arrived_at/finished_at on the seeded completed bookings.
-- 2. Adds 2 providers with 'pending' verification rows (placeholder
--    document path — the admin UI handles missing files gracefully).
-- 3. Adds a few safety_events for the safety log.
-- Idempotent: fixed UUIDs + ON CONFLICT DO NOTHING.
-- Run AFTER seed_demo_data.sql. Remove via remove_demo_data.sql
-- (the task8 block at the bottom of that file).
-- =============================================================

BEGIN;

SET LOCAL session_replication_role = replica;

-- 1. Stamp check-in/check-out times on seeded completed bookings
UPDATE public.bookings SET arrived_at = booking_date::timestamptz + interval '30 minutes', finished_at = booking_date::timestamptz + interval '3 hours'
WHERE id IN (
  'd0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002',
  'd0000000-0000-4000-8000-000000000003','d0000000-0000-4000-8000-000000000004',
  'd0000000-0000-4000-8000-000000000005','d0000000-0000-4000-8000-000000000006',
  'd0000000-0000-4000-8000-000000000007','d0000000-0000-4000-8000-000000000008',
  'd0000000-0000-4000-8000-000000000009','d0000000-0000-4000-8000-000000000010'
) AND status = 'completed';

COMMIT;

-- 2. Pending verification rows for two demo providers
INSERT INTO public.provider_verifications (id, provider_id, id_type, document_path, status, submitted_at)
VALUES
  ('aa000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'aadhaar_card', 'demo/placeholder-aadhaar.pdf', 'pending', now() - interval '2 days'),
  ('aa000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000007', 'driving_licence', 'demo/placeholder-licence.pdf', 'pending', now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

-- 3. Safety events for the admin safety log
INSERT INTO public.safety_events (id, booking_id, user_id, event_type, created_at)
VALUES
  ('ee000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'check_in',  '2026-10-05 10:30:00+05:30'),
  ('ee000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'share_booking', '2026-10-05 10:35:00+05:30'),
  ('ee000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'check_in',  '2026-10-08 08:30:00+05:30'),
  ('ee000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'check_out', '2026-10-08 11:00:00+05:30'),
  ('ee000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000003', 'sos',       '2026-10-15 10:45:00+05:30')
ON CONFLICT (id) DO NOTHING;

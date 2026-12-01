-- =============================================================
-- Sakhi — TASK 9 DEMO DATA (recommendations support)
-- =============================================================
-- ⚠️  DEMO DATA ONLY.
-- Adds ~12 extra COMPLETED bookings from the 3 demo customers across
-- services in the same and neighbouring categories so the
-- "Customers also booked" recommendation has real co-occurrence data.
-- Idempotent: fixed UUIDs + ON CONFLICT DO NOTHING.
-- Run AFTER seed_demo_data.sql. Remove via remove_demo_data.sql.
-- No reviews added. Respects the no-double-booking index (completed
-- bookings don't conflict anyway).
-- =============================================================

BEGIN;

SET LOCAL session_replication_role = replica;

-- booking_id, customer, provider, service, date, time, address, price, paid
INSERT INTO public.bookings (
  id, customer_id, provider_id, service_id,
  booking_date, booking_time, address, total_price,
  status, payment_method, payment_status, created_at
)
VALUES
  -- Customer 1 co-books Cleaning + Cooking + Childcare services
  ('f9000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000002','2026-10-14','10:00 AM – 12:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',300,'completed','pay_now','paid','2026-10-11'),
  ('f9000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000007','c0000000-0000-4000-8000-000000000007','2026-10-16','8:00 AM – 10:00 AM','42, 12th Main, Indiranagar, Bengaluru 560038',600,'completed','pay_now','paid','2026-10-13'),
  ('f9000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000012','2026-10-19','2:00 PM – 4:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',750,'completed','pay_after_service','unpaid','2026-10-16'),
  ('f9000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000017','c0000000-0000-4000-8000-000000000017','2026-10-21','10:00 AM – 12:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',700,'completed','pay_now','paid','2026-10-18'),
  -- Customer 2 co-books Cooking + Tutoring + Beauty
  ('f9000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000008','c0000000-0000-4000-8000-000000000008','2026-10-09','4:00 PM – 6:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',700,'completed','pay_now','paid','2026-10-06'),
  ('f9000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000021','2026-10-13','4:00 PM – 6:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',500,'completed','pay_now','paid','2026-10-10'),
  ('f9000000-0000-4000-8000-000000000007','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000022','c0000000-0000-4000-8000-000000000022','2026-10-17','2:00 PM – 4:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',450,'completed','pay_after_service','unpaid','2026-10-14'),
  ('f9000000-0000-4000-8000-000000000008','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000026','c0000000-0000-4000-8000-000000000026','2026-10-20','10:00 AM – 12:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',800,'completed','pay_now','paid','2026-10-17'),
  ('f9000000-0000-4000-8000-000000000009','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000028','c0000000-0000-4000-8000-000000000028','2026-10-24','6:00 PM – 8:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',600,'completed','pay_now','paid','2026-10-21'),
  -- Customer 3 co-books Elderly Care + Yoga + Tutoring
  ('f9000000-0000-4000-8000-000000000010','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000019','c0000000-0000-4000-8000-000000000019','2026-10-15','10:00 AM – 12:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',950,'completed','pay_now','paid','2026-10-12'),
  ('f9000000-0000-4000-8000-000000000011','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000029','c0000000-0000-4000-8000-000000000029','2026-10-18','10:00 AM – 12:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',700,'completed','pay_after_service','unpaid','2026-10-15'),
  ('f9000000-0000-4000-8000-000000000012','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000023','c0000000-0000-4000-8000-000000000023','2026-10-22','4:00 PM – 6:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',800,'completed','pay_now','paid','2026-10-19'),
  ('f9000000-0000-4000-8000-000000000013','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000030','c0000000-0000-4000-8000-000000000030','2026-10-27','4:00 PM – 6:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',550,'completed','pay_now','paid','2026-10-24'),
  -- Shared neighbour-category bookings (Childcare + Cleaning overlap)
  ('f9000000-0000-4000-8000-000000000014','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000014','c0000000-0000-4000-8000-000000000014','2026-10-11','2:00 PM – 4:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',600,'completed','pay_now','paid','2026-10-08'),
  ('f9000000-0000-4000-8000-000000000015','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000013','c0000000-0000-4000-8000-000000000013','2026-10-20','2:00 PM – 4:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',750,'completed','pay_after_service','unpaid','2026-10-17')
ON CONFLICT (id) DO NOTHING;

COMMIT;

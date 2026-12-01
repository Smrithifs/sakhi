-- =============================================================
-- Sakhi — TASK 10 DEMO DATA (Packages, Add-ons, Availability, Earnings)
-- =============================================================
-- ⚠️  DEMO DATA ONLY.
-- Adds:
--   • 2 packages + 2-3 add-ons for 8 demo services
--   • Weekly availability for 5 demo providers (others stay unrestricted)
--   • 2 upcoming days off
--   • 20 completed bookings across the past 6 months (mixed paid/unpaid,
--     some with package_id & price_breakdown) for the earnings chart
-- Idempotent: fixed UUIDs + ON CONFLICT DO NOTHING.
-- Run AFTER seed_demo_data.sql. Remove via remove_demo_data.sql.
-- =============================================================

BEGIN;

SET LOCAL session_replication_role = replica;

-- 1. Service Packages (2 per service across 8 demo services = 16 packages)
INSERT INTO public.service_packages (id, service_id, name, description, price, duration_hours, is_active)
VALUES
  ('71000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','Deep Clean + Kitchen','Full 2BHK deep clean including kitchen degreasing and balcony wash',1200,3.5,true),
  ('71000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','Weekly Express Refresh','Dusting, mopping, and bathroom sanitisation for busy weekdays',650,2,true),
  ('71000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002','3BHK Bathroom & Floor Care','Intensive tile scrubbing and mirror polish for 3 bathrooms',950,3,true),
  ('71000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000002','Move-In Ready Clean','Complete empty-home sanitisation before shifting',1800,5,true),
  ('71000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000006','1-Month Tiffin Plan (20 Days)','Fresh home-style lunch & dinner prep, 5 days/week',7500,2,true),
  ('71000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006','Weekend Family Feast','3-course South & North Indian meal for up to 8 guests',1600,3.5,true),
  ('71000000-0000-4000-8000-000000000007','c0000000-0000-4000-8000-000000000011','Full-Day Nanny Care (8 hrs)','Engaging play, feeding, and nap supervision for toddlers',2400,8,true),
  ('71000000-0000-4000-8000-000000000008','c0000000-0000-4000-8000-000000000011','After-School Homework & Care','Pickup supervision, healthy snack prep, and homework help',1100,3,true),
  ('71000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-000000000016','Senior Companion Half-Day','Medication reminders, light walk, and meal assistance',1400,4,true),
  ('71000000-0000-4000-8000-000000000010','c0000000-0000-4000-8000-000000000016','Post-Surgery Recovery Care','Dedicated vitals monitoring and mobility support',2200,6,true),
  ('71000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000021','Monthly Tuition (8 Sessions)','Two 1.5-hr focused sessions per week with practice worksheets',3600,1.5,true),
  ('71000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000021','Exam Crash Revision (4 Days)','Intensive mock tests and doubt clearing before board exams',1900,2,true),
  ('71000000-0000-4000-8000-000000000013','c0000000-0000-4000-8000-000000000025','Festive Glow Facial + Hair Spa','Organic herbal facial with relaxing head massage at home',1500,2,true),
  ('71000000-0000-4000-8000-000000000014','c0000000-0000-4000-8000-000000000025','Bridal Saree Draping & Makeup','Traditional draping and soft-glam occasion makeup',2800,3,true),
  ('71000000-0000-4000-8000-000000000015','c0000000-0000-4000-8000-000000000028','Monthly Yoga Pack (12 Classes)','Guided pranayama, flexibility, and stress-relief sessions',4200,1,true),
  ('71000000-0000-4000-8000-000000000016','c0000000-0000-4000-8000-000000000028','Couples Morning Wellness','Private restorative yoga & meditation for two at home',950,1.5,true)
ON CONFLICT (id) DO NOTHING;

-- 2. Service Add-ons (2-3 per service across those 8 services = 18 add-ons)
INSERT INTO public.service_addons (id, service_id, name, price, is_active)
VALUES
  ('72000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','Fridge interior clean',200,true),
  ('72000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','Balcony & window grill wipe',150,true),
  ('72000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000001','Eco-friendly supplies kit',100,true),
  ('72000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000002','Hard-water stain descaling',180,true),
  ('72000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000002','Wardrobe exterior polish',120,true),
  ('72000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006','Extra chapati / phulka batch (20 pcs)',150,true),
  ('72000000-0000-4000-8000-000000000007','c0000000-0000-4000-8000-000000000006','Homemade millet sweet',250,true),
  ('72000000-0000-4000-8000-000000000008','c0000000-0000-4000-8000-000000000006','Post-cooking kitchen cleanup',120,true),
  ('72000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-000000000011','Fresh baby puree prep',150,true),
  ('72000000-0000-4000-8000-000000000010','c0000000-0000-4000-8000-000000000011','Kids toy sanitisation',120,true),
  ('72000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000016','BP & sugar log tracking',100,true),
  ('72000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000016','Warm oil foot massage',200,true),
  ('72000000-0000-4000-8000-000000000013','c0000000-0000-4000-8000-000000000021','Printed mock test booklet',150,true),
  ('72000000-0000-4000-8000-000000000014','c0000000-0000-4000-8000-000000000021','Weekly parent progress call',100,true),
  ('72000000-0000-4000-8000-000000000015','c0000000-0000-4000-8000-000000000025','Organic mehendi (both hands)',350,true),
  ('72000000-0000-4000-8000-000000000016','c0000000-0000-4000-8000-000000000025','Eyebrow & upper-lip threading',100,true),
  ('72000000-0000-4000-8000-000000000017','c0000000-0000-4000-8000-000000000028','Guided sound-bowl meditation (20m)',200,true),
  ('72000000-0000-4000-8000-000000000018','c0000000-0000-4000-8000-000000000028','Custom diet & breathing chart',150,true)
ON CONFLICT (id) DO NOTHING;

-- 3. Provider Availability (for 5 demo providers; others remain unrestricted)
INSERT INTO public.provider_availability (provider_id, weekday, slot)
VALUES
  -- Provider 0001 (Mon-Fri morning & afternoon)
  ('a0000000-0000-4000-8000-000000000001', 1, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000001', 1, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000001', 2, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000001', 2, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000001', 3, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000001', 3, '2:00 PM – 4:00 PM'),
  ('a0000000-0000-4000-8000-000000000001', 4, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000001', 4, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000001', 5, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000001', 5, '10:00 AM – 12:00 PM'),
  -- Provider 0002 (Tue-Sat afternoon)
  ('a0000000-0000-4000-8000-000000000002', 2, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000002', 3, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000002', 4, '2:00 PM – 4:00 PM'),
  ('a0000000-0000-4000-8000-000000000002', 5, '2:00 PM – 4:00 PM'),
  ('a0000000-0000-4000-8000-000000000002', 6, '10:00 AM – 12:00 PM'),
  -- Provider 0006 (Cooking: morning & evening daily except Sun)
  ('a0000000-0000-4000-8000-000000000006', 1, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000006', 1, '6:00 PM – 8:00 PM'),
  ('a0000000-0000-4000-8000-000000000006', 2, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000006', 3, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000006', 4, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000006', 5, '8:00 AM – 10:00 AM'),
  ('a0000000-0000-4000-8000-000000000006', 6, '10:00 AM – 12:00 PM'),
  -- Provider 0011 (Childcare: Mon-Fri 10am-4pm)
  ('a0000000-0000-4000-8000-000000000011', 1, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000011', 2, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000011', 3, '2:00 PM – 4:00 PM'),
  ('a0000000-0000-4000-8000-000000000011', 4, '10:00 AM – 12:00 PM'),
  ('a0000000-0000-4000-8000-000000000011', 5, '2:00 PM – 4:00 PM'),
  -- Provider 0021 (Tutoring: Mon-Sat evenings)
  ('a0000000-0000-4000-8000-000000000021', 1, '4:00 PM – 6:00 PM'),
  ('a0000000-0000-4000-8000-000000000021', 2, '4:00 PM – 6:00 PM'),
  ('a0000000-0000-4000-8000-000000000021', 3, '4:00 PM – 6:00 PM'),
  ('a0000000-0000-4000-8000-000000000021', 4, '6:00 PM – 8:00 PM'),
  ('a0000000-0000-4000-8000-000000000021', 5, '4:00 PM – 6:00 PM'),
  ('a0000000-0000-4000-8000-000000000021', 6, '10:00 AM – 12:00 PM')
ON CONFLICT (provider_id, weekday, slot) DO NOTHING;

-- 4. Provider Days Off (2 upcoming dates)
INSERT INTO public.provider_time_off (id, provider_id, off_date, reason)
VALUES
  ('73000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001',(CURRENT_DATE + 3),'Family function'),
  ('73000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000006',(CURRENT_DATE + 5),'Festival holiday')
ON CONFLICT (provider_id, off_date) DO NOTHING;

-- 5. 20 Completed Bookings spread across past 6 months for Earnings Chart
-- (No reviews added; mixed paid/unpaid; some with package_id & price_breakdown)
INSERT INTO public.bookings (
  id, customer_id, provider_id, service_id,
  booking_date, booking_time, address, total_price,
  status, payment_method, payment_status,
  package_id, addon_ids, price_breakdown, created_at
)
VALUES
  -- Provider 0001 (6 bookings over 6 months)
  ('74000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 155),'8:00 AM – 10:00 AM','42, 12th Main, Indiranagar, Bengaluru 560038',1200,'completed','pay_now','paid','71000000-0000-4000-8000-000000000001',NULL,'{"base_label":"Deep Clean + Kitchen","base_price":1200,"addons":[],"total":1200}'::jsonb,(CURRENT_DATE - 156)),
  ('74000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 125),'10:00 AM – 12:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',850,'completed','pay_now','paid','71000000-0000-4000-8000-000000000002',ARRAY['72000000-0000-4000-8000-000000000001']::uuid[],'{"base_label":"Weekly Express Refresh","base_price":650,"addons":[{"id":"72000000-0000-4000-8000-000000000001","name":"Fridge interior clean","price":200}],"total":850}'::jsonb,(CURRENT_DATE - 126)),
  ('74000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 92),'8:00 AM – 10:00 AM','27, CMH Road, Sadashivanagar, Bengaluru 560080',350,'completed','pay_after_service','unpaid',NULL,NULL,NULL,(CURRENT_DATE - 93)),
  ('74000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 55),'10:00 AM – 12:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',1350,'completed','pay_now','paid','71000000-0000-4000-8000-000000000001',ARRAY['72000000-0000-4000-8000-000000000002']::uuid[],'{"base_label":"Deep Clean + Kitchen","base_price":1200,"addons":[{"id":"72000000-0000-4000-8000-000000000002","name":"Balcony & window grill wipe","price":150}],"total":1350}'::jsonb,(CURRENT_DATE - 56)),
  ('74000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 28),'2:00 PM – 4:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',650,'completed','pay_now','paid','71000000-0000-4000-8000-000000000002',NULL,'{"base_label":"Weekly Express Refresh","base_price":650,"addons":[],"total":650}'::jsonb,(CURRENT_DATE - 29)),
  ('74000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',(CURRENT_DATE - 5),'8:00 AM – 10:00 AM','42, 12th Main, Indiranagar, Bengaluru 560038',1200,'completed','pay_after_service','unpaid','71000000-0000-4000-8000-000000000001',NULL,'{"base_label":"Deep Clean + Kitchen","base_price":1200,"addons":[],"total":1200}'::jsonb,(CURRENT_DATE - 6)),

  -- Provider 0006 (5 bookings over 6 months)
  ('74000000-0000-4000-8000-000000000007','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006',(CURRENT_DATE - 140),'8:00 AM – 10:00 AM','42, 12th Main, Indiranagar, Bengaluru 560038',1600,'completed','pay_now','paid','71000000-0000-4000-8000-000000000006',NULL,'{"base_label":"Weekend Family Feast","base_price":1600,"addons":[],"total":1600}'::jsonb,(CURRENT_DATE - 141)),
  ('74000000-0000-4000-8000-000000000008','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006',(CURRENT_DATE - 105),'6:00 PM – 8:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',700,'completed','pay_now','paid',NULL,NULL,NULL,(CURRENT_DATE - 106)),
  ('74000000-0000-4000-8000-000000000009','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006',(CURRENT_DATE - 68),'8:00 AM – 10:00 AM','27, CMH Road, Sadashivanagar, Bengaluru 560080',1850,'completed','pay_now','paid','71000000-0000-4000-8000-000000000006',ARRAY['72000000-0000-4000-8000-000000000007']::uuid[],'{"base_label":"Weekend Family Feast","base_price":1600,"addons":[{"id":"72000000-0000-4000-8000-000000000007","name":"Homemade millet sweet","price":250}],"total":1850}'::jsonb,(CURRENT_DATE - 69)),
  ('74000000-0000-4000-8000-000000000010','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006',(CURRENT_DATE - 33),'8:00 AM – 10:00 AM','42, 12th Main, Indiranagar, Bengaluru 560038',550,'completed','pay_after_service','unpaid',NULL,NULL,NULL,(CURRENT_DATE - 34)),
  ('74000000-0000-4000-8000-000000000011','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000006',(CURRENT_DATE - 8),'10:00 AM – 12:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',1600,'completed','pay_now','paid','71000000-0000-4000-8000-000000000006',NULL,'{"base_label":"Weekend Family Feast","base_price":1600,"addons":[],"total":1600}'::jsonb,(CURRENT_DATE - 9)),

  -- Provider 0011 (5 bookings)
  ('74000000-0000-4000-8000-000000000012','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000011',(CURRENT_DATE - 148),'10:00 AM – 12:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',1100,'completed','pay_now','paid','71000000-0000-4000-8000-000000000008',NULL,'{"base_label":"After-School Homework & Care","base_price":1100,"addons":[],"total":1100}'::jsonb,(CURRENT_DATE - 149)),
  ('74000000-0000-4000-8000-000000000013','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000011',(CURRENT_DATE - 110),'2:00 PM – 4:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',2400,'completed','pay_now','paid','71000000-0000-4000-8000-000000000007',NULL,'{"base_label":"Full-Day Nanny Care (8 hrs)","base_price":2400,"addons":[],"total":2400}'::jsonb,(CURRENT_DATE - 111)),
  ('74000000-0000-4000-8000-000000000014','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000011',(CURRENT_DATE - 75),'10:00 AM – 12:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',600,'completed','pay_after_service','unpaid',NULL,NULL,NULL,(CURRENT_DATE - 76)),
  ('74000000-0000-4000-8000-000000000015','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000011',(CURRENT_DATE - 40),'10:00 AM – 12:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',1250,'completed','pay_now','paid','71000000-0000-4000-8000-000000000008',ARRAY['72000000-0000-4000-8000-000000000009']::uuid[],'{"base_label":"After-School Homework & Care","base_price":1100,"addons":[{"id":"72000000-0000-4000-8000-000000000009","name":"Fresh baby puree prep","price":150}],"total":1250}'::jsonb,(CURRENT_DATE - 41)),
  ('74000000-0000-4000-8000-000000000016','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000011',(CURRENT_DATE - 12),'2:00 PM – 4:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',1100,'completed','pay_now','paid','71000000-0000-4000-8000-000000000008',NULL,'{"base_label":"After-School Homework & Care","base_price":1100,"addons":[],"total":1100}'::jsonb,(CURRENT_DATE - 13)),

  -- Provider 0021 (4 bookings)
  ('74000000-0000-4000-8000-000000000017','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000021',(CURRENT_DATE - 130),'4:00 PM – 6:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',1900,'completed','pay_now','paid','71000000-0000-4000-8000-000000000012',NULL,'{"base_label":"Exam Crash Revision (4 Days)","base_price":1900,"addons":[],"total":1900}'::jsonb,(CURRENT_DATE - 131)),
  ('74000000-0000-4000-8000-000000000018','b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000021',(CURRENT_DATE - 85),'6:00 PM – 8:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080',500,'completed','pay_after_service','unpaid',NULL,NULL,NULL,(CURRENT_DATE - 86)),
  ('74000000-0000-4000-8000-000000000019','b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000021',(CURRENT_DATE - 45),'4:00 PM – 6:00 PM','42, 12th Main, Indiranagar, Bengaluru 560038',3600,'completed','pay_now','paid','71000000-0000-4000-8000-000000000011',NULL,'{"base_label":"Monthly Tuition (8 Sessions)","base_price":3600,"addons":[],"total":3600}'::jsonb,(CURRENT_DATE - 46)),
  ('74000000-0000-4000-8000-000000000020','b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000021',(CURRENT_DATE - 10),'4:00 PM – 6:00 PM','18, 5th Cross, Malleshwaram, Bengaluru 560003',2050,'completed','pay_after_service','unpaid','71000000-0000-4000-8000-000000000012',ARRAY['72000000-0000-4000-8000-000000000013']::uuid[],'{"base_label":"Exam Crash Revision (4 Days)","base_price":1900,"addons":[{"id":"72000000-0000-4000-8000-000000000013","name":"Printed mock test booklet","price":150}],"total":2050}'::jsonb,(CURRENT_DATE - 11))
ON CONFLICT (id) DO NOTHING;

COMMIT;

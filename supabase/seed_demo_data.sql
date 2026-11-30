-- =============================================================
-- Sakhi — DEMO DATA SEED SCRIPT
-- =============================================================
-- ⚠️  DEMO DATA ONLY — not for production.
--
-- Creates demo login accounts, 30 services (restored from the
-- original pre-Supabase PROVIDERS array), completed bookings,
-- and reviews so the app looks populated out of the box.
--
-- Demo credentials (ALL demo accounts share this password):
--   demo.provider1@sakhi.demo … demo.provider30@sakhi.demo
--   demo.customer1@sakhi.demo  … demo.customer3@sakhi.demo
--   Password: Demo@12345
--
-- SAFE TO RE-RUN: all inserts use fixed UUIDs + ON CONFLICT
-- DO NOTHING. Remove everything with supabase/remove_demo_data.sql.
--
-- Run order: complete_setup.sql → grants.sql → seed_demo_data.sql
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- PART 1: Demo auth users (providers + customers)
-- Triggers create the matching public.profiles rows.
-- ─────────────────────────────────────────────────────────────
BEGIN;

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token,
  email_change, email_change_token_new, email_change_token_current,
  reauthentication_token, phone
)
VALUES
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider1@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Sunita Devi","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider2@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Kavitha R.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider3@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Pushpa Rani","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider4@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Meena Kumari","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider5@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Latha S.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider6@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Radha Bai","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider7@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Annapurna Devi","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider8@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Fatima Begum","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider9@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Saraswathi P.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000010', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider10@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Gomathi Ammal","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000011', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider11@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Mamta Gupta","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000012', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider12@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Lakshmi Nair","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000013', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider13@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Sumathy Pillai","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000014', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider14@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Parvathi A.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000015', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider15@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Deepa Menon","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000016', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider16@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Revathi G.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000017', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider17@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Kamala Bai","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000018', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider18@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Vasantha R.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000019', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider19@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Chandra Devi","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000020', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider20@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Sarojini K.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000021', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider21@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Priya Menon","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000022', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider22@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Geetha Rao","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000023', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider23@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Nandini Sharma","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000024', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider24@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Usha Krishnan","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000025', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider25@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Reshma S.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000026', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider26@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Shalini V.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000027', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider27@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Divya R.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000028', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider28@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Ananya Krishnan","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000029', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider29@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Bhavana S.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('a0000000-0000-4000-8000-000000000030', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.provider30@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Meghna T.","phone":"","role":"provider"}'::jsonb,
   '', '', '', '', '', ''),
  ('b0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.customer1@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Demo Customer 1","phone":"","role":"customer"}'::jsonb,
   '', '', '', '', '', ''),
  ('b0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.customer2@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Demo Customer 2","phone":"","role":"customer"}'::jsonb,
   '', '', '', '', '', ''),
  ('b0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo.customer3@sakhi.demo',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Demo Customer 3","phone":"","role":"customer"}'::jsonb,
   '', '', '', '', '', '')
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, provider_id, identity_data, provider, email,
  last_sign_in_at, created_at, updated_at
)
VALUES
  ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '{"sub":"a0000000-0000-4000-8000-000000000001","email":"demo.provider1@sakhi.demo"}'::jsonb, 'email', 'demo.provider1@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', '{"sub":"a0000000-0000-4000-8000-000000000002","email":"demo.provider2@sakhi.demo"}'::jsonb, 'email', 'demo.provider2@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', '{"sub":"a0000000-0000-4000-8000-000000000003","email":"demo.provider3@sakhi.demo"}'::jsonb, 'email', 'demo.provider3@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', '{"sub":"a0000000-0000-4000-8000-000000000004","email":"demo.provider4@sakhi.demo"}'::jsonb, 'email', 'demo.provider4@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000005', '{"sub":"a0000000-0000-4000-8000-000000000005","email":"demo.provider5@sakhi.demo"}'::jsonb, 'email', 'demo.provider5@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000006', '{"sub":"a0000000-0000-4000-8000-000000000006","email":"demo.provider6@sakhi.demo"}'::jsonb, 'email', 'demo.provider6@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007', '{"sub":"a0000000-0000-4000-8000-000000000007","email":"demo.provider7@sakhi.demo"}'::jsonb, 'email', 'demo.provider7@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000008', '{"sub":"a0000000-0000-4000-8000-000000000008","email":"demo.provider8@sakhi.demo"}'::jsonb, 'email', 'demo.provider8@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000009', '{"sub":"a0000000-0000-4000-8000-000000000009","email":"demo.provider9@sakhi.demo"}'::jsonb, 'email', 'demo.provider9@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000010', '{"sub":"a0000000-0000-4000-8000-000000000010","email":"demo.provider10@sakhi.demo"}'::jsonb, 'email', 'demo.provider10@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000011', '{"sub":"a0000000-0000-4000-8000-000000000011","email":"demo.provider11@sakhi.demo"}'::jsonb, 'email', 'demo.provider11@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000012', '{"sub":"a0000000-0000-4000-8000-000000000012","email":"demo.provider12@sakhi.demo"}'::jsonb, 'email', 'demo.provider12@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000013', '{"sub":"a0000000-0000-4000-8000-000000000013","email":"demo.provider13@sakhi.demo"}'::jsonb, 'email', 'demo.provider13@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000014', 'a0000000-0000-4000-8000-000000000014', 'a0000000-0000-4000-8000-000000000014', '{"sub":"a0000000-0000-4000-8000-000000000014","email":"demo.provider14@sakhi.demo"}'::jsonb, 'email', 'demo.provider14@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000015', 'a0000000-0000-4000-8000-000000000015', 'a0000000-0000-4000-8000-000000000015', '{"sub":"a0000000-0000-4000-8000-000000000015","email":"demo.provider15@sakhi.demo"}'::jsonb, 'email', 'demo.provider15@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000016', 'a0000000-0000-4000-8000-000000000016', 'a0000000-0000-4000-8000-000000000016', '{"sub":"a0000000-0000-4000-8000-000000000016","email":"demo.provider16@sakhi.demo"}'::jsonb, 'email', 'demo.provider16@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000017', 'a0000000-0000-4000-8000-000000000017', 'a0000000-0000-4000-8000-000000000017', '{"sub":"a0000000-0000-4000-8000-000000000017","email":"demo.provider17@sakhi.demo"}'::jsonb, 'email', 'demo.provider17@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000018', 'a0000000-0000-4000-8000-000000000018', 'a0000000-0000-4000-8000-000000000018', '{"sub":"a0000000-0000-4000-8000-000000000018","email":"demo.provider18@sakhi.demo"}'::jsonb, 'email', 'demo.provider18@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000019', 'a0000000-0000-4000-8000-000000000019', 'a0000000-0000-4000-8000-000000000019', '{"sub":"a0000000-0000-4000-8000-000000000019","email":"demo.provider19@sakhi.demo"}'::jsonb, 'email', 'demo.provider19@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000020', 'a0000000-0000-4000-8000-000000000020', 'a0000000-0000-4000-8000-000000000020', '{"sub":"a0000000-0000-4000-8000-000000000020","email":"demo.provider20@sakhi.demo"}'::jsonb, 'email', 'demo.provider20@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000021', '{"sub":"a0000000-0000-4000-8000-000000000021","email":"demo.provider21@sakhi.demo"}'::jsonb, 'email', 'demo.provider21@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000022', '{"sub":"a0000000-0000-4000-8000-000000000022","email":"demo.provider22@sakhi.demo"}'::jsonb, 'email', 'demo.provider22@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000023', 'a0000000-0000-4000-8000-000000000023', 'a0000000-0000-4000-8000-000000000023', '{"sub":"a0000000-0000-4000-8000-000000000023","email":"demo.provider23@sakhi.demo"}'::jsonb, 'email', 'demo.provider23@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000024', 'a0000000-0000-4000-8000-000000000024', 'a0000000-0000-4000-8000-000000000024', '{"sub":"a0000000-0000-4000-8000-000000000024","email":"demo.provider24@sakhi.demo"}'::jsonb, 'email', 'demo.provider24@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000025', 'a0000000-0000-4000-8000-000000000025', 'a0000000-0000-4000-8000-000000000025', '{"sub":"a0000000-0000-4000-8000-000000000025","email":"demo.provider25@sakhi.demo"}'::jsonb, 'email', 'demo.provider25@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000026', 'a0000000-0000-4000-8000-000000000026', 'a0000000-0000-4000-8000-000000000026', '{"sub":"a0000000-0000-4000-8000-000000000026","email":"demo.provider26@sakhi.demo"}'::jsonb, 'email', 'demo.provider26@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000027', 'a0000000-0000-4000-8000-000000000027', 'a0000000-0000-4000-8000-000000000027', '{"sub":"a0000000-0000-4000-8000-000000000027","email":"demo.provider27@sakhi.demo"}'::jsonb, 'email', 'demo.provider27@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000028', 'a0000000-0000-4000-8000-000000000028', 'a0000000-0000-4000-8000-000000000028', '{"sub":"a0000000-0000-4000-8000-000000000028","email":"demo.provider28@sakhi.demo"}'::jsonb, 'email', 'demo.provider28@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000029', 'a0000000-0000-4000-8000-000000000029', 'a0000000-0000-4000-8000-000000000029', '{"sub":"a0000000-0000-4000-8000-000000000029","email":"demo.provider29@sakhi.demo"}'::jsonb, 'email', 'demo.provider29@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000030', 'a0000000-0000-4000-8000-000000000030', 'a0000000-0000-4000-8000-000000000030', '{"sub":"a0000000-0000-4000-8000-000000000030","email":"demo.provider30@sakhi.demo"}'::jsonb, 'email', 'demo.provider30@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000101', 'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', '{"sub":"b0000000-0000-4000-8000-000000000001","email":"demo.customer1@sakhi.demo"}'::jsonb, 'email', 'demo.customer1@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000102', 'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', '{"sub":"b0000000-0000-4000-8000-000000000002","email":"demo.customer2@sakhi.demo"}'::jsonb, 'email', 'demo.customer2@sakhi.demo', now(), now(), now()),
  ('f0000000-0000-4000-8000-000000000103', 'b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', '{"sub":"b0000000-0000-4000-8000-000000000003","email":"demo.customer3@sakhi.demo"}'::jsonb, 'email', 'demo.customer3@sakhi.demo', now(), now(), now())
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ─────────────────────────────────────────────────────────────
-- PART 2: Fill in profile details created by the signup trigger
-- ─────────────────────────────────────────────────────────────
UPDATE public.profiles
SET full_name = 'Sunita Devi',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000001';

UPDATE public.profiles
SET full_name = 'Kavitha R.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000002';

UPDATE public.profiles
SET full_name = 'Pushpa Rani',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000003';

UPDATE public.profiles
SET full_name = 'Meena Kumari',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000004';

UPDATE public.profiles
SET full_name = 'Latha S.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = false
WHERE id = 'a0000000-0000-4000-8000-000000000005';

UPDATE public.profiles
SET full_name = 'Radha Bai',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000006';

UPDATE public.profiles
SET full_name = 'Annapurna Devi',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000007';

UPDATE public.profiles
SET full_name = 'Fatima Begum',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000008';

UPDATE public.profiles
SET full_name = 'Saraswathi P.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000009';

UPDATE public.profiles
SET full_name = 'Gomathi Ammal',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000010';

UPDATE public.profiles
SET full_name = 'Mamta Gupta',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = false
WHERE id = 'a0000000-0000-4000-8000-000000000011';

UPDATE public.profiles
SET full_name = 'Lakshmi Nair',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000012';

UPDATE public.profiles
SET full_name = 'Sumathy Pillai',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000013';

UPDATE public.profiles
SET full_name = 'Parvathi A.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000014';

UPDATE public.profiles
SET full_name = 'Deepa Menon',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000015';

UPDATE public.profiles
SET full_name = 'Revathi G.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = false
WHERE id = 'a0000000-0000-4000-8000-000000000016';

UPDATE public.profiles
SET full_name = 'Kamala Bai',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000017';

UPDATE public.profiles
SET full_name = 'Vasantha R.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000018';

UPDATE public.profiles
SET full_name = 'Chandra Devi',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000019';

UPDATE public.profiles
SET full_name = 'Sarojini K.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000020';

UPDATE public.profiles
SET full_name = 'Priya Menon',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000021';

UPDATE public.profiles
SET full_name = 'Geetha Rao',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000022';

UPDATE public.profiles
SET full_name = 'Nandini Sharma',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000023';

UPDATE public.profiles
SET full_name = 'Usha Krishnan',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = false
WHERE id = 'a0000000-0000-4000-8000-000000000024';

UPDATE public.profiles
SET full_name = 'Reshma S.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000025';

UPDATE public.profiles
SET full_name = 'Shalini V.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000026';

UPDATE public.profiles
SET full_name = 'Divya R.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000027';

UPDATE public.profiles
SET full_name = 'Ananya Krishnan',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000028';

UPDATE public.profiles
SET full_name = 'Bhavana S.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000029';

UPDATE public.profiles
SET full_name = 'Meghna T.',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'provider',
    is_verified = true
WHERE id = 'a0000000-0000-4000-8000-000000000030';

UPDATE public.profiles
SET full_name = 'Demo Customer 1',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'customer',
    is_verified = false
WHERE id = 'b0000000-0000-4000-8000-000000000001';

UPDATE public.profiles
SET full_name = 'Demo Customer 2',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'customer',
    is_verified = false
WHERE id = 'b0000000-0000-4000-8000-000000000002';

UPDATE public.profiles
SET full_name = 'Demo Customer 3',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = 'customer',
    is_verified = false
WHERE id = 'b0000000-0000-4000-8000-000000000003';

-- ─────────────────────────────────────────────────────────────
-- PART 3: Services, bookings & reviews
-- session_replication_role = replica disables the booking/review
-- validation triggers for this seed transaction ONLY.
-- ─────────────────────────────────────────────────────────────
BEGIN;

SET LOCAL session_replication_role = replica;

INSERT INTO public.services (
  id, provider_id, service_name, category, description,
  price, location, image_url, skills, is_active
)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Sunita Devi', 'Cleaning', 'Sunita specialises in deep home cleaning including kitchen degrease, bathroom scrub, floor mopping and dusting. She brings her own eco-friendly supplies and works with a systematic approach to leave your home spotless.',
   350, 'Indiranagar', NULL, 'Deep Cleaning Expert, Deep Clean, Kitchen, Bathroom, Eco Supplies', true),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Kavitha R.', 'Cleaning', 'Kavitha is a meticulous housekeeper who ensures every corner of your home is clean and organized. She specialises in regular weekly cleanups and maintains consistent quality.',
   300, 'Koramangala', NULL, 'Housekeeping Pro, Regular Cleanup, Organizing, Dusting, Mopping', true),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000003', 'Pushpa Rani', 'Cleaning', 'Pushpa handles all laundry, ironing, and general cleaning tasks efficiently. She is known for her speed and gentle handling of delicate fabrics.',
   280, 'JP Nagar', NULL, 'Laundry & Cleaning, Laundry, Ironing, Dry Clean Drop, Regular Clean', true),
  ('c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000004', 'Meena Kumari', 'Cleaning', 'Meena specialises in post-event deep cleaning. She quickly and thoroughly cleans up after parties, events, or gatherings leaving your space guest-ready again.',
   500, 'HSR Layout', NULL, 'Post-Party Cleaner, Event Cleanup, Deep Scrub, Waste Removal, Fast Turnaround', true),
  ('c0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000005', 'Latha S.', 'Cleaning', 'Latha excels at glass window cleaning and specialised floor polishing for marble, granite and tiles. She achieves a sparkling finish every time.',
   320, 'Whitefield', NULL, 'Window & Floor Expert, Window Cleaning, Floor Polish, Marble Care, Tiles', true),
  ('c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000006', 'Radha Bai', 'Cleaning', 'Radha is a dependable housemaid for daily chores including sweeping, mopping, washing vessels and general tidying up.',
   250, 'Marathahalli', NULL, 'General Housemaid, Daily Chores, Vessel Wash, Sweeping, Tidying', true),
  ('c0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007', 'Annapurna Devi', 'Cooking', 'Annapurna is a celebrated home chef specialising in authentic South Indian cuisine. From sambar and rasam to elaborate thalis and festive meals, her food tastes just like home.',
   600, 'Malleshwaram', NULL, 'Home Chef — South Indian, South Indian, Tiffin, Festive Meals, Thali', true),
  ('c0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000008', 'Fatima Begum', 'Cooking', 'Fatima''s dum biryani and Mughlai curries are legendary in her neighbourhood. She cooks for family occasions, tiffin services and regular meal preps.',
   700, 'Shivajinagar', NULL, 'Mughlai & Biryani Chef, Biryani, Mughlai, Kebabs, Tiffin', true),
  ('c0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000009', 'Saraswathi P.', 'Cooking', 'Saraswathi specialises in nutritious cooking tailored for diabetic, low-sodium or weight-loss diets. She creates delicious yet healthy meals using fresh seasonal ingredients.',
   550, 'Jayanagar', NULL, 'Healthy & Diabetic Cooking, Diabetic Diet, Low Cal, Millets, Salads', true),
  ('c0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000010', 'Gomathi Ammal', 'Cooking', 'Gomathi is an expert in traditional Tamil Brahmin vegetarian cuisine — kootu, poriyal, avial, and the authentic Tamil marriage sadhya.',
   580, 'Rajajinagar', NULL, 'Tamil Brahmin Cuisine, Tamil Brahmin, Vegetarian, Sadhya, Festival Food', true),
  ('c0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000011', 'Mamta Gupta', 'Cooking', 'Mamta brings the flavours of UP and Rajasthan — dal makhani, sabzis, rotis, and parathas fresh off the tawa every morning.',
   520, 'RT Nagar', NULL, 'North Indian Home Cook, North Indian, Rotis, Dals, Desserts', true),
  ('c0000000-0000-4000-8000-000000000012', 'a0000000-0000-4000-8000-000000000012', 'Lakshmi Nair', 'Childcare', 'Lakshmi holds a childcare certification and has experience with infants to pre-teens. She is trained in first aid and creates structured play-learning routines.',
   800, 'Indiranagar', NULL, 'Certified Nanny, Infant Care, First Aid, Play Learning, Bedtime Routine', true),
  ('c0000000-0000-4000-8000-000000000013', 'a0000000-0000-4000-8000-000000000013', 'Sumathy Pillai', 'Childcare', 'Sumathy has extensive experience caring for newborns and toddlers. She handles feeding, bathing, massaging, and maintains detailed care logs for parents.',
   750, 'Koramangala', NULL, 'Baby Care Specialist, Newborn, Massage, Feeding, Bathing', true),
  ('c0000000-0000-4000-8000-000000000014', 'a0000000-0000-4000-8000-000000000014', 'Parvathi A.', 'Childcare', 'Parvathi takes care of school-going children after school hours — homework help, snacks, supervised play, and ensuring a safe, fun environment until parents return.',
   600, 'HSR Layout', NULL, 'After-School Caretaker, Homework Help, Snack Prep, Supervised Play, Safety', true),
  ('c0000000-0000-4000-8000-000000000015', 'a0000000-0000-4000-8000-000000000015', 'Deepa Menon', 'Childcare', 'Deepa has specialised training in caring for children with autism, ADHD, and developmental needs. She uses structured ABA-inspired routines with warmth and patience.',
   900, 'Jayanagar', NULL, 'Special Needs Caretaker, Autism Support, ADHD, ABA Techniques, Structured Routine', true),
  ('c0000000-0000-4000-8000-000000000016', 'a0000000-0000-4000-8000-000000000016', 'Revathi G.', 'Childcare', 'Revathi focuses on age-appropriate sensory play, Montessori activities, and art for toddlers aged 1–4. She makes learning fun and engaging.',
   650, 'Whitefield', NULL, 'Toddler Play Guide, Montessori, Sensory Play, Art & Craft, Music', true),
  ('c0000000-0000-4000-8000-000000000017', 'a0000000-0000-4000-8000-000000000017', 'Kamala Bai', 'Elderly Care', 'Kamala provides compassionate companionship and daily living assistance to senior citizens. She helps with medications, meals, gentle walks and doctor visits.',
   700, 'Rajajinagar', NULL, 'Elder Companion & Helper, Companionship, Medication, Meal Help, Doctor Visits', true),
  ('c0000000-0000-4000-8000-000000000018', 'a0000000-0000-4000-8000-000000000018', 'Vasantha R.', 'Elderly Care', 'Vasantha is trained in post-operative care, wound dressing assistance, physiotherapy exercises, and monitoring vitals for recovering patients.',
   850, 'Manipal Hospital Area', NULL, 'Post-Surgery Care, Post-Op Care, Wound Dressing, Physio Assist, Vital Monitoring', true),
  ('c0000000-0000-4000-8000-000000000019', 'a0000000-0000-4000-8000-000000000019', 'Chandra Devi', 'Elderly Care', 'Chandra is one of Bangalore''s most experienced dementia and Alzheimer''s caregivers. She uses reality orientation, reminiscence therapy, and a calm, consistent routine.',
   950, 'Sadashivanagar', NULL, 'Dementia Caregiver, Dementia, Alzheimers, Reality Orientation, Compassion', true),
  ('c0000000-0000-4000-8000-000000000020', 'a0000000-0000-4000-8000-000000000020', 'Sarojini K.', 'Elderly Care', 'Sarojini teaches chair yoga and gentle stretching sessions tailored for senior citizens, improving mobility, balance, and mental well-being.',
   600, 'Malleshwaram', NULL, 'Yoga for Seniors, Chair Yoga, Breathing, Balance, Arthritis', true),
  ('c0000000-0000-4000-8000-000000000021', 'a0000000-0000-4000-8000-000000000021', 'Priya Menon', 'Tutoring', 'Priya holds an MSc in Mathematics and teaches CBSE/ICSE students from Class 6 to 12. Her students consistently score above 95% in board exams.',
   500, 'Koramangala', NULL, 'Maths & Science Tutor, Maths, Physics, Chemistry, CBSE/ICSE', true),
  ('c0000000-0000-4000-8000-000000000022', 'a0000000-0000-4000-8000-000000000022', 'Geetha Rao', 'Tutoring', 'Geetha is a language specialist who teaches English grammar, essay writing, spoken English, and Hindi for students and working professionals.',
   450, 'Jayanagar', NULL, 'English & Hindi Tutor, English Grammar, Essay Writing, Spoken English, Hindi', true),
  ('c0000000-0000-4000-8000-000000000023', 'a0000000-0000-4000-8000-000000000023', 'Nandini Sharma', 'Tutoring', 'Nandini is an IIT Bombay alumna coaching students for JEE Main, JEE Advanced and NEET. Her mentorship includes concept building, problem-solving strategy and mock tests.',
   800, 'Indiranagar', NULL, 'IIT-JEE / NEET Coaching, JEE Main, JEE Advanced, NEET, Problem Solving', true),
  ('c0000000-0000-4000-8000-000000000024', 'a0000000-0000-4000-8000-000000000024', 'Usha Krishnan', 'Tutoring', 'Usha works with young learners aged 5–10 using fun, activity-based teaching methods. She builds strong reading, writing and numeracy foundations.',
   400, 'RT Nagar', NULL, 'Primary School Tutor, Primary Maths, Reading, Writing, Activity Learning', true),
  ('c0000000-0000-4000-8000-000000000025', 'a0000000-0000-4000-8000-000000000025', 'Reshma S.', 'Beauty', 'Reshma is a celebrity bridal makeup artist trained in Mumbai. She specialises in HD airbrush makeup, traditional Kannadiga bridal looks, and party makeup.',
   2500, 'MG Road', NULL, 'Bridal Makeup Artist, Bridal Makeup, Airbrush, Party Look, Traditional', true),
  ('c0000000-0000-4000-8000-000000000026', 'a0000000-0000-4000-8000-000000000026', 'Shalini V.', 'Beauty', 'Shalini does home visits for haircuts, colouring, keratin treatment, head spa, and blow-dry. She uses only salon-grade, ammonia-free products.',
   800, 'Koramangala', NULL, 'Hair Stylist & Spa, Haircut, Colouring, Keratin, Head Spa', true),
  ('c0000000-0000-4000-8000-000000000027', 'a0000000-0000-4000-8000-000000000027', 'Divya R.', 'Beauty', 'Divya provides home waxing, threading, facials and manicure-pedicure services with hygienic single-use supplies every time.',
   400, 'HSR Layout', NULL, 'Waxing & Threading Expert, Waxing, Threading, Facial, Manicure', true),
  ('c0000000-0000-4000-8000-000000000028', 'a0000000-0000-4000-8000-000000000028', 'Ananya Krishnan', 'Yoga', 'Ananya is a certified Hatha and Vinyasa yoga instructor. She offers personalised morning sessions focusing on asanas, pranayama, and meditation for stress relief.',
   600, 'Sadashivanagar', NULL, 'Yoga & Pranayama, Hatha Yoga, Pranayama, Meditation, Stress Relief', true),
  ('c0000000-0000-4000-8000-000000000029', 'a0000000-0000-4000-8000-000000000029', 'Bhavana S.', 'Yoga', 'Bhavana specialises in yoga for pregnant women and new mothers. Her sessions improve flexibility, reduce back pain and prepare the body for childbirth.',
   700, 'Jayanagar', NULL, 'Pre/Post Natal Yoga, Prenatal Yoga, Postnatal, Pelvic Floor, Breathing', true),
  ('c0000000-0000-4000-8000-000000000030', 'a0000000-0000-4000-8000-000000000030', 'Meghna T.', 'Yoga', 'Meghna is a certified Zumba instructor who brings high-energy, fun dance-fitness sessions to your home. Suitable for all fitness levels.',
   550, 'Whitefield', NULL, 'Zumba & Fitness Coach, Zumba, Dance Fitness, HIIT, Flexibility', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.bookings (
  id, customer_id, provider_id, service_id,
  booking_date, booking_time, address,
  total_price, status, payment_method, payment_status, created_at
)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001',
   '2026-10-05', '10:00 AM – 12:00 PM', '42, 12th Main, Indiranagar, Bengaluru 560038',
   350, 'completed', 'pay_now', 'paid',
   '2026-10-05'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000007',
   '2026-10-08', '8:00 AM – 10:00 AM', '18, 5th Cross, Malleshwaram, Bengaluru 560003',
   600, 'completed', 'pay_now', 'paid',
   '2026-10-08'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000012', 'c0000000-0000-4000-8000-000000000012',
   '2026-10-12', '2:00 PM – 4:00 PM', '9, 100ft Road, Koramangala, Bengaluru 560095',
   800, 'completed', 'pay_after_service', 'unpaid',
   '2026-10-12'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000019', 'c0000000-0000-4000-8000-000000000019',
   '2026-10-15', '10:00 AM – 12:00 PM', '27, CMH Road, Sadashivanagar, Bengaluru 560080',
   950, 'completed', 'pay_now', 'paid',
   '2026-10-15'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000021', 'c0000000-0000-4000-8000-000000000021',
   '2026-10-18', '4:00 PM – 6:00 PM', '33, Defence Colony, Koramangala, Bengaluru 560084',
   500, 'completed', 'pay_now', 'paid',
   '2026-10-18'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000025', 'c0000000-0000-4000-8000-000000000025',
   '2026-10-22', '8:00 AM – 10:00 AM', '14, Brigade Road, MG Road, Bengaluru 560001',
   2500, 'completed', 'pay_after_service', 'unpaid',
   '2026-10-22'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000028', 'c0000000-0000-4000-8000-000000000028',
   '2026-10-26', '6:00 PM – 8:00 PM', '6, Lavelle Road, Sadashivanagar, Bengaluru 560001',
   600, 'completed', 'pay_now', 'paid',
   '2026-10-26'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000003',
   '2026-10-29', '10:00 AM – 12:00 PM', '51, JP Nagar 6th Phase, Bengaluru 560078',
   280, 'completed', 'pay_now', 'paid',
   '2026-10-29'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000015', 'c0000000-0000-4000-8000-000000000015',
   '2026-11-02', '2:00 PM – 4:00 PM', '22, 3rd Block, Jayanagar, Bengaluru 560041',
   900, 'completed', 'pay_after_service', 'unpaid',
   '2026-11-02'::date - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000030', 'c0000000-0000-4000-8000-000000000030',
   '2026-11-06', '4:00 PM – 6:00 PM', '8, ITPL Main Road, Whitefield, Bengaluru 560066',
   550, 'completed', 'pay_now', 'paid',
   '2026-11-06'::date - interval '3 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.reviews (
  id, booking_id, customer_id, provider_id, rating, comment, created_at
)
VALUES
  ('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
   5, 'Punctual and extremely thorough — the kitchen looks brand new!', now() - interval '1 days'),
  ('e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000007',
   5, 'Authentic sambar and rasam every single time. Highly recommended.', now() - interval '2 days'),
  ('e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000012',
   4, 'Caring and patient with our toddler. Great with routines.', now() - interval '3 days'),
  ('e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000019',
   5, 'Calm, professional and genuinely compassionate with my father.', now() - interval '4 days'),
  ('e0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000021',
   5, 'Explained every concept clearly. My son improved a lot in maths.', now() - interval '5 days'),
  ('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000025',
   4, 'Beautiful bridal makeup that lasted all day. Very professional.', now() - interval '6 days'),
  ('e0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000028',
   5, 'Gentle, effective sessions — I feel so much more flexible now.', now() - interval '7 days'),
  ('e0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003',
   4, 'Quick and efficient laundry and ironing. Very reliable.', now() - interval '8 days'),
  ('e0000000-0000-4000-8000-000000000009', 'd0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000015',
   4, 'Patient and skilled with our special-needs child. Wonderful person.', now() - interval '9 days'),
  ('e0000000-0000-4000-8000-000000000010', 'd0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000030',
   5, 'High-energy Zumba sessions that never feel like a workout!', now() - interval '10 days')
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- =============================================================
-- DONE. Verify with:
--   SELECT count(*) FROM public.services;   -- expect 30
--   SELECT count(*) FROM public.reviews;    -- expect 10
-- =============================================================

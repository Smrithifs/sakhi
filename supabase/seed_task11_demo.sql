-- =============================================================
-- Sakhi — TASK 11 DEMO DATA (business model)
-- =============================================================
-- ⚠️  DEMO DATA ONLY — fictional fees, no real money.
-- - 6 demo providers on active Pro, 2 with expired Pro
-- - 4 services boosted (featured_until in the future)
-- - platform_payments history for Pro plans + boosts
-- - backfills fee columns on existing demo bookings
-- Idempotent. Run AFTER task11_updates.sql + seed_demo_data.sql.
-- Cleanup via remove_demo_data.sql.
-- =============================================================

BEGIN;

SET LOCAL session_replication_role = replica;

-- ── Pro subscriptions: providers 1-6 active, 7-8 expired ──
INSERT INTO public.provider_subscriptions (provider_id, plan, started_at, expires_at) VALUES
  ('a0000000-0000-4000-8000-000000000001','pro', now() - interval '20 days', now() + interval '10 days'),
  ('a0000000-0000-4000-8000-000000000002','pro', now() - interval '15 days', now() + interval '15 days'),
  ('a0000000-0000-4000-8000-000000000003','pro', now() - interval '10 days', now() + interval '20 days'),
  ('a0000000-0000-4000-8000-000000000004','pro', now() - interval '5 days',  now() + interval '25 days'),
  ('a0000000-0000-4000-8000-000000000005','pro', now() - interval '25 days', now() + interval '5 days'),
  ('a0000000-0000-4000-8000-000000000006','pro', now() - interval '18 days', now() + interval '12 days'),
  ('a0000000-0000-4000-8000-000000000007','pro', now() - interval '60 days', now() - interval '30 days'),
  ('a0000000-0000-4000-8000-000000000008','pro', now() - interval '45 days', now() - interval '15 days')
ON CONFLICT (provider_id) DO UPDATE SET plan = EXCLUDED.plan, expires_at = EXCLUDED.expires_at;

-- ── Featured services (boosted): services 1,3,5,8 ──
UPDATE public.services SET featured_until = now() + interval '5 days'
WHERE id IN (
  'c0000000-0000-4000-8000-000000000001',
  'c0000000-0000-4000-8000-000000000003',
  'c0000000-0000-4000-8000-000000000005',
  'c0000000-0000-4000-8000-000000000008'
);

-- ── platform_payments history (past months so revenue tab has data) ──
INSERT INTO public.platform_payments (provider_id, kind, amount, created_at) VALUES
  ('a0000000-0000-4000-8000-000000000001','pro_plan',299, now() - interval '20 days'),
  ('a0000000-0000-4000-8000-000000000002','pro_plan',299, now() - interval '15 days'),
  ('a0000000-0000-4000-8000-000000000003','pro_plan',299, now() - interval '10 days'),
  ('a0000000-0000-4000-8000-000000000004','pro_plan',299, now() - interval '5 days'),
  ('a0000000-0000-4000-8000-000000000005','pro_plan',299, now() - interval '25 days'),
  ('a0000000-0000-4000-8000-000000000001','boost',99,  now() - interval '12 days'),
  ('a0000000-0000-4000-8000-000000000003','boost',99,  now() - interval '8 days'),
  ('a0000000-0000-4000-8000-000000000008','boost',99,  now() - interval '4 days')
ON CONFLICT DO NOTHING;

-- ── Backfill fee columns on all bookings missing them (idempotent) ──
UPDATE public.bookings b SET
  platform_fee = CASE WHEN b.recurrence_group_id IS NOT NULL
    THEN round(LEAST(GREATEST(b.total_price * s.fee_pct_recurring / 100, s.fee_min), s.fee_max), 2)
    ELSE round(LEAST(GREATEST(b.total_price * s.fee_pct_single / 100, s.fee_min), s.fee_max), 2) END,
  fee_pct = CASE WHEN b.recurrence_group_id IS NOT NULL THEN s.fee_pct_recurring ELSE s.fee_pct_single END,
  commission_pct = CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END,
  commission_amount = round(b.total_price * CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END / 100, 2),
  provider_net = b.total_price - round(b.total_price * CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END / 100, 2),
  customer_total = b.total_price + CASE WHEN b.recurrence_group_id IS NOT NULL
    THEN round(LEAST(GREATEST(b.total_price * s.fee_pct_recurring / 100, s.fee_min), s.fee_max), 2)
    ELSE round(LEAST(GREATEST(b.total_price * s.fee_pct_single / 100, s.fee_min), s.fee_max), 2) END
FROM public.platform_settings s
WHERE s.id = 1 AND b.platform_fee IS NULL AND COALESCE(b.total_price, 0) > 0;

COMMIT;

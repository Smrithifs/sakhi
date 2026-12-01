-- =============================================================
-- Sakhi — Task 11: Business Model (DEMO ONLY — fictional fees)
-- Platform fee, provider commission, Pro plan, featured listings,
-- net earnings, admin revenue. No real money moves anywhere.
-- Safe to run multiple times (fully idempotent).
-- Run AFTER task10_fix.sql / complete_setup.sql.
-- =============================================================

-- ── 1. platform_settings (single row, admin-managed) ──
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  fee_pct_single NUMERIC DEFAULT 3,
  fee_pct_recurring NUMERIC DEFAULT 1.5,
  fee_min NUMERIC DEFAULT 5,
  fee_max NUMERIC DEFAULT 29,
  commission_pct_free NUMERIC DEFAULT 12,
  commission_pct_pro NUMERIC DEFAULT 8,
  pro_price_monthly NUMERIC DEFAULT 299,
  boost_price_weekly NUMERIC DEFAULT 99,
  updated_at TIMESTAMPTZ DEFAULT now()
);
INSERT INTO public.platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read platform settings" ON public.platform_settings;
CREATE POLICY "Anyone can read platform settings"
  ON public.platform_settings FOR SELECT TO anon, authenticated USING (true);
-- No insert/update/delete policies: only SECURITY DEFINER functions write.

CREATE OR REPLACE FUNCTION public.admin_update_platform_settings(
  p_fee_pct_single NUMERIC, p_fee_pct_recurring NUMERIC, p_fee_min NUMERIC, p_fee_max NUMERIC,
  p_commission_pct_free NUMERIC, p_commission_pct_pro NUMERIC,
  p_pro_price_monthly NUMERIC, p_boost_price_weekly NUMERIC
)
RETURNS public.platform_settings
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.platform_settings;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin only.'; END IF;
  IF p_fee_pct_single < 0 OR p_fee_pct_single > 50 OR p_fee_pct_recurring < 0 OR p_fee_pct_recurring > 50
     OR p_commission_pct_free < 0 OR p_commission_pct_free > 50 OR p_commission_pct_pro < 0 OR p_commission_pct_pro > 50 THEN
    RAISE EXCEPTION 'Percentages must be between 0 and 50.';
  END IF;
  IF p_fee_min > p_fee_max THEN RAISE EXCEPTION 'fee_min must be <= fee_max.'; END IF;
  IF p_pro_price_monthly < 0 OR p_boost_price_weekly < 0 OR p_fee_min < 0 OR p_fee_max < 0 THEN
    RAISE EXCEPTION 'Prices must be >= 0.';
  END IF;
  UPDATE public.platform_settings SET
    fee_pct_single = p_fee_pct_single, fee_pct_recurring = p_fee_pct_recurring,
    fee_min = p_fee_min, fee_max = p_fee_max,
    commission_pct_free = p_commission_pct_free, commission_pct_pro = p_commission_pct_pro,
    pro_price_monthly = p_pro_price_monthly, boost_price_weekly = p_boost_price_weekly,
    updated_at = now()
  WHERE id = 1 RETURNING * INTO s;
  RETURN s;
END $$;

-- ── 2. provider_subscriptions ──
CREATE TABLE IF NOT EXISTS public.provider_subscriptions (
  provider_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro')),
  started_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);
ALTER TABLE public.provider_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Provider reads own subscription" ON public.provider_subscriptions;
CREATE POLICY "Provider reads own subscription"
  ON public.provider_subscriptions FOR SELECT TO authenticated
  USING (provider_id = auth.uid() OR public.is_admin());

CREATE OR REPLACE FUNCTION public.provider_plan(p_provider UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM public.provider_subscriptions
    WHERE provider_id = p_provider AND plan = 'pro' AND expires_at > now()
  ) THEN 'pro' ELSE 'free' END;
$$;

CREATE OR REPLACE FUNCTION public.pro_provider_ids()
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT provider_id FROM public.provider_subscriptions
  WHERE plan = 'pro' AND expires_at > now();
$$;
GRANT EXECUTE ON FUNCTION public.provider_plan(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pro_provider_ids() TO anon, authenticated;

-- ── 3. platform_payments (demo ledger) ──
CREATE TABLE IF NOT EXISTS public.platform_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pro_plan','boost')),
  amount NUMERIC NOT NULL,
  reference_id UUID,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.platform_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Provider reads own payments" ON public.platform_payments;
CREATE POLICY "Provider reads own payments"
  ON public.platform_payments FOR SELECT TO authenticated
  USING (provider_id = auth.uid() OR public.is_admin());

-- ── 4. Demo RPCs (only way to change plans/boosts) ──
CREATE OR REPLACE FUNCTION public.demo_upgrade_to_pro()
RETURNS public.provider_subscriptions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.provider_subscriptions; price NUMERIC;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'provider') THEN
    RAISE EXCEPTION 'Only providers can upgrade.';
  END IF;
  SELECT pro_price_monthly INTO price FROM public.platform_settings WHERE id = 1;
  INSERT INTO public.provider_subscriptions (provider_id, plan, started_at, expires_at)
  VALUES (auth.uid(), 'pro', now(), now() + interval '30 days')
  ON CONFLICT (provider_id) DO UPDATE SET
    plan = 'pro',
    started_at = CASE WHEN provider_subscriptions.expires_at > now() THEN provider_subscriptions.started_at ELSE now() END,
    expires_at = GREATEST(COALESCE(provider_subscriptions.expires_at, now()), now()) + interval '30 days'
  RETURNING * INTO s;
  INSERT INTO public.platform_payments (provider_id, kind, amount)
  VALUES (auth.uid(), 'pro_plan', price);
  RETURN s;
END $$;

CREATE OR REPLACE FUNCTION public.demo_cancel_pro()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'provider') THEN
    RAISE EXCEPTION 'Only providers can cancel.';
  END IF;
  UPDATE public.provider_subscriptions SET plan = 'free', expires_at = now() WHERE provider_id = auth.uid();
END $$;

CREATE OR REPLACE FUNCTION public.demo_boost_listing(p_service_id UUID)
RETURNS TIMESTAMPTZ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE svc RECORD; is_pro BOOLEAN; other_feat BOOLEAN; price NUMERIC; new_until TIMESTAMPTZ;
BEGIN
  SELECT id, provider_id INTO svc FROM public.services WHERE id = p_service_id AND is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Service not found.'; END IF;
  IF svc.provider_id <> auth.uid() THEN RAISE EXCEPTION 'Not your service.'; END IF;
  is_pro := public.provider_plan(auth.uid()) = 'pro';
  SELECT boost_price_weekly INTO price FROM public.platform_settings WHERE id = 1;
  -- Pro gets one free boost if no other currently-featured listing
  SELECT EXISTS (SELECT 1 FROM public.services WHERE provider_id = auth.uid() AND id <> p_service_id AND featured_until > now()) INTO other_feat;
  IF is_pro AND NOT other_feat THEN
    new_until := GREATEST(now(), COALESCE((SELECT featured_until FROM public.services WHERE id = p_service_id), now())) + interval '7 days';
  ELSE
    new_until := GREATEST(now(), COALESCE((SELECT featured_until FROM public.services WHERE id = p_service_id), now())) + interval '7 days';
    INSERT INTO public.platform_payments (provider_id, kind, amount, reference_id)
    VALUES (auth.uid(), 'boost', price, p_service_id);
  END IF;
  PERFORM set_config('sakhi.rpc', '1', true);
  UPDATE public.services SET featured_until = new_until WHERE id = p_service_id;
  RETURN new_until;
END $$;
GRANT EXECUTE ON FUNCTION public.demo_upgrade_to_pro() TO authenticated;
GRANT EXECUTE ON FUNCTION public.demo_cancel_pro() TO authenticated;
GRANT EXECUTE ON FUNCTION public.demo_boost_listing(UUID) TO authenticated;

-- ── 5. services.featured_until + protection trigger ──
ALTER TABLE public.services ADD COLUMN IF NOT EXISTS featured_until TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_services_featured_until ON public.services(featured_until);

CREATE OR REPLACE FUNCTION public.services_protect_featured()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.featured_until IS DISTINCT FROM OLD.featured_until
     AND COALESCE(current_setting('sakhi.rpc', true), '') <> '1' THEN
    RAISE EXCEPTION 'featured_until can only be changed by the boost system.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_services_protect_featured ON public.services;
CREATE TRIGGER trg_services_protect_featured
  BEFORE UPDATE ON public.services FOR EACH ROW
  EXECUTE FUNCTION public.services_protect_featured();

-- ── 6. bookings fee columns ──
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS platform_fee NUMERIC,
  ADD COLUMN IF NOT EXISTS fee_pct NUMERIC,
  ADD COLUMN IF NOT EXISTS commission_pct NUMERIC,
  ADD COLUMN IF NOT EXISTS commission_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS provider_net NUMERIC,
  ADD COLUMN IF NOT EXISTS customer_total NUMERIC;

-- ── 7. fee trigger (trg_z_ prefix => fires after price/availability triggers) ──
CREATE OR REPLACE FUNCTION public.bookings_set_fees()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.platform_settings; comm NUMERIC;
BEGIN
  SELECT * INTO s FROM public.platform_settings WHERE id = 1;
  IF NOT FOUND OR COALESCE(NEW.total_price, 0) = 0 THEN
    NEW.platform_fee := 0; NEW.fee_pct := 0; NEW.commission_pct := 0;
    NEW.commission_amount := 0; NEW.provider_net := COALESCE(NEW.total_price, 0);
    NEW.customer_total := COALESCE(NEW.total_price, 0);
    RETURN NEW;
  END IF;
  NEW.fee_pct := CASE WHEN NEW.recurrence_group_id IS NOT NULL
                      THEN s.fee_pct_recurring ELSE s.fee_pct_single END;
  comm := CASE WHEN public.provider_plan(NEW.provider_id) = 'pro'
               THEN s.commission_pct_pro ELSE s.commission_pct_free END;
  NEW.commission_pct := comm;
  NEW.platform_fee := round(LEAST(GREATEST(NEW.total_price * NEW.fee_pct / 100, s.fee_min), s.fee_max), 2);
  NEW.commission_amount := round(NEW.total_price * comm / 100, 2);
  NEW.provider_net := NEW.total_price - NEW.commission_amount;
  NEW.customer_total := NEW.total_price + NEW.platform_fee;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_z_bookings_set_fees ON public.bookings;
CREATE TRIGGER trg_z_bookings_set_fees
  BEFORE INSERT ON public.bookings FOR EACH ROW
  EXECUTE FUNCTION public.bookings_set_fees();

-- ── 8. fee immutability (separate trigger, validate_booking_update untouched) ──
CREATE OR REPLACE FUNCTION public.bookings_fees_immutable()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.platform_fee IS DISTINCT FROM OLD.platform_fee
     OR NEW.fee_pct IS DISTINCT FROM OLD.fee_pct
     OR NEW.commission_pct IS DISTINCT FROM OLD.commission_pct
     OR NEW.commission_amount IS DISTINCT FROM OLD.commission_amount
     OR NEW.provider_net IS DISTINCT FROM OLD.provider_net
     OR NEW.customer_total IS DISTINCT FROM OLD.customer_total THEN
    RAISE EXCEPTION 'Fee columns cannot be modified after booking creation.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_bookings_fees_immutable ON public.bookings;
CREATE TRIGGER trg_bookings_fees_immutable
  BEFORE UPDATE ON public.bookings FOR EACH ROW
  EXECUTE FUNCTION public.bookings_fees_immutable();

-- ── 9. Backfill existing bookings (idempotent, replica role) ──
BEGIN;
SET LOCAL session_replication_role = replica;
UPDATE public.bookings b SET
  platform_fee = CASE WHEN b.recurrence_group_id IS NOT NULL THEN round(LEAST(GREATEST(b.total_price * s.fee_pct_recurring / 100, s.fee_min), s.fee_max), 2)
                      ELSE round(LEAST(GREATEST(b.total_price * s.fee_pct_single / 100, s.fee_min), s.fee_max), 2) END,
  fee_pct = CASE WHEN b.recurrence_group_id IS NOT NULL THEN s.fee_pct_recurring ELSE s.fee_pct_single END,
  commission_pct = CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END,
  commission_amount = round(b.total_price * CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END / 100, 2),
  provider_net = b.total_price - round(b.total_price * CASE WHEN public.provider_plan(b.provider_id) = 'pro' THEN s.commission_pct_pro ELSE s.commission_pct_free END / 100, 2),
  customer_total = b.total_price + CASE WHEN b.recurrence_group_id IS NOT NULL THEN round(LEAST(GREATEST(b.total_price * s.fee_pct_recurring / 100, s.fee_min), s.fee_max), 2)
                                        ELSE round(LEAST(GREATEST(b.total_price * s.fee_pct_single / 100, s.fee_min), s.fee_max), 2) END
FROM public.platform_settings s
WHERE s.id = 1 AND b.platform_fee IS NULL AND COALESCE(b.total_price, 0) > 0;
COMMIT;

-- ── 10. Admin revenue (function only; view stays internal) ──
DROP FUNCTION IF EXISTS public.admin_revenue_summary(INTEGER);
DROP VIEW IF EXISTS public.platform_revenue_by_month;

CREATE VIEW public.platform_revenue_by_month AS
WITH bk AS (
  SELECT to_char(booking_date, 'YYYY-MM') AS month,
         count(*) AS completed_bookings,
         COALESCE(sum(total_price), 0) AS gross_service_amount,
         COALESCE(sum(platform_fee), 0) AS platform_fees,
         COALESCE(sum(commission_amount), 0) AS commission_total
  FROM public.bookings
  WHERE status = 'completed'
  GROUP BY 1
),
pay AS (
  SELECT to_char(created_at, 'YYYY-MM') AS month,
         COALESCE(sum(amount) FILTER (WHERE kind = 'pro_plan'), 0) AS pro_plan_revenue,
         COALESCE(sum(amount) FILTER (WHERE kind = 'boost'), 0) AS boost_revenue
  FROM public.platform_payments
  GROUP BY 1
),
months AS (SELECT month FROM bk UNION SELECT month FROM pay)
SELECT m.month,
       COALESCE(bk.completed_bookings, 0)::bigint AS completed_bookings,
       COALESCE(bk.gross_service_amount, 0) AS gross_service_amount,
       COALESCE(bk.platform_fees, 0) AS platform_fees,
       COALESCE(bk.commission_total, 0) AS commission_total,
       COALESCE(pay.pro_plan_revenue, 0) AS pro_plan_revenue,
       COALESCE(pay.boost_revenue, 0) AS boost_revenue,
       COALESCE(bk.platform_fees, 0) + COALESCE(bk.commission_total, 0)
         + COALESCE(pay.pro_plan_revenue, 0) + COALESCE(pay.boost_revenue, 0) AS total_revenue
FROM months m
LEFT JOIN bk  ON bk.month  = m.month
LEFT JOIN pay ON pay.month = m.month;

-- The view bypasses RLS, so lock it down: only the admin function may read it.
REVOKE ALL ON public.platform_revenue_by_month FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.admin_revenue_summary(p_months INTEGER DEFAULT 6)
RETURNS SETOF public.platform_revenue_by_month
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin only.'; END IF;
  RETURN QUERY SELECT * FROM public.platform_revenue_by_month
  ORDER BY month DESC LIMIT GREATEST(1, LEAST(COALESCE(p_months, 6), 24));
END $$;
REVOKE ALL ON FUNCTION public.admin_revenue_summary(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_revenue_summary(INTEGER) TO authenticated;
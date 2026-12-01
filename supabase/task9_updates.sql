-- =============================================================
-- Sakhi — Task 9 Updates: Smart Recommendations + Recurring Bookings
-- =============================================================
-- Rule-based recommendations (no ML, no API keys) and recurring
-- bookings implemented as individual bookings linked by a series id.
-- Safe to run multiple times (fully idempotent).
-- Run AFTER task8_updates.sql / complete_setup.sql.
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- PART C1: Recurrence columns on bookings
-- ─────────────────────────────────────────────────────────────

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS recurrence_group_id UUID,
  ADD COLUMN IF NOT EXISTS recurrence_index   INTEGER,
  ADD COLUMN IF NOT EXISTS recurrence_total   INTEGER;

-- Idempotent CHECK constraints
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_recurrence_total_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_recurrence_total_check
      CHECK (recurrence_total IS NULL OR recurrence_total BETWEEN 2 AND 24);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_recurrence_index_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_recurrence_index_check
      CHECK (recurrence_index IS NULL OR (recurrence_total IS NOT NULL AND recurrence_index BETWEEN 1 AND recurrence_total));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bookings_recurrence_group ON public.bookings(recurrence_group_id);

-- Recurrence fields are immutable once set — SEPARATE trigger so
-- validate_booking_update() stays untouched.
CREATE OR REPLACE FUNCTION public.bookings_recurrence_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.recurrence_group_id IS DISTINCT FROM OLD.recurrence_group_id
     OR NEW.recurrence_index   IS DISTINCT FROM OLD.recurrence_index
     OR NEW.recurrence_total   IS DISTINCT FROM OLD.recurrence_total THEN
    RAISE EXCEPTION 'Recurrence fields cannot be modified after booking creation.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_recurrence_immutable ON public.bookings;
CREATE TRIGGER trg_bookings_recurrence_immutable
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.bookings_recurrence_immutable();

-- ─────────────────────────────────────────────────────────────
-- PART B2: also_booked() — aggregate-only recommendation function
-- Returns OTHER active services booked by customers who booked
-- p_service_id. No customer ids/names/addresses exposed.
-- ─────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.also_booked(p_service_id UUID, p_limit INTEGER DEFAULT 4)
RETURNS TABLE (service_id UUID, booked_by_count INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH target_customers AS (
    SELECT DISTINCT customer_id
    FROM public.bookings
    WHERE service_id = p_service_id
      AND status <> 'cancelled'
  )
  SELECT b.service_id, COUNT(DISTINCT b.customer_id)::INTEGER AS booked_by_count
  FROM public.bookings b
  JOIN public.services s ON s.id = b.service_id
  WHERE b.service_id <> p_service_id
    AND s.is_active = true
    AND b.customer_id IN (SELECT customer_id FROM target_customers)
    AND b.status <> 'cancelled'
  GROUP BY b.service_id
  ORDER BY booked_by_count DESC, b.service_id
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 4), 12));
$$;

GRANT EXECUTE ON FUNCTION public.also_booked(UUID, INTEGER) TO anon, authenticated;

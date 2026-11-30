-- =============================================================
-- Sakhi — Task 6 Updates: Provider Listings, Real Checkout, Demo Payments
-- =============================================================
-- Run this script in the Supabase SQL Editor to apply updates.
-- Safe to run multiple times (idempotent).
-- =============================================================

-- 1. Services Table: Add skills column if not exists
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS skills TEXT;

-- 2. Bookings Table: Add payment_method and payment_status columns
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS payment_method TEXT CHECK (payment_method IN ('pay_now', 'pay_after_service')) DEFAULT 'pay_after_service',
  ADD COLUMN IF NOT EXISTS payment_status TEXT CHECK (payment_status IN ('unpaid', 'paid')) DEFAULT 'unpaid';

CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON public.bookings(payment_status);

-- 3. Update validate_booking_update trigger function to enforce payment rules
CREATE OR REPLACE FUNCTION public.validate_booking_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 1. Core immutable fields check
  IF NEW.id <> OLD.id OR
     NEW.customer_id <> OLD.customer_id OR
     NEW.provider_id <> OLD.provider_id OR
     NEW.service_id <> OLD.service_id OR
     NEW.total_price <> OLD.total_price OR
     NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify booking identification, service, provider, or price.';
  END IF;

  -- 2. payment_method is immutable after insert
  IF COALESCE(NEW.payment_method, '') <> COALESCE(OLD.payment_method, '') THEN
    RAISE EXCEPTION 'Cannot modify payment method.';
  END IF;

  -- 3. Customer rules:
  IF auth.uid() = OLD.customer_id THEN
    -- Customer cannot change payment_status
    IF NEW.payment_status <> OLD.payment_status THEN
      RAISE EXCEPTION 'Customers cannot modify payment status.';
    END IF;

    -- Customer can only cancel pending bookings
    IF OLD.status = 'pending' AND NEW.status = 'cancelled' THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Customers can only cancel pending bookings.';
    END IF;
  END IF;

  -- 4. Provider rules:
  IF auth.uid() = OLD.provider_id THEN
    -- Check payment_status changes:
    -- Only allowed from 'unpaid' to 'paid', and only on completed bookings
    IF NEW.payment_status <> OLD.payment_status THEN
      IF NOT (OLD.payment_status = 'unpaid' AND NEW.payment_status = 'paid' AND (OLD.status = 'completed' OR NEW.status = 'completed')) THEN
        RAISE EXCEPTION 'Payment status can only be changed from unpaid to paid on completed bookings.';
      END IF;
    END IF;

    -- Status transition checks:
    -- If status is not changing, allow valid payment_status updates
    IF NEW.status = OLD.status THEN
      IF OLD.status = 'completed' AND OLD.payment_status = 'unpaid' AND NEW.payment_status = 'paid' THEN
        RETURN NEW;
      ELSIF OLD.status IN ('pending', 'confirmed', 'completed', 'cancelled') AND NEW.payment_status = OLD.payment_status THEN
        RETURN NEW;
      END IF;
    END IF;

    -- pending -> confirmed or cancelled
    IF OLD.status = 'pending' AND NEW.status IN ('confirmed', 'cancelled') THEN
      RETURN NEW;
    -- confirmed -> completed or cancelled
    ELSIF OLD.status = 'confirmed' AND NEW.status IN ('completed', 'cancelled') THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Invalid status transition: cannot change status from % to %.', OLD.status, NEW.status;
    END IF;
  END IF;

  RAISE EXCEPTION 'Not authorized to update this booking.';
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_booking_update ON public.bookings;
CREATE TRIGGER trg_validate_booking_update
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_booking_update();

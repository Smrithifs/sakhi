-- =============================================================
-- Sakhi — Bookings Table, Security Policies & Triggers (Task 3)
-- =============================================================
-- Run this script in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
-- =============================================================

-- 1. Create the bookings table --------------------------------
CREATE TABLE IF NOT EXISTS public.bookings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_id   UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  booking_time TEXT NOT NULL,
  address      TEXT NOT NULL,
  total_price  NUMERIC NOT NULL CHECK (total_price >= 0),
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Indexes for fast queries ---------------------------------
CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_provider_id ON public.bookings(provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_service_id ON public.bookings(service_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_booking_date ON public.bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON public.bookings(created_at DESC);

-- 3. Enable Row Level Security --------------------------------
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- 4. Triggers to enforce database-level pricing & validation --

-- Automatically enforce the true service price and provider from the database
CREATE OR REPLACE FUNCTION public.set_booking_price_and_validate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_service_price    NUMERIC;
  v_service_provider UUID;
  v_is_active        BOOLEAN;
BEGIN
  -- Look up actual service in database
  SELECT price, provider_id, is_active
  INTO v_service_price, v_service_provider, v_is_active
  FROM public.services
  WHERE id = NEW.service_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected service does not exist.';
  END IF;

  IF NOT v_is_active THEN
    RAISE EXCEPTION 'This service is currently inactive.';
  END IF;

  -- Ensure price is derived strictly from the database
  NEW.total_price := v_service_price;
  -- Ensure provider_id strictly matches the service's owner
  NEW.provider_id := v_service_provider;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_booking_price ON public.bookings;
CREATE TRIGGER trg_set_booking_price
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_booking_price_and_validate();


-- Validate status transitions and prevent altering protected fields
CREATE OR REPLACE FUNCTION public.validate_booking_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Prevent altering core immutable fields after creation
  IF NEW.id <> OLD.id OR
     NEW.customer_id <> OLD.customer_id OR
     NEW.provider_id <> OLD.provider_id OR
     NEW.service_id <> OLD.service_id OR
     NEW.total_price <> OLD.total_price OR
     NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify booking identification, service, provider, or price.';
  END IF;

  -- Customer rules:
  IF auth.uid() = OLD.customer_id THEN
    -- Customer can only cancel a pending booking
    IF OLD.status = 'pending' AND NEW.status = 'cancelled' THEN
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Customers can only cancel pending bookings.';
    END IF;
  END IF;

  -- Provider rules:
  IF auth.uid() = OLD.provider_id THEN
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


-- 5. Row Level Security Policies ------------------------------

-- SELECT: Customers view their own bookings; Providers view bookings assigned to them
DROP POLICY IF EXISTS "Users can view own bookings" ON public.bookings;
CREATE POLICY "Users can view own bookings"
  ON public.bookings FOR SELECT
  USING (
    auth.uid() = customer_id
    OR auth.uid() = provider_id
  );

-- INSERT: Only authenticated customers can create bookings for themselves
DROP POLICY IF EXISTS "Customers can create bookings" ON public.bookings;
CREATE POLICY "Customers can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (
    auth.uid() = customer_id
    AND status = 'pending'
    AND booking_date >= CURRENT_DATE
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'customer'
    )
    AND EXISTS (
      SELECT 1 FROM public.services
      WHERE id = service_id AND is_active = true
    )
  );

-- UPDATE (Customer): Customers can cancel only their own pending bookings
DROP POLICY IF EXISTS "Customers can cancel pending bookings" ON public.bookings;
CREATE POLICY "Customers can cancel pending bookings"
  ON public.bookings FOR UPDATE
  USING (
    auth.uid() = customer_id
    AND status = 'pending'
  )
  WITH CHECK (
    auth.uid() = customer_id
    AND status = 'cancelled'
  );

-- UPDATE (Provider): Providers can update status of bookings assigned to them
DROP POLICY IF EXISTS "Providers can update assigned bookings" ON public.bookings;
CREATE POLICY "Providers can update assigned bookings"
  ON public.bookings FOR UPDATE
  USING (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'provider'
    )
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND status IN ('confirmed', 'completed', 'cancelled')
  );

-- 6. Profiles Policy for Provider-Customer Booking Interaction -
-- Allows providers to view basic profile info (name, phone) of customers
-- who have placed bookings with them
DROP POLICY IF EXISTS "Providers can view their booking customers" ON public.profiles;
CREATE POLICY "Providers can view their booking customers"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings
      WHERE bookings.provider_id = auth.uid()
      AND bookings.customer_id = profiles.id
    )
  );

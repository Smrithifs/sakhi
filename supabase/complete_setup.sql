-- =============================================================
-- Sakhi — Complete All-in-One Database Setup Script
-- =============================================================
-- Run this entire script in the Supabase SQL Editor once to set
-- up EVERYTHING from scratch: profiles (incl. is_verified),
-- services, bookings (incl. payment columns, slot-conflict index,
-- triggers), reviews, RLS policies, and the rating view.
--
-- This script is FULLY IDEMPOTENT — every statement uses
-- IF NOT EXISTS / DROP ... IF EXISTS / CREATE OR REPLACE, so it
-- is safe to re-run on an existing project without errors.
--
-- For projects that already ran an older version, the equivalent
-- incremental migration lives in supabase/task7_updates.sql.
-- =============================================================

-- =============================================================
-- SECTION 1: PROFILES & USER AUTHENTICATION
-- =============================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id         UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name  TEXT,
  phone      TEXT,
  role       TEXT NOT NULL DEFAULT 'customer'
             CHECK (role IN ('customer', 'provider')),
  address    TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- For databases created before Task 7
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Allow users to read their own profile
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

-- Allow users to update permitted fields (role and is_verified are locked)
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_verified = (SELECT p.is_verified FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Service role insert
DROP POLICY IF EXISTS "Service role can insert profiles" ON public.profiles;
CREATE POLICY "Service role can insert profiles"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, role, address)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'phone', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'role', 'customer'),
    COALESCE(NEW.raw_user_meta_data ->> 'address', '')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();


-- =============================================================
-- SECTION 2: SERVICES & PUBLIC DISCOVERY
-- =============================================================

CREATE TABLE IF NOT EXISTS public.services (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_name TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT,
  price        NUMERIC NOT NULL CHECK (price >= 0),
  location     TEXT,
  image_url    TEXT,
  skills       TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_provider_id ON public.services(provider_id);
CREATE INDEX IF NOT EXISTS idx_services_category ON public.services(category);
CREATE INDEX IF NOT EXISTS idx_services_is_active ON public.services(is_active);
CREATE INDEX IF NOT EXISTS idx_services_created_at ON public.services(created_at DESC);

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- Anyone can view active services (and providers can view their own drafts)
DROP POLICY IF EXISTS "Anyone can view active services" ON public.services;
CREATE POLICY "Anyone can view active services"
  ON public.services FOR SELECT
  USING (
    is_active = true
    OR (auth.uid() IS NOT NULL AND auth.uid() = provider_id)
  );

-- Providers can insert own services
DROP POLICY IF EXISTS "Providers can insert own services" ON public.services;
CREATE POLICY "Providers can insert own services"
  ON public.services FOR INSERT
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'provider'
    )
  );

-- Providers can update own services
DROP POLICY IF EXISTS "Providers can update own services" ON public.services;
CREATE POLICY "Providers can update own services"
  ON public.services FOR UPDATE
  USING (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'provider'
    )
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'provider'
    )
  );

-- Providers can delete own services
DROP POLICY IF EXISTS "Providers can delete own services" ON public.services;
CREATE POLICY "Providers can delete own services"
  ON public.services FOR DELETE
  USING (
    auth.uid() = provider_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'provider'
    )
  );

-- Public can view provider public profile details (full_name, role)
DROP POLICY IF EXISTS "Public can view provider profiles" ON public.profiles;
CREATE POLICY "Public can view provider profiles"
  ON public.profiles FOR SELECT
  USING (role = 'provider');


-- =============================================================
-- SECTION 3: BOOKINGS & APPOINTMENT WORKFLOW
-- =============================================================

CREATE TABLE IF NOT EXISTS public.bookings (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_id   UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  booking_date DATE NOT NULL,
  booking_time TEXT NOT NULL,
  address      TEXT NOT NULL,
  total_price    NUMERIC NOT NULL CHECK (total_price >= 0),
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  payment_method TEXT CHECK (payment_method IN ('pay_now', 'pay_after_service')) DEFAULT 'pay_after_service',
  payment_status TEXT CHECK (payment_status IN ('unpaid', 'paid')) DEFAULT 'unpaid',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_provider_id ON public.bookings(provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_service_id ON public.bookings(service_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON public.bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_booking_date ON public.bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON public.bookings(created_at DESC);

-- Prevent double-booking: a provider cannot have two active
-- (pending/confirmed) bookings at the same date + time slot.
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_no_double_booking
  ON public.bookings (provider_id, booking_date, booking_time)
  WHERE status IN ('pending', 'confirmed');

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Database trigger: verify price and service owner on insert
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

  -- Ensure price and provider are derived directly from database record
  NEW.total_price := v_service_price;
  NEW.provider_id := v_service_provider;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_booking_price ON public.bookings;
CREATE TRIGGER trg_set_booking_price
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_booking_price_and_validate();

-- Database trigger: validate status updates and protect core booking fields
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

-- Users can view their own bookings
DROP POLICY IF EXISTS "Users can view own bookings" ON public.bookings;
CREATE POLICY "Users can view own bookings"
  ON public.bookings FOR SELECT
  USING (
    auth.uid() = customer_id
    OR auth.uid() = provider_id
  );

-- Customers can create bookings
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

-- Customers can cancel pending bookings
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

-- Providers can update assigned bookings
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

-- Providers can view booking customer profiles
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


-- =============================================================
-- SECTION 4: RATINGS & REVIEWS
-- =============================================================

CREATE TABLE IF NOT EXISTS public.reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reviews_provider_id ON public.reviews(provider_id);
CREATE INDEX IF NOT EXISTS idx_reviews_customer_id ON public.reviews(customer_id);
CREATE INDEX IF NOT EXISTS idx_reviews_booking_id ON public.reviews(booking_id);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON public.reviews(created_at DESC);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Database trigger: enforce review validity
CREATE OR REPLACE FUNCTION public.validate_review_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking_status   TEXT;
  v_booking_customer UUID;
  v_booking_provider UUID;
BEGIN
  SELECT status, customer_id, provider_id
  INTO v_booking_status, v_booking_customer, v_booking_provider
  FROM public.bookings
  WHERE id = NEW.booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced booking does not exist.';
  END IF;

  IF v_booking_status <> 'completed' THEN
    RAISE EXCEPTION 'Reviews can only be submitted for completed bookings (current status: %).', v_booking_status;
  END IF;

  IF NEW.customer_id <> v_booking_customer THEN
    RAISE EXCEPTION 'You can only review bookings that belong to you.';
  END IF;

  NEW.provider_id := v_booking_provider;

  IF NEW.customer_id = NEW.provider_id THEN
    RAISE EXCEPTION 'Customer cannot review their own service.';
  END IF;

  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Rating must be an integer between 1 and 5.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_review_submission ON public.reviews;
CREATE TRIGGER trg_validate_review_submission
  BEFORE INSERT ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_review_submission();

CREATE OR REPLACE FUNCTION public.validate_review_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id <> OLD.id OR
     NEW.booking_id <> OLD.booking_id OR
     NEW.customer_id <> OLD.customer_id OR
     NEW.provider_id <> OLD.provider_id OR
     NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify review identification, booking, or reviewer.';
  END IF;

  IF NEW.rating < 1 OR NEW.rating > 5 THEN
    RAISE EXCEPTION 'Rating must be an integer between 1 and 5.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_review_update ON public.reviews;
CREATE TRIGGER trg_validate_review_update
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_review_update();

-- Public can view all reviews
DROP POLICY IF EXISTS "Anyone can view reviews" ON public.reviews;
CREATE POLICY "Anyone can view reviews"
  ON public.reviews FOR SELECT
  USING (true);

-- Customers can insert own reviews
DROP POLICY IF EXISTS "Customers can insert own reviews" ON public.reviews;
CREATE POLICY "Customers can insert own reviews"
  ON public.reviews FOR INSERT
  WITH CHECK (
    auth.uid() = customer_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'customer'
    )
    AND EXISTS (
      SELECT 1 FROM public.bookings
      WHERE id = booking_id
      AND customer_id = auth.uid()
      AND status = 'completed'
    )
  );

-- Customers can update own reviews
DROP POLICY IF EXISTS "Customers can update own reviews" ON public.reviews;
CREATE POLICY "Customers can update own reviews"
  ON public.reviews FOR UPDATE
  USING (auth.uid() = customer_id)
  WITH CHECK (auth.uid() = customer_id);

-- Customers can delete own reviews
DROP POLICY IF EXISTS "Customers can delete own reviews" ON public.reviews;
CREATE POLICY "Customers can delete own reviews"
  ON public.reviews FOR DELETE
  USING (auth.uid() = customer_id);

-- Aggregate view for provider ratings
CREATE OR REPLACE VIEW public.provider_rating_stats AS
SELECT
  provider_id,
  COUNT(id)::INTEGER AS total_reviews,
  ROUND(AVG(rating)::NUMERIC, 1) AS average_rating
FROM public.reviews
GROUP BY provider_id;

GRANT SELECT ON public.provider_rating_stats TO anon, authenticated;

-- Public can view reviewer names
DROP POLICY IF EXISTS "Public can view reviewer names" ON public.profiles;
CREATE POLICY "Public can view reviewer names"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reviews
      WHERE reviews.customer_id = profiles.id
    )
  );


-- =============================================================
-- SECTION 6: TABLE GRANTS (fixes "permission denied" errors)
-- RLS still controls row visibility — these grants only give
-- the anon/authenticated roles permission to touch the tables.
-- =============================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.services, public.profiles, public.reviews TO anon, authenticated;
GRANT SELECT ON public.provider_rating_stats TO anon, authenticated;

GRANT INSERT, UPDATE, DELETE ON public.services TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.bookings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reviews TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

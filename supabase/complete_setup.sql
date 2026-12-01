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


-- =============================================================
-- TASK 8 SECTIONS (merged from task8_updates.sql)
-- =============================================================

-- =============================================================
-- SECTION 1: ADMIN IDENTITY
-- =============================================================

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- No grants to anon/authenticated for write — admins are added
-- manually via the SQL Editor. Select-own lets the UI check status.
DROP POLICY IF EXISTS "Users can read own admin row" ON public.admin_users;
CREATE POLICY "Users can read own admin row"
  ON public.admin_users FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid());
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- Admins can read everything they need for the panel
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all bookings" ON public.bookings;
CREATE POLICY "Admins can read all bookings"
  ON public.bookings FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can read all services" ON public.services;
CREATE POLICY "Admins can read all services"
  ON public.services FOR SELECT
  USING (public.is_admin());

-- =============================================================
-- SECTION 2: EMERGENCY CONTACTS (owner-only, never public)
-- =============================================================

CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  user_id        UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  contact_name   TEXT NOT NULL,
  contact_phone  TEXT NOT NULL,
  relationship   TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner manages own emergency contact" ON public.emergency_contacts;
CREATE POLICY "Owner manages own emergency contact"
  ON public.emergency_contacts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- =============================================================
-- SECTION 3: BOOKING TIMESTAMPS (arrived_at / finished_at)
-- =============================================================

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ;

-- Re-create validate_booking_update() preserving EVERY existing rule
-- and adding the arrived_at / finished_at rules on top.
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

  -- 2b. arrived_at / finished_at: provider-only, set-once, ordered.
  --     Customers can never change them (they fall into the
  --     customer branch below which only allows pending->cancelled).
  IF NEW.arrived_at IS DISTINCT FROM OLD.arrived_at THEN
    IF auth.uid() IS DISTINCT FROM OLD.provider_id THEN
      RAISE EXCEPTION 'Only the provider can set the arrival time.';
    END IF;
    IF OLD.arrived_at IS NOT NULL THEN
      RAISE EXCEPTION 'Arrival time can only be set once.';
    END IF;
    IF OLD.status <> 'confirmed' THEN
      RAISE EXCEPTION 'Arrival can only be marked on a confirmed booking.';
    END IF;
  END IF;

  IF NEW.finished_at IS DISTINCT FROM OLD.finished_at THEN
    IF auth.uid() IS DISTINCT FROM OLD.provider_id THEN
      RAISE EXCEPTION 'Only the provider can set the finish time.';
    END IF;
    IF OLD.finished_at IS NOT NULL THEN
      RAISE EXCEPTION 'Finish time can only be set once.';
    END IF;
    IF OLD.arrived_at IS NULL THEN
      RAISE EXCEPTION 'Mark arrival before marking work finished.';
    END IF;
  END IF;

  -- 3. Customer rules:
  IF auth.uid() = OLD.customer_id THEN
    -- Customer cannot change payment_status or timestamps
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

-- =============================================================
-- SECTION 4: SAFETY EVENTS
-- =============================================================

CREATE TABLE IF NOT EXISTS public.safety_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('share_booking', 'sos', 'check_in', 'check_out')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_safety_events_booking ON public.safety_events(booking_id);
CREATE INDEX IF NOT EXISTS idx_safety_events_user ON public.safety_events(user_id);
CREATE INDEX IF NOT EXISTS idx_safety_events_created ON public.safety_events(created_at DESC);

ALTER TABLE public.safety_events ENABLE ROW LEVEL SECURITY;

-- Participants may insert events for their own bookings
DROP POLICY IF EXISTS "Participants can log safety events" ON public.safety_events;
CREATE POLICY "Participants can log safety events"
  ON public.safety_events FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND (b.customer_id = auth.uid() OR b.provider_id = auth.uid())
    )
  );

-- Participants can read events of their own bookings; admins read all
DROP POLICY IF EXISTS "Participants and admins can read safety events" ON public.safety_events;
CREATE POLICY "Participants and admins can read safety events"
  ON public.safety_events FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_id
        AND (b.customer_id = auth.uid() OR b.provider_id = auth.uid())
    )
  );

-- =============================================================
-- SECTION 5: PROVIDER ID VERIFICATION
-- =============================================================

CREATE TABLE IF NOT EXISTS public.provider_verifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id    UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  id_type        TEXT NOT NULL CHECK (id_type IN ('aadhaar_card', 'voter_id', 'driving_licence', 'passport')),
  document_path  TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note     TEXT,
  submitted_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at    TIMESTAMPTZ,
  reviewed_by    UUID REFERENCES auth.users(id)
);

ALTER TABLE public.provider_verifications ENABLE ROW LEVEL SECURITY;

-- Provider can read own row; admins read all
DROP POLICY IF EXISTS "Providers and admins can read verifications" ON public.provider_verifications;
CREATE POLICY "Providers and admins can read verifications"
  ON public.provider_verifications FOR SELECT
  USING (provider_id = auth.uid() OR public.is_admin());

-- Provider inserts own pending submission; admins may insert (e.g. revoke)
DROP POLICY IF EXISTS "Providers submit own verification" ON public.provider_verifications;
CREATE POLICY "Providers submit own verification"
  ON public.provider_verifications FOR INSERT
  WITH CHECK (
    (provider_id = auth.uid() AND status = 'pending')
    OR public.is_admin()
  );

-- Provider may resubmit ONLY from rejected -> pending.
-- Admins may update status/admin fields on any row.
DROP POLICY IF EXISTS "Resubmit or admin update verifications" ON public.provider_verifications;
CREATE POLICY "Resubmit or admin update verifications"
  ON public.provider_verifications FOR UPDATE
  USING (
    public.is_admin()
    OR (provider_id = auth.uid() AND status = 'rejected')
  )
  WITH CHECK (
    public.is_admin()
    OR (provider_id = auth.uid() AND status = 'pending')
  );

-- Guard: non-admins can never self-approve or touch admin fields
CREATE OR REPLACE FUNCTION public.guard_verification_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- SQL Editor / service role (auth.uid() IS NULL) bypasses the guard
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status <> 'pending' THEN
        RAISE EXCEPTION 'Providers can only submit pending verifications.';
      END IF;
      NEW.admin_note := NULL;
      NEW.reviewed_at := NULL;
      NEW.reviewed_by := NULL;
    ELSE
      IF NOT (OLD.status = 'rejected' AND NEW.status = 'pending') THEN
        RAISE EXCEPTION 'Providers can only resubmit rejected verifications.';
      END IF;
      NEW.admin_note := OLD.admin_note;
      NEW.reviewed_at := OLD.reviewed_at;
      NEW.reviewed_by := OLD.reviewed_by;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_verification_write ON public.provider_verifications;
CREATE TRIGGER trg_guard_verification_write
  BEFORE INSERT OR UPDATE ON public.provider_verifications
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_verification_write();

-- Sync profiles.is_verified whenever verification status changes
CREATE OR REPLACE FUNCTION public.apply_verification_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'approved' THEN
    UPDATE public.profiles SET is_verified = true WHERE id = NEW.provider_id;
  ELSIF NEW.status IN ('rejected', 'pending') THEN
    UPDATE public.profiles SET is_verified = false WHERE id = NEW.provider_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_verification_status ON public.provider_verifications;
CREATE TRIGGER trg_apply_verification_status
  AFTER INSERT OR UPDATE ON public.provider_verifications
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_verification_status();

-- =============================================================
-- SECTION 6: VERIFICATION DOCUMENT STORAGE (private bucket)
-- =============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verification-docs',
  'verification-docs',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'application/pdf'];

-- Providers manage objects only inside their own <uid>/ folder.
-- Path convention: <provider_uid>/<timestamp>-<filename>
DROP POLICY IF EXISTS "Providers upload own verification docs" ON storage.objects;
CREATE POLICY "Providers upload own verification docs"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Providers read own verification docs" ON storage.objects;
CREATE POLICY "Providers read own verification docs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Providers update own verification docs" ON storage.objects;
CREATE POLICY "Providers update own verification docs"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- =============================================================
-- SECTION 7: PROVIDER TRUST SCORE VIEW (aggregates only)
-- =============================================================
-- Transparent 100-point formula:
--   Verified      30 pts  (profiles.is_verified)
--   Rating        30 pts  smoothed avg (2 priors @ 4.0), 0 if none
--   Experience    20 pts  min(completed_bookings,20)/20*20
--   Reliability   10 pts  (1 - cancelled/total)*10  (10 if no bookings)
--   Check-in use  10 pts  share of completed with arrived_at (0 if none)
-- Tier: Gold>=80, Silver>=60, Bronze>=40, else New; forced New if
-- completed_bookings < 2.

CREATE OR REPLACE VIEW public.provider_trust_scores AS
WITH per_provider AS (
  SELECT
    p.id AS provider_id,
    COALESCE(p.is_verified, false) AS is_verified,
    COALESCE(rv.review_count, 0)   AS review_count,
    COALESCE(rv.avg_rating, 0)     AS avg_rating,
    COALESCE(bk.total_bookings, 0)        AS total_bookings,
    COALESCE(bk.completed_bookings, 0)    AS completed_bookings,
    COALESCE(bk.cancelled_bookings, 0)    AS cancelled_bookings,
    COALESCE(bk.arrived_completed, 0)     AS arrived_completed
  FROM public.profiles p
  LEFT JOIN (
    SELECT provider_id, COUNT(*) AS review_count, AVG(rating) AS avg_rating
    FROM public.reviews GROUP BY provider_id
  ) rv ON rv.provider_id = p.id
  LEFT JOIN (
    SELECT
      provider_id,
      COUNT(*) AS total_bookings,
      COUNT(*) FILTER (WHERE status = 'completed') AS completed_bookings,
      COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_bookings,
      COUNT(*) FILTER (WHERE status = 'completed' AND arrived_at IS NOT NULL) AS arrived_completed
    FROM public.bookings GROUP BY provider_id
  ) bk ON bk.provider_id = p.id
  WHERE p.role = 'provider'
),
scored AS (
  SELECT
    provider_id, is_verified, review_count, avg_rating,
    total_bookings, completed_bookings, cancelled_bookings, arrived_completed,
    -- smoothed rating: (sum + 2*4.0) / (count + 2); 0 when no reviews
    CASE WHEN review_count > 0
      THEN ((avg_rating * review_count + 8.0) / (review_count + 2)) / 5.0 * 30
      ELSE 0 END AS rating_pts,
    LEAST(completed_bookings, 20)::NUMERIC / 20 * 20 AS experience_pts,
    CASE WHEN total_bookings > 0
      THEN (1 - cancelled_bookings::NUMERIC / total_bookings) * 10
      ELSE 10 END AS reliability_pts,
    CASE WHEN completed_bookings > 0
      THEN arrived_completed::NUMERIC / completed_bookings * 10
      ELSE 0 END AS checkin_pts
  FROM per_provider
)
SELECT
  provider_id,
  review_count,
  ROUND(avg_rating::NUMERIC, 1) AS avg_rating,
  completed_bookings,
  total_bookings,
  cancelled_bookings,
  ROUND(rating_pts)::INTEGER      AS rating_points,
  ROUND(experience_pts)::INTEGER  AS experience_points,
  ROUND(reliability_pts)::INTEGER AS reliability_points,
  ROUND(checkin_pts)::INTEGER     AS checkin_points,
  (CASE WHEN is_verified THEN 30 ELSE 0 END
   + ROUND(rating_pts)::INTEGER
   + ROUND(experience_pts)::INTEGER
   + ROUND(reliability_pts)::INTEGER
   + ROUND(checkin_pts)::INTEGER) AS trust_score,
  CASE
    WHEN completed_bookings < 2 THEN 'New'
    WHEN (CASE WHEN is_verified THEN 30 ELSE 0 END
        + ROUND(rating_pts)::INTEGER
        + ROUND(experience_pts)::INTEGER
        + ROUND(reliability_pts)::INTEGER
        + ROUND(checkin_pts)::INTEGER) >= 80 THEN 'Gold'
    WHEN (CASE WHEN is_verified THEN 30 ELSE 0 END
        + ROUND(rating_pts)::INTEGER
        + ROUND(experience_pts)::INTEGER
        + ROUND(reliability_pts)::INTEGER
        + ROUND(checkin_pts)::INTEGER) >= 60 THEN 'Silver'
    WHEN (CASE WHEN is_verified THEN 30 ELSE 0 END
        + ROUND(rating_pts)::INTEGER
        + ROUND(experience_pts)::INTEGER
        + ROUND(reliability_pts)::INTEGER
        + ROUND(checkin_pts)::INTEGER) >= 40 THEN 'Bronze'
    ELSE 'New'
  END AS tier
FROM scored;

GRANT SELECT ON public.provider_trust_scores TO anon, authenticated;

-- ── Task 8 table grants (mirrors grants.sql) ──
GRANT SELECT, INSERT, UPDATE, DELETE ON public.emergency_contacts TO authenticated;
GRANT SELECT, INSERT ON public.safety_events TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.provider_verifications TO authenticated;

-- =============================================================
-- TASK 9 SECTIONS (merged from task9_updates.sql)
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

-- =============================================================
-- SECTION 10: TASK 10 — PACKAGES, ADD-ONS, AVAILABILITY & TIME OFF
-- =============================================================

CREATE TABLE IF NOT EXISTS public.service_packages (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id     UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  description    TEXT,
  price          NUMERIC NOT NULL CHECK (price >= 0),
  duration_hours NUMERIC CHECK (duration_hours > 0),
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.service_addons (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  price      NUMERIC NOT NULL CHECK (price >= 0),
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_packages_service_id ON public.service_packages(service_id);
CREATE INDEX IF NOT EXISTS idx_service_addons_service_id   ON public.service_addons(service_id);

ALTER TABLE public.service_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_addons   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active service packages" ON public.service_packages;
CREATE POLICY "Public can view active service packages"
  ON public.service_packages FOR SELECT
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.services s
        WHERE s.id = service_id AND s.is_active = true
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.services s
      WHERE s.id = service_id AND s.provider_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Providers can insert own service packages" ON public.service_packages;
CREATE POLICY "Providers can insert own service packages"
  ON public.service_packages FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

DROP POLICY IF EXISTS "Providers can update own service packages" ON public.service_packages;
CREATE POLICY "Providers can update own service packages"
  ON public.service_packages FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

DROP POLICY IF EXISTS "Providers can delete own service packages" ON public.service_packages;
CREATE POLICY "Providers can delete own service packages"
  ON public.service_packages FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

DROP POLICY IF EXISTS "Public can view active service addons" ON public.service_addons;
CREATE POLICY "Public can view active service addons"
  ON public.service_addons FOR SELECT
  USING (
    (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.services s
        WHERE s.id = service_id AND s.is_active = true
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.services s
      WHERE s.id = service_id AND s.provider_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Providers can insert own service addons" ON public.service_addons;
CREATE POLICY "Providers can insert own service addons"
  ON public.service_addons FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

DROP POLICY IF EXISTS "Providers can update own service addons" ON public.service_addons;
CREATE POLICY "Providers can update own service addons"
  ON public.service_addons FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

DROP POLICY IF EXISTS "Providers can delete own service addons" ON public.service_addons;
CREATE POLICY "Providers can delete own service addons"
  ON public.service_addons FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.services s
      JOIN public.profiles p ON p.id = s.provider_id
      WHERE s.id = service_id
        AND s.provider_id = auth.uid()
        AND p.role = 'provider'
    )
  );

CREATE OR REPLACE FUNCTION public.limit_service_packages()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF NEW.is_active = true THEN
    SELECT COUNT(*) INTO v_count
    FROM public.service_packages
    WHERE service_id = NEW.service_id
      AND is_active = true
      AND id <> NEW.id;
    IF v_count >= 6 THEN
      RAISE EXCEPTION 'Maximum 6 active packages allowed per service.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_limit_service_packages ON public.service_packages;
CREATE TRIGGER trg_limit_service_packages
  BEFORE INSERT OR UPDATE ON public.service_packages
  FOR EACH ROW
  EXECUTE FUNCTION public.limit_service_packages();

CREATE OR REPLACE FUNCTION public.limit_service_addons()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF NEW.is_active = true THEN
    SELECT COUNT(*) INTO v_count
    FROM public.service_addons
    WHERE service_id = NEW.service_id
      AND is_active = true
      AND id <> NEW.id;
    IF v_count >= 8 THEN
      RAISE EXCEPTION 'Maximum 8 active add-ons allowed per service.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_limit_service_addons ON public.service_addons;
CREATE TRIGGER trg_limit_service_addons
  BEFORE INSERT OR UPDATE ON public.service_addons
  FOR EACH ROW
  EXECUTE FUNCTION public.limit_service_addons();

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS package_id      UUID REFERENCES public.service_packages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS addon_ids       UUID[],
  ADD COLUMN IF NOT EXISTS price_breakdown JSONB;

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
  v_has_pkg_or_addons BOOLEAN;
  v_base_label       TEXT;
  v_base_price       NUMERIC;
  v_pkg_name         TEXT;
  v_pkg_price        NUMERIC;
  v_pkg_service_id   UUID;
  v_pkg_active       BOOLEAN;
  v_addon_count      INTEGER;
  v_distinct_count   INTEGER;
  v_addons_total     NUMERIC := 0;
  v_addons_json      JSONB := '[]'::jsonb;
  v_total            NUMERIC;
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

  NEW.provider_id := v_service_provider;

  v_has_pkg_or_addons := (NEW.package_id IS NOT NULL)
    OR (NEW.addon_ids IS NOT NULL AND cardinality(NEW.addon_ids) > 0);

  IF NOT v_has_pkg_or_addons THEN
    NEW.total_price := v_service_price;
    NEW.price_breakdown := NULL;
    RETURN NEW;
  END IF;

  IF NEW.package_id IS NOT NULL THEN
    SELECT name, price, service_id, is_active
    INTO v_pkg_name, v_pkg_price, v_pkg_service_id, v_pkg_active
    FROM public.service_packages
    WHERE id = NEW.package_id;

    IF NOT FOUND OR v_pkg_service_id <> NEW.service_id OR NOT v_pkg_active THEN
      RAISE EXCEPTION 'Selected package is invalid or inactive.';
    END IF;
    v_base_label := v_pkg_name;
    v_base_price := v_pkg_price;
  ELSE
    v_base_label := 'Hourly rate';
    v_base_price := v_service_price;
  END IF;

  IF NEW.addon_ids IS NOT NULL AND cardinality(NEW.addon_ids) > 0 THEN
    SELECT count(*), count(DISTINCT x)
    INTO v_addon_count, v_distinct_count
    FROM unnest(NEW.addon_ids) AS x;

    IF v_addon_count <> v_distinct_count THEN
      RAISE EXCEPTION 'Duplicate add-on IDs are not allowed.';
    END IF;

    SELECT count(*),
           COALESCE(SUM(a.price), 0),
           COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'price', a.price) ORDER BY a.created_at, a.id), '[]'::jsonb)
    INTO v_addon_count, v_addons_total, v_addons_json
    FROM public.service_addons a
    WHERE a.id = ANY(NEW.addon_ids)
      AND a.service_id = NEW.service_id
      AND a.is_active = true;

    IF v_addon_count <> v_distinct_count THEN
      RAISE EXCEPTION 'One or more selected add-ons are invalid or inactive.';
    END IF;
  END IF;

  v_total := v_base_price + COALESCE(v_addons_total, 0);
  NEW.total_price := v_total;
  NEW.price_breakdown := jsonb_build_object(
    'base_label', v_base_label,
    'base_price', v_base_price,
    'addons', COALESCE(v_addons_json, '[]'::jsonb),
    'total', v_total
  );

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.bookings_package_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.package_id IS DISTINCT FROM OLD.package_id
     OR NEW.addon_ids IS DISTINCT FROM OLD.addon_ids
     OR NEW.price_breakdown IS DISTINCT FROM OLD.price_breakdown THEN
    RAISE EXCEPTION 'Package and price breakdown fields cannot be modified after booking creation.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_package_immutable ON public.bookings;
CREATE TRIGGER trg_bookings_package_immutable
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.bookings_package_immutable();

CREATE TABLE IF NOT EXISTS public.provider_availability (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  weekday     SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  slot        TEXT NOT NULL CHECK (slot IN (
    '8:00 AM – 10:00 AM',
    '10:00 AM – 12:00 PM',
    '2:00 PM – 4:00 PM',
    '4:00 PM – 6:00 PM',
    '6:00 PM – 8:00 PM'
  )),
  UNIQUE (provider_id, weekday, slot)
);

CREATE TABLE IF NOT EXISTS public.provider_time_off (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  off_date    DATE NOT NULL,
  reason      TEXT,
  UNIQUE (provider_id, off_date)
);

CREATE INDEX IF NOT EXISTS idx_provider_availability_provider ON public.provider_availability(provider_id);
CREATE INDEX IF NOT EXISTS idx_provider_time_off_provider     ON public.provider_time_off(provider_id);

ALTER TABLE public.provider_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_time_off     ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view provider availability" ON public.provider_availability;
CREATE POLICY "Public can view provider availability"
  ON public.provider_availability FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Providers can insert own availability" ON public.provider_availability;
CREATE POLICY "Providers can insert own availability"
  ON public.provider_availability FOR INSERT
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

DROP POLICY IF EXISTS "Providers can update own availability" ON public.provider_availability;
CREATE POLICY "Providers can update own availability"
  ON public.provider_availability FOR UPDATE
  USING (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

DROP POLICY IF EXISTS "Providers can delete own availability" ON public.provider_availability;
CREATE POLICY "Providers can delete own availability"
  ON public.provider_availability FOR DELETE
  USING (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

DROP POLICY IF EXISTS "Public can view provider time off" ON public.provider_time_off;
CREATE POLICY "Public can view provider time off"
  ON public.provider_time_off FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Providers can insert own time off" ON public.provider_time_off;
CREATE POLICY "Providers can insert own time off"
  ON public.provider_time_off FOR INSERT
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

DROP POLICY IF EXISTS "Providers can update own time off" ON public.provider_time_off;
CREATE POLICY "Providers can update own time off"
  ON public.provider_time_off FOR UPDATE
  USING (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  )
  WITH CHECK (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

DROP POLICY IF EXISTS "Providers can delete own time off" ON public.provider_time_off;
CREATE POLICY "Providers can delete own time off"
  ON public.provider_time_off FOR DELETE
  USING (
    auth.uid() = provider_id
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'provider')
  );

CREATE OR REPLACE FUNCTION public.bookings_check_availability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_provider_id UUID;
BEGIN
  SELECT provider_id INTO v_provider_id
  FROM public.services
  WHERE id = NEW.service_id;

  IF v_provider_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.provider_time_off
    WHERE provider_id = v_provider_id
      AND off_date = NEW.booking_date
  ) THEN
    RAISE EXCEPTION 'Provider is on leave on that date';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.provider_availability
    WHERE provider_id = v_provider_id
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.provider_availability
      WHERE provider_id = v_provider_id
        AND weekday = EXTRACT(DOW FROM NEW.booking_date)::SMALLINT
        AND slot = NEW.booking_time
    ) THEN
      RAISE EXCEPTION 'Provider is not available at that time';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_check_availability ON public.bookings;
CREATE TRIGGER trg_bookings_check_availability
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.bookings_check_availability();

GRANT SELECT ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO authenticated;

-- Task 10 fix indexes
CREATE INDEX IF NOT EXISTS idx_provider_availability_provider_dow ON public.provider_availability(provider_id, weekday);

-- =============================================================
-- TASK 11 SECTIONS (merged from task11_updates.sql)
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
CREATE OR REPLACE VIEW public.platform_revenue_by_month AS
SELECT
  to_char(b.booking_date::date, 'YYYY-MM') AS month,
  count(*) FILTER (WHERE b.status = 'completed') AS completed_bookings,
  COALESCE(sum(b.total_price) FILTER (WHERE b.status = 'completed'), 0) AS gross_service_amount,
  COALESCE(sum(b.platform_fee) FILTER (WHERE b.status = 'completed'), 0) AS platform_fees,
  COALESCE(sum(b.commission_amount) FILTER (WHERE b.status = 'completed'), 0) AS commission_total,
  COALESCE((SELECT sum(amount) FROM public.platform_payments pp WHERE pp.kind = 'pro_plan' AND to_char(pp.created_at, 'YYYY-MM') = to_char(b.booking_date::date, 'YYYY-MM')), 0) AS pro_plan_revenue,
  COALESCE((SELECT sum(amount) FROM public.platform_payments pp WHERE pp.kind = 'boost' AND to_char(pp.created_at, 'YYYY-MM') = to_char(b.booking_date::date, 'YYYY-MM')), 0) AS boost_revenue,
  COALESCE(sum(b.platform_fee) FILTER (WHERE b.status = 'completed'), 0)
    + COALESCE(sum(b.commission_amount) FILTER (WHERE b.status = 'completed'), 0)
    + COALESCE((SELECT sum(amount) FROM public.platform_payments pp WHERE pp.kind = 'pro_plan' AND to_char(pp.created_at, 'YYYY-MM') = to_char(b.booking_date::date, 'YYYY-MM')), 0)
    + COALESCE((SELECT sum(amount) FROM public.platform_payments pp WHERE pp.kind = 'boost' AND to_char(pp.created_at, 'YYYY-MM') = to_char(b.booking_date::date, 'YYYY-MM')), 0) AS total_revenue
FROM public.bookings b
GROUP BY to_char(b.booking_date::date, 'YYYY-MM');

CREATE OR REPLACE FUNCTION public.admin_revenue_summary(p_months INTEGER DEFAULT 6)
RETURNS SETOF public.platform_revenue_by_month
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin only.'; END IF;
  RETURN QUERY SELECT * FROM public.platform_revenue_by_month
  ORDER BY month DESC LIMIT GREATEST(1, LEAST(COALESCE(p_months, 6), 24));
END $$;
GRANT EXECUTE ON FUNCTION public.admin_revenue_summary(INTEGER) TO authenticated;

-- ── 11. Indexes ──
CREATE INDEX IF NOT EXISTS idx_bookings_provider_status ON public.bookings(provider_id, status);
CREATE INDEX IF NOT EXISTS idx_platform_payments_provider_created ON public.platform_payments(provider_id, created_at);

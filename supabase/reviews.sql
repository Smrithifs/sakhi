-- =============================================================
-- Sakhi — Ratings & Reviews System (Task 4)
-- =============================================================
-- Run this script in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
-- =============================================================

-- 1. Create the reviews table ---------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating      INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Performance indexes --------------------------------------
CREATE INDEX IF NOT EXISTS idx_reviews_provider_id ON public.reviews(provider_id);
CREATE INDEX IF NOT EXISTS idx_reviews_customer_id ON public.reviews(customer_id);
CREATE INDEX IF NOT EXISTS idx_reviews_booking_id ON public.reviews(booking_id);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON public.reviews(created_at DESC);

-- 3. Enable Row Level Security --------------------------------
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- 4. Trigger to enforce database-level review integrity -------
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
  -- Look up referenced booking
  SELECT status, customer_id, provider_id
  INTO v_booking_status, v_booking_customer, v_booking_provider
  FROM public.bookings
  WHERE id = NEW.booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Referenced booking does not exist.';
  END IF;

  -- 1. Only completed bookings can be reviewed
  IF v_booking_status <> 'completed' THEN
    RAISE EXCEPTION 'Reviews can only be submitted for completed bookings (current status: %).', v_booking_status;
  END IF;

  -- 2. Customer ID must match the booking's customer
  IF NEW.customer_id <> v_booking_customer THEN
    RAISE EXCEPTION 'You can only review bookings that belong to you.';
  END IF;

  -- 3. Automatically ensure provider_id matches the booking's provider
  NEW.provider_id := v_booking_provider;

  -- 4. Customer cannot review themselves
  IF NEW.customer_id = NEW.provider_id THEN
    RAISE EXCEPTION 'Customer cannot review their own service.';
  END IF;

  -- 5. Rating range validation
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


-- Prevent modifying booking_id, customer_id, or provider_id after creation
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


-- 5. Row Level Security Policies ------------------------------

-- SELECT: Public and authenticated users can read all reviews
DROP POLICY IF EXISTS "Anyone can view reviews" ON public.reviews;
CREATE POLICY "Anyone can view reviews"
  ON public.reviews FOR SELECT
  USING (true);

-- INSERT: Customers can submit reviews only for their own completed bookings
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

-- UPDATE: Customers can update only their own reviews
DROP POLICY IF EXISTS "Customers can update own reviews" ON public.reviews;
CREATE POLICY "Customers can update own reviews"
  ON public.reviews FOR UPDATE
  USING (auth.uid() = customer_id)
  WITH CHECK (auth.uid() = customer_id);

-- DELETE: Customers can delete only their own reviews
DROP POLICY IF EXISTS "Customers can delete own reviews" ON public.reviews;
CREATE POLICY "Customers can delete own reviews"
  ON public.reviews FOR DELETE
  USING (auth.uid() = customer_id);


-- 6. Provider Rating Aggregate View ---------------------------
-- Computes real-time average ratings and counts from genuine review records
CREATE OR REPLACE VIEW public.provider_rating_stats AS
SELECT
  provider_id,
  COUNT(id)::INTEGER AS total_reviews,
  ROUND(AVG(rating)::NUMERIC, 1) AS average_rating
FROM public.reviews
GROUP BY provider_id;

GRANT SELECT ON public.provider_rating_stats TO anon, authenticated;


-- 7. Profiles Policy for Public Review Attribution ------------
-- Allows displaying the reviewer's full name alongside published reviews
DROP POLICY IF EXISTS "Public can view reviewer names" ON public.profiles;
CREATE POLICY "Public can view reviewer names"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.reviews
      WHERE reviews.customer_id = profiles.id
    )
  );

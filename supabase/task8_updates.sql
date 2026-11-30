-- =============================================================
-- Sakhi — Task 8 Updates: Safety, Trust Score & Verification
-- =============================================================
-- DEMO-LEVEL safety and verification system — NOT a real
-- background check and NOT a substitute for emergency services.
-- Safe to run multiple times (fully idempotent).
-- Run AFTER complete_setup.sql + grants.sql.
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

-- =============================================================
-- Sakhi — Task 10 Updates: Service Packages, Add-ons,
-- Provider Availability Calendar & Time Off
-- =============================================================
-- Safe to run multiple times (fully idempotent).
-- Run AFTER task9_updates.sql / complete_setup.sql.
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- PART B: Service Packages & Add-ons
-- ─────────────────────────────────────────────────────────────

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

-- SELECT: active rows of active services for everyone; owning providers see all their own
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

-- Triggers: Max 6 active packages and 8 active add-ons per service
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

-- Bookings columns for packages & add-ons
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS package_id      UUID REFERENCES public.service_packages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS addon_ids       UUID[],
  ADD COLUMN IF NOT EXISTS price_breakdown JSONB;

-- Update BEFORE INSERT price trigger (preserving all existing rules)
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

  -- Ensure provider is derived directly from database record
  NEW.provider_id := v_service_provider;

  v_has_pkg_or_addons := (NEW.package_id IS NOT NULL)
    OR (NEW.addon_ids IS NOT NULL AND cardinality(NEW.addon_ids) > 0);

  IF NOT v_has_pkg_or_addons THEN
    NEW.total_price := v_service_price;
    NEW.price_breakdown := NULL;
    RETURN NEW;
  END IF;

  -- Package validation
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

  -- Add-ons validation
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

-- Immutability trigger for package_id, addon_ids, price_breakdown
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

-- ─────────────────────────────────────────────────────────────
-- PART C: Provider Availability Calendar & Time Off
-- ─────────────────────────────────────────────────────────────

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

-- Availability & Time-off enforcement trigger on bookings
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

-- Grants for Task 10 tables
GRANT SELECT ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.service_packages, public.service_addons, public.provider_availability, public.provider_time_off TO authenticated;

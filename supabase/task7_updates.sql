-- =============================================================
-- Sakhi — Task 7 Updates: Verified Badge & Booking Slot Conflicts
-- =============================================================
-- Incremental migration for projects that already ran
-- complete_setup.sql (or task6_updates.sql) before Task 7.
-- Safe to run multiple times (fully idempotent).
--
-- What this does:
--   1. Adds profiles.is_verified (BOOLEAN, default false) — set
--      manually by an admin in the Supabase dashboard.
--   2. Locks is_verified in the profile UPDATE policy so users
--      cannot self-verify.
--   3. Adds a partial UNIQUE index preventing a provider from
--      having two active (pending/confirmed) bookings at the same
--      booking_date + booking_time.
-- =============================================================

-- 1. Verified badge column
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false;

-- 2. Re-create the profile UPDATE policy so is_verified cannot be
--    changed by the user (role stays locked too).
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_verified = (SELECT p.is_verified FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 3. One active booking per provider per date+time slot.
--    Cancelled/completed bookings do not block the slot.
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_no_double_booking
  ON public.bookings (provider_id, booking_date, booking_time)
  WHERE status IN ('pending', 'confirmed');

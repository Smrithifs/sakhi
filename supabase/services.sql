-- =============================================================
-- Sakhi — Services Table and Security Policies
-- =============================================================
-- Run this script in the Supabase SQL Editor.
-- Safe to run multiple times (idempotent).
-- =============================================================

-- 1. Create the services table --------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  service_name TEXT NOT NULL,
  category     TEXT NOT NULL,
  description  TEXT,
  price        NUMERIC NOT NULL CHECK (price >= 0),
  location     TEXT,
  image_url    TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Indexes for performance ----------------------------------
CREATE INDEX IF NOT EXISTS idx_services_provider_id ON public.services(provider_id);
CREATE INDEX IF NOT EXISTS idx_services_category ON public.services(category);
CREATE INDEX IF NOT EXISTS idx_services_is_active ON public.services(is_active);
CREATE INDEX IF NOT EXISTS idx_services_created_at ON public.services(created_at DESC);

-- 3. Enable Row Level Security --------------------------------
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- 4. Row Level Security Policies ------------------------------

-- PUBLIC & AUTHENTICATED USERS:
-- Can view active service listings.
-- Providers can also view their own inactive listings.
DROP POLICY IF EXISTS "Anyone can view active services" ON public.services;
CREATE POLICY "Anyone can view active services"
  ON public.services FOR SELECT
  USING (
    is_active = true
    OR (auth.uid() IS NOT NULL AND auth.uid() = provider_id)
  );

-- SERVICE PROVIDERS:
-- Can insert their own service listings.
-- Must be authenticated, provider_id must match auth.uid(),
-- and user's role in profiles must be 'provider'.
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

-- SERVICE PROVIDERS:
-- Can update only their own service listings.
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

-- SERVICE PROVIDERS:
-- Can delete only their own service listings.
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

-- 5. Profiles RLS enhancement for provider info ---------------
-- Allows public/authenticated users to view provider profile info
-- (full_name, role) for active service discovery without exposing
-- sensitive customer profile data.
DROP POLICY IF EXISTS "Public can view provider profiles" ON public.profiles;
CREATE POLICY "Public can view provider profiles"
  ON public.profiles FOR SELECT
  USING (role = 'provider');

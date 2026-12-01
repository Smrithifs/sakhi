-- Sakhi — Task 10 fix: indexes for booking lookups (idempotent)
CREATE INDEX IF NOT EXISTS idx_bookings_provider_date_time ON public.bookings(provider_id, booking_date, booking_time);
CREATE INDEX IF NOT EXISTS idx_provider_availability_provider_dow ON public.provider_availability(provider_id, weekday);

-- =============================================================
-- Sakhi — Sample Services Data Setup
-- =============================================================
-- ⚠️  SUPERSEDED: for a populated demo database prefer
--     supabase/seed_demo_data.sql, which creates demo provider
--     and customer accounts plus services, bookings and reviews
--     in one run. This file still works if you only want to add
--     listings under your own provider account.
-- =============================================================
-- INSTRUCTIONS:
-- 1. Create a Provider account first:
--    - Go to the Sakhi website and click "Sign In" -> "Create one".
--    - Enter your details and select Account Type: "Provider".
--    - Complete the signup process.
--
-- 2. Find your Provider ID in Supabase:
--    Run the following query in the Supabase SQL Editor:
--
--      SELECT id, full_name, role FROM public.profiles WHERE role = 'provider';
--
--    Copy the UUID (e.g., 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11').
--
-- 3. Run the automated script below, OR replace the placeholder in
--    the manual INSERT statements at the bottom.
-- =============================================================

-- OPTION A: Automated Insert (uses the first registered provider)
DO $$
DECLARE
  v_provider_id UUID;
BEGIN
  -- Get the first available provider ID
  SELECT id INTO v_provider_id
  FROM public.profiles
  WHERE role = 'provider'
  LIMIT 1;

  IF v_provider_id IS NULL THEN
    RAISE NOTICE 'No provider account found! Please register a user with role "provider" first.';
    RETURN;
  END IF;

  RAISE NOTICE 'Inserting sample services for provider ID: %', v_provider_id;

  INSERT INTO public.services (provider_id, service_name, category, description, price, location, image_url, is_active)
  VALUES
    (
      v_provider_id,
      'Deep Home Cleaning & Sanitization',
      'Cleaning',
      'Comprehensive deep cleaning for kitchens, bathrooms, floors and dusting using professional eco-friendly supplies.',
      350,
      'Indiranagar, Bengaluru',
      'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Move-In / Move-Out Deep Clean',
      'Cleaning',
      'Thorough turnaround cleaning for vacant apartments, balconies, cabinets, window tracks and tiles.',
      450,
      'Koramangala, Bengaluru',
      'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Authentic South Indian Home Chef',
      'Cooking',
      'Nutritious home-cooked South Indian meals: tiffins, sambar, rasam, kootu, poriyal and traditional thalis.',
      600,
      'Malleshwaram, Bengaluru',
      'https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'North Indian Daily Meals & Rotis',
      'Cooking',
      'Fresh hot rotis, parathas, subzis, and healthy dal preparations tailored for daily family dinners.',
      520,
      'RT Nagar, Bengaluru',
      'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Certified Infant & Newborn Nanny',
      'Childcare',
      'Trained and certified nanny with first aid knowledge. Experienced in infant feeding, baby massage and bedtime routines.',
      800,
      'Indiranagar, Bengaluru',
      'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'After-School Care & Homework Help',
      'Childcare',
      'Safe, engaging supervision for school-going kids aged 4-12. Includes snack preparation and homework guidance.',
      600,
      'HSR Layout, Bengaluru',
      'https://images.unsplash.com/photo-1502086223501-7ea6ecd79368?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Compassionate Senior Companion Care',
      'Elderly Care',
      'Daily living assistance for senior citizens including medication reminders, gentle walks, meal assistance and friendly companionship.',
      700,
      'Rajajinagar, Bengaluru',
      'https://images.unsplash.com/photo-1576765608535-5f04d1e3f289?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'CBSE / ICSE Maths & Science Tutoring',
      'Tutoring',
      'Personalized tutoring for classes 6 to 10. Focus on concept clarity, regular practice problems and exam preparation.',
      500,
      'Koramangala, Bengaluru',
      'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Bridal & Occasion Makeup Artistry',
      'Beauty',
      'HD airbrush bridal makeup, traditional looks, hair styling and saree draping for weddings and festive functions.',
      2500,
      'MG Road, Bengaluru',
      'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      v_provider_id,
      'Hatha Yoga & Morning Pranayama',
      'Yoga',
      'Certified yoga instructor for at-home sessions focusing on flexibility, stress relief, breathing exercises and posture alignment.',
      600,
      'Sadashivanagar, Bengaluru',
      'https://images.unsplash.com/photo-1545205597-3d9d02c29597?auto=format&fit=crop&w=600&q=80',
      true
    );

  RAISE NOTICE '10 sample services successfully inserted!';
END $$;


-- =============================================================
-- OPTION B: Manual Insert Template
-- If you want to specify a specific provider UUID directly,
-- replace '<YOUR_PROVIDER_UUID>' below and run:
-- =============================================================
/*
INSERT INTO public.services (provider_id, service_name, category, description, price, location, image_url, is_active)
VALUES
  (
    '<YOUR_PROVIDER_UUID>',
    'Deep Home Cleaning & Sanitization',
    'Cleaning',
    'Comprehensive deep cleaning for kitchens, bathrooms, floors and dusting.',
    350,
    'Indiranagar, Bengaluru',
    'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=600&q=80',
    true
  );
*/

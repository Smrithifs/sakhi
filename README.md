# 🌸 Sakhi — Trusted Home Services

> Book verified local helpers for cleaning, cooking, childcare, elderly care, tutoring, beauty and yoga — safely, with pay-after-service and real reviews.
> **Live:** https://smrithifs.github.io/sakhi/

A vanilla HTML/CSS/JS single-page app backed by Supabase (Auth, Postgres + RLS, Storage). No build step — deploys straight to GitHub Pages.

## Features

### Customers
- Landing page with live stats, categories, featured providers, testimonials
- Browse/search/filter, service detail with packages, add-ons, trust badges, "Customers also booked"
- Single + recurring (weekly series) bookings, cart checkout, demo payments
- Safety layer: emergency contact, booking share via WhatsApp, SOS (dials 112), arrival/finish timeline
- "Near you" recommendations from profile address; "Book again"

### Providers
- Service listings CRUD, packages & add-ons manager, availability calendar + days off
- Booking actions (Arrived/Finished/Complete), series confirm-all, earnings chart (Net/Gross)
- ID verification upload, Sakhi Pro plan (demo), featured-listing boosts

### Safety & Trust
- Verified badges, provider trust score (verified/rating/experience/reliability), ID review workflow
- Emergency contacts (owner-only RLS), safety event log, admin oversight

### Business model (fictional)
- Customer platform fee (~3% / 1.5% series, min ₹5 max ₹29), provider commission (12% Free / 8% Pro)
- Pro plan ₹299/mo demo, boosts ₹99/wk demo — all computed by DB triggers; admin revenue dashboard + fee settings

### Admin
- Profile → Admin Dashboard: counters, verification review (signed doc URLs), providers, safety log, revenue tab

## Architecture

```mermaid
flowchart LR
  Browser["Browser SPA<br/>(vanilla JS, /sakhi/)"] --> SB["Supabase<br/>Auth · Postgres+RLS · Storage"]
  SB --> DB[("public schema<br/>triggers enforce prices, fees,<br/>availability, immutability")]
```

## Data model (key tables)
`profiles, services, bookings, reviews, emergency_contacts, safety_events, admin_users, provider_verifications, provider_trust_scores (view), service_packages, service_addons, provider_availability, provider_time_off, platform_settings, provider_subscriptions, platform_payments`

Key triggers: `validate_booking_update` (status/payment rules), `trg_set_booking_price` (server-side pricing), `trg_z_bookings_set_fees` (fee/commission/net), `trg_bookings_check_availability`, `trg_bookings_recurrence_immutable`, `trg_bookings_fees_immutable`, `trg_services_protect_featured`.

## Security model
- RLS on every table; `is_admin()` SECURITY DEFINER; `admin_users` has no app-role grants
- Publishable key only in frontend; private `verification-docs` bucket with folder-scoped policies
- All fee/price math server-side; immutability triggers block client tampering
- Global error handler; no secrets in repo

## Setup (in order)
1. `supabase/complete_setup.sql` (or run each `task*_updates.sql`)
2. `supabase/grants.sql`
3. Demo data (optional): `seed_demo_data.sql` → `seed_task8_demo.sql` → `seed_task9_demo.sql` → `seed_task10_demo.sql` → `seed_task11_demo.sql`
4. Make admin: `insert into public.admin_users ...` then sign out/in (see `docs/USEFUL_QUERIES.sql`)

## Demo accounts (demo-only)
| Role | Email | Password |
|---|---|---|
| Provider | demo.provider1–30@sakhi.demo | Demo@12345 |
| Customer | demo.customer1–3@sakhi.demo | Demo@12345 |

## Testing
- Logic tests (not live): `node scratch/test_task7_logic.js`, `test_final_integration.js`, `test_task6_logic.js`
- Live checklist: `docs/TESTING_CHECKLIST.md` · Demo walkthrough: `docs/DEMO_SCRIPT.md` · Queries: `docs/USEFUL_QUERIES.sql`

## Screenshots
`screenshots/` — capture: landing, browse, service detail, booking, bookings, profile, provider dashboard, admin dashboard.

## Limitations & future scope
Demo payments only (real payments → Razorpay), no GST/tax handling, SOS doesn't dispatch, ID review is manual, no real background checks, no auto-renewing subscriptions. **Future:** regional languages (Kannada, Hindi) with native-speaker translation, real SMS/WhatsApp alerts, background-check integrations, native app/PWA.

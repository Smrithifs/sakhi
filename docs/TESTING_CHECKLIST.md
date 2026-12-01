# Sakhi — End-to-End Live Checklist
Run top to bottom. Mark each step.

## Setup
- [ ] Run `supabase/complete_setup.sql` then `supabase/grants.sql` in SQL Editor
- [ ] Optional demo data: `seed_demo_data.sql`, `seed_task8_demo.sql`, `seed_task9_demo.sql`, `seed_task10_demo.sql`, `seed_task11_demo.sql`
- [ ] Make yourself admin: `insert into public.admin_users ...` (see docs/USEFUL_QUERIES.sql), sign out/in

## Auth & Routing
- [ ] Guest → landing page; login → Home; refresh stays Home; logout → landing
- [ ] Password reset email link works; recovery not hijacked

## Customers
- [ ] Browse/search/filter by category; service detail shows packages, add-ons, fee breakdown, trust badge, "Customers also booked"
- [ ] Single booking + demo payment; booking card shows fee columns
- [ ] Recurring series: weekdays + weeks, conflict drop, progress, per-date report
- [ ] Cart checkout with package selection; Book again on completed booking
- [ ] Emergency contact save; Safety modal (WhatsApp/tel/SOS); timeline on booking card

## Providers
- [ ] My services: add/edit, packages & add-ons manager, Boost button
- [ ] Availability grid + days off; slot filtering on detail page
- [ ] Booking actions: Arrived → Finished → Mark Completed; Confirm all pending in series
- [ ] Profile: Pro card upgrade/cancel, earnings chart Net/Gross toggle, verification upload

## Admin (Profile → Admin Dashboard)
- [ ] Counters, Pending/Reviewed/Providers/Safety/Revenue tabs; approve/reject/revoke; signed doc URLs
- [ ] Revenue tab table + chart + Fee settings form saves
- [ ] Non-admin: no admin UI, RPCs reject

## Business model
- [ ] Fee columns populated on new bookings; fee settings change reflects in estimates
- [ ] Featured chip + top sort; Pro badge on cards

## Quality
- [ ] 360px mobile layout; keyboard nav + Esc closes modals; offline → shell + friendly message
- [ ] All demo data removable via `remove_demo_data.sql`

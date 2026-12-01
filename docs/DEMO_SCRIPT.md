# Sakhi — 6-Minute Demo Script

**Setup**: run all SQL files + seeds, make your account admin, sign out/in.

1. **Landing (0:30)** — open `/sakhi/` logged out: hero, stats, categories, featured providers, fair-pricing section, demo banner.
2. **Customer journey (1:30)** — login as `demo.customer1@sakhi.demo` / `Demo@12345`. Browse → detail: trust badge, packages, add-ons, fee breakdown, "Customers also booked". Book single → demo payment shows fee-inclusive total. Book again on a completed booking.
3. **Safety (1:00)** — Profile → Emergency contact → booking card Safety modal (WhatsApp/tel/SOS). Show provider Arrived/Finished timeline on another booking.
4. **Recurring (1:00)** — detail → Repeat weekly Mon/Wed/Fri × 4 weeks → preview with fee savings → Book Series → progress → bookings page series badges → Cancel all upcoming.
5. **Provider (1:00)** — login as `demo.provider1@sakhi.demo`: dashboard earnings Net/Gross, availability grid, packages manager, Boost, Pro upgrade (demo).
6. **Admin (0:30)** — admin profile → Admin Dashboard: counters, approve a pending verification, Revenue tab + fee settings.

## Likely viva questions
- **RLS?** Every table has policies; `is_admin()` is SECURITY DEFINER; admin_users has no app grants.
- **Price tampering?** BEFORE INSERT trigger recomputes price/fees server-side; client values overwritten.
- **Trust score?** SQL view: verified 30 + smoothed rating 30 + experience 20 + reliability 20.
- **Fee model?** 3%/1.5% customer fee (min/max clamps), 12%/8% commission, all in `trg_z_bookings_set_fees`.
- **Why vanilla JS?** Zero build step, GitHub Pages static hosting, vendored Supabase UMD — no CDN/runtime deps.
- **Limitations?** Demo payments only, no real background checks, SOS doesn't dispatch, ID review is manual, translations removed.

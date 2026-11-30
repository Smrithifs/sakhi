# Sakhi — Supabase Dashboard Setup Guide

This guide walks you through configuring the Sakhi backend **manually** in the
[Supabase Dashboard](https://supabase.com/dashboard). No CLI or password is
needed — everything is done with point-and-click plus one SQL script.

> **Golden rule:** only the *publishable* (`anon`) key ever goes in frontend
> code (`js/supabase-config.js`). Never paste the `service_role` key anywhere
> in this repo.

---

## Step 1 — Run the database schema (SQL Editor)

1. Open your project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. In the left sidebar click **SQL Editor**.
3. Click **+ New query** (top right).
4. Open `supabase/complete_setup.sql` from this repository, select all
   (`Ctrl+A`), copy (`Ctrl+C`), and paste into the editor.
5. Click **Run** (bottom right / `Ctrl+Enter`).
6. You should see `Success. No rows returned`.

`complete_setup.sql` is **fully idempotent** — every statement uses
`IF NOT EXISTS`, `DROP ... IF EXISTS`, or `CREATE OR REPLACE`. You can safely
re-run it at any time; it will not duplicate or break anything.

> If you already ran an older version of the schema, this one script brings
> you up to date (it adds `profiles.is_verified`, locks it in the update
> policy, and adds the booking slot-conflict index). Alternatively, run the
> smaller incremental file `supabase/task7_updates.sql` instead.

### What gets created

| Object | Purpose |
|---|---|
| `public.profiles` | User profiles linked to `auth.users` (`id`, `full_name`, `phone`, `role`, `address`, `is_verified`) |
| `public.services` | Service listings (`service_name`, `category`, `price`, `location`, `is_active`, `skills`, …) |
| `public.bookings` | Appointments (`booking_date`, `booking_time`, `status`, `payment_method`, `payment_status`, …) |
| `public.reviews` | 1–5 star reviews, one per completed booking |
| `idx_bookings_no_double_booking` | Partial unique index — one active booking per provider per date+time |
| Triggers | `on_auth_user_created`, `trg_set_booking_price`, `trg_validate_booking_update`, `trg_validate_review_submission`, `trg_validate_review_update` |
| View | `public.provider_rating_stats` |
| RLS | Enabled on all four tables with role-scoped policies |

---

## Step 2 — Configure Auth URLs

1. In the left sidebar go to **Authentication** → **URL Configuration**.
2. Set **Site URL** to:
   ```
   https://smrithifs.github.io/sakhi/
   ```
   (Keep the trailing slash — Sakhi is hosted on a sub-path.)
3. Under **Redirect URLs**, add all of these (one per line):
   ```
   https://smrithifs.github.io/sakhi/**
   http://localhost:8080/**
   http://127.0.0.1:5500/**
   ```
4. Click **Save**.

---

## Step 3 — Email confirmation (demo mode)

For demos you usually want instant sign-in without email confirmation:

1. Go to **Authentication** → **Sign In / Providers** (sometimes shown as
   **Providers**).
2. Click **Email** to expand it.
3. **Disable** the toggle labelled **Confirm email**.
4. Click **Save**.

> Re-enable it before any real production launch.

---

## Step 4 — Create demo accounts & sample services

1. Serve the app locally (e.g. VS Code Live Server at `http://127.0.0.1:5500`
   or `python -m http.server 3000`).
2. Open the app, click **Sign In** → **Create one**.
3. Register a **customer** account (e.g. `customer@example.com`).
4. Log out, then register a second account choosing **🔧 Provider**
   (e.g. `provider@example.com`).
5. Still logged in as the provider, open the Supabase **SQL Editor**, create
   a **New query**, paste the contents of `supabase/sample_services.sql`, and
   **Run**. It auto-detects your provider account and inserts 10 realistic
   Indian household services.
6. Refresh the app — the new listings appear in Browse.

---

## Step 5 — Verify a provider (manual badge)

The `✔ Verified` badge is driven by `profiles.is_verified`, which defaults to
`false` and **cannot** be changed by users (the update policy locks it).

1. Find the provider's user UUID: **Authentication** → **Users**, click the
   provider's email, copy the **UID**.
2. In **SQL Editor → New query**, run:

   ```sql
   UPDATE public.profiles
   SET is_verified = true
   WHERE id = '<provider uuid>';
   ```

3. Reload the app — the provider's service cards and detail page now show the
   **✔ Verified** badge.

---

## Step 6 — Quick verification queries

Run these in the SQL Editor to confirm everything is in place.

### RLS enabled on all four tables

```sql
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('profiles', 'services', 'bookings', 'reviews')
ORDER BY tablename;
```
Expected: `rowsecurity = true` for all four rows.

### Triggers exist

```sql
SELECT tgname, tgrelid::regclass AS table_name
FROM pg_trigger
WHERE NOT tgisinternal
ORDER BY tgrelid::regclass::text, tgname;
```
Expected rows include `on_auth_user_created`, `trg_set_booking_price`,
`trg_validate_booking_update`, `trg_validate_review_submission`, and
`trg_validate_review_update`.

### Slot-conflict index exists

```sql
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname = 'idx_bookings_no_double_booking';
```
Expected: one row with `WHERE (status = ANY (ARRAY['pending','confirmed']))`.

### is_verified column

```sql
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'profiles'
  AND column_name = 'is_verified';
```
Expected: `boolean`, default `false`.

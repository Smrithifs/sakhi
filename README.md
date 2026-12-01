# 🌸 Sakhi — Your Trusted Helper Network

**Live demo:** https://smrithifs.github.io/sakhi/

Sakhi is a modern web application connecting Indian households with verified, background-checked domestic helpers for cooking, cleaning, childcare, tutoring, elder care, beauty, and wellness services.

The platform provides a seamless, secure, role-based experience for both **Customers** (seeking services) and **Service Providers** (offering their skills), backed by **Supabase** authentication, PostgreSQL database, Row Level Security (RLS), and database-level business integrity triggers.

---

## 🌟 Key Features

### 🛒 Customer Experience
- **Secure Authentication**: Register and log in with email and password.
- **Dynamic Service Discovery**: Live catalog loaded from Supabase PostgreSQL database.
- **Real-Time Search & Category Filters**: Search by keyword or filter by Cleaning, Cooking, Childcare, Elder Care, Tutoring, Beauty, and Yoga.
- **Service & Provider Details**: View comprehensive service descriptions, provider names, locations, hourly rates, and verified badges.
- **Instant Booking Creation**: Schedule appointments with date validation (past dates blocked) and time slot selection.
- **Bookings Dashboard**: View all appointments grouped by status (`pending`, `confirmed`, `completed`, `cancelled`).
- **Cancellation**: Cancel pending appointments directly from the dashboard.
- **Ratings & Reviews**: Submit 1–5 star ratings and reviews for completed bookings; view community reviews.

### 🔧 Service Provider Experience
- **Provider Registration**: Sign up with role set to `provider`.
- **Profile & Listings Management**: View active service listings directly on the provider profile.
- **Incoming Booking Dashboard**: Manage incoming requests from customers.
- **Status Workflow Actions**:
  - Accept and confirm `pending` bookings.
  - Reject `pending` bookings with cancellation.
  - Mark `confirmed` appointments as `completed` after service delivery.
- **Reputation & Ratings**: Aggregated star rating and customer review counts displayed on public service cards.

### 🚀 Task 6 Advanced Enhancements
- **Feature 1: Provider Service Management**: Providers can add new services with custom title, category, description, price, location, skills, image URL, and active status toggle. Providers can edit or activate/deactivate listings at any time from their profile.
- **Feature 2: Real Cart Checkout Workflow**: Multi-item cart checkout collects distinct appointment dates, time windows, and service addresses for each item. Creates authentic individual records in the bookings table via shared insertBookingRecord logic with trigger-enforced prices.
- **Feature 3: Demo Online & Offline Payments**: Seamless choice between Pay now (demo) (simulated instant online gateway marking bookings paid) and Pay after service (cash/UPI upon completion marking bookings unpaid). Providers can mark completed unpaid bookings as paid via "Mark Payment Received".
- **Feature 4: Provider Dashboard Performance Stats**: Header stats on provider bookings dashboard displaying Total Bookings, Pending, Confirmed, Completed, Total Earnings (₹), Unpaid Dues (₹), Provider Rating & Review counts, and Active Listings count with graceful zero-handling.

### 🌐 Platform Utilities
- **Landing Page**: Logged-out visitors see a marketing landing page first (hero, live stats, categories, how-it-works, featured providers, testimonials, provider CTA) with the same design system; logged-in users go straight to the app. Auth-aware routing never hijacks password-recovery/email links.
- **Multilingual Support**: Real-time interface language switching between English, Hindi (हिन्दी), Tamil (தமிழ்), Telugu (తెలుగు), and Bengali (বাংলা).
- **Responsive Design**: Tailored desktop sidebar, tablet fluid layouts, and mobile bottom navigation bar (`#bottomNav`).
- **Sakhi Assistant**: Interactive helper chatbot answering common service and pricing queries.

### ✅ Task 7 Enhancements
- **GitHub Pages Ready**: All asset paths are relative, `.nojekyll` is included, cache-busting `?v=` tags on scripts, custom `404.html`, and auth redirects that work on the `/sakhi/` sub-path.
- **Forgot Password**: "Forgot password?" link on the login page sends a Supabase reset email; the `PASSWORD_RECOVERY` event renders a "Set new password" form (length + match validated).
- **Booking Slot Conflict Guard**: A partial unique index `(provider_id, booking_date, booking_time) WHERE status IN ('pending','confirmed')` blocks double-booking at the database level, with a friendly "That slot is already booked" message. Cart checkout keeps successful bookings and reports each failure reason.
- **Verified Badge**: `profiles.is_verified` (admin-set only — locked by RLS) shows a **✔ Verified** badge on service cards and the detail page.
- **Loading Skeletons**: Shimmer placeholders on service grids and the bookings page while data loads.
- **Friendly Empty States**: Cart, per-status bookings tabs, and no-search-results all show helpful messages and next actions.

---

## 🛠️ Tech Stack

- **Frontend**: HTML5, CSS3 (Modern Flexbox & CSS Grid, Custom CSS Variables), Vanilla JavaScript (ES6+).
- **Backend / Database**: [Supabase](https://supabase.com) (PostgreSQL 15+).
- **Client Library**: `@supabase/supabase-js` v2 (loaded via official jsDelivr CDN).
- **Security**: PostgreSQL Row Level Security (RLS), `BEFORE INSERT`/`BEFORE UPDATE` triggers for pricing and status integrity.
- **Fonts**: Playfair Display (Serif headers) & DM Sans (Body).

---

## 📂 Project Structure

```text
d:\Sakhi\
├── index.html                  # Single-Page Application (SPA) container
├── 404.html                    # Custom not-found page (GitHub Pages)
├── .nojekyll                   # Disables Jekyll processing on GitHub Pages
├── vercel.json                 # Vercel deployment routing configuration (secondary)
├── docs\
│   └── SUPABASE_SETUP.md       # Click-by-click Supabase dashboard setup guide
├── .env.example                # Environment variables template
├── .gitignore                  # Git ignore rules (.env, node_modules)
├── README.md                   # Complete documentation
├── js\
│   ├── supabase-config.js      # Supabase JS v2 client initialization
│   ├── auth.js                 # Authentication, user profiles, session restore & guards
│   ├── services.js             # Dynamic service catalog, search & category filters
│   ├── bookings.js             # Customer booking creation & provider management
│   └── reviews.js              # 1-5 star reviews modal, caching & stats aggregation
├── supabase\
│   ├── complete_setup.sql      # All-in-one idempotent database setup script (Recommended)
│   ├── task6_updates.sql       # Task 6 schema migration (payment fields, index, trigger)
│   ├── task7_updates.sql       # Task 7 migration (is_verified, locked update policy, slot-conflict index)
│   ├── schema.sql              # Step 1: Profiles table, RLS, and auth trigger
│   ├── services.sql            # Step 2: Services table, RLS, and discovery policies
│   ├── bookings.sql            # Step 3: Bookings table, RLS, price trigger, and status validator
│   ├── reviews.sql             # Step 4: Reviews table, RLS, review validator, and stats view
│   └── sample_services.sql     # 10 realistic Indian household sample services
└── scratch\
    └── test_task6_logic.js     # Task 6 standalone logic test suite
    └── test_final_integration.js # Automated 13-point integration test suite
```

---

## 🚀 Supabase Database Setup

> **Full click-by-click guide:** see [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md) — it covers the SQL Editor steps, Auth URL configuration, disabling email confirmation for demos, creating demo accounts, running sample services, and verifying a provider.

Follow these steps to configure your Supabase backend:

### Option A: All-in-One Setup (Recommended)
1. Open your [Supabase Dashboard](https://supabase.com/dashboard) and select your project.
2. In the left sidebar, navigate to the **SQL Editor**.
3. Click **New Query**.
4. Open `supabase/complete_setup.sql` from this repository, copy its entire contents, paste it into the editor, and click **Run**.
5. All tables (`profiles`, `services`, `bookings`, `reviews`), indexes, Row Level Security policies, validation triggers, the `provider_rating_stats` view, `profiles.is_verified`, and the booking slot-conflict index will be created.
6. The script is fully idempotent — safe to re-run on an existing project.

### Option B: Modular Execution Order
If you prefer running individual scripts in sequence, execute them in this exact order:
1. `supabase/schema.sql` (Creates profiles table, RLS, and signup trigger)
2. `supabase/services.sql` (Creates services table and public discovery policies)
3. `supabase/bookings.sql` (Creates bookings table, pricing triggers, and status rules)
4. `supabase/reviews.sql` (Creates reviews table, review validation triggers, and rating views)
5. `supabase/task6_updates.sql` (Payment columns, payment-status index, updated booking update trigger)
6. `supabase/task7_updates.sql` (`is_verified` column, locked profile update policy, slot-conflict unique index)
7. `supabase/grants.sql` (Table `GRANT`s — fixes "permission denied" errors; already included in `complete_setup.sql`)
8. `supabase/seed_demo_data.sql` *(optional, demo only)* — restores the original 30 services plus demo provider/customer accounts, bookings and reviews

> ⚠️ If your database already has pending/confirmed bookings that share the same
> provider + date + time slot, the Task 7 index will fail until you resolve the
> duplicates (cancel or complete one of them) and re-run.

---

## 🌸 Adding Sample Services

Once the database schema is in place:

1. Launch the Sakhi web app in your browser.
2. Click **Sign In** → **Create one**.
3. Register an account with **Account Type** set to **🔧 Provider** (e.g. `Lakshmi Devi`, `lakshmi@example.com`).
4. In your Supabase **SQL Editor**, open `supabase/sample_services.sql` and click **Run**.
5. The automated script will automatically detect your provider account and insert 10 sample service listings across Cleaning, Cooking, Childcare, Elder Care, Tutoring, Beauty, and Yoga.
6. Refresh your browser to see the live service cards!

### Demo Logins

If you ran `supabase/seed_demo_data.sql`, these demo accounts already exist
(**demo-only credentials — never reuse in production**):

| Role | Email | Password |
|---|---|---|
| Provider | `demo.provider1@sakhi.demo` … `demo.provider30@sakhi.demo` | `Demo@12345` |
| Customer | `demo.customer1@sakhi.demo` … `demo.customer3@sakhi.demo` | `Demo@12345` |

To remove all demo data later, run `supabase/remove_demo_data.sql` in the
SQL Editor. To sign up your own accounts instead, use **Sign In → Create
one** in the app (see `docs/SUPABASE_SETUP.md` Step 4).

---

## 💻 Local Development

Sakhi is a lightweight vanilla web project requiring no heavy Node.js builds or compilers. You can run it locally with any static web server:

### Method 1: VS Code Live Server (Easiest)
1. Open the `Sakhi` folder in Visual Studio Code.
2. Install the **Live Server** extension (by Ritwick Dey).
3. Right-click `index.html` and select **Open with Live Server**.
4. The application will launch at `http://127.0.0.1:5500`.

### Method 2: Python HTTP Server
Open your terminal in the `Sakhi` directory:
```bash
# Python 3
python -m http.server 3000
```
Open `http://localhost:3000` in your web browser.

### Method 3: Node.js `serve` / `npx`
```bash
npx serve . -p 3000
```
Open `http://localhost:3000` in your web browser.

---

## 🌐 Deployment Instructions

> **GitHub Pages is the primary deployment** — the app is live at
> https://smrithifs.github.io/sakhi/ (served from a sub-path, so all asset
> paths are relative and `.nojekyll` is included). `vercel.json` is kept for
> optional Vercel hosting.

Sakhi can be hosted on any modern static hosting service:

### 1. GitHub Pages (Primary)
1. Go to repository **Settings** → **Pages**.
2. Select **Source**: `Deploy from a branch`.
3. Branch: `main` (or current branch), Folder: `/ (root)`.
4. Click **Save**.
5. The site is served at `https://smrithifs.github.io/sakhi/`. Missing pages
   show the custom `404.html`.

### 2. Vercel Deployment
1. Install the Vercel CLI or connect your repository on [vercel.com](https://vercel.com).
2. The included `vercel.json` ensures client-side routes redirect cleanly to `index.html`:
   ```json
   {
     "version": 2,
     "cleanUrls": true,
     "routes": [{ "src": "/(.*)", "dest": "/index.html" }]
   }
   ```
3. Run `vercel` from the root directory and follow the prompts.

### 3. Netlify Deployment
1. Drag and drop the `Sakhi` root directory directly onto the [Netlify Drop](https://app.netlify.com/drop) dashboard, OR
2. Link your Git repository on Netlify.
3. Build command: *(leave blank)*.
4. Publish directory: `.` (root directory).

---

## 🔐 Supabase Configuration & Security Checklist

### 1. Credentials Setup
Configuration is maintained in `js/supabase-config.js`:
```javascript
const SUPABASE_URL = 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = 'your-publishable-anon-key';
```
> **IMPORTANT SECURITY NOTE**: Never place the `service_role` key in frontend code. Only use the public/publishable `anon` key. All access control is strictly enforced in the database via PostgreSQL Row Level Security.

### 2. Supabase Auth Redirect URLs
To ensure authentication redirects and email verification links resolve correctly:
1. In the Supabase Dashboard, go to **Authentication** → **URL Configuration**.
2. Set **Site URL** to your production domain (e.g., `https://your-sakhi-app.vercel.app` or `http://localhost:3000` for local dev).
3. Under **Redirect URLs**, add:
   - `http://localhost:3000/*`
   - `http://127.0.0.1:5500/*`
   - `https://your-production-domain.com/*`

### 3. Row Level Security (RLS) Rules Enforced
- **`profiles`**: Public users can read provider names and reviewer names. Customers can only view and edit their own private data (`phone`, `address`).
- **`services`**: Anyone can view active listings (`is_active = true`). Only registered providers can insert, update, or delete their own listings.
- **`bookings`**: Customers only see their own appointments; providers only see incoming bookings assigned to them.
- **Price Tampering Protection**: Trigger `trg_set_booking_price` enforces the true database service price upon booking creation.
- **Status Validation**: Trigger `trg_validate_booking_update` prevents unauthorized status changes.
- **Reviews Integrity**: Trigger `trg_validate_review_submission` and a database `UNIQUE(booking_id)` constraint enforce that only completed bookings can be reviewed once by the customer who booked it.
- **Verified Badge**: `profiles.is_verified` defaults to `false` and is locked by the profile update policy — only an admin can set it via SQL.
- **Slot Conflicts**: Partial unique index `idx_bookings_no_double_booking` prevents two active (`pending`/`confirmed`) bookings for the same provider at the same `booking_date` + `booking_time`.

---

## 🧪 Testing

An automated unit and integration test suite is located in `scratch/test_final_integration.js`. To execute the verification matrix:

```bash
node scratch/test_final_integration.js
```

### Verified Test Matrix:
1. `Customer Signup and Login Data Structures` — **PASS**
2. `Provider Signup and Login Data Structures` — **PASS**
3. `Session Persistence & Profile Hydration` — **PASS**
4. `Dynamic Service Fetching & Data Schema` — **PASS**
5. `Service Search and Category Filtering` — **PASS**
6. `Customer Booking Creation Validations` — **PASS**
7. `Provider Booking Management & Query Isolation` — **PASS**
8. `Booking Status Transitions & Role Rules` — **PASS**
9. `Customer Review Submission Constraints` — **PASS**
10. `Review Average Calculation & Stats Aggregation` — **PASS**
11. `Database SQL Policies & Triggers Verification` — **PASS**
12. `Responsive Navigation & Auth Guard Logic` — **PASS**
13. `Console Error Resistance & Offline Fallback` — **PASS**

---

## � Screenshots

UI screenshots will be added to a `/screenshots` folder in this repository —
including a landing-page screenshot (`/screenshots/landing.png`).

## �📄 License

This project is developed for the **Sakhi Helper Network**. All rights reserved.

## 🛡️ Safety & Trust (Task 8)

- **Women-safety layer**: per-user emergency contact (owner-only RLS), booking check-in/check-out timestamps enforced by DB triggers, a Safety modal on bookings (WhatsApp share, call contact, SOS → tel:112), and a provider/customer timeline.
- **Provider Trust Score**: transparent 100-point score (verified 30 + smoothed rating 30 + experience 20 + reliability 10 + check-in usage 10) shown as a badge on cards/detail with a full breakdown.
- **ID verification + Admin panel**: providers upload government ID to a private `verification-docs` storage bucket; admins approve/reject in `#page-admin`, which syncs `profiles.is_verified` automatically.

> ⚠️ **Demo-level only**: this is NOT a real background check, SOS does **not** contact authorities automatically, and ID documents are reviewed manually by an admin. In an emergency call 112 directly.

**Become admin** (SQL Editor): `insert into public.admin_users (user_id) select id from auth.users where email = '<your email>' on conflict do nothing;`

**Task 8 SQL order**: `task8_updates.sql` (or re-run `complete_setup.sql`) → `grants.sql` → `seed_task8_demo.sql` (optional demo data).

### Admin panel

Admins (rows in `public.admin_users`) see a 🛠️ Admin badge and an **Admin Dashboard** section inside their Profile page — no sidebar item. Add yourself via SQL Editor (`docs/USEFUL_QUERIES.sql` has the query), then **sign out and sign in again**. See `docs/USEFUL_QUERIES.sql` for table/RLS/trigger checks, counts, and provider management queries.

### Task 9 — Smart Recommendations & Recurring Bookings

- **Near you**: logged-in customers see providers matched to their profile address (pincode + locality tokens, trust-score fallback); guests/providers/admins never see it.
- **Customers also booked**: detail pages recommend other services co-booked by the same customers (aggregate-only `also_booked()` RPC), with a "Similar services" fallback.
- **Book again**: one-tap rebook on completed bookings.
- **Recurring bookings**: "Repeat weekly" on the booking card — pick weekdays + weeks, preview dates, conflict pre-check drops booked slots, sequential inserts share a `recurrence_group_id` with per-date results; series badges and cancel-all/confirm-all actions on the bookings page.

> Limitations: recommendations are rule-based, not ML; recurring bookings are individual bookings linked by a series id — not a subscription; demo payment only, no real money.

### Task 10 — i18n, Packages, Availability & Earnings

- **Multi-language UI**: English / हिन्दी / ಕನ್ನಡ via `js/i18n.js` dictionary + `data-i18n` attributes, persisted in localStorage, reachable on landing/mobile.
- **Packages & add-ons**: providers bundle fixed-price packages and add-ons per service; customers see a live price breakdown; DB recomputes `total_price`/`price_breakdown` server-side.
- **Availability calendar**: providers set weekly slot availability + days off; booking slots are filtered client-side and enforced by a DB trigger; earnings chart (SVG, paid vs unpaid) on the provider profile.

> Limitations: translations are UI-only and should be reviewed by a native speaker; availability is slot-based, not a full calendar sync; packages are fixed-price bundles; demo payment only.

### Task 11 — Business model (fictional, demo only)

- **Customer platform fee**: ~3% single / ~1.5% recurring (min ₹5, max ₹29), computed by DB trigger; shown as estimate in breakdowns and demo payment totals.
- **Provider commission**: 12% Free / 8% Pro on completed value; provider cards show "You earn ₹X after Sakhi fee".
- **Sakhi Pro**: ₹299/mo demo plan — lower commission, Pro badge, 1 free boost, priority.
- **Featured listings**: ₹99/week demo boost (free once for Pro); Featured chip + top sort.
- **Net earnings**: Gross/Net toggle on provider earnings chart; admin Revenue tab with monthly table + chart and fee-settings form.

> Limitations: demo payments only, no real money; no tax/GST handling; commission applies per booking (not only completed in the ledger view); subscriptions are not auto-renewed; fees are fictional.

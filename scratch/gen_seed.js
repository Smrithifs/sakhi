// Generator for supabase/seed_demo_data.sql + remove_demo_data.sql
// Reads the ORIGINAL PROVIDERS array from scratch/original_index.html
// (extracted from git commit 4ed2de7) — no invented data.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(__dirname, 'original_index.html'), 'utf8');
const m = html.match(/const PROVIDERS = (\[[\s\S]*?\]);/);
if (!m) throw new Error('PROVIDERS array not found');
const PROVIDERS = eval('(' + m[1] + ')');
console.log('Recovered', PROVIDERS.length, 'providers');

const uid = (prefix, n) => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = n => uid('a', n);   // provider user ids 1..30
const C = n => uid('b', n);   // customer user ids 1..3
const S = n => uid('c', n);   // service ids 1..30
const B = n => uid('d', n);   // booking ids
const R = n => uid('e', n);   // review ids
const I = n => uid('f', n);   // identity ids (same n as user)

const esc = s => String(s).replace(/'/g, "''");
const catCount = {};
PROVIDERS.forEach(p => catCount[p.cat] = (catCount[p.cat] || 0) + 1);
console.log('Categories:', catCount);

// ── auth.users + identities for 30 providers + 3 customers ──
const users = [];
PROVIDERS.forEach((p, i) => {
  const n = i + 1;
  users.push({ n, id: P(n), email: `demo.provider${n}@sakhi.demo`, name: p.name, role: 'provider', verified: !!p.verified });
});
for (let n = 1; n <= 3; n++) {
  users.push({ n: 100 + n, id: C(n), email: `demo.customer${n}@sakhi.demo`, name: `Demo Customer ${n}`, role: 'customer', verified: false });
}

function userRow(u) {
  const meta = JSON.stringify({ full_name: u.name, phone: '', role: u.role }).replace(/'/g, "''");
  const appMeta = JSON.stringify({ provider: 'email', providers: ['email'] }).replace(/'/g, "''");
  // 16 columns = 16 expressions. phone omitted (UNIQUE constraint —
  // NULL/default is correct). Token/change fields = '' (GoTrue-safe).
  return `  ('${u.id}', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', '${u.email}',
   crypt('Demo@12345', gen_salt('bf')), now(), now(), now(),
   '${appMeta}'::jsonb, '${meta}'::jsonb,
   '', '', '', '', '')`;
}

function identityRow(u) {
  const data = JSON.stringify({ sub: u.id, email: u.email }).replace(/'/g, "''");
  // email column omitted — identity_data already carries it and the
  // column does not exist on older Supabase versions.
  return `  ('${I(u.n)}', '${u.id}', '${u.id}', '${data}'::jsonb, 'email', now(), now(), now())`;
}

// ── services ──
function serviceRow(p, i) {
  const n = i + 1;
  const skills = [p.role, ...p.skills].join(', ');
  return `  ('${S(n)}', '${P(n)}', '${esc(p.name)}', '${esc(p.cat)}', '${esc(p.about)}',
   ${p.price}, '${esc(p.loc)}', NULL, '${esc(skills)}', true)`;
}

// ── bookings + reviews (completed, past dates) ──
// [providerIdx(1-30), customerN(1-3), date, time, address, paid?]
const BOOKINGS = [
  [1, 1, '2026-10-05', '10:00 AM – 12:00 PM', '42, 12th Main, Indiranagar, Bengaluru 560038', true],
  [7, 2, '2026-10-08', '8:00 AM – 10:00 AM',  '18, 5th Cross, Malleshwaram, Bengaluru 560003', true],
  [12, 1, '2026-10-12', '2:00 PM – 4:00 PM',  '9, 100ft Road, Koramangala, Bengaluru 560095', false],
  [19, 3, '2026-10-15', '10:00 AM – 12:00 PM','27, CMH Road, Sadashivanagar, Bengaluru 560080', true],
  [21, 2, '2026-10-18', '4:00 PM – 6:00 PM',  '33, Defence Colony, Koramangala, Bengaluru 560084', true],
  [25, 1, '2026-10-22', '8:00 AM – 10:00 AM', '14, Brigade Road, MG Road, Bengaluru 560001', false],
  [28, 3, '2026-10-26', '6:00 PM – 8:00 PM',  '6, Lavelle Road, Sadashivanagar, Bengaluru 560001', true],
  [3, 2,  '2026-10-29', '10:00 AM – 12:00 PM','51, JP Nagar 6th Phase, Bengaluru 560078', true],
  [15, 1, '2026-11-02', '2:00 PM – 4:00 PM',  '22, 3rd Block, Jayanagar, Bengaluru 560041', false],
  [30, 3, '2026-11-06', '4:00 PM – 6:00 PM',  '8, ITPL Main Road, Whitefield, Bengaluru 560066', true],
];
const REVIEWS = [
  [5, 'Punctual and extremely thorough — the kitchen looks brand new!'],
  [5, 'Authentic sambar and rasam every single time. Highly recommended.'],
  [4, 'Caring and patient with our toddler. Great with routines.'],
  [5, 'Calm, professional and genuinely compassionate with my father.'],
  [5, 'Explained every concept clearly. My son improved a lot in maths.'],
  [4, 'Beautiful bridal makeup that lasted all day. Very professional.'],
  [5, 'Gentle, effective sessions — I feel so much more flexible now.'],
  [4, 'Quick and efficient laundry and ironing. Very reliable.'],
  [4, 'Patient and skilled with our special-needs child. Wonderful person.'],
  [5, 'High-energy Zumba sessions that never feel like a workout!'],
];

// ── SQL assembly ──
let sql = `-- =============================================================
-- Sakhi — DEMO DATA SEED SCRIPT
-- =============================================================
-- ⚠️  DEMO DATA ONLY — not for production.
--
-- Creates demo login accounts, 30 services (restored from the
-- original pre-Supabase PROVIDERS array), completed bookings,
-- and reviews so the app looks populated out of the box.
--
-- Demo credentials (ALL demo accounts share this password):
--   demo.provider1@sakhi.demo … demo.provider30@sakhi.demo
--   demo.customer1@sakhi.demo  … demo.customer3@sakhi.demo
--   Password: Demo@12345
--
-- SAFE TO RE-RUN: all inserts use fixed UUIDs + ON CONFLICT
-- DO NOTHING. Remove everything with supabase/remove_demo_data.sql.
--
-- Run order: complete_setup.sql → grants.sql → seed_demo_data.sql
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- PART 1: Demo auth users (providers + customers)
-- Triggers create the matching public.profiles rows.
-- ─────────────────────────────────────────────────────────────
BEGIN;

INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token,
  email_change_token_new, email_change, reauthentication_token
)
VALUES
${users.map(userRow).join(',\n')}
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  id, user_id, provider_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
VALUES
${users.map(identityRow).join(',\n')}
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ─────────────────────────────────────────────────────────────
-- PART 2: Fill in profile details created by the signup trigger
-- ─────────────────────────────────────────────────────────────
${users.map(u => `UPDATE public.profiles
SET full_name = '${esc(u.name)}',
    phone = '',
    address = 'Bengaluru, Karnataka',
    role = '${u.role}',
    is_verified = ${u.verified ? 'true' : 'false'}
WHERE id = '${u.id}';`).join('\n\n')}

-- ─────────────────────────────────────────────────────────────
-- PART 3: Services, bookings & reviews
-- session_replication_role = replica disables the booking/review
-- validation triggers for this seed transaction ONLY.
-- ─────────────────────────────────────────────────────────────
BEGIN;

SET LOCAL session_replication_role = replica;

INSERT INTO public.services (
  id, provider_id, service_name, category, description,
  price, location, image_url, skills, is_active
)
VALUES
${PROVIDERS.map(serviceRow).join(',\n')}
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.bookings (
  id, customer_id, provider_id, service_id,
  booking_date, booking_time, address,
  total_price, status, payment_method, payment_status, created_at
)
VALUES
${BOOKINGS.map((b, i) => {
  const [pIdx, custN, date, time, addr, paid] = b;
  const price = PROVIDERS[pIdx - 1].price;
  return `  ('${B(i + 1)}', '${C(custN)}', '${P(pIdx)}', '${S(pIdx)}',
   '${date}', '${esc(time)}', '${esc(addr)}',
   ${price}, 'completed', '${paid ? 'pay_now' : 'pay_after_service'}', '${paid ? 'paid' : 'unpaid'}',
   '${date}'::date - interval '3 days')`;
}).join(',\n')}
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.reviews (
  id, booking_id, customer_id, provider_id, rating, comment, created_at
)
VALUES
${REVIEWS.map((r, i) => {
  const [pIdx, custN] = BOOKINGS[i];
  return `  ('${R(i + 1)}', '${B(i + 1)}', '${C(custN)}', '${P(pIdx)}',
   ${r[0]}, '${esc(r[1])}', now() - interval '${i + 1} days')`;
}).join(',\n')}
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- =============================================================
-- DONE. Verify with:
--   SELECT count(*) FROM public.services;   -- expect 30
--   SELECT count(*) FROM public.reviews;    -- expect 10
-- =============================================================
`;

fs.writeFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), sql);

// ── cleanup script ──
const providerIds = PROVIDERS.map((_, i) => P(i + 1));
const customerIds = [1, 2, 3].map(C);
const serviceIds = PROVIDERS.map((_, i) => S(i + 1));
const bookingIds = BOOKINGS.map((_, i) => B(i + 1));
const reviewIds = REVIEWS.map((_, i) => R(i + 1));
const allUserIds = [...providerIds, ...customerIds];

const cleanup = `-- =============================================================
-- Sakhi — REMOVE DEMO DATA
-- =============================================================
-- Deletes everything created by supabase/seed_demo_data.sql.
-- Only touches rows with the fixed demo UUIDs / @sakhi.demo
-- emails — safe for real data.
-- =============================================================

BEGIN;

DELETE FROM public.reviews
WHERE id IN (${reviewIds.map(i => `'${i}'`).join(', ')});

DELETE FROM public.bookings
WHERE id IN (${bookingIds.map(i => `'${i}'`).join(', ')});

DELETE FROM public.services
WHERE id IN (${serviceIds.map(i => `'${i}'`).join(', ')});

-- profiles cascade from auth.users, but delete explicitly anyway
DELETE FROM public.profiles
WHERE id IN (${allUserIds.map(i => `'${i}'`).join(', ')});

DELETE FROM auth.identities
WHERE user_id IN (${allUserIds.map(i => `'${i}'`).join(', ')});

DELETE FROM auth.users
WHERE id IN (${allUserIds.map(i => `'${i}'`).join(', ')});

COMMIT;
`;

fs.writeFileSync(path.join(ROOT, 'supabase', 'remove_demo_data.sql'), cleanup);

console.log('Wrote seed_demo_data.sql and remove_demo_data.sql');
console.log('Services:', PROVIDERS.length, '| Providers:', users.filter(u => u.role === 'provider').length,
  '| Customers:', users.filter(u => u.role === 'customer').length,
  '| Bookings:', BOOKINGS.length, '| Reviews:', REVIEWS.length);

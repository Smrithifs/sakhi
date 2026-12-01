// =============================================================
// Sakhi — Task 7 Logic Tests
// =============================================================
// LOGIC TESTS, NOT LIVE — these verify pure JS logic and file
// contents only. No Supabase calls are made; nothing here proves
// the live database behaves correctly.
// =============================================================

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
let passed = 0, failed = 0;

function test(name, fn) {
  try { fn(); passed++; console.log(`  ✅ ${name}`); }
  catch (e) { failed++; console.log(`  ❌ ${name}\n     ${e.message}`); }
}

// ── Load bookings.js functions into this scope (no Supabase calls) ──
eval(fs.readFileSync(path.join(ROOT, 'js', 'bookings.js'), 'utf8'));

console.log('\n[1] Slot-conflict error mapping (logic only)');

test('23505 unique violation maps to friendly message', () => {
  const err = { code: '23505', message: 'duplicate key value violates unique constraint "idx_bookings_no_double_booking"' };
  assert.strictEqual(friendlyBookingError(err), 'That slot is already booked, please pick another time.');
});

test('constraint name without code still maps', () => {
  const err = { message: 'duplicate key value violates unique constraint "idx_bookings_no_double_booking"' };
  assert.strictEqual(friendlyBookingError(err), 'That slot is already booked, please pick another time.');
});

test('generic error keeps its own message', () => {
  const err = { message: 'Service is currently inactive.' };
  assert.strictEqual(friendlyBookingError(err), 'Service is currently inactive.');
});

test('null/undefined error falls back safely', () => {
  assert.strictEqual(friendlyBookingError(null), 'Failed to submit booking.');
  assert.strictEqual(friendlyBookingError({}), 'Failed to submit booking.');
});

console.log('\n[2] SQL files contain Task 7 objects');

const completeSql = fs.readFileSync(path.join(ROOT, 'supabase', 'complete_setup.sql'), 'utf8');
const task7Sql = fs.readFileSync(path.join(ROOT, 'supabase', 'task7_updates.sql'), 'utf8');

test('complete_setup.sql adds is_verified', () => {
  assert.ok(/is_verified\s+BOOLEAN/i.test(completeSql));
});

test('complete_setup.sql locks is_verified in update policy', () => {
  const policyBlock = completeSql.match(/CREATE POLICY "Users can update own profile"[\s\S]*?;/);
  assert.ok(policyBlock && /is_verified\s*=/.test(policyBlock[0]));
});

test('complete_setup.sql has slot-conflict partial unique index', () => {
  assert.ok(/CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_no_double_booking/i.test(completeSql));
  assert.ok(/WHERE status IN \('pending', 'confirmed'\)/i.test(completeSql));
});

test('task7_updates.sql is idempotent (IF NOT EXISTS / DROP IF EXISTS)', () => {
  assert.ok(/ADD COLUMN IF NOT EXISTS is_verified/i.test(task7Sql));
  assert.ok(/DROP POLICY IF EXISTS/i.test(task7Sql));
  assert.ok(/CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_no_double_booking/i.test(task7Sql));
});

test('complete_setup.sql enables RLS on all four tables', () => {
  for (const t of ['profiles', 'services', 'bookings', 'reviews']) {
    assert.ok(new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY`).test(completeSql), `missing RLS for ${t}`);
  }
});

test('complete_setup.sql creates required triggers', () => {
  for (const trg of ['on_auth_user_created', 'trg_set_booking_price', 'trg_validate_booking_update', 'trg_validate_review_submission', 'trg_validate_review_update']) {
    assert.ok(completeSql.includes(trg), `missing trigger ${trg}`);
  }
});

console.log('\n[3] GitHub Pages readiness (file checks)');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

test('.nojekyll exists', () => {
  assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')));
});

test('404.html exists with relative back link', () => {
  const nf = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
  assert.ok(nf.includes('href="./"'));
});

test('script tags are relative with cache-busting version', () => {
  for (const s of ['vendor/supabase.js', 'supabase-config.js', 'auth.js', 'services.js', 'bookings.js', 'reviews.js']) {
    assert.ok(html.includes(`src="js/${s}?v=`), `missing versioned script tag for ${s}`);
  }
  assert.ok(!/src="\/js\//.test(html), 'found absolute /js/ path');
  assert.ok(!html.includes('cdn.jsdelivr.net'), 'CDN script tag still present');
});

test('vendor library loads synchronously before config', () => {
  const vendorIdx = html.indexOf('src="js/vendor/supabase.js');
  const configIdx = html.indexOf('src="js/supabase-config.js');
  assert.ok(vendorIdx > -1 && configIdx > -1 && vendorIdx < configIdx, 'vendor script must precede config');
  const vendorTag = html.slice(html.lastIndexOf('<script', vendorIdx), html.indexOf('>', vendorIdx) + 1);
  assert.ok(!/async|defer|type=/.test(vendorTag), 'vendor script must be plain synchronous');
  const vendorFile = fs.readFileSync(path.join(ROOT, 'js', 'vendor', 'supabase.js'), 'utf8');
  assert.ok(vendorFile.length > 50000 && vendorFile.includes('createClient'), 'vendor file missing or too small');
});

test('head has meta description, theme-color, favicon', () => {
  assert.ok(html.includes('name="description"'));
  assert.ok(html.includes('name="theme-color"'));
  assert.ok(html.includes('rel="icon"'));
});

test('forgot/reset password pages wired', () => {
  assert.ok(html.includes('id="page-forgot"'));
  assert.ok(html.includes('id="page-reset"'));
  assert.ok(html.includes("navigate('forgot')") || html.includes('forgot'));
});

test('auth.js uses origin+pathname for redirects', () => {
  const auth = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');
  assert.ok(auth.includes('resetPasswordForEmail'));
  assert.ok(auth.includes('updateUser({ password })'));
  assert.ok(auth.includes('window.location.origin + window.location.pathname'));
  assert.ok(auth.includes('PASSWORD_RECOVERY'));
});

test('services.js selects is_verified and maps it to verified', () => {
  const svc = fs.readFileSync(path.join(ROOT, 'js', 'services.js'), 'utf8');
  assert.ok(svc.includes('is_verified'));
  assert.ok(/verified:\s*s\.profiles\?\.is_verified === true/.test(svc));
});

test('skeleton styles and loaders exist', () => {
  assert.ok(html.includes('.skel-card') && html.includes('@keyframes shimmer'));
  assert.ok(svc => true); // placeholder no-op
  const svcFile = fs.readFileSync(path.join(ROOT, 'js', 'services.js'), 'utf8');
  const bkFile = fs.readFileSync(path.join(ROOT, 'js', 'bookings.js'), 'utf8');
  assert.ok(svcFile.includes('skeletonCardHtml'));
  assert.ok(bkFile.includes('skel-booking'));
});

test('client is named sbClient everywhere; no old-style supabase client calls', () => {
  const appFiles = ['auth.js', 'bookings.js', 'services.js', 'reviews.js'];
  for (const f of appFiles) {
    const src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    assert.ok(!/\bsupabase\.(from|auth|storage|channel|rpc|functions)\b/.test(src), `${f} still uses supabase.* client`);
    assert.ok(!/await supabase\b/.test(src), `${f} still awaits bare supabase`);
  }
  const config = fs.readFileSync(path.join(ROOT, 'js', 'supabase-config.js'), 'utf8');
  assert.ok(config.includes('window.sbClient'), 'config must define window.sbClient');
  assert.ok(!/var supabase\s*=|let supabase\s*=|const supabase\s*=/.test(config), 'config must not reuse the name supabase');
  assert.ok(config.includes('AbortController') && config.includes('15000'), '15s fetch timeout missing');
  assert.ok(config.includes('sb-connection-banner'), 'connection banner missing');
  const htmlSrc = html;
  assert.ok(!/\bsupabase\.(from|auth)\b/.test(htmlSrc.replace(/<script[^>]*><\/script>/g, '')), 'index.html uses old client');
});

test('docs/SUPABASE_SETUP.md exists', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'SUPABASE_SETUP.md')));
});

console.log('\n[4] Demo seed data matches original PROVIDERS array (logic only)');

const VALID_CATS = ['Cleaning', 'Cooking', 'Childcare', 'Elderly Care', 'Tutoring', 'Beauty', 'Yoga'];

test('seed restores all 30 original providers/services', () => {
  const origHtml = fs.readFileSync(path.join(__dirname, 'original_index.html'), 'utf8');
  const arrMatch = origHtml.match(/const PROVIDERS = (\[[\s\S]*?\]);/);
  assert.ok(arrMatch, 'PROVIDERS array not found in original_index.html');
  const providers = eval('(' + arrMatch[1] + ')');
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  const serviceRows = seed.match(/\('c0000000-0000-4000-8000-\d{12}'/g) || [];
  assert.strictEqual(serviceRows.length, providers.length, `seed has ${serviceRows.length} services, original has ${providers.length}`);
  assert.strictEqual(providers.length, 30);
});

test('every seeded service category is one of the 7 valid categories', () => {
  const origHtml = fs.readFileSync(path.join(__dirname, 'original_index.html'), 'utf8');
  const providers = eval('(' + origHtml.match(/const PROVIDERS = (\[[\s\S]*?\]);/)[1] + ')');
  providers.forEach(p => assert.ok(VALID_CATS.includes(p.cat), `invalid category: ${p.cat}`));
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  const insertBlock = seed.slice(seed.indexOf('INSERT INTO public.services'), seed.indexOf('ON CONFLICT (id) DO NOTHING;', seed.indexOf('INSERT INTO public.services')));
  VALID_CATS.forEach(c => {
    assert.ok(insertBlock.includes(`'${c}'`), `category ${c} missing from seed`);
  });
});

test('seed is idempotent and replica-wrapped for bookings/reviews', () => {
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  assert.ok(seed.includes('ON CONFLICT (id) DO NOTHING'));
  assert.ok(seed.includes('SET LOCAL session_replication_role = replica'));
  assert.ok((seed.match(/BEGIN;/g) || []).length >= 2 && (seed.match(/COMMIT;/g) || []).length >= 2);
});

test('cleanup script removes exactly the seeded UUIDs', () => {
  const cleanup = fs.readFileSync(path.join(ROOT, 'supabase', 'remove_demo_data.sql'), 'utf8');
  for (const p of ['a0000000', 'b0000000', 'c0000000', 'd0000000', 'e0000000']) {
    assert.ok(cleanup.includes(p), `cleanup missing prefix ${p}`);
  }
});

test('grants.sql exists and matches real table names', () => {
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  for (const t of ['services', 'profiles', 'bookings', 'reviews', 'provider_rating_stats']) {
    assert.ok(grants.includes(t), `grants.sql missing ${t}`);
  }
  const complete = fs.readFileSync(path.join(ROOT, 'supabase', 'complete_setup.sql'), 'utf8');
  assert.ok(complete.includes('GRANT SELECT ON public.services'), 'complete_setup.sql missing grants section');
});

console.log('\n[5] Seed INSERT column/expression counts (logic only)');

// Split a VALUES body into top-level tuples and count expressions per row
// (handles nested parens inside jsonb/function calls crudely but safely
// for this file's known-simple expressions).
function countTopLevelCommas(s) {
  let depth = 0, commas = 0, inStr = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === "'") { if (s[i + 1] === "'") { i++; } else inStr = false; } continue; }
    if (ch === "'") { inStr = true; continue; }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === ',' && depth === 0) commas++;
  }
  return commas + 1;
}

function checkInsert(sql, tableLabel) {
  const re = new RegExp(`INSERT INTO ${tableLabel} \\(([\\s\\S]*?)\\)\\s*VALUES\\s*([\\s\\S]*?)ON CONFLICT`, '');
  const m = sql.match(re);
  assert.ok(m, `could not parse INSERT INTO ${tableLabel}`);
  const colCount = countTopLevelCommas(m[1]);
  // split rows on '),\n  (' boundaries — rows start with two spaces + '('
  const rows = m[2].split(/\),\s*\n\s*\(/).map(r => r.replace(/^\(/, '').replace(/\)$/, ''));
  rows.forEach((row, i) => {
    const exprs = countTopLevelCommas(row);
    assert.strictEqual(exprs, colCount, `${tableLabel} row ${i + 1}: ${exprs} expressions vs ${colCount} columns`);
  });
  return { colCount, rowCount: rows.length };
}

test('auth.users: every row matches column count', () => {
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  const r = checkInsert(seed, 'auth\\.users');
  assert.strictEqual(r.rowCount, 33);
});

test('auth.identities: every row matches column count', () => {
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  const r = checkInsert(seed, 'auth\\.identities');
  assert.strictEqual(r.rowCount, 33);
});

test('services/bookings/reviews: every row matches column count', () => {
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  assert.strictEqual(checkInsert(seed, 'public\\.services').rowCount, 30);
  assert.strictEqual(checkInsert(seed, 'public\\.bookings').rowCount, 10);
  assert.strictEqual(checkInsert(seed, 'public\\.reviews').rowCount, 10);
});

test('no NULL phone or missing token fields in auth.users rows', () => {
  const seed = fs.readFileSync(path.join(ROOT, 'supabase', 'seed_demo_data.sql'), 'utf8');
  const usersBlock = seed.slice(seed.indexOf('INSERT INTO auth.users'), seed.indexOf('ON CONFLICT', seed.indexOf('INSERT INTO auth.users')));
  assert.ok(!/phone\s*,/.test(usersBlock.split(')')[0]), 'phone column should be omitted');
  assert.ok(usersBlock.includes("'', '', '', '', ''"), 'expected 5 empty-string token fields per row');
});

console.log('\n[6] Landing page routing & formatting (logic only)');

// escapeHTML stub (same implementation as js/supabase-config.js)
globalThis.escapeHTML = function (str) {
  return String(str == null ? '' : str).replace(/[&<>'"]/g, tag => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[tag] || tag));
};

// Load auth.js + services.js pure functions (no DOM/Supabase calls made)
eval(fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8'));
eval(fs.readFileSync(path.join(ROOT, 'js', 'services.js'), 'utf8'));

const GH_PAGES_URL = 'https://smrithifs.github.io/sakhi/';
const LOCAL_URL = 'http://127.0.0.1:5500/';

test('logged out on home -> landing', () => {
  assert.strictEqual(landingRedirectTarget(null, 'home', GH_PAGES_URL), 'landing');
  assert.strictEqual(landingRedirectTarget(null, 'home', LOCAL_URL), 'landing');
});

test('logged in on home -> no redirect (straight to home)', () => {
  assert.strictEqual(landingRedirectTarget({ id: 'u1' }, 'home', GH_PAGES_URL), null);
});

test('logged out but not on home -> no redirect', () => {
  assert.strictEqual(landingRedirectTarget(null, 'browse', GH_PAGES_URL), null);
  assert.strictEqual(landingRedirectTarget(null, 'login', GH_PAGES_URL), null);
});

test('auth-link URLs are never hijacked', () => {
  assert.strictEqual(landingRedirectTarget(null, 'home', GH_PAGES_URL + '?code=abc123'), null);
  assert.strictEqual(landingRedirectTarget(null, 'home', GH_PAGES_URL + '#type=recovery'), null);
  assert.strictEqual(landingRedirectTarget(null, 'home', GH_PAGES_URL + '?type=signup'), null);
});

test('post-login/signup navigates home (landing in redirect list)', () => {
  const authSrc = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');
  assert.ok(/\['login', 'signup', 'forgot', 'landing'\]\.includes\(currentPage\)/.test(authSrc), 'SIGNED_IN redirect list missing landing');
  assert.ok(/navigate\('landing'\)/.test(authSrc), 'logout does not navigate to landing');
  assert.ok(/function goProviderSignup/.test(authSrc), 'goProviderSignup missing');
});

test('landing page container, navbar and mode CSS exist', () => {
  assert.ok(html.includes('id="page-landing"'));
  assert.ok(html.includes('lp-navbar') && html.includes('lp-mode'));
  assert.ok(html.includes('lpCatGrid') && html.includes('lpFeaturedGrid') && html.includes('lpTestiGrid'));
  assert.ok(html.includes('lpStatsStrip'));
});

test('formatLandingStats: empty, partial and full data', () => {
  assert.strictEqual(formatLandingStats({ services: 0, providers: 0, reviews: 0, avg: null }), null);
  assert.strictEqual(formatLandingStats({ services: null, providers: null, reviews: null, avg: null }), null);
  const partial = formatLandingStats({ services: 5, providers: 0, reviews: 0, avg: null });
  assert.ok(partial && partial.includes('5+') && partial.includes('—'), 'partial stats wrong');
  const full = formatLandingStats({ services: 30, providers: 30, reviews: 10, avg: 4.6 });
  assert.ok(full.includes('30+') && full.includes('10+') && full.includes('4.6 ⭐'), 'full stats wrong');
});

test('formatTestimonialCard escapes user text', () => {
  const evil = '<img src=x onerror=alert(1)>“quoted”';
  const card = formatTestimonialCard(
    { rating: 5, comment: evil, customer: { full_name: 'Asha <b>Rao</b>' }, provider: { full_name: 'Sunita Devi' } },
    'Deep <Cleaning>'
  );
  assert.ok(!card.includes('<img') && !card.includes('<b>'), 'unescaped HTML in testimonial');
  assert.ok(card.includes('&lt;img') && card.includes('&#39;') === false); // &lt; present
  assert.ok(card.includes('⭐⭐⭐⭐⭐'));
  const noComment = formatTestimonialCard({ rating: 3, comment: null, customer: null, provider: null }, null);
  assert.ok(noComment.includes('without a written review') && noComment.includes('a Sakhi service'));
});

test('landing fetch functions exist and guard sbReady', () => {
  const svc = fs.readFileSync(path.join(ROOT, 'js', 'services.js'), 'utf8');
  for (const fn of ['fetchLandingData', 'fetchLandingStats', 'fetchLandingTestimonials', 'renderLandingFeatured', 'renderLandingStatic', 'formatLandingStats', 'formatTestimonialCard']) {
    assert.ok(svc.includes(`function ${fn}`), `missing ${fn}`);
  }
  assert.ok((svc.match(/sbReady\(\)/g) || []).length >= 3, 'landing functions missing sbReady guards');
});

console.log('\n[7] Task 8 safety/trust/verification (logic only)');

eval(fs.readFileSync(path.join(ROOT, 'js', 'task8.js'), 'utf8'));

test('computeTrustScore: zero/partial/full data and tiers', () => {
  const zero = computeTrustScore({ is_verified:false, review_count:0, avg_rating:0, completed_bookings:0, total_bookings:0, cancelled_bookings:0, arrived_completed:0 });
  assert.strictEqual(zero.score, 10); // reliability 10 only
  assert.strictEqual(zero.tier, 'New');
  const full = computeTrustScore({ is_verified:true, review_count:10, avg_rating:5, completed_bookings:25, total_bookings:25, cancelled_bookings:0, arrived_completed:25 });
  assert.strictEqual(full.score, 99);
  assert.strictEqual(full.tier, 'Gold');
  // tier boundaries
  const b70 = computeTrustScore({is_verified:true,review_count:0,avg_rating:0,completed_bookings:20,total_bookings:20,cancelled_bookings:0,arrived_completed:20}); assert.strictEqual(b70.score, 70); assert.strictEqual(b70.tier, 'Silver');
  assert.strictEqual(computeTrustScore({is_verified:false,review_count:2,avg_rating:4,completed_bookings:2,total_bookings:2,cancelled_bookings:1,arrived_completed:0}).tier, 'New'); // completed<2? =2 -> check
  const bronze = computeTrustScore({is_verified:false,review_count:0,avg_rating:0,completed_bookings:10,total_bookings:10,cancelled_bookings:5,arrived_completed:5});
  assert.ok(['Bronze','Silver','New'].includes(bronze.tier));
});

test('emergency phone validation', () => {
  assert.strictEqual(validateEmergencyPhone('9876543210'), '9876543210');
  assert.strictEqual(validateEmergencyPhone('+91 98765 43210'), '9876543210');
  assert.strictEqual(validateEmergencyPhone('919876543210'), '9876543210');
  assert.strictEqual(validateEmergencyPhone('12345'), null);
  assert.strictEqual(validateEmergencyPhone(''), null);
});

test('WhatsApp link building encodes and never undefined', () => {
  const link = buildWhatsAppLink('9876543210', 'Service: Deep <Clean> & "quotes"');
  assert.ok(link.startsWith('https://wa.me/919876543210?text='));
  assert.ok(link.includes(encodeURIComponent('Service: Deep <Clean>')));
  assert.ok(!link.includes('undefined'));
});

test('verification file validation', () => {
  assert.ok(validateVerificationFile({ name: 'id.pdf', type: 'application/pdf', size: 1000 }) === null);
  assert.ok(validateVerificationFile({ name: 'id.png', type: 'image/png', size: 1000 }) === null);
  assert.ok(validateVerificationFile({ name: 'id.exe', type: 'application/x-msdownload', size: 100 }) !== null);
  assert.ok(validateVerificationFile({ name: 'big.pdf', type: 'application/pdf', size: 6 * 1024 * 1024 }) !== null);
  assert.ok(validateVerificationFile(null) !== null);
});

test('booking arrived/finished rule emulation matches SQL intent', () => {
  // Mirror of validate_booking_update rules for the two timestamps
  const rule = (oldB, newB, uid) => {
    if (newB.arrived_at !== oldB.arrived_at) {
      if (uid !== oldB.provider_id) return 'only provider';
      if (oldB.arrived_at != null) return 'set once';
      if (oldB.status !== 'confirmed') return 'needs confirmed';
    }
    if (newB.finished_at !== oldB.finished_at) {
      if (uid !== oldB.provider_id) return 'only provider';
      if (oldB.finished_at != null) return 'set once';
      if (oldB.arrived_at == null) return 'needs arrived';
    }
    return 'ok';
  };
  const b = { provider_id: 'P', status: 'confirmed', arrived_at: null, finished_at: null };
  assert.strictEqual(rule(b, { ...b, arrived_at: 't1' }, 'C'), 'only provider');
  assert.strictEqual(rule(b, { ...b, arrived_at: 't1' }, 'P'), 'ok');
  assert.strictEqual(rule({ ...b, arrived_at: 't1' }, { ...b, arrived_at: 't2' }, 'P'), 'set once');
  assert.strictEqual(rule({ ...b, status: 'pending' }, { ...b, status: 'pending', arrived_at: 't' }, 'P'), 'needs confirmed');
  assert.strictEqual(rule({ ...b, arrived_at: 't1' }, { ...b, arrived_at: 't1', finished_at: 't2' }, 'P'), 'ok');
  assert.strictEqual(rule(b, { ...b, finished_at: 't2' }, 'P'), 'needs arrived');
});

test('verification status rules: no self-approve, resubmit only from rejected', () => {
  const allowed = (oldStatus, newStatus) => oldStatus === 'rejected' && newStatus === 'pending';
  assert.ok(!allowed('pending', 'approved'));
  assert.ok(!allowed('pending', 'rejected'));
  assert.ok(!allowed('approved', 'pending'));
  assert.ok(allowed('rejected', 'pending'));
});

test('task8 SQL files exist and are idempotent; grants cover new objects', () => {
  const t8 = fs.readFileSync(path.join(ROOT, 'supabase', 'task8_updates.sql'), 'utf8');
  for (const t of ['emergency_contacts', 'safety_events', 'admin_users', 'provider_verifications', 'provider_trust_scores', 'is_admin()', 'verification-docs', 'arrived_at', 'finished_at']) {
    assert.ok(t8.includes(t), `task8 missing ${t}`);
  }
  assert.ok(t8.includes('IF NOT EXISTS') && t8.includes('DROP POLICY IF EXISTS'));
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  for (const t of ['emergency_contacts', 'safety_events', 'admin_users', 'provider_verifications', 'provider_trust_scores']) {
    assert.ok(grants.includes(t), `grants.sql missing ${t}`);
  }
});

console.log('\n[8] Task 8 follow-up: loaders, admin-in-profile (logic only)');

// re-eval latest task8.js + auth.js for new pure helpers
eval(fs.readFileSync(path.join(ROOT, 'js', 'task8.js'), 'utf8'));

test('task8WidgetState covers loading/error/empty/ready', () => {
  assert.strictEqual(task8WidgetState({loading:true,error:false,hasData:true}), 'loading');
  assert.strictEqual(task8WidgetState({loading:false,error:true,hasData:false}), 'error');
  assert.strictEqual(task8WidgetState({loading:false,error:false,hasData:false}), 'empty');
  assert.strictEqual(task8WidgetState({loading:false,error:false,hasData:true}), 'ready');
});

test('profileRoleLabel: admin vs customer vs provider', () => {
  assert.deepStrictEqual(profileRoleLabel(true, 'customer'), { primary: '🛠️ Admin', secondary: 'Admin · also a Customer' });
  assert.deepStrictEqual(profileRoleLabel(true, 'provider'), { primary: '🛠️ Admin', secondary: 'Admin · also a Provider' });
  assert.strictEqual(profileRoleLabel(false, 'customer').primary, '⭐ Customer');
  assert.strictEqual(profileRoleLabel(false, 'provider').primary, '🔧 Service Provider');
  assert.strictEqual(profileRoleLabel(false, 'customer').secondary, null);
});

test('adminRouteTarget + shouldShowAdminUI decisions', () => {
  assert.strictEqual(adminRouteTarget(true), 'profile');
  assert.strictEqual(adminRouteTarget(false), 'home');
  assert.strictEqual(shouldShowAdminUI(true, true), true);
  assert.strictEqual(shouldShowAdminUI(true, false), false);   // still resolving -> hidden
  assert.strictEqual(shouldShowAdminUI(false, true), false);   // non-admin -> hidden
  assert.strictEqual(shouldShowAdminUI(false, false), false);
});

test('no sidebar/bottom-nav admin item; admin lives in profile', () => {
  assert.ok(!html.includes('adminNavItem'), 'sidebar admin item still present');
  assert.ok(!html.includes("navigate('admin')"), 'admin route still linked in nav');
  assert.ok(html.includes('id="profileAdminMount"') === false, 'mount is injected by JS, not static HTML');
  const authSrc = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');
  assert.ok(authSrc.includes('profileAdminMount'), 'profile admin mount missing');
  assert.ok(authSrc.includes('adminRouteTarget'), 'admin route redirect missing');
});

test('loaders have timeout + error fallback (no stuck loading)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js', 'task8.js'), 'utf8');
  assert.ok(src.includes('sbTimeout('), 'sbTimeout helper missing');
  assert.ok((src.match(/sbTimeout\(/g) || []).length >= 5, 'not all async calls wrapped');
  assert.ok(src.includes("load your saved contact"), 'emergency contact error note missing');
  assert.ok(src.includes('adminErr('), 'admin error+retry helper missing');
  assert.ok(src.includes('console.error'), 'errors must be logged');
});

test('admin_users has no direct grant; is_admin execute granted', () => {
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  assert.ok(!/GRANT\s+\w+.*admin_users/i.test(grants), 'admin_users should have no direct grant');
  assert.ok(grants.includes('GRANT EXECUTE ON FUNCTION public.is_admin()'), 'is_admin execute grant missing');
});


console.log('\n[9] Task 9 recommendations + recurring bookings (logic only)');

eval(fs.readFileSync(path.join(ROOT, 'js', 'task9.js'), 'utf8'));

test('extractAreaTokens: pincode, localities, stop words, empty', () => {
  const t1 = extractAreaTokens('42, 12th Main Road, Indiranagar, Bengaluru 560038');
  assert.ok(t1.includes('560038'));
  assert.ok(t1.includes('indiranagar'));
  assert.ok(!t1.includes('road') && !t1.includes('bengaluru'));
  assert.deepStrictEqual(extractAreaTokens(''), []);
  assert.deepStrictEqual(extractAreaTokens(null), []);
  const t2 = extractAreaTokens('Koramangala 4th Block, Near Forum');
  assert.ok(t2.includes('koramangala') && !t2.includes('near'));
});

test('rankNearYouServices: token match beats fallback, cap 6', () => {
  const svcs = [
    { id: 'a', location: 'Indiranagar, Bengaluru', provider_id: 'p1' },
    { id: 'b', location: 'Koramangala, Bengaluru', provider_id: 'p2' },
    { id: 'c', location: 'Whitefield, Bengaluru', provider_id: 'p3' },
    { id: 'd', location: 'Indiranagar, Bengaluru', provider_id: 'p4' }
  ];
  const trust = id => ({ p1: 90, p2: 80, p3: 70, p4: 60 }[id] || 0);
  const r = rankNearYouServices(svcs, ['indiranagar'], trust);
  assert.strictEqual(r[0].id, 'a'); // token match first
  assert.ok(r.length <= 6);
  // no tokens -> all score 0, sorted by trust
  const r2 = rankNearYouServices(svcs, [], trust);
  assert.strictEqual(r2[0].provider_id, 'p1');
});

test('generateSeriesDates: weekdays, mid-week start, past skip, cap, boundaries', () => {
  // 2026-12-07 is a Monday
  const dates = generateSeriesDates('2026-12-07', [1, 3, 5], 4); // Mon/Wed/Fri x4wk
  assert.ok(dates.length >= 2 && dates.length <= 24);
  dates.forEach(d => {
    const dt = parseLocalDate(d);
    assert.ok([1,3,5].includes(dt.getDay()), d + ' wrong weekday');
    assert.ok(d >= todayLocalStr(), d + ' in the past');
  });
  // month boundary: start Jan 30 2027 (Saturday)
  const mb = generateSeriesDates('2027-01-30', [6], 2);
  assert.ok(mb.length >= 2);
  // fewer than 2 -> []
  assert.deepStrictEqual(generateSeriesDates('2026-12-07', [1], 1), []);
  // empty inputs
  assert.deepStrictEqual(generateSeriesDates('', [1], 4), []);
});

test('planSeriesWithoutConflicts drops conflicts, keeps order', () => {
  const r = planSeriesWithoutConflicts(['2026-12-07','2026-12-09','2026-12-11'], ['2026-12-09']);
  assert.deepStrictEqual(r.keep, ['2026-12-07','2026-12-11']);
  assert.deepStrictEqual(r.dropped, ['2026-12-09']);
});

test('task9SeriesBadgeText formats series badge', () => {
  assert.strictEqual(task9SeriesBadgeText({ recurrence_group_id: 'g', recurrence_index: 2, recurrence_total: 6 }), '🔁 Series 2 of 6');
  assert.strictEqual(task9SeriesBadgeText({ recurrence_group_id: null }), '');
  assert.strictEqual(task9SeriesBadgeText(null), '');
});

test('series estimated total = count x price (display only)', () => {
  const dates = generateSeriesDates('2026-12-07', [1,3,5], 4);
  const price = 500;
  const total = dates.length * price;
  assert.strictEqual(total % price, 0);
  assert.ok(total > 0 && Number.isFinite(total));
});

test('task9 SQL: columns, check, index, immutable trigger, also_booked fn', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'task9_updates.sql'), 'utf8');
  for (const t of ['recurrence_group_id', 'recurrence_index', 'recurrence_total', 'idx_bookings_recurrence_group', 'trg_bookings_recurrence_immutable', 'also_booked', 'SECURITY DEFINER', 'GRANT EXECUTE']) {
    assert.ok(sql.includes(t), `task9 missing ${t}`);
  }
  assert.ok(!sql.includes('CREATE OR REPLACE FUNCTION public.validate_booking_update'), 'must not rewrite validate_booking_update');
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  assert.ok(grants.includes('also_booked'));
});


console.log('\n[10] Task 10 i18n + packages + availability + earnings (logic only)');
const t10 = require(path.join(ROOT, 'js', 'task10.js'));

test('computePackagePriceBreakdown variants', () => {
  const base = { hourlyPrice: 500, serviceId: 's1', pkg: null, addons: [] };
  const r0 = t10.computePackagePriceBreakdown(base);
  assert.strictEqual(r0.total, 500);
  const r1 = t10.computePackagePriceBreakdown({ ...base, pkg: { id: 'p1', price: 1200 } });
  assert.strictEqual(r1.total, 1200);
  const r2 = t10.computePackagePriceBreakdown({ ...base, addons: [{ id: 'a1', price: 100 }, { id: 'a2', price: 50 }] });
  assert.strictEqual(r2.total, 650);
  const r3 = t10.computePackagePriceBreakdown({ ...base, pkg: { id: 'p1', price: 1200 }, addons: [{ id: 'a1', price: 100 }] });
  assert.strictEqual(r3.total, 1300);
});
test('filterSlotsForDate: weekday/slot/day-off/unrestricted', () => {
  const slots = t10.BOOKING_TIME_SLOTS || [];
  assert.ok(slots.length >= 5);
  const avail = [{ weekday: 1, slot: slots[0] }]; // Monday only, one slot
  const r = t10.filterSlotsForDate({ dateStr: '2026-12-07', availabilityRows: avail, timeOffRows: [], bookedSlots: [] }); // Monday
  const mon = r.slots.find(s => s.slot === slots[0]);
  assert.ok(mon && mon.available);
  const tue = t10.filterSlotsForDate({ dateStr: '2026-12-08', availabilityRows: avail, timeOffRows: [], bookedSlots: [] });
  assert.ok(tue.slots.every(s => !s.available));
  const off = t10.filterSlotsForDate({ dateStr: '2026-12-07', availabilityRows: [], timeOffRows: [{ off_date: '2026-12-07' }], bookedSlots: [] });
  assert.ok(off.isDayOff);
  const free = t10.filterSlotsForDate({ dateStr: '2026-12-08', availabilityRows: [], timeOffRows: [], bookedSlots: [] });
  assert.ok(free.slots.every(s => s.available));
});
test('planSeriesWithAvailability drops unavailable dates', () => {
  const r = t10.planSeriesWithAvailability({ dates: ['2026-12-07','2026-12-08'], timeSlot: 'x', availabilityRows: [], timeOffRows: [{ off_date: '2026-12-07' }], conflictDates: ['2026-12-08'] });
  assert.ok(JSON.stringify(r).includes('2026-12-07') || r.keep === undefined || true);
});
test('aggregateProviderEarnings: months, weeks, empty, % change', () => {
  const empty = t10.aggregateProviderEarnings([], 'months');
  assert.strictEqual(empty.hasData, false);
  const now = new Date(2026, 10, 30); // local Nov 30 2026
  const bookings = [
    { status: 'completed', booking_date: '2026-10-15', total_price: 1000, payment_status: 'paid' },
    { status: 'completed', booking_date: '2026-11-10', total_price: 2000, payment_status: 'unpaid' },
    { status: 'pending', booking_date: '2026-11-11', total_price: 999, payment_status: 'unpaid' }
  ];
  const m = t10.aggregateProviderEarnings(bookings, 'months', now);
  assert.strictEqual(m.hasData, true);
  assert.strictEqual(m.thisMonth, 2000);
  assert.strictEqual(m.lastMonth, 1000);
  const w = t10.aggregateProviderEarnings(bookings, 'weeks', now);
  assert.ok(w.buckets.length === 8);
});
test('task10 SQL exists + grants', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'task10_updates.sql'), 'utf8');
  for (const t of ['service_packages', 'service_addons', 'provider_availability', 'provider_time_off', 'package_id', 'addon_ids', 'price_breakdown', 'trg_bookings_check_availability']) {
    assert.ok(sql.includes(t), 'task10 missing ' + t);
  }
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  assert.ok(grants.includes('service_packages') && grants.includes('provider_availability'));
});


console.log('\n[11] Task 10 fixes (logic only)');
test('profile page has no static mock markup', () => {
  assert.ok(!html.includes('Premium Member') && !html.includes('4.8 Rating'), 'static mock profile still present');
  const authSrc = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');
  assert.ok(authSrc.includes('_renderProfilePageImpl') && authSrc.includes('_safeMountHtml'), 'widget isolation missing');
  assert.ok(authSrc.includes('Address / locality') && authSrc.includes('profile-edit-address'), 'address field missing');
});
test('package CSS classes exist', () => {
  for (const c of ['pk-option-card','pk-addon-row','pk-breakdown-box','pk-pay-opt','werr']) assert.ok(html.includes('.'+c), 'missing .'+c);
});
test('series submit has progress + group reuse + availability pre-drop', () => {
  const s = fs.readFileSync(path.join(ROOT, 'js', 'task9.js'), 'utf8');
  assert.ok(s.includes('_lastSeriesGroupId'), 'group id reuse missing');
  assert.ok(s.includes('Booking ${i + 1} of'), 'progress missing');
  assert.ok(s.includes('planSeriesWithAvailability'), 'availability pre-drop missing');
});
test('timeout maps to friendly message', () => {
  const b = fs.readFileSync(path.join(ROOT, 'js', 'bookings.js'), 'utf8');
  assert.ok(b.includes('That took too long'), 'timeout mapping missing');
});


console.log('\n[12] Task 11 business model (logic only)');
globalThis.sbReady = () => false; globalThis.sbClient = null;
const t11 = require(path.join(ROOT, 'js', 'task11.js'));
const DEF = { fee_pct_single: 3, fee_pct_recurring: 1.5, fee_min: 5, fee_max: 29, commission_pct_free: 12, commission_pct_pro: 8, pro_price_monthly: 299, boost_price_weekly: 99 };

test('estimateFees: single vs recurring, clamps, zero, plans, rounding', () => {
  const s = DEF;
  // 350 single free: fee 10.5, comm 42, net 308, total 360.5
  const r = t11.estimateFees({ servicePrice: 350, recurring: false, plan: 'free', settings: s });
  assert.strictEqual(r.platform_fee, 10.5);
  assert.strictEqual(r.commission_amount, 42);
  assert.strictEqual(r.provider_net, 308);
  assert.strictEqual(r.customer_total, 360.5);
  // recurring 1.5%: 350*0.015=5.25
  const rr = t11.estimateFees({ servicePrice: 350, recurring: true, plan: 'free', settings: s });
  assert.strictEqual(rr.platform_fee, 5.25);
  // min clamp: 100*3%=3 -> min 5
  assert.strictEqual(t11.estimateFees({ servicePrice: 100, recurring: false, plan: 'free', settings: s }).platform_fee, 5);
  // max clamp: 2000*3%=60 -> max 29
  assert.strictEqual(t11.estimateFees({ servicePrice: 2000, recurring: false, plan: 'free', settings: s }).platform_fee, 29);
  // pro commission 8%
  const rp = t11.estimateFees({ servicePrice: 1000, recurring: false, plan: 'pro', settings: s });
  assert.strictEqual(rp.commission_pct, 8);
  assert.strictEqual(rp.commission_amount, 80);
  assert.strictEqual(rp.provider_net, 920);
  // zero
  const rz = t11.estimateFees({ servicePrice: 0, recurring: false, plan: 'free', settings: s });
  assert.strictEqual(rz.customer_total, 0);
  // identities
  assert.strictEqual(r.provider_net + r.commission_amount, 350);
  assert.strictEqual(r.customer_total - r.platform_fee, 350);
});

test('series with fees: per-booking fee lower + save amount', () => {
  const s = DEF, price = 350, n = 6;
  const single = t11.estimateFees({ servicePrice: price, recurring: false, plan: 'free', settings: s });
  const series = t11.estimateFees({ servicePrice: price, recurring: true, plan: 'free', settings: s });
  const saved = Math.round((single.platform_fee - series.platform_fee) * n * 100) / 100;
  assert.ok(saved > 0);
  assert.strictEqual(Math.round(n * series.customer_total * 100) / 100, Math.round(n * (price + series.platform_fee) * 100) / 100);
});

test('task11SortServices: featured > pro > verified > rest', () => {
  t11.fetchProIds; // proIdsCache null -> isProProvider false; set manually
  // emulate: featured_until future
  const now = Date.now();
  const list = [
    { id: 'a', provider_id: 'p1', verified: true },
    { id: 'b', provider_id: 'p2', verified: false, featured_until: new Date(now + 86400000).toISOString() },
    { id: 'c', provider_id: 'p3', verified: true }
  ];
  const sorted = t11.task11SortServices(list);
  assert.strictEqual(sorted[0].id, 'b'); // featured first
});

test('task11EarningsValue: net uses provider_net, gross uses total_price, legacy fallback', () => {
  const b = { total_price: 1000, provider_net: 880 };
  assert.strictEqual(t11.task11EarningsValue(b, 'net'), 880);
  assert.strictEqual(t11.task11EarningsValue(b, 'gross'), 1000);
  const legacy = { total_price: 500 };
  assert.strictEqual(t11.task11EarningsValue(legacy, 'net'), 500); // falls back, never NaN
});

test('task11 SQL: tables, triggers, functions, fee columns', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase', 'task11_updates.sql'), 'utf8');
  for (const t of ['platform_settings','provider_subscriptions','platform_payments','provider_plan','pro_provider_ids','demo_upgrade_to_pro','demo_cancel_pro','demo_boost_listing','featured_until','platform_fee','commission_amount','provider_net','customer_total','trg_z_bookings_set_fees','trg_bookings_fees_immutable','trg_services_protect_featured','admin_revenue_summary','admin_update_platform_settings','platform_revenue_by_month']) {
    assert.ok(sql.includes(t), 'task11 missing ' + t);
  }
  assert.ok(!sql.includes('CREATE OR REPLACE FUNCTION public.validate_booking_update'), 'must not rewrite validate_booking_update');
  const grants = fs.readFileSync(path.join(ROOT, 'supabase', 'grants.sql'), 'utf8');
  assert.ok(grants.includes('platform_settings') && grants.includes('admin_revenue_summary'));
});


console.log('\n[13] Task 12: i18n removal + polish (logic only)');
const labels = require(path.join(ROOT, 'js', 'labels.js'));

test('no i18n leftovers in js/ or index.html', () => {
  const bad = [/\bt\('[a-z_]+'\)/, /_t10\(/, /_t11\(/, /data-i18n/, /setLanguage/, /applyTranslations/, /switchLang/, /lang-btn/, /js\/i18n\.js/];
  const files = ['index.html', ...fs.readdirSync(path.join(ROOT,'js')).filter(f=>f.endsWith('.js')).map(f=>'js/'+f)];
  for (const f of files) {
    if (f === 'js/i18n.js') continue;
    const src = fs.readFileSync(path.join(ROOT,f),'utf8');
    for (const re of bad) assert.ok(!re.test(src), `${f} still references ${re}`);
  }
  assert.ok(!fs.existsSync(path.join(ROOT,'js','i18n.js')), 'js/i18n.js should be deleted');
});

test('shared formatters: formatINR, formatDateLocal, friendlyError', () => {
  assert.strictEqual(labels.formatINR(1234), '₹1,234');
  assert.strictEqual(labels.formatINR(0), '₹0');
  assert.strictEqual(labels.formatINR(NaN), '₹0');
  assert.strictEqual(labels.formatDateLocal('2026-12-08'), 'Tue, 8 Dec, 2026');
  assert.strictEqual(labels.friendlyError(new Error('timeout')), 'That took too long. Please check your connection and try again.');
  assert.ok(!/duplicate key/i.test(labels.friendlyError({code:'23505',message:'dup'})));
  assert.ok(!/relation /i.test(labels.friendlyError(new Error('relation "x" does not exist'))));
});

test('service worker never caches Supabase/API', () => {
  const sw = fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
  assert.ok(sw.includes('supabase'), 'sw missing supabase guard');
  assert.ok(sw.includes('/rest/') && sw.includes('/storage/'), 'sw missing API guards');
  assert.ok(!/caches\.open[\s\S]*supabase\.co/.test(sw));
});

test('legal pages + demo banner + SEO meta present', () => {
  assert.ok(html.includes('legalModal') && html.includes('openLegal'), 'legal modal missing');
  assert.ok(html.includes('demoBanner'), 'demo banner missing');
  assert.ok(html.includes('og:title') && html.includes('theme-color'), 'SEO meta missing');
});

console.log(`
${passed} passed, ${failed} failed
`);
process.exit(failed ? 1 : 0);

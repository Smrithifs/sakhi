// =============================================================
// Sakhi — Task 8: Safety, Trust Score & Verification Module
// DEMO-LEVEL safety/verification — not a background check,
// not a substitute for emergency services.
// =============================================================

var isAdminUser = false;
var isAdminResolved = false;   // true once rpc('is_admin') has answered
var trustScoresCache = {};
var trustScoresError = false;
var emergencyContactCache;   // undefined = still loading, null = none set
var emergencyContactError = false;
var currentVerification;     // undefined = still loading, null = none
var currentVerificationError = false;

// 10s timeout wrapper — widgets must NEVER stay in a loading state
function sbTimeout(promise, ms) {
  ms = ms || 10000;
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error('Request timed out after ' + ms + 'ms')), ms))
  ]);
}

// Pure widget-state decision (unit-testable): loading | error | empty | ready
function task8WidgetState({ loading, error, hasData }) {
  if (loading) return 'loading';
  if (error) return 'error';
  return hasData ? 'ready' : 'empty';
}

// Pure profile-header label decision (unit-testable)
function profileRoleLabel(isAdmin, role) {
  const r = role === 'provider' ? 'Provider' : 'Customer';
  if (isAdmin) return { primary: '🛠️ Admin', secondary: 'Admin · also a ' + r };
  return { primary: (role === 'provider' ? '🔧 Service Provider' : '⭐ Customer'), secondary: null };
}

// Pure admin-route decision (unit-testable): where navigate('admin') lands
function adminRouteTarget(isAdmin) { return isAdmin ? 'profile' : 'home'; }
// Admin UI is visible ONLY when is_admin() resolved true — never while resolving
function shouldShowAdminUI(isAdmin, resolved) { return resolved === true && isAdmin === true; }

// ───────── Admin check ─────────
async function checkIsAdmin() {
  isAdminUser = false;
  isAdminResolved = false;
  if (!currentUser || !sbReady()) {
    isAdminResolved = true;
    updateAdminNav();
    if (currentPage === 'profile' && typeof renderProfilePage === 'function') renderProfilePage();
    return;
  }
  try {
    const { data, error } = await sbTimeout(sbClient.rpc('is_admin'), 10000);
    if (error) throw error;
    isAdminUser = data === true;
  } catch (e) {
    isAdminUser = false;
    console.error('[Sakhi] is_admin check failed:', e);
  }
  isAdminResolved = true;
  updateAdminNav();
  // Refresh profile page so the Admin badge/dashboard appears/disappears
  if (currentPage === 'profile' && typeof renderProfilePage === 'function') renderProfilePage();
}
function updateAdminNav() {
  const el = document.getElementById('adminNavItem');
  if (el) el.style.display = (isAdminUser && currentUser) ? '' : 'none';
}

// ───────── Trust score (pure mirror of SQL view — tests/docs only) ─────────
function computeTrustScore(i) {
  const verified = i.is_verified ? 30 : 0;
  const rc = i.review_count || 0;
  const rating = rc > 0 ? (((i.avg_rating || 0) * rc + 8) / (rc + 2)) / 5 * 30 : 0;
  const completed = i.completed_bookings || 0;
  const experience = Math.min(completed, 20) / 20 * 20;
  const total = i.total_bookings || 0;
  const cancelled = i.cancelled_bookings || 0;
  const reliability = total > 0 ? (1 - cancelled / total) * 10 : 10;
  const checkin = completed > 0 ? ((i.arrived_completed || 0) / completed) * 10 : 0;
  const score = Math.round(verified + rating + experience + reliability + checkin);
  const tier = completed < 2 ? 'New' : score >= 80 ? 'Gold' : score >= 60 ? 'Silver' : score >= 40 ? 'Bronze' : 'New';
  return { score, tier, rating_points: Math.round(rating), experience_points: Math.round(experience), reliability_points: Math.round(reliability), checkin_points: Math.round(checkin), verified_points: verified };
}

const TIER_META = {
  Gold:   { emoji: '🥇', color: '#b8860b' },
  Silver: { emoji: '🥈', color: '#6d6d6d' },
  Bronze: { emoji: '🥉', color: '#a05a2c' },
  New:    { emoji: '🌱', color: 'var(--text-muted)' }
};

async function fetchTrustScores() {
  trustScoresError = false;
  if (!sbReady()) { trustScoresError = true; return; }
  try {
    const { data, error } = await sbTimeout(sbClient.from('provider_trust_scores').select('*'), 10000);
    if (error) throw error;
    trustScoresCache = {};
    (data || []).forEach(r => { trustScoresCache[r.provider_id] = r; });
  } catch (e) { trustScoresError = true; console.warn('[Sakhi] Trust scores unavailable:', e); }
}
function getTrustBadge(providerId) {
  const t = trustScoresCache[providerId];
  if (!t || typeof t.trust_score !== 'number') return '';
  const meta = TIER_META[t.tier] || TIER_META.New;
  return `<span class="ts-badge" style="color:${meta.color};border-color:${meta.color};">${meta.emoji} ${t.tier} ${t.trust_score}</span>`;
}

// ───────── Emergency contact ─────────
function validateEmergencyPhone(phone) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  const national = digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : digits;
  return /^\d{10}$/.test(national) ? national : null;
}
async function fetchEmergencyContact() {
  if (!currentUser || !sbReady()) { emergencyContactCache = null; emergencyContactError = false; return null; }
  try {
    const { data, error } = await sbTimeout(
      sbClient.from('emergency_contacts').select('*').eq('user_id', currentUser.id).maybeSingle(), 10000);
    if (error) throw error;
    emergencyContactError = false;
    return data;
  } catch (e) {
    emergencyContactError = true;
    console.error('[Sakhi] Emergency contact load failed:', e);
    return null;
  }
}
async function saveEmergencyContact(name, phone, relationship) {
  const national = validateEmergencyPhone(phone);
  if (!national) { showToast('⚠️', 'Enter a valid 10-digit phone number.'); return false; }
  const { error } = await sbClient.from('emergency_contacts').upsert({
    user_id: currentUser.id, contact_name: name.trim(), contact_phone: national, relationship: relationship || null, updated_at: new Date().toISOString()
  });
  if (error) { showToast('❌', error.message); return false; }
  emergencyContactCache = { contact_name: name.trim(), contact_phone: national, relationship };
  showToast('✅', 'Emergency contact saved!');
  return true;
}
function task8EmergencyContactCard() {
  if (!currentUser || (currentProfile?.role || 'customer') !== 'customer') return '';
  const state = task8WidgetState({ loading: emergencyContactCache === undefined, error: emergencyContactError, hasData: !!c });
  if (state === 'loading') return '<div class="sf-card" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:24px;margin-bottom:24px;color:var(--text-muted);font-size:13px;">Loading emergency contact…</div>';
  const loadNote = emergencyContactError ? '<p style="font-size:12px;color:#e65100;margin-bottom:10px;">⚠️ Couldn\'t load your saved contact. You can still add one.</p>' : '';
  const safeName = c ? escapeHTML(c.contact_name) : '';
  const safeRel = c ? escapeHTML(c.relationship || '') : '';
  return `
  <div class="sf-card" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:24px;margin-bottom:24px;">
    <h3 style="font-family:'Playfair Display',serif;font-size:18px;font-weight:700;margin-bottom:6px;">🛡️ Emergency Contact</h3>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:14px;">Someone we can reach if you ever need help. Only you can see this.</p>
    ${loadNote}
    ${c ? `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
        <div style="width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,var(--primary),var(--accent));display:flex;align-items:center;justify-content:center;font-size:20px;color:#fff;">📞</div>
        <div><div style="font-weight:700;font-size:14px;">${safeName}</div><div style="font-size:12px;color:var(--text-muted);">${safeRel ? escapeHTML(c.relationship) + ' · ' : ''}+91 ${escapeHTML(c.contact_phone)}</div></div>
      </div>
      <button class="book-btn" style="padding:10px;font-size:13px;" onclick="editEmergencyContact()">✏️ Edit Contact</button>
    ` : `
      <p style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">⚠️ No emergency contact set — add one for your safety.</p>
      <button class="book-btn" style="padding:10px;font-size:13px;" onclick="editEmergencyContact()">➕ Add Emergency Contact</button>
    `}
  </div>`;
}
function editEmergencyContact() {
  const c = emergencyContactCache || {};
  const name = prompt('Emergency contact name:', c.contact_name || '');
  if (name === null) return;
  const phone = prompt('Phone number (10 digits):', c.contact_phone || '');
  if (phone === null) return;
  const rel = prompt('Relationship (optional):', c.relationship || '');
  if (rel === null) return;
  saveEmergencyContact(name, phone, rel).then(ok => { if (ok) renderProfilePage(); });
}

// ───────── Safety events + modal ─────────
async function logSafetyEvent(bookingId, eventType) {
  try {
    await sbClient.from('safety_events').insert({ booking_id: bookingId, user_id: currentUser.id, event_type: eventType });
  } catch (e) { /* best-effort: never block the action */ }
}
function buildWhatsAppLink(phone, text) {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  const intl = digits.length === 10 ? '91' + digits : digits;
  return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(text);
}
function openSafetyModal(bookingId, serviceName, providerName, dateStr, timeStr, address) {
  const modal = document.getElementById('safetyModal');
  if (!modal) return;
  window._safetyCtx = { bookingId, serviceName, providerName, dateStr, timeStr, address };
  document.getElementById('safetyModalTitle').textContent = '🛡️ Safety — ' + (serviceName || 'Booking');
  modal.style.display = 'flex';
  fetchEmergencyContact().then(c => {
    emergencyContactCache = c;
    const body = document.getElementById('safetyModalBody');
    if (!body) return;
    const hasContact = !!(c && c.contact_phone);
    body.innerHTML = `
      <p style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">Share your booking details or reach out quickly. <strong>Sakhi does not contact emergency services automatically.</strong></p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <button class="book-btn" style="padding:12px;font-size:14px;" onclick="safetyShareWhatsApp()">📱 Share booking on WhatsApp</button>
        ${hasContact ? `<button class="book-btn" style="padding:12px;font-size:14px;background:linear-gradient(90deg,var(--accent2,#00897b),var(--accent));" onclick="safetyCallContact()">📞 Call emergency contact</button>` : `<p style="font-size:12px;color:var(--text-muted);">Add an emergency contact in your profile to enable calls.</p>`}
        <button class="book-btn" style="padding:12px;font-size:14px;background:#c62828;" onclick="safetySOS()">🚨 SOS: Call 112</button>
      </div>`;
  });
}
function closeSafetyModal() { const m = document.getElementById('safetyModal'); if (m) m.style.display = 'none'; }
function safetyShareWhatsApp() {
  const ctx = window._safetyCtx || {};
  const c = emergencyContactCache;
  if (!c || !c.contact_phone) { showToast('⚠️', 'Add an emergency contact in your profile first.'); return; }
  const msg = `🛡️ Sakhi booking update\nService: ${ctx.serviceName || ''}\nHelper: ${ctx.providerName || ''}\nDate: ${ctx.dateStr || ''} ${ctx.timeStr || ''}\nAddress: ${ctx.address || ''}\nPlease check on me during this time.`;
  logSafetyEvent(ctx.bookingId, 'share_booking');
  window.open(buildWhatsAppLink(c.contact_phone, msg), '_blank', 'noopener');
}
function safetyCallContact() {
  const c = emergencyContactCache;
  if (!c || !c.contact_phone) { showToast('⚠️', 'No emergency contact saved.'); return; }
  const ctx = window._safetyCtx || {};
  logSafetyEvent(ctx.bookingId, 'share_booking');
  window.location.href = 'tel:+91' + c.contact_phone;
}
function safetySOS() {
  const ctx = window._safetyCtx || {};
  logSafetyEvent(ctx.bookingId, 'sos');
  window.location.href = 'tel:112';
}

// ───────── Provider check-in / check-out ─────────
async function providerArrived(bookingId) {
  if (!sbReady()) return;
  const { error } = await sbClient.from('bookings').update({ arrived_at: new Date().toISOString() }).eq('id', bookingId);
  if (error) { showToast('❌', error.message); return; }
  logSafetyEvent(bookingId, 'check_in');
  showToast('📍', 'Arrival marked! Customer can see the timeline.');
  fetchBookings();
}
async function providerFinished(bookingId) {
  if (!sbReady()) return;
  const { error } = await sbClient.from('bookings').update({ finished_at: new Date().toISOString() }).eq('id', bookingId);
  if (error) { showToast('❌', error.message); return; }
  logSafetyEvent(bookingId, 'check_out');
  showToast('🏁', 'Work finished marked!');
  fetchBookings();
}

// Timeline HTML for customer booking cards (real timestamps only)
function task8TimelineHTML(b) {
  const fmt = ts => { try { return new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  const step = (label, ts, done) => `<span style="font-size:11px;font-weight:600;color:${done ? 'var(--accent2,#00897b)' : 'var(--text-muted)'};">${done ? '●' : '○'} ${label}${ts ? ' · ' + fmt(ts) : ''}</span>`;
  return `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);">${step('Booked', b.created_at, true)}${step('Confirmed', b.status !== 'pending' ? b.created_at : null, b.status !== 'pending')}${step('Arrived', b.arrived_at, !!b.arrived_at)}${step('Finished', b.finished_at, !!b.finished_at)}</div>`;
}

// Extra buttons injected into booking cards
function task8BookingExtras(b, isProvider) {
  if (isProvider && b.status === 'confirmed') {
    let html = '';
    if (!b.arrived_at) html += `<button onclick="providerArrived('${b.id}')" style="background:#1565c0;color:#fff;border:none;padding:8px 16px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif;">📍 I've Arrived</button>`;
    else if (!b.finished_at) html += `<button onclick="providerFinished('${b.id}')" style="background:#00897b;color:#fff;border:none;padding:8px 16px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif;">🏁 Work Finished</button>`;
    return html;
  }
  if (!isProvider && (b.status === 'pending' || b.status === 'confirmed')) {
    const safeSvc = escapeHTML(b.services?.service_name || 'Service');
    const safeProv = escapeHTML(b.provider?.full_name || 'Provider');
    let dateStr = b.booking_date || '';
    try { const p = b.booking_date.split('-'); dateStr = new Date(p[0], p[1]-1, p[2]).toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'}); } catch(e) {}
    return `<button onclick="openSafetyModal('${b.id}','${safeSvc.replace(/'/g,"\\'")}','${safeProv.replace(/'/g,"\\'")}','${dateStr}','${(b.booking_time||'').replace(/'/g,"\\'")}','${escapeHTML(b.address||'').replace(/'/g,"\\'")}')" style="background:none;border:1.5px solid var(--primary);color:var(--primary);padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;font-family:'DM Sans',sans-serif;">🛡️ Safety</button>`;
  }
  return '';
}

// ───────── Provider verification card (profile page) ─────────
async function loadMyVerification() {
  if (!currentUser || !sbReady()) { currentVerification = null; currentVerificationError = false; return; }
  try {
    const { data, error } = await sbTimeout(
      sbClient.from('provider_verifications').select('*').eq('provider_id', currentUser.id).maybeSingle(), 10000);
    if (error) throw error;
    currentVerificationError = false;
    currentVerification = data;
  } catch (e) {
    currentVerificationError = true;
    currentVerification = null;
    console.error('[Sakhi] Verification status load failed:', e);
  }
}
function task8VerificationCard() {
  if (!currentUser || (currentProfile?.role || 'customer') !== 'provider') return '';
  if (currentVerification === undefined) return '<div class="ts-card" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:24px;margin-bottom:24px;color:var(--text-muted);font-size:13px;">Loading verification status…</div>';
  const v = currentVerification;
  const verified = currentProfile?.is_verified === true;
  const verifNote = currentVerificationError ? '<p style="font-size:12px;color:#e65100;margin-bottom:10px;">⚠️ Couldn\'t load your verification status. You can still submit.</p>' : '';
  let statusHtml;
  if (verified && (!v || v.status === 'approved')) {
    statusHtml = `<div style="color:#2e7d32;font-weight:700;font-size:14px;margin-bottom:10px;">✅ Verified Provider</div>`;
  } else if (v && v.status === 'pending') {
    statusHtml = `<div style="color:#e65100;font-weight:700;font-size:14px;margin-bottom:10px;">⏳ Pending review</div><p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Submitted ${v.id_type.replace(/_/g,' ')} — we review ID documents manually (demo).</p>`;
  } else if (v && v.status === 'rejected') {
    statusHtml = `<div style="color:#c62828;font-weight:700;font-size:14px;margin-bottom:6px;">❌ Rejected</div>${v.admin_note ? `<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Note: ${escapeHTML(v.admin_note)}</p>` : ''}<p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">You can resubmit with a clearer document.</p>`;
  } else {
    statusHtml = `<p style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">Get the ✔ Verified badge by submitting a government ID. Reviewed manually — demo only, not a background check.</p>`;
  }
  const canSubmit = !verified && (!v || v.status === 'rejected');
  return `
  <div class="ts-card" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:24px;margin-bottom:24px;">
    <h3 style="font-family:'Playfair Display',serif;font-size:18px;font-weight:700;margin-bottom:14px;">✅ Get Verified</h3>
    ${verifNote}
    ${statusHtml}
    ${canSubmit ? `
      <div class="form-group"><label class="form-label">ID Document Type</label>
        <select class="form-input" id="verifIdType">
          <option value="aadhaar_card">Aadhaar Card</option><option value="voter_id">Voter ID</option>
          <option value="driving_licence">Driving Licence</option><option value="passport">Passport</option>
        </select></div>
      <div class="form-group"><label class="form-label">Document (JPG/PNG/PDF, max 5 MB)</label>
        <input class="form-input" type="file" id="verifDocFile" accept=".jpg,.jpeg,.png,.pdf"></div>
      <button class="book-btn" style="padding:11px;font-size:14px;" id="verifSubmitBtn" onclick="submitVerification()">Submit for Review</button>
    ` : ''}
  </div>`;
}
function validateVerificationFile(file) {
  if (!file) return 'Please choose a file.';
  const okTypes = ['image/jpeg', 'image/png', 'application/pdf'];
  const okExt = /\.(jpe?g|png|pdf)$/i.test(file.name);
  if (!okTypes.includes(file.type) && !okExt) return 'Only JPG, PNG or PDF files are allowed.';
  if (file.size > 5 * 1024 * 1024) return 'File must be under 5 MB.';
  return null;
}
async function submitVerification() {
  if (!currentUser || !sbReady()) return;
  const idType = document.getElementById('verifIdType')?.value;
  const file = document.getElementById('verifDocFile')?.files?.[0];
  const err = validateVerificationFile(file);
  if (err) { showToast('⚠️', err); return; }
  const btn = document.getElementById('verifSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Uploading…'; }
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${currentUser.id}/${Date.now()}-${safeName}`;
    const { error: upErr } = await sbClient.storage.from('verification-docs').upload(path, file);
    if (upErr) throw upErr;
    const { error } = await sbClient.from('provider_verifications').upsert({
      provider_id: currentUser.id, id_type: idType, document_path: path, status: 'pending',
      admin_note: null, reviewed_at: null, reviewed_by: null
    });
    if (error) throw error;
    showToast('✅', 'ID submitted for review!');
    await loadMyVerification();
    renderProfilePage();
  } catch (e) {
    showToast('❌', e.message || 'Upload failed.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Submit for Review'; }
  }
}

// ───────── Trust score detail card ─────────
function renderTrustScoreCard(providerId) {
  const el = document.getElementById('trustScoreCard');
  if (!el) return;
  const t = trustScoresCache[providerId];
  if (!t || typeof t.trust_score !== 'number') { el.style.display = 'none'; return; }
  const meta = TIER_META[t.tier] || TIER_META.New;
  const row = (label, pts, max) => `<div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;"><span style="color:var(--text-muted);">${label}</span><span style="font-weight:700;">${pts}/${max}</span></div>`;
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
      <div style="width:64px;height:64px;border-radius:50%;background:conic-gradient(${meta.color} ${t.trust_score * 3.6}deg, var(--border) 0deg);display:flex;align-items:center;justify-content:center;">
        <div style="width:52px;height:52px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-family:'Playfair Display',serif;font-weight:800;font-size:18px;color:var(--text);">${t.trust_score}</div>
      </div>
      <div><div style="font-weight:800;font-size:16px;color:${meta.color};">${meta.emoji} ${t.tier} Provider</div><div style="font-size:12px;color:var(--text-muted);">Trust Score / 100</div></div>
    </div>
    ${row('Verified badge', t.verified_points ?? (t.is_verified ? 30 : 0), 30)}
    ${row('Rating (' + (t.review_count || 0) + ' reviews)', t.rating_points, 30)}
    ${row('Experience (' + (t.completed_bookings || 0) + ' done)', t.experience_points, 20)}
    ${row('Reliability', t.reliability_points, 10)}
    ${row('Check-in usage', t.checkin_points, 10)}
    <details style="margin-top:10px;"><summary style="font-size:12px;color:var(--primary);font-weight:600;cursor:pointer;">How is this calculated?</summary>
      <p style="font-size:12px;color:var(--text-muted);margin-top:8px;line-height:1.6;">Verified badge (30) + smoothed rating (30) + completed bookings up to 20 (20) + cancellation reliability (10) + provider check-in usage (10). New providers with fewer than 2 completed bookings stay "New". This is a transparency score, not a background check.</p></details>`;
  el.style.display = 'block';
}

// ───────── Admin panel (mounted inside Profile page; #page-admin kept as unused fallback) ─────────
var adminTab = 'pending';
var adminRootEl = null;
async function renderAdminPage(rootEl) {
  const el = rootEl || document.getElementById('page-admin');
  adminRootEl = el;
  if (!el) return;
  if (!currentUser) { el.innerHTML = '<div class="section" style="text-align:center;padding:60px 20px;"><h2>Please sign in</h2></div>'; return; }
  if (!isAdminUser) {
    el.innerHTML = `<div class="section" style="text-align:center;padding:60px 20px;">
      <div style="font-size:60px;margin-bottom:12px;">🔒</div><h2 class="section-title">Admins Only</h2>
      <p style="color:var(--text-muted);">This panel is restricted to Sakhi administrators.</p>
      <button class="btn-primary" style="margin-top:16px;" onclick="navigate('home')">Back to Home</button></div>`;
    return;
  }
  el.innerHTML = `
    <div class="section" style="max-width:1000px;margin:0 auto;">
      <h2 class="section-title" style="margin-bottom:4px;">🛠️ Admin <span>Panel</span></h2>
      <p style="color:var(--text-muted);font-size:13px;margin-bottom:20px;">Demo admin — real security is enforced by Row Level Security, not this hidden menu.</p>
      <div id="adminCounters" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:20px;"></div>
      <div style="display:flex;gap:8px;margin-bottom:18px;flex-wrap:wrap;">
        ${['pending','reviewed','providers','safety','revenue'].map(t => `<button class="filter-chip ${adminTab===t?'active':''}" onclick="adminSetTab('${t}')">${{pending:'⏳ Pending',reviewed:'📋 Reviewed',providers:'🔧 Providers',safety:'🛡️ Safety Log',revenue:'💰 Revenue'}[t]}</button>`).join('')}
      </div>
      <div id="adminContent"><div style="text-align:center;padding:40px;color:var(--text-muted);">Loading…</div></div>
    </div>`;
  await loadAdminCounters();
  await loadAdminTab();
}
function adminSetTab(t) { adminTab = t; if (adminRootEl) adminRootEl.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active')); renderAdminPage(adminRootEl); }
function adminRetry() { if (adminRootEl) renderAdminPage(adminRootEl); }
function adminErr(msg) { return `<div style="background:#fff;border:1.5px solid #e57373;border-radius:var(--card-radius);padding:20px;text-align:center;"><p style="color:#c62828;font-size:13px;margin-bottom:10px;">${escapeHTML(msg || 'Failed to load.')}</p><button class="book-btn" style="padding:9px 18px;font-size:13px;" onclick="adminRetry()">↻ Retry</button></div>`; }
async function loadAdminCounters() {
  const box = document.getElementById('adminCounters');
  if (!box) return;
  if (!sbReady()) { box.innerHTML = adminErr('Not connected to server.'); return; }
  try {
    const [u, p, b, v, s] = await Promise.all([
      sbClient.from('profiles').select('id', { count: 'exact', head: true }),
      sbClient.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'provider'),
      sbClient.from('bookings').select('id', { count: 'exact', head: true }),
      sbClient.from('provider_verifications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      sbClient.from('safety_events').select('id', { count: 'exact', head: true }).eq('event_type', 'sos')
    ]);
    const items = [['Users', u.count], ['Providers', p.count], ['Bookings', b.count], ['Pending Verif.', v.count], ['SOS events', s.count]];
    box.innerHTML = items.map(([l, c]) => `<div style="background:#fff;border:1.5px solid var(--border);border-radius:14px;padding:14px;text-align:center;"><div style="font-size:20px;font-weight:800;color:var(--primary);">${c == null ? '—' : c}</div><div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">${l}</div></div>`).join('');
  } catch (e) { box.innerHTML = ''; }
}
async function loadAdminTab() {
  const box = document.getElementById('adminContent');
  if (!box || !sbReady()) return;
  if (adminTab === 'pending' || adminTab === 'reviewed') {
    const status = adminTab === 'pending' ? 'pending' : null;
    let q = sbClient.from('provider_verifications').select('id, provider_id, id_type, status, admin_note, submitted_at, document_path').order('submitted_at', { ascending: false }).limit(50);
    if (status) q = q.eq('status', status); else q = q.neq('status', 'pending');
    const { data, error } = await sbTimeout(q, 10000);
    if (error) { box.innerHTML = adminErr(error.message); return; }
    const rows = data || [];
    if (!rows.length) { box.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-muted);background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);">No ${adminTab} verifications.</div>`; return; }
    // fetch provider names
    const pids = [...new Set(rows.map(r => r.provider_id))];
    const { data: profs } = await sbClient.from('profiles').select('id, full_name').in('id', pids);
    const nameOf = id => (profs || []).find(p => p.id === id)?.full_name || 'Provider';
    box.innerHTML = rows.map(r => `
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:14px;padding:16px;margin-bottom:12px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
        <div style="flex:1;min-width:180px;">
          <div style="font-weight:700;font-size:14px;">${escapeHTML(nameOf(r.provider_id))}</div>
          <div style="font-size:12px;color:var(--text-muted);">${escapeHTML((r.id_type || '').replace(/_/g, ' '))} · ${r.submitted_at ? new Date(r.submitted_at).toLocaleDateString('en-IN') : ''} · <span style="font-weight:700;color:${r.status==='approved'?'#2e7d32':r.status==='rejected'?'#c62828':'#e65100'}">${r.status}</span></div>
          ${r.admin_note ? `<div style="font-size:12px;color:var(--text-muted);margin-top:4px;">Note: ${escapeHTML(r.admin_note)}</div>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="lp-btn-outline" style="padding:7px 12px;font-size:12px;" onclick="adminViewDoc('${r.id}','${escapeHTML(r.document_path).replace(/'/g,"\\'")}')">View doc</button>
          ${adminTab === 'pending' ? `
            <button class="book-btn" style="padding:7px 14px;font-size:12px;margin:0;" onclick="adminReview('${r.id}','approved')">Approve</button>
            <button class="book-btn" style="padding:7px 14px;font-size:12px;margin:0;background:#c62828;" onclick="adminReview('${r.id}','rejected')">Reject</button>` : ''}
        </div>
      </div>`).join('');
  } else if (adminTab === 'providers') {
    const [pv, ts] = await Promise.all([
      sbClient.from('profiles').select('id, full_name, is_verified').eq('role', 'provider'),
      sbClient.from('provider_trust_scores').select('*')
    ]);
    const tmap = {}; (ts.data || []).forEach(t => tmap[t.provider_id] = t);
    const rows = pv.data || [];
    box.innerHTML = rows.length ? rows.map(p => {
      const t = tmap[p.id];
      return `<div style="background:#fff;border:1.5px solid var(--border);border-radius:14px;padding:14px;margin-bottom:10px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <div style="flex:1;min-width:160px;font-weight:700;font-size:14px;">${escapeHTML(p.full_name || 'Provider')}</div>
        <div style="font-size:12px;">${p.is_verified ? '✅ Verified' : '○ Not verified'} ${t ? `· Trust ${t.trust_score} (${t.tier})` : ''}</div>
        ${p.is_verified ? `<button class="lp-btn-outline" style="padding:6px 12px;font-size:12px;color:#c62828;border-color:#c62828;" onclick="adminRevoke('${p.id}')">Revoke</button>` : ''}
      </div>`;
    }).join('') : '<p style="color:var(--text-muted);text-align:center;padding:30px;">No providers.</p>';
  } else if (adminTab === 'revenue') {
    const rm = document.getElementById('adminContent');
    if (rm && typeof task11RenderRevenueTab === 'function') { task11RenderRevenueTab(rm); return; }
    box.innerHTML = adminErr('Revenue unavailable.'); return;
  } else if (adminTab === 'safety') {
    const { data, error } = await sbTimeout(sbClient.from('safety_events').select('id, booking_id, user_id, event_type, created_at').order('created_at', { ascending: false }).limit(50), 10000);
    if (error) { box.innerHTML = adminErr(error.message); return; }
    const rows = data || [];
    if (!rows.length) { box.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:30px;">No safety events yet.</p>'; return; }
    const uids = [...new Set(rows.map(r => r.user_id))];
    const { data: us } = await sbClient.from('profiles').select('id, full_name').in('id', uids);
    const uname = id => (us || []).find(u => u.id === id)?.full_name || 'User';
    box.innerHTML = rows.map(r => `<div style="background:#fff;border:1.5px solid var(--border);border-radius:10px;padding:10px 14px;margin-bottom:8px;font-size:12px;display:flex;gap:12px;flex-wrap:wrap;">
      <span style="font-weight:700;color:var(--primary);">${escapeHTML(r.event_type)}</span>
      <span>${escapeHTML(uname(r.user_id))}</span><span style="color:var(--text-muted);">booking ${String(r.booking_id).slice(0,8)}</span>
      <span style="color:var(--text-muted);margin-left:auto;">${r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : ''}</span></div>`).join('');
  }
}
async function adminViewDoc(vid, path) {
  if (!sbReady()) return;
  try {
    const { data, error } = await sbClient.storage.from('verification-docs').createSignedUrl(path, 60);
    if (error) throw error;
    window.open(data.signedUrl, '_blank', 'noopener');
  } catch (e) {
    showToast('⚠️', 'Document unavailable (demo seed uses a placeholder path): ' + (e.message || 'not found'));
  }
}
async function adminReview(vid, decision) {
  let note = null;
  if (decision === 'rejected') {
    note = prompt('Rejection note (shown to provider):', '');
    if (note === null) return;
  }
  const { error } = await sbClient.from('provider_verifications').update({
    status: decision, admin_note: note, reviewed_at: new Date().toISOString(), reviewed_by: currentUser.id
  }).eq('id', vid);
  if (error) { showToast('❌', error.message); return; }
  showToast('✅', `Verification ${decision}.`);
  await fetchTrustScores();
  renderAdminPage();
}
async function adminRevoke(providerId) {
  if (!confirm('Revoke verification for this provider?')) return;
  // Upsert a rejected verification row — trigger clears is_verified
  const { error } = await sbClient.from('provider_verifications').upsert({
    provider_id: providerId, id_type: 'aadhaar_card', document_path: 'admin-revoked',
    status: 'rejected', admin_note: 'Revoked by admin', reviewed_at: new Date().toISOString(), reviewed_by: currentUser.id
  });
  if (error) { showToast('❌', error.message); return; }
  showToast('✅', 'Verification revoked.');
  await fetchTrustScores();
  renderAdminPage();
}

// ───────── Boot hooks ─────────
async function task8Init() {
  await fetchTrustScores();
  await checkIsAdmin();
  if (currentUser) {
    fetchEmergencyContact().then(c => {
      emergencyContactCache = c;
      if (currentPage === 'profile' && typeof renderProfilePage === 'function') renderProfilePage();
    });
    loadMyVerification().then(() => {
      if (currentPage === 'profile' && typeof renderProfilePage === 'function') renderProfilePage();
    });
  }
}

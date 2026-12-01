// =============================================================
// Sakhi — Task 11: Business model (DEMO ONLY — fictional fees)
// Platform fee, provider commission, Pro plan, featured listings,
// net earnings, admin revenue. DB is authoritative; estimateFees()
// mirrors the SQL for display only.
// =============================================================

var FEE_SETTINGS = null;
var FEE_SETTINGS_ERR = false;
var proIdsCache = null;


// ── Settings cache ──
const FEE_DEFAULTS = { fee_pct_single: 3, fee_pct_recurring: 1.5, fee_min: 5, fee_max: 29, commission_pct_free: 12, commission_pct_pro: 8, pro_price_monthly: 299, boost_price_weekly: 99 };
async function fetchFeeSettings(force) {
  if (FEE_SETTINGS && !force) return FEE_SETTINGS;
  FEE_SETTINGS_ERR = false;
  if (!sbReady()) { FEE_SETTINGS_ERR = true; return { ...FEE_DEFAULTS }; }
  try {
    const { data, error } = await Promise.race([
      sbClient.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ]);
    if (error) throw error;
    FEE_SETTINGS = { ...FEE_DEFAULTS, ...(data || {}) };
  } catch (e) { FEE_SETTINGS_ERR = true; FEE_SETTINGS = { ...FEE_DEFAULTS }; }
  return FEE_SETTINGS;
}
function feeSettings() { return FEE_SETTINGS || FEE_DEFAULTS; }

// ── Pure: estimate fees (mirrors SQL trg_z_bookings_set_fees) ──
function estimateFees({ servicePrice, recurring, plan, settings }) {
  const s = settings || FEE_DEFAULTS;
  const price = Number(servicePrice) || 0;
  if (price <= 0) return { fee_pct: 0, platform_fee: 0, commission_pct: 0, commission_amount: 0, provider_net: 0, customer_total: 0 };
  const feePct = recurring ? Number(s.fee_pct_recurring) : Number(s.fee_pct_single);
  const commPct = (plan === 'pro') ? Number(s.commission_pct_pro) : Number(s.commission_pct_free);
  const platformFee = Math.round(Math.min(Math.max(price * feePct / 100, Number(s.fee_min)), Number(s.fee_max)) * 100) / 100;
  const commission = Math.round(price * commPct / 100 * 100) / 100;
  return {
    fee_pct: feePct, platform_fee: platformFee, commission_pct: commPct,
    commission_amount: commission, provider_net: Math.round((price - commission) * 100) / 100,
    customer_total: Math.round((price + platformFee) * 100) / 100
  };
}

// ── Pro plan helpers ──
async function fetchProIds(force) {
  if (proIdsCache && !force) return proIdsCache;
  if (!sbReady()) { proIdsCache = new Set(); return proIdsCache; }
  try {
    const { data, error } = await Promise.race([
      sbClient.rpc('pro_provider_ids'),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ]);
    if (error) throw error;
    proIdsCache = new Set((data || []).map(r => r.pro_provider_ids || r));
  } catch (e) { proIdsCache = proIdsCache || new Set(); }
  return proIdsCache;
}
function isProProvider(pid) { return proIdsCache ? proIdsCache.has(pid) : false; }
async function getMyPlan() {
  const { data } = await sbClient.rpc('provider_plan', { p_provider: currentUser.id });
  return data === 'pro' ? 'pro' : 'free';
}

function task11ProBadge(pid) {
  return isProProvider(pid) ? '<span style="font-size:10px;font-weight:800;padding:2px 8px;border-radius:999px;background:linear-gradient(90deg,#6a1b9a,#ab47bc);color:#fff;">⭐ Pro</span>' : '';
}
function task11FeaturedChip(s) {
  if (s && s.featured_until && new Date(s.featured_until).getTime() > Date.now()) {
    return '<span style="font-size:10px;font-weight:800;padding:2px 8px;border-radius:999px;background:#fff3e0;color:#e65100;border:1px solid #ffcc80;">★ Featured</span>';
  }
  return '';
}
function task11SortServices(list) {
  const now = Date.now();
  return (list || []).slice().sort((a, b) => {
    const fa = a.featured_until && new Date(a.featured_until).getTime() > now ? 1 : 0;
    const fb = b.featured_until && new Date(b.featured_until).getTime() > now ? 1 : 0;
    if (fb !== fa) return fb - fa;
    const pa = isProProvider(a.provider_id) ? 1 : 0, pb = isProProvider(b.provider_id) ? 1 : 0;
    if (pb !== pa) return pb - pa;
    return (Number(b.verified) || 0) - (Number(a.verified) || 0);
  });
}

function _escSafe(x) { return (typeof escapeHTML === 'function') ? escapeHTML(String(x ?? '')) : String(x ?? ''); }


// Fee lines for .pk-breakdown-box (display estimate only)
function task11FeeBreakdownLines({ baseLabel, basePrice, addons, recurring, servicePrice }) {
  const s = feeSettings();
  const feeKey = recurring ? "Platform fee (series discount)" : "Platform fee";
  let html = `<div class="pk-bd-row"><span>${_escSafe(baseLabel)}</span><span>₹${Math.round(Number(basePrice) || 0)}</span></div>`;
  (addons || []).forEach(a => { html += `<div class="pk-bd-row"><span>${_escSafe(a.name)}</span><span>+₹${Math.round(Number(a.price) || 0)}</span></div>`; });
  const svcTotal = (Number(basePrice) || 0) + (addons || []).reduce((x, a) => x + (Number(a.price) || 0), 0);
  const est = estimateFees({ servicePrice: svcTotal, recurring: !!recurring, plan: 'free', settings: s });
  html += `<div class="pk-bd-row"><span>${feeKey === 'platform_fee_series' ? 'Platform fee (series discount)' : 'Platform fee'} (${est.fee_pct}%)</span><span>₹${est.platform_fee}</span></div>`;
  html += `<div class="pk-bd-row pk-total"><span>${"Total to pay"}</span><span>₹${est.customer_total}</span></div>`;
  html += `<div class="pk-bd-note">${"Estimated; final amounts are confirmed by the system"}</div>`;
  return html;
}

// ── Provider Pro card ──
async function task11RenderProCard(mountEl) {
  if (!mountEl || !currentUser) return;
  if ((currentProfile?.role || 'customer') !== 'provider') { mountEl.innerHTML = ''; return; }
  mountEl.innerHTML = '<div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:22px;margin-bottom:24px;"><div class="sk-line" style="height:90px;"></div></div>';
  try {
    await fetchFeeSettings();
    const s = feeSettings();
    const plan = await getMyPlan();
    const isPro = plan === 'pro';
    let saved = 0;
    try {
      const { data: bk } = await sbClient.from('bookings').select('total_price').eq('provider_id', currentUser.id).eq('status', 'completed');
      saved = (bk || []).reduce((sum, b) => sum + (Number(b.total_price) || 0) * ((Number(s.commission_pct_free) - Number(s.commission_pct_pro)) / 100), 0);
    } catch (e) {}
    mountEl.innerHTML = `
      <div style="background:linear-gradient(135deg,#1a237e,#4a148c);border-radius:var(--card-radius);padding:24px;color:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div><div style="font-family:'Playfair Display',serif;font-size:20px;font-weight:800;">${"⭐ Sakhi Pro"}</div>
          <div style="font-size:13px;opacity:.9;margin-top:4px;">${isPro ? "Pro" + ' · ' + "Pro until" : "Free"} — ${"12% commission"} vs ${"8% commission"}</div></div>
          <div style="font-size:22px;font-weight:800;">${isPro ? 'Pro' : 'Free'}</div>
        </div>
        <div style="font-size:12.5px;margin:12px 0;opacity:.95;">${"Pro badge · 1 free boost · priority placement"}</div>
        ${!isPro && saved > 0 ? `<div style="font-size:12px;background:rgba(255,255,255,.15);border-radius:10px;padding:8px 12px;margin-bottom:10px;">${"You'd have saved"} ₹${Math.round(saved)} ${"in commission"}</div>` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          ${isPro
            ? `<button class="book-btn" style="background:rgba(255,255,255,.2);" onclick="task11CancelPro()">${"Cancel Pro"}</button>`
            : `<button class="book-btn" onclick="task11UpgradePro()">${"Upgrade to Pro"} ₹${s.pro_price_monthly}${"/month (demo)"}</button>`}
        </div>
        <div style="font-size:11px;opacity:.75;margin-top:10px;">${"Demo payment — no real money is charged. Fees are fictional."}</div>
      </div>`;
  } catch (e) {
    mountEl.innerHTML = `<div class="werr">⚠️ ${_escSafe(e.message || 'Failed to load plan.')} <a href="#" onclick="event.preventDefault();task11RenderProCard(document.getElementById('proMount'))" style="color:var(--primary);font-weight:700;">Retry</a></div>`;
  }
}
async function task11UpgradePro() {
  const s = feeSettings();
  const ok = await promptDemoPayment(s.pro_price_monthly, `Sakhi Pro ${"/month (demo)"}`);
  if (!ok) return;
  const { error } = await sbClient.rpc('demo_upgrade_to_pro');
  if (error) { showToast('❌', error.message); return; }
  showToast('⭐', 'Welcome to Sakhi Pro! (demo)');
  task11RenderProCard(document.getElementById('proMount'));
  if (typeof fetchProIds === 'function') fetchProIds(true);
}
async function task11CancelPro() {
  const { error } = await sbClient.rpc('demo_cancel_pro');
  if (error) { showToast('❌', error.message); return; }
  showToast('ℹ️', 'Pro plan cancelled (demo).');
  task11RenderProCard(document.getElementById('proMount'));
  if (typeof fetchProIds === 'function') fetchProIds(true);
}

// ── Boost button ──
function task11BoostButton(serviceId, isActive) {
  if (!isActive) return '';
  return `<button onclick="task11Boost('${serviceId}')" style="background:none;border:1.5px solid #ff8f00;color:#e65100;padding:5px 10px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif;">🚀 ${"🚀 Boost"}</button>`;
}
async function task11Boost(serviceId) {
  const s = feeSettings();
  const isPro = isProProvider(currentUser && currentUser.id);
  const price = isPro ? 0 : s.boost_price_weekly;
  const msg = `${"🚀 Boost"} — ${"₹99 / 7 days (free once for Pro providers)"}. ${"Demo payment — no real money is charged. Fees are fictional."}`;
  if (!confirm(msg)) return;
  if (price > 0) {
    const ok = await promptDemoPayment(price, 'Featured boost — 7 days (demo)');
    if (!ok) return;
  }
  const { data, error } = await sbClient.rpc('demo_boost_listing', { p_service_id: serviceId });
  if (error) { showToast('❌', error.message); return; }
  const d = data ? new Date(data) : null;
  showToast('🚀', `${"Featured until"}${d ? ' ' + d.toLocaleDateString((typeof getLocale === 'function') ? appLocale : 'en-IN') : ''}`);
  if (typeof renderProfilePage === 'function') renderProfilePage();
  if (typeof fetchServices === 'function') fetchServices();
}

// ── Earnings gross/net helper ──
function task11EarningsValue(b, measure) {
  if (measure === 'gross') return Number(b.total_price) || 0;
  return (b.provider_net != null) ? Number(b.provider_net) : (Number(b.total_price) || 0);
}

// ── Admin revenue tab ──
async function task11RenderRevenueTab(mountEl) {
  if (!mountEl) return;
  mountEl.innerHTML = '<div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:22px;"><div class="sk-line" style="height:160px;"></div></div>';
  try {
    const { data, error } = await Promise.race([
      sbClient.rpc('admin_revenue_summary', { p_months: 6 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ]);
    if (error) throw error;
    const rows = data || [];
    if (!rows.length) { mountEl.innerHTML = `<div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:30px;text-align:center;color:var(--text-muted);">${"Demo revenue — fictional"} — no data yet.</div>`; return; }
    const max = Math.max(...rows.map(r => Number(r.total_revenue) || 0), 1);
    const chart = rows.slice().reverse().map(r => {
      const h = Math.max(4, Math.round((Number(r.total_revenue) / max) * 120));
      return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;"><div title="${_escSafe(r.month)}: ₹${Math.round(r.total_revenue)}" style="width:34px;height:${h}px;background:linear-gradient(180deg,var(--primary),var(--accent));border-radius:6px 6px 0 0;"></div><div style="font-size:9.5px;color:var(--text-muted);transform:rotate(-45deg);white-space:nowrap;">${_escSafe(r.month)}</div></div>`;
    }).join('');
    mountEl.innerHTML = `
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:22px;margin-bottom:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
          <h3 style="font-family:'Playfair Display',serif;font-size:18px;font-weight:800;margin:0;">${"💰 Revenue"}</h3>
          <span style="font-size:11px;color:#e65100;font-weight:700;">${"Demo revenue — fictional"}</span>
        </div>
        <div style="display:flex;gap:10px;align-items:flex-end;overflow-x:auto;padding-bottom:8px;">${chart}</div>
        <div style="overflow-x:auto;margin-top:16px;">
        <table class="ad-table" style="width:100%;font-size:12.5px;">
          <thead><tr><th style="text-align:left;">Month</th><th>Bookings</th><th>Fees</th><th>Commission</th><th>Pro</th><th>Boosts</th><th>Total</th></tr></thead>
          <tbody>${rows.map(r => `<tr><td>${_escSafe(r.month)}</td><td>${r.completed_bookings}</td><td>₹${Math.round(r.platform_fees)}</td><td>₹${Math.round(r.commission_total)}</td><td>₹${Math.round(r.pro_plan_revenue)}</td><td>₹${Math.round(r.boost_revenue)}</td><td><strong>₹${Math.round(r.total_revenue)}</strong></td></tr>`).join('')}</tbody>
        </table></div>
        <div style="margin-top:18px;border-top:1.5px dashed var(--border);padding-top:14px;">
          <div style="font-weight:700;font-size:13px;margin-bottom:8px;">Fee settings <span style="font-size:10px;color:#e65100;font-weight:700;">(demo, fictional)</span></div>
          <div id="feeSettingsForm" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;font-size:12px;"></div>
          <button class="book-btn" style="margin-top:12px;padding:9px 18px;font-size:13px;" onclick="task11SaveFeeSettings()">Save settings</button>
        </div>
      </div>`;
    task11RenderFeeForm();
  } catch (e) {
    mountEl.innerHTML = `<div class="werr">⚠️ ${_escSafe(e.message || 'Failed to load revenue.')} <a href="#" onclick="event.preventDefault();task11RenderRevenueTab(document.getElementById('revenueMount'))" style="color:var(--primary);font-weight:700;">Retry</a></div>`;
  }
}

async function task11RenderFeeForm() {
  const el = document.getElementById('feeSettingsForm');
  if (!el) return;
  await fetchFeeSettings(true);
  const s = feeSettings();
  const fields = [
    ['fee_pct_single','Fee % single'],['fee_pct_recurring','Fee % recurring'],['fee_min','Fee min'],['fee_max','Fee max'],
    ['commission_pct_free','Commission % free'],['commission_pct_pro','Commission % pro'],['pro_price_monthly','Pro ₹/mo'],['boost_price_weekly','Boost ₹/wk']
  ];
  el.innerHTML = fields.map(([k,l]) => `<label style="display:flex;flex-direction:column;gap:3px;"><span style="color:var(--text-muted);font-weight:600;">${l}</span><input class="form-input" id="fs_${k}" type="number" step="0.1" value="${s[k]}" style="padding:7px 10px;font-size:13px;"></label>`).join('');
}
async function task11SaveFeeSettings() {
  const g = k => parseFloat(document.getElementById('fs_' + k)?.value);
  const vals = ['fee_pct_single','fee_pct_recurring','fee_min','fee_max','commission_pct_free','commission_pct_pro','pro_price_monthly','boost_price_weekly'].map(g);
  if (vals.some(v => !Number.isFinite(v))) { showToast('⚠️', 'Enter valid numbers.'); return; }
  if (vals[0] < 0 || vals[0] > 50 || vals[1] < 0 || vals[1] > 50 || vals[4] < 0 || vals[4] > 50 || vals[5] < 0 || vals[5] > 50) { showToast('⚠️', 'Percentages must be 0–50.'); return; }
  if (vals[2] > vals[3]) { showToast('⚠️', 'Fee min must be ≤ max.'); return; }
  if (vals[6] < 0 || vals[7] < 0) { showToast('⚠️', 'Prices must be ≥ 0.'); return; }
  const { error } = await sbClient.rpc('admin_update_platform_settings', {
    p_fee_pct_single: vals[0], p_fee_pct_recurring: vals[1], p_fee_min: vals[2], p_fee_max: vals[3],
    p_commission_pct_free: vals[4], p_commission_pct_pro: vals[5], p_pro_price_monthly: vals[6], p_boost_price_weekly: vals[7]
  });
  if (error) { showToast('❌', friendlyError(error)); return; }
  FEE_SETTINGS = null; await fetchFeeSettings(true);
  showToast('✅', 'Fee settings saved.');
}

// Export for tests + browser
(function (g) {
  const exp = { estimateFees, fetchFeeSettings, feeSettings, task11SortServices, task11EarningsValue, task11FeeBreakdownLines, isProProvider, fetchProIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else Object.assign(g, exp);
})(typeof window !== 'undefined' ? window : globalThis);

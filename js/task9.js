// =============================================================
// Sakhi — Task 9: Smart Recommendations + Recurring Bookings
// Rule-based recommendations (no ML, no API keys) and recurring
// bookings as individual rows linked by recurrence_group_id.
// =============================================================

// ───────── Local-date helpers (never toISOString for calendar dates) ─────────
function localDateStr(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function parseLocalDate(s) {
  const p = String(s).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}
function todayLocalStr() { return localDateStr(new Date()); }
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Pure: generate weekly series dates. Local-date math, skips past,
// caps at 24, requires >= 2 dates.
function generateSeriesDates(startDateStr, weekdays, weeks) {
  if (!startDateStr || !Array.isArray(weekdays) || weekdays.length === 0) return [];
  weeks = Math.max(1, Math.min(8, parseInt(weeks, 10) || 1));
  const selected = new Set(weekdays.map(Number));
  const start = parseLocalDate(startDateStr);
  const today = parseLocalDate(todayLocalStr());
  const out = [];
  const cursor = new Date(start);
  const limit = new Date(start); limit.setDate(limit.getDate() + weeks * 7);
  while (cursor < limit && out.length < 24) {
    if (selected.has(cursor.getDay()) && cursor >= today) {
      out.push(localDateStr(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return out.length >= 2 ? out : [];
}

// Pure: drop conflicting dates from a plan, returns {keep, dropped}
function planSeriesWithoutConflicts(dates, conflictDates) {
  const bad = new Set(conflictDates || []);
  const keep = [], dropped = [];
  dates.forEach(d => (bad.has(d) ? dropped : keep).push(d));
  return { keep, dropped };
}

// Pure: series badge text for a booking card
function task9SeriesBadgeText(b) {
  if (b && b.recurrence_group_id && b.recurrence_index && b.recurrence_total) {
    return `🔁 Series ${b.recurrence_index} of ${b.recurrence_total}`;
  }
  return '';
}
function task9SeriesBadge(b) {
  const t = task9SeriesBadgeText(b);
  return t ? `<span class="rb-series-badge">${t}</span>` : '';
}

// ───────── Area tokens + Near You ─────────
const AREA_STOPWORDS = new Set(['road','street','st','bengaluru','bangalore','blore','karnataka','india','near','opp','opposite','main','cross','layout','nagar']);
function extractAreaTokens(address) {
  if (!address) return [];
  const tokens = [];
  const pin = String(address).match(/\b\d{6}\b/);
  if (pin) tokens.push(pin[0]);
  String(address).toLowerCase()
    .replace(/\d{6}/g, ' ')
    .split(/[^a-z]+/)
    .filter(w => w.length >= 3 && !AREA_STOPWORDS.has(w))
    .slice(0, 8)
    .forEach(w => { if (!tokens.includes(w)) tokens.push(w); });
  return tokens.slice(0, 10);
}

// Pure ranking: score services by token matches; fall back to city-level then trust
function rankNearYouServices(services, tokens, trustFn) {
  const t = (tokens || []).map(x => String(x).toLowerCase());
  const scored = (services || []).map(s => {
    const loc = String(s.location || '').toLowerCase();
    let score = 0;
    t.forEach(tok => { if (loc.includes(tok)) score += tok.length >= 6 ? 3 : 1; });
    return { s, score };
  });
  const withScore = scored.filter(x => x.score > 0);
  const pool = withScore.length ? withScore : scored.map(x => ({ s: x.s, score: 0 }));
  return pool
    .sort((a, b) => (b.score - a.score) || ((trustFn ? trustFn(b.s.provider_id) : 0) - (trustFn ? trustFn(a.s.provider_id) : 0)))
    .slice(0, 6)
    .map(x => x.s);
}

let nearYouRendered = false;
async function task9RenderNearYou() {
  const section = document.getElementById('nearYouSection');
  const grid = document.getElementById('nearYouGrid');
  if (!section || !grid) return;
  // Guests, providers and admins never see this
  if (!currentUser) { section.style.display = 'none'; return; }
  const role = currentProfile?.role || 'customer';
  if (role !== 'customer' || isAdminUser === true) { section.style.display = 'none'; return; }
  if (!Array.isArray(servicesList) || servicesList.length === 0) {
    if (!nearYouRendered) { grid.innerHTML = new Array(4).fill(0).map(skeletonCardHtml).join(''); section.style.display = 'block'; }
    return;
  }
  nearYouRendered = true;
  const address = currentProfile?.address || '';
  const tokens = extractAreaTokens(address);
  if (tokens.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--text-muted);font-size:14px;">
      📍 Add your address to see providers near you —
      <a href="#" onclick="event.preventDefault();navigate('profile');setTimeout(()=>document.getElementById('profile-edit-address')?.focus(),300)" style="color:var(--primary);font-weight:600;">update profile</a></div>`;
    section.style.display = 'block';
    return;
  }
  const trustFn = pid => { const t = trustScoresCache[pid]; return t && typeof t.trust_score === 'number' ? t.trust_score : 0; };
  const ranked = rankNearYouServices(servicesList.filter(s => s.is_active !== false), tokens, trustFn);
  if (!ranked.length) { section.style.display = 'none'; return; }
  grid.innerHTML = ranked.map(providerCard).join('');
  section.style.display = 'block';
}
function task9Boot() {
  // Render once data is ready; retry briefly while services load
  let tries = 0;
  const tick = () => {
    tries++;
    if ((Array.isArray(servicesList) && servicesList.length > 0) || tries > 25) {
      task9RenderNearYou();
      return;
    }
    setTimeout(tick, 400);
  };
  tick();
  // Re-render when auth state changes (login/logout)
  const origUpdate = window.updateAuthUI;
  if (origUpdate && !window._task9AuthHooked) {
    window._task9AuthHooked = true;
    window.updateAuthUI = function () { const r = origUpdate.apply(this, arguments); task9RenderNearYou(); return r; };
  }
}

// ───────── Customers also booked / Similar services ─────────
async function task9RenderAlsoBooked(serviceId, category, providerId) {
  const section = document.getElementById('alsoBookedSection');
  const grid = document.getElementById('alsoBookedGrid');
  if (!section || !grid || !serviceId) return;
  section.style.display = 'none';
  if (!sbReady()) return;
  try {
    let ids = [];
    const { data, error } = await Promise.race([
      sbClient.rpc('also_booked', { p_service_id: serviceId, p_limit: 4 }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ]);
    if (error) throw error;
    ids = (data || []).map(r => r.service_id);
    let picked = (servicesList || []).filter(s => ids.includes(s.id) && s.is_active !== false);
    if (picked.length === 0) {
      // Fallback: similar services — same category, other providers, best trust
      const trustFn = pid => { const t = trustScoresCache[pid]; return t && typeof t.trust_score === 'number' ? t.trust_score : 0; };
      picked = (servicesList || [])
        .filter(s => s.is_active !== false && s.category === category && s.provider_id !== providerId)
        .sort((a, b) => trustFn(b.provider_id) - trustFn(a.provider_id))
        .slice(0, 4);
      if (!picked.length) return;
      const title = section.querySelector('.section-title');
      if (title) title.innerHTML = 'Similar <span>services</span>';
    } else {
      const title = section.querySelector('.section-title');
      if (title) title.innerHTML = 'Customers also <span>booked</span>';
    }
    grid.innerHTML = picked.map(providerCard).join('');
    section.style.display = 'block';
  } catch (e) {
    console.warn('[Sakhi] also_booked unavailable:', e);
    section.style.display = 'none';
  }
}

// ───────── Book again ─────────
function task9BookAgain(b) {
  if (!b || b.status !== 'completed') return '';
  const svc = (servicesList || []).find(s => s.id === b.service_id && s.is_active !== false);
  if (!svc) return '';
  const safeName = escapeHTML(svc.service_name || 'service');
  return `<button onclick="openDetail('${svc.id}')" style="background:none;border:1.5px solid var(--primary);color:var(--primary);padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;cursor:pointer;font-family:'DM Sans',sans-serif;">🔁 Book again</button>`;
}

// ───────── Recurring booking UI (detail page) ─────────
var rbState = { serviceId: null, providerId: null, price: 0, dates: [] };
function task9EnhanceDetail(p) {
  const card = document.getElementById('bookingCard');
  if (!card || !p) return;
  rbState = { serviceId: p.id, providerId: p.provider_id, price: Number(p.price) || 0, dates: [] };
  const mount = document.createElement('div');
  mount.id = 'rbMount';
  mount.innerHTML = `
    <label class="rb-toggle" for="rbRepeat">
      <input type="checkbox" id="rbRepeat" onchange="rbToggle()">
      <span>🔁 Repeat weekly</span>
    </label>
    <div class="rb-panel" id="rbPanel">
      <div style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:6px;">Days</div>
      <div class="rb-weekdays" id="rbWeekdays">
        ${[1,2,3,4,5,6,0].map(d => `<button type="button" class="rb-day" data-day="${d}" onclick="rbDay(this)">${WEEKDAY_NAMES[d]}</button>`).join('')}
      </div>
      <div class="form-group" style="margin-bottom:8px;">
        <label class="form-label">Number of weeks (1–8)</label>
        <select class="form-input" id="rbWeeks" onchange="rbRefresh()">
          ${[1,2,3,4,5,6,7,8].map(w => `<option value="${w}" ${w===4?'selected':''}>${w} week${w>1?'s':''}</option>`).join('')}
        </select>
      </div>
      <div class="rb-preview" id="rbPreview">Pick at least 2 weekdays to see your series.</div>
      <button type="button" class="rb-series-btn" id="rbSubmitBtn" onclick="task9SubmitSeries()">⚡ Book Series</button>
    </div>`;
  card.appendChild(mount);
}
function rbToggle() {
  const on = document.getElementById('rbRepeat')?.checked;
  document.getElementById('rbPanel')?.classList.toggle('open', !!on);
  if (on) rbRefresh();
}
function rbDay(btn) { btn.classList.toggle('active'); rbRefresh(); }
function rbSelectedWeekdays() {
  return [...document.querySelectorAll('#rbWeekdays .rb-day.active')].map(b => Number(b.dataset.day));
}
function rbRefresh() {
  const preview = document.getElementById('rbPreview');
  if (!preview) return;
  const start = document.getElementById('bookDate')?.value || '';
  const days = rbSelectedWeekdays();
  const weeks = Number(document.getElementById('rbWeeks')?.value || 4);
  rbState.dates = generateSeriesDates(start, days, weeks);
  const btn = document.getElementById('rbSubmitBtn');
  if (!start) { preview.textContent = 'Pick a start date above first.'; if (btn) btn.disabled = true; return; }
  if (rbState.dates.length === 0) { preview.textContent = 'Pick at least 2 matching weekdays (need ≥2 dates).'; if (btn) btn.disabled = true; return; }
  const total = rbState.dates.length * rbState.price;
  const labels = rbState.dates.slice(0, 8).map(d => {
    const dt = parseLocalDate(d);
    return `${WEEKDAY_NAMES[dt.getDay()]} ${dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
  }).join(', ') + (rbState.dates.length > 8 ? ` +${rbState.dates.length - 8} more` : '');
  let feeLine = '';
  if (typeof estimateFees === 'function') {
    const per = estimateFees({ servicePrice: rbState.price, recurring: true, plan: 'free' });
    const single = estimateFees({ servicePrice: rbState.price, recurring: false, plan: 'free' });
    const saved = Math.round((single.platform_fee - per.platform_fee) * rbState.dates.length * 100) / 100;
    feeLine = `<br><span style="color:var(--primary);font-weight:600;">+ ₹${per.platform_fee} fee/booking → total ₹${rbState.dates.length * per.customer_total}</span>${saved > 0 ? ` · <span style="color:#2e7d32;">save ₹${saved} in fees</span>` : ''}`;
  }
  preview.innerHTML = `<strong>${rbState.dates.length} bookings</strong> · est. total <strong>₹${total}</strong>${feeLine}<br>${labels}`;
  if (btn) btn.disabled = false;
}
// Refresh preview when the shared date field changes
setInterval(() => {
  const t = document.getElementById('rbRepeat');
  if (t && t.checked && document.activeElement?.id !== 'rbWeeks') rbRefresh();
}, 1200);

// ───────── Series conflict pre-check ─────────
async function task9CheckSeriesConflicts(providerId, dates, timeSlot) {
  if (!dates.length) return { conflicts: new Set(), error: null };
  try {
    const { data, error } = await Promise.race([
      sbClient.from('bookings').select('booking_date')
        .eq('provider_id', providerId).eq('booking_time', timeSlot)
        .in('status', ['pending', 'confirmed']).in('booking_date', dates),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ]);
    if (error) throw error;
    return { conflicts: new Set((data || []).map(r => r.booking_date)), error: null };
  } catch (e) { return { conflicts: new Set(), error: e }; }
}

// ───────── Series submit ─────────
async function task9SubmitSeries() {
  if (!currentUser) { showToast('🔑', 'Please sign in to book.'); navigate('login'); return; }
  if ((currentProfile?.role || 'customer') === 'provider') { showToast('⚠️', 'Providers cannot book services.'); return; }
  if (!rbState.serviceId || !rbState.dates.length) { showToast('⚠️', 'Pick weekdays and a start date first.'); return; }

  const timeSlot = document.getElementById('bookTime')?.value || '';
  const address = document.getElementById('bookAddress')?.value?.trim() || '';
  const payMethod = document.querySelector('input[name="bookPaymentMethod"]:checked')?.value || 'pay_now';
  if (!timeSlot) { showToast('⚠️', 'Please select a time slot.'); return; }
  if (!address) { showToast('⚠️', 'Please enter your service address.'); return; }

  const btn = document.getElementById('rbSubmitBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Checking slots…'; }

  try {
    // Pre-check conflicts for ALL dates
    const { conflicts, error } = await task9CheckSeriesConflicts(rbState.providerId, rbState.dates, timeSlot);
    if (error) throw error;
    let plan = planSeriesWithoutConflicts(rbState.dates, [...conflicts]);
    if (plan.dropped.length > 0) {
      const ok = confirm(`${plan.dropped.length} date(s) are already booked and will be skipped.\nContinue with ${plan.keep.length} booking(s)?`);
      if (!ok) { if (btn) { btn.disabled = false; btn.textContent = '⚡ Book Series'; } return; }
    }
    if (plan.keep.length < 2) { showToast('❌', 'Fewer than 2 dates remain after removing conflicts.'); if (btn) { btn.disabled = false; btn.textContent = '⚡ Book Series'; } return; }

    const total = finalPlan.length * rbState.price;
    let payNow = payMethod === 'pay_now';
    if (payNow) {
      const paid = await promptDemoPayment(total, `Recurring series: ${plan.keep.length} × ₹${rbState.price}`);
      if (!paid) { if (btn) { btn.disabled = false; btn.textContent = '⚡ Book Series'; } return; }
    }

    const groupId = window._lastSeriesGroupId || crypto.randomUUID();
    window._lastSeriesGroupId = groupId;
    // Pre-drop dates unavailable per provider_availability / time_off
    let finalPlan = plan.keep;
    try {
      if (typeof fetchProviderAvailability === 'function' && typeof planSeriesWithAvailability === 'function') {
        const av = await fetchProviderAvailability(rbState.providerId, false);
        const dropped = planSeriesWithAvailability({ dates: plan.keep, timeSlot, availabilityRows: av.avail || [], timeOffRows: av.timeOff || [], conflictDates: [] });
        const droppedSet = new Set((dropped.dropped || dropped.unavailable || []).map(x => (typeof x === 'string' ? x : x.date)));
        if (droppedSet.size) finalPlan = plan.keep.filter(d => !droppedSet.has(d));
      }
    } catch (e) { /* availability check best-effort */ }
    if (finalPlan.length < 2) { showToast('❌', 'Fewer than 2 dates remain.'); if (btn) { btn.disabled = false; btn.textContent = '⚡ Book Series'; } return; }
    const results = [];
    for (let i = 0; i < finalPlan.length; i++) {
      try {
        if (btn) btn.textContent = `Booking ${i + 1} of ${finalPlan.length}…`;
        await insertBookingRecord({
          serviceId: rbState.serviceId,
          bookingDate: finalPlan[i],
          bookingTime: timeSlot,
          address,
          paymentMethod: payNow ? 'pay_now' : 'pay_after_service',
          paymentStatus: payNow ? 'paid' : 'unpaid',
          packageId: (typeof getSelectedDetailPackagePayload==='function') ? getSelectedDetailPackagePayload().packageId : null,
          addonIds: (typeof getSelectedDetailPackagePayload==='function') ? getSelectedDetailPackagePayload().addonIds : [],
          recurrence: { groupId, index: i + 1, total: finalPlan.length }
        });
        results.push({ date: finalPlan[i], ok: true });
      } catch (e) {
        results.push({ date: finalPlan[i], ok: false, err: friendlyBookingError(e) });
      }
    }
    const okCount = results.filter(r => r.ok).length;
    const failCount = results.length - okCount;
    const preview = document.getElementById('rbPreview');
    if (preview) {
      preview.innerHTML = `<strong>Series result:</strong> ${okCount} booked${failCount ? `, ${failCount} failed` : ''}<br>` +
        results.map(r => `${r.ok ? '✅' : '❌'} ${r.date}${r.err ? ' — ' + escapeHTML(r.err) : ''}`).join('<br>');
    }
    showToast(okCount ? '✅' : '❌', `${okCount} booking(s) created${failCount ? `, ${failCount} failed` : ''}.`);
    if (typeof fetchBookings === 'function') fetchBookings();
  } catch (e) {
    showToast('❌', friendlyBookingError(e));
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '⚡ Book Series'; }
  }
}

// ───────── Series actions on booking cards ─────────
function task9SeriesActions(b, isProvider) {
  if (!b || !b.recurrence_group_id) return '';
  const pending = b.status === 'pending';
  if (isProvider && pending) {
    return `<button onclick="task9ConfirmSeries('${b.recurrence_group_id}')" style="background:#1565c0;color:#fff;border:none;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif;">✅ Confirm all pending</button>`;
  }
  if (!isProvider && pending) {
    return `<button onclick="task9CancelSeries('${b.recurrence_group_id}')" style="background:none;border:1.5px solid #c62828;color:#c62828;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;font-family:'DM Sans',sans-serif;">🚫 Cancel all upcoming</button>`;
  }
  return '';
}
async function task9SeriesBookings(groupId) {
  const { data, error } = await Promise.race([
    sbClient.from('bookings').select('id, status, recurrence_index').eq('recurrence_group_id', groupId),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
  ]);
  if (error) throw error;
  return data || [];
}
async function task9CancelSeries(groupId) {
  if (!confirm('Cancel all upcoming (pending) bookings in this series?')) return;
  try {
    const rows = (await task9SeriesBookings(groupId)).filter(r => r.status === 'pending');
    if (!rows.length) { showToast('ℹ️', 'No pending bookings in this series.'); return; }
    let ok = 0, fail = 0;
    for (const r of rows) { try { await cancelBooking(r.id); ok++; } catch (e) { fail++; } }
    showToast('🗑️', `Cancelled ${ok} booking(s)${fail ? `, ${fail} failed` : ''}.`);
  } catch (e) { showToast('❌', friendlyBookingError(e)); }
}
async function task9ConfirmSeries(groupId) {
  if (!confirm('Confirm all pending bookings in this series?')) return;
  try {
    const rows = (await task9SeriesBookings(groupId)).filter(r => r.status === 'pending');
    if (!rows.length) { showToast('ℹ️', 'No pending bookings in this series.'); return; }
    let ok = 0, fail = 0;
    for (const r of rows) { try { await confirmBooking(r.id); ok++; } catch (e) { fail++; } }
    showToast('✅', `Confirmed ${ok} booking(s)${fail ? `, ${fail} failed` : ''}.`);
  } catch (e) { showToast('❌', friendlyBookingError(e)); }
}

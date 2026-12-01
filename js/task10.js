// =============================================================
// Sakhi — Task 10 Module: Packages, Add-ons, Availability & Earnings
// Depends on: js/supabase-config.js, js/i18n.js
// =============================================================

const BOOKING_TIME_SLOTS = [
  '8:00 AM – 10:00 AM',
  '10:00 AM – 12:00 PM',
  '2:00 PM – 4:00 PM',
  '4:00 PM – 6:00 PM',
  '6:00 PM – 8:00 PM'
];

var servicePackagesCache = {}; // { serviceId: [...] }
var serviceAddonsCache = {};   // { serviceId: [...] }
var availabilityCache = {};    // { providerId: { avail: [...], timeOff: [...] } }
var earningsChartMode = 'months'; // 'months' | 'weeks'

function _t10(key, vars) {
  return typeof t === 'function' ? t(key, vars) : key;
}

function _esc(str) {
  return typeof escapeHTML === 'function' ? escapeHTML(str) : String(str == null ? '' : str);
}

// Local YYYY-MM-DD parser -> { year, month (1-12), day, dow (0-6) }
function parseLocalDateParts(dateStr) {
  const p = String(dateStr || '').split('-').map(Number);
  if (p.length !== 3 || p.some(isNaN)) return null;
  const d = new Date(p[0], p[1] - 1, p[2]);
  return { year: p[0], month: p[1], day: p[2], dow: d.getDay(), date: d };
}

function formatLocalYYYYMMDD(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ───────── PART B: Pure Package & Add-on Price Logic ─────────
function computePackagePriceBreakdown({ hourlyPrice, serviceId, pkg, addons }) {
  const baseServicePrice = Number(hourlyPrice) || 0;
  let baseLabel = _t10('hourly_rate_option');
  let basePrice = baseServicePrice;

  if (pkg) {
    if (serviceId && pkg.service_id && pkg.service_id !== serviceId) {
      throw new Error('Selected package does not belong to this service.');
    }
    if (pkg.is_active === false) {
      throw new Error('Selected package is inactive.');
    }
    baseLabel = pkg.name;
    basePrice = Number(pkg.price) || 0;
  }

  const chosenAddons = [];
  const seenIds = new Set();
  if (Array.isArray(addons)) {
    for (const a of addons) {
      if (!a) continue;
      if (seenIds.has(a.id)) {
        throw new Error('Duplicate add-on selected.');
      }
      if (serviceId && a.service_id && a.service_id !== serviceId) {
        throw new Error('Selected add-on does not belong to this service.');
      }
      if (a.is_active === false) {
        throw new Error('Selected add-on is inactive.');
      }
      seenIds.add(a.id);
      chosenAddons.push({ id: a.id, name: a.name, price: Number(a.price) || 0 });
    }
  }

  const addonsTotal = chosenAddons.reduce((s, a) => s + a.price, 0);
  const total = basePrice + addonsTotal;
  return {
    base_label: baseLabel,
    base_price: basePrice,
    addons: chosenAddons,
    total
  };
}

// Fetch active packages & add-ons for all services (populates badges + detail view)
async function fetchAllPackagesAndAddons() {
  if (!sbReady()) return;
  try {
    const [pkgRes, addRes] = await Promise.all([
      sbTimeout(sbClient.from('service_packages').select('*').order('price', { ascending: true }), 10000),
      sbTimeout(sbClient.from('service_addons').select('*').order('price', { ascending: true }), 10000)
    ]);
    servicePackagesCache = {};
    serviceAddonsCache = {};
    if (!pkgRes.error && Array.isArray(pkgRes.data)) {
      pkgRes.data.forEach(p => {
        if (!servicePackagesCache[p.service_id]) servicePackagesCache[p.service_id] = [];
        servicePackagesCache[p.service_id].push(p);
      });
    }
    if (!addRes.error && Array.isArray(addRes.data)) {
      addRes.data.forEach(a => {
        if (!serviceAddonsCache[a.service_id]) serviceAddonsCache[a.service_id] = [];
        serviceAddonsCache[a.service_id].push(a);
      });
    }
    if (typeof renderAllGrids === 'function') renderAllGrids();
  } catch (e) {
    console.warn('[Sakhi] Packages/add-ons fetch failed:', e);
  }
}

function getActivePackages(serviceId) {
  return (servicePackagesCache[serviceId] || []).filter(p => p.is_active !== false);
}

function getActiveAddons(serviceId) {
  return (serviceAddonsCache[serviceId] || []).filter(a => a.is_active !== false);
}

function getServicePackageChipHTML(serviceId) {
  const pkgs = getActivePackages(serviceId);
  if (!pkgs.length) return '';
  const minPrice = Math.min(...pkgs.map(p => Number(p.price) || 0));
  return `<span class="pk-card-chip">${_esc(_t10('packages_chip'))} · ${_esc(_t10('from_price', { price: minPrice }))}</span>`;
}

// Detail page package + add-on selector
var detailPackageSelection = { serviceId: null, hourlyPrice: 0, packageId: null, addonIds: [] };

function task10RenderPackageSelector(p) {
  const card = document.getElementById('bookingCard');
  if (!card || !p) return;
  detailPackageSelection = {
    serviceId: p.id,
    hourlyPrice: Number(p.price) || 0,
    packageId: null,
    addonIds: []
  };

  const pkgs = getActivePackages(p.id);
  const addons = getActiveAddons(p.id);
  if (!pkgs.length && !addons.length) return;

  const anchor = card.querySelector('#confirmBookingBtn');
  const mount = document.createElement('div');
  mount.id = 'pkSelectorMount';
  mount.className = 'pk-selector-wrap';

  let html = '';
  if (pkgs.length) {
    html += `<div class="form-group" style="margin-bottom:10px;">
      <label class="form-label">${_esc(_t10('choose_package'))}</label>
      <div class="pk-options">
        <label class="pk-option-card active" data-pkg-id="">
          <input type="radio" name="detailPackage" value="" checked onchange="task10OnPackageChange()">
          <div class="pk-opt-body">
            <div class="pk-opt-top"><span>${_esc(_t10('hourly_rate_option'))}</span><strong>₹${Number(p.price) || 0}</strong></div>
          </div>
        </label>
        ${pkgs.map(pk => `
          <label class="pk-option-card" data-pkg-id="${pk.id}">
            <input type="radio" name="detailPackage" value="${pk.id}" onchange="task10OnPackageChange()">
            <div class="pk-opt-body">
              <div class="pk-opt-top"><span>${_esc(pk.name)}</span><strong>₹${Number(pk.price) || 0}</strong></div>
              ${pk.duration_hours ? `<div class="pk-opt-meta">${Number(pk.duration_hours)} hrs</div>` : ''}
              ${pk.description ? `<div class="pk-opt-desc">${_esc(pk.description)}</div>` : ''}
            </div>
          </label>
        `).join('')}
      </div>
    </div>`;
  }

  if (addons.length) {
    html += `<div class="form-group" style="margin-bottom:10px;">
      <label class="form-label">${_esc(_t10('choose_addons'))}</label>
      <div class="pk-addons-list">
        ${addons.map(a => `
          <label class="pk-addon-row">
            <input type="checkbox" class="pk-addon-cb" value="${a.id}" onchange="task10OnPackageChange()">
            <span class="pk-addon-name">${_esc(a.name)}</span>
            <span class="pk-addon-price">+₹${Number(a.price) || 0}</span>
          </label>
        `).join('')}
      </div>
    </div>`;
  }

  html += `<div class="pk-breakdown-box" id="pkBreakdownBox"></div>`;
  mount.innerHTML = html;

  if (anchor) card.insertBefore(mount, anchor);
  else card.appendChild(mount);

  task10OnPackageChange();
}

function task10OnPackageChange() {
  const pkgInput = document.querySelector('input[name="detailPackage"]:checked');
  const packageId = pkgInput && pkgInput.value ? pkgInput.value : null;
  const addonIds = [...document.querySelectorAll('.pk-addon-cb:checked')].map(cb => cb.value);

  detailPackageSelection.packageId = packageId;
  detailPackageSelection.addonIds = addonIds;

  document.querySelectorAll('.pk-option-card').forEach(el => {
    el.classList.toggle('active', (el.dataset.pkgId || null) === packageId);
  });

  const pkgs = getActivePackages(detailPackageSelection.serviceId);
  const addons = getActiveAddons(detailPackageSelection.serviceId);
  const pkg = packageId ? pkgs.find(x => x.id === packageId) : null;
  const chosenAddons = addons.filter(a => addonIds.includes(a.id));

  let bd;
  try {
    bd = computePackagePriceBreakdown({
      hourlyPrice: detailPackageSelection.hourlyPrice,
      serviceId: detailPackageSelection.serviceId,
      pkg,
      addons: chosenAddons
    });
  } catch (e) {
    bd = { base_label: _t10('hourly_rate_option'), base_price: detailPackageSelection.hourlyPrice, addons: [], total: detailPackageSelection.hourlyPrice };
  }

  // Sync recurring series unit price if Task 9 is active
  if (typeof rbState !== 'undefined' && rbState && rbState.serviceId === detailPackageSelection.serviceId) {
    rbState.price = bd.total;
    if (typeof rbRefresh === 'function') rbRefresh();
  }

  const box = document.getElementById('pkBreakdownBox');
  if (box) {
    box.innerHTML = `
      <div class="pk-bd-title">${_esc(_t10('price_breakdown_title'))}</div>
      <div class="pk-bd-row"><span>${_esc(bd.base_label)}</span><span>₹${bd.base_price}</span></div>
      ${bd.addons.map(a => `<div class="pk-bd-row"><span>+ ${_esc(a.name)}</span><span>₹${a.price}</span></div>`).join('')}
      <div class="pk-bd-total"><span>${_esc(_t10('total_label'))}</span><span>₹${bd.total}</span></div>
      <div class="pk-bd-note">${_esc(_t10('estimated_total_note'))}</div>
    `;
  }
}

function getSelectedDetailPackagePayload() {
  return {
    packageId: detailPackageSelection.packageId || null,
    addonIds: Array.isArray(detailPackageSelection.addonIds) ? [...detailPackageSelection.addonIds] : []
  };
}

function formatPriceBreakdownHTML(breakdown) {
  if (!breakdown || typeof breakdown !== 'object') return '';
  const addons = Array.isArray(breakdown.addons) ? breakdown.addons : [];
  return `
    <div class="pk-booking-breakdown">
      <span class="pk-bd-pill">📦 ${_esc(breakdown.base_label || '')} (₹${Number(breakdown.base_price) || 0})</span>
      ${addons.map(a => `<span class="pk-bd-pill">+ ${_esc(a.name)} (₹${Number(a.price) || 0})</span>`).join('')}
    </div>
  `;
}

// ───────── Provider Packages & Add-ons Manager Modal ─────────
var pkManagerServiceId = null;

async function openPackagesModal(serviceId) {
  if (!currentUser || !sbReady()) return;
  pkManagerServiceId = serviceId;
  const modal = document.getElementById('packagesManagerModal');
  const body = document.getElementById('packagesManagerBody');
  if (!modal || !body) return;
  modal.style.display = 'flex';
  body.innerHTML = `<div class="sk-line" style="height:80px;"></div>`;

  try {
    const [pkgRes, addRes] = await Promise.all([
      sbTimeout(sbClient.from('service_packages').select('*').eq('service_id', serviceId).order('created_at', { ascending: true }), 10000),
      sbTimeout(sbClient.from('service_addons').select('*').eq('service_id', serviceId).order('created_at', { ascending: true }), 10000)
    ]);
    if (pkgRes.error) throw pkgRes.error;
    if (addRes.error) throw addRes.error;
    servicePackagesCache[serviceId] = pkgRes.data || [];
    serviceAddonsCache[serviceId] = addRes.data || [];
    renderPackagesModalBody();
  } catch (e) {
    body.innerHTML = `<p style="color:#c62828;font-size:13px;">${_esc(e.message || 'Failed to load packages.')}</p>`;
  }
}

function closePackagesModal() {
  const modal = document.getElementById('packagesManagerModal');
  if (modal) modal.style.display = 'none';
}

function renderPackagesModalBody() {
  const body = document.getElementById('packagesManagerBody');
  if (!body || !pkManagerServiceId) return;
  const pkgs = servicePackagesCache[pkManagerServiceId] || [];
  const addons = serviceAddonsCache[pkManagerServiceId] || [];

  body.innerHTML = `
    <div style="margin-bottom:20px;">
      <h4 style="font-size:15px;font-weight:700;margin-bottom:10px;">${_esc(_t10('packages_tab'))}</h4>
      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
        ${pkgs.length === 0 ? `<div style="font-size:13px;color:var(--text-muted);">No packages yet.</div>` : pkgs.map(pk => `
          <div class="pk-mgr-item">
            <div>
              <div style="font-weight:700;font-size:14px;">${_esc(pk.name)} — ₹${Number(pk.price) || 0} ${pk.duration_hours ? `(${Number(pk.duration_hours)}h)` : ''}</div>
              ${pk.description ? `<div style="font-size:12px;color:var(--text-muted);">${_esc(pk.description)}</div>` : ''}
            </div>
            <button type="button" onclick="togglePackageStatus('${pk.id}', ${!pk.is_active})" class="pk-mgr-toggle ${pk.is_active ? 'on' : 'off'}">
              ${pk.is_active ? _esc(_t10('deactivate_btn')) : _esc(_t10('activate_btn'))}
            </button>
          </div>
        `).join('')}
      </div>
      <form onsubmit="handleAddPackage(event)" style="background:var(--bg);padding:12px;border-radius:12px;border:1px solid var(--border);">
        <div class="form-row">
          <div class="form-group"><label class="form-label">${_esc(_t10('package_name'))}</label><input class="form-input" id="pkNewName" required></div>
          <div class="form-group"><label class="form-label">${_esc(_t10('price_inr'))}</label><input class="form-input" type="number" min="0" step="1" id="pkNewPrice" required></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">${_esc(_t10('duration_hours'))}</label><input class="form-input" type="number" min="0.5" step="0.5" id="pkNewDur"></div>
          <div class="form-group"><label class="form-label">${_esc(_t10('description_label'))}</label><input class="form-input" id="pkNewDesc"></div>
        </div>
        <button type="submit" class="btn-primary" style="padding:8px 14px;font-size:13px;">${_esc(_t10('add_package'))}</button>
      </form>
    </div>

    <div>
      <h4 style="font-size:15px;font-weight:700;margin-bottom:10px;">${_esc(_t10('addons_tab'))}</h4>
      <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
        ${addons.length === 0 ? `<div style="font-size:13px;color:var(--text-muted);">No add-ons yet.</div>` : addons.map(a => `
          <div class="pk-mgr-item">
            <div style="font-weight:700;font-size:14px;">${_esc(a.name)} — +₹${Number(a.price) || 0}</div>
            <button type="button" onclick="toggleAddonStatus('${a.id}', ${!a.is_active})" class="pk-mgr-toggle ${a.is_active ? 'on' : 'off'}">
              ${a.is_active ? _esc(_t10('deactivate_btn')) : _esc(_t10('activate_btn'))}
            </button>
          </div>
        `).join('')}
      </div>
      <form onsubmit="handleAddAddon(event)" style="background:var(--bg);padding:12px;border-radius:12px;border:1px solid var(--border);">
        <div class="form-row">
          <div class="form-group"><label class="form-label">${_esc(_t10('addon_name'))}</label><input class="form-input" id="adNewName" required></div>
          <div class="form-group"><label class="form-label">${_esc(_t10('price_inr'))}</label><input class="form-input" type="number" min="0" step="1" id="adNewPrice" required></div>
        </div>
        <button type="submit" class="btn-primary" style="padding:8px 14px;font-size:13px;">${_esc(_t10('add_addon'))}</button>
      </form>
    </div>
  `;
}

async function handleAddPackage(e) {
  e.preventDefault();
  const name = document.getElementById('pkNewName')?.value?.trim();
  const price = parseFloat(document.getElementById('pkNewPrice')?.value);
  const durRaw = document.getElementById('pkNewDur')?.value?.trim();
  const duration_hours = durRaw ? parseFloat(durRaw) : null;
  const description = document.getElementById('pkNewDesc')?.value?.trim() || null;

  if (!name || isNaN(price) || price < 0) { showToast('⚠️', 'Enter valid package name and price >= 0.'); return; }
  if (duration_hours !== null && (isNaN(duration_hours) || duration_hours <= 0)) { showToast('⚠️', 'Duration must be > 0.'); return; }

  try {
    const { error } = await sbTimeout(sbClient.from('service_packages').insert({ service_id: pkManagerServiceId, name, price, duration_hours, description, is_active: true }), 10000);
    if (error) throw error;
    showToast('✅', 'Package added!');
    await openPackagesModal(pkManagerServiceId);
    await fetchAllPackagesAndAddons();
  } catch (err) {
    showToast('❌', err.message || 'Could not add package.');
  }
}

async function togglePackageStatus(id, isActive) {
  try {
    const { error } = await sbTimeout(sbClient.from('service_packages').update({ is_active: !!isActive }).eq('id', id), 10000);
    if (error) throw error;
    await openPackagesModal(pkManagerServiceId);
    await fetchAllPackagesAndAddons();
  } catch (err) { showToast('❌', err.message || 'Update failed.'); }
}

async function handleAddAddon(e) {
  e.preventDefault();
  const name = document.getElementById('adNewName')?.value?.trim();
  const price = parseFloat(document.getElementById('adNewPrice')?.value);
  if (!name || isNaN(price) || price < 0) { showToast('⚠️', 'Enter valid add-on name and price >= 0.'); return; }
  try {
    const { error } = await sbTimeout(sbClient.from('service_addons').insert({ service_id: pkManagerServiceId, name, price, is_active: true }), 10000);
    if (error) throw error;
    showToast('✅', 'Add-on added!');
    await openPackagesModal(pkManagerServiceId);
    await fetchAllPackagesAndAddons();
  } catch (err) { showToast('❌', err.message || 'Could not add add-on.'); }
}

async function toggleAddonStatus(id, isActive) {
  try {
    const { error } = await sbTimeout(sbClient.from('service_addons').update({ is_active: !!isActive }).eq('id', id), 10000);
    if (error) throw error;
    await openPackagesModal(pkManagerServiceId);
    await fetchAllPackagesAndAddons();
  } catch (err) { showToast('❌', err.message || 'Update failed.'); }
}

// ───────── PART C: Availability Filtering & Calendar ─────────
function filterSlotsForDate({ dateStr, availabilityRows, timeOffRows, bookedSlots }) {
  const parts = parseLocalDateParts(dateStr);
  const avail = Array.isArray(availabilityRows) ? availabilityRows : [];
  const off = Array.isArray(timeOffRows) ? timeOffRows : [];
  const booked = new Set(Array.isArray(bookedSlots) ? bookedSlots : []);

  const offMatch = dateStr ? off.find(r => r.off_date === dateStr) : null;
  if (offMatch) {
    return {
      isDayOff: true,
      offReason: offMatch.reason || '',
      restricted: true,
      slots: BOOKING_TIME_SLOTS.map(slot => ({ slot, available: false, reason: 'on_leave' }))
    };
  }

  const restricted = avail.length > 0;
  const allowedForDay = parts
    ? new Set(avail.filter(r => Number(r.weekday) === parts.dow).map(r => r.slot))
    : new Set();

  return {
    isDayOff: false,
    offReason: '',
    restricted,
    slots: BOOKING_TIME_SLOTS.map(slot => {
      if (restricted && !allowedForDay.has(slot)) {
        return { slot, available: false, reason: 'unavailable' };
      }
      if (booked.has(slot)) {
        return { slot, available: false, reason: 'booked' };
      }
      return { slot, available: true, reason: null };
    })
  };
}

function planSeriesWithAvailability({ dates, timeSlot, availabilityRows, timeOffRows, conflictDates }) {
  const conflicts = new Set(conflictDates || []);
  const keep = [];
  const dropped = [];
  for (const d of (dates || [])) {
    if (conflicts.has(d)) {
      dropped.push({ date: d, reason: 'already booked' });
      continue;
    }
    const res = filterSlotsForDate({ dateStr: d, availabilityRows, timeOffRows, bookedSlots: [] });
    if (res.isDayOff) {
      dropped.push({ date: d, reason: 'provider on leave' });
      continue;
    }
    const slotInfo = res.slots.find(s => s.slot === timeSlot);
    if (slotInfo && !slotInfo.available) {
      dropped.push({ date: d, reason: 'provider unavailable' });
      continue;
    }
    keep.push(d);
  }
  return { keep, dropped };
}

async function fetchProviderAvailability(providerId, force) {
  if (!providerId || !sbReady()) return { avail: [], timeOff: [] };
  if (!force && availabilityCache[providerId]) return availabilityCache[providerId];
  try {
    const [aRes, oRes] = await Promise.all([
      sbTimeout(sbClient.from('provider_availability').select('id, weekday, slot').eq('provider_id', providerId), 10000),
      sbTimeout(sbClient.from('provider_time_off').select('id, off_date, reason').eq('provider_id', providerId).order('off_date', { ascending: true }), 10000)
    ]);
    const entry = {
      avail: (!aRes.error && Array.isArray(aRes.data)) ? aRes.data : [],
      timeOff: (!oRes.error && Array.isArray(oRes.data)) ? oRes.data : []
    };
    availabilityCache[providerId] = entry;
    return entry;
  } catch (e) {
    console.warn('[Sakhi] Availability fetch failed:', e);
    return { avail: [], timeOff: [] };
  }
}

async function task10UpdateDetailSlots(providerId, dateStr) {
  const selectEl = document.getElementById('bookTime');
  const noteEl = document.getElementById('detailSlotNotice');
  if (!selectEl) return;
  const { avail, timeOff } = await fetchProviderAvailability(providerId, false);
  const res = filterSlotsForDate({ dateStr, availabilityRows: avail, timeOffRows: timeOff, bookedSlots: [] });

  const prevVal = selectEl.value;
  selectEl.innerHTML = res.slots.map(s => {
    const suffix = s.reason === 'unavailable' || s.reason === 'on_leave'
      ? ` ${_t10('slot_unavailable_suffix')}`
      : (s.reason === 'booked' ? ` ${_t10('slot_booked_suffix')}` : '');
    return `<option value="${_esc(s.slot)}" ${!s.available ? 'disabled' : ''}>${_esc(s.slot + suffix)}</option>`;
  }).join('');

  const firstOk = res.slots.find(s => s.available);
  if (res.slots.some(s => s.slot === prevVal && s.available)) {
    selectEl.value = prevVal;
  } else if (firstOk) {
    selectEl.value = firstOk.slot;
  }

  if (noteEl) {
    if (res.isDayOff) {
      noteEl.style.display = 'block';
      noteEl.textContent = _t10('provider_on_leave_date') + (res.offReason ? ` (${res.offReason})` : '');
    } else {
      noteEl.style.display = 'none';
      noteEl.textContent = '';
    }
  }
}

function task10ProfileWidgetsHTML() {
  return `<div id="avMount" style="margin-bottom:24px;"></div><div id="erMount" style="margin-bottom:24px;"></div>`;
}
function task10PkgButton(serviceId) {
  return `<button onclick="openPackagesModal('${serviceId}')" style="background:none;border:1.5px solid var(--primary);color:var(--primary);padding:5px 10px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif;">📦 Packages</button>`;
}
function task10MountProfileWidgets() {
  const av = document.getElementById('avMount');
  if (av && typeof task10RenderAvailabilityCard === 'function') task10RenderAvailabilityCard(av);
  const er = document.getElementById('erMount');
  if (er && typeof task10RenderEarningsWidget === 'function' && typeof userBookings !== 'undefined') {
    task10RenderEarningsWidget(er, userBookings, false);
  }
}
// Provider Profile Availability Calendar Card
async function task10RenderAvailabilityCard(mountEl) {
  if (!mountEl || !currentUser || (currentProfile?.role || 'customer') !== 'provider') return;
  mountEl.innerHTML = `<div class="av-card"><div class="sk-line" style="height:120px;"></div></div>`;
  const data = await fetchProviderAvailability(currentUser.id, true);
  const activeSet = new Set(data.avail.map(r => `${r.weekday}|${r.slot}`));
  const todayStr = formatLocalYYYYMMDD(new Date());
  const weekdaysOrder = [1, 2, 3, 4, 5, 6, 0];

  mountEl.innerHTML = `
    <div class="av-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
        <div>
          <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin:0;">${_esc(_t10('my_availability_title'))}</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-top:4px;">${_esc(_t10('availability_hint'))}</p>
        </div>
        <button type="button" id="avSaveBtn" onclick="task10SaveAvailability()" class="btn-primary" style="padding:8px 16px;font-size:13px;">${_esc(_t10('save_availability'))}</button>
      </div>
      <div class="av-grid-wrap">
        <table class="av-grid">
          <thead>
            <tr>
              <th></th>
              ${BOOKING_TIME_SLOTS.map(s => `<th>${_esc(s.replace(' – ', '–'))}</th>`).join('')}
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${weekdaysOrder.map(dow => `
              <tr>
                <td class="av-day-label">${_esc(typeof tWeekday === 'function' ? tWeekday(dow) : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dow])}</td>
                ${BOOKING_TIME_SLOTS.map(slot => {
                  const key = `${dow}|${slot}`;
                  const on = activeSet.has(key);
                  return `<td><button type="button" class="av-cell ${on ? 'active' : ''}" data-dow="${dow}" data-slot="${_esc(slot)}" onclick="this.classList.toggle('active')">${on ? '✓' : '—'}</button></td>`;
                }).join('')}
                <td class="av-day-actions">
                  <button type="button" onclick="task10SetDayAvailability(${dow}, true)">${_esc(_t10('select_all_day'))}</button>
                  <button type="button" onclick="task10SetDayAvailability(${dow}, false)">${_esc(_t10('clear_day'))}</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);">
        <h4 style="font-size:15px;font-weight:700;margin-bottom:10px;">${_esc(_t10('days_off_title'))}</h4>
        <form onsubmit="task10AddDayOff(event)" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <input type="date" id="avOffDate" class="form-input" min="${todayStr}" required style="flex:1;min-width:140px;">
          <input type="text" id="avOffReason" class="form-input" placeholder="${_esc(_t10('reason_optional'))}" style="flex:2;min-width:160px;">
          <button type="submit" class="btn-outline" style="color:var(--primary);border-color:var(--primary);padding:8px 14px;">${_esc(_t10('add_day_off'))}</button>
        </form>
        <div class="av-off-list">
          ${data.timeOff.length === 0 ? `<div style="font-size:13px;color:var(--text-muted);">${_esc(_t10('no_days_off'))}</div>` : data.timeOff.map(o => `
            <div class="av-off-chip">
              <span>📅 ${typeof formatLocalDate === 'function' ? formatLocalDate(o.off_date) : _esc(o.off_date)}${o.reason ? ' · ' + _esc(o.reason) : ''}</span>
              <button type="button" onclick="task10RemoveDayOff('${o.id}')">${_esc(_t10('remove_btn'))}</button>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

function task10SetDayAvailability(dow, on) {
  document.querySelectorAll(`.av-cell[data-dow="${dow}"]`).forEach(btn => {
    btn.classList.toggle('active', !!on);
    btn.textContent = on ? '✓' : '—';
  });
}

async function task10SaveAvailability() {
  if (!currentUser || !sbReady()) return;
  const btn = document.getElementById('avSaveBtn');
  if (btn) btn.disabled = true;

  const rows = [];
  document.querySelectorAll('.av-cell.active').forEach(el => {
    rows.push({
      provider_id: currentUser.id,
      weekday: Number(el.dataset.dow),
      slot: el.dataset.slot
    });
  });

  try {
    const delRes = await sbTimeout(sbClient.from('provider_availability').delete().eq('provider_id', currentUser.id), 10000);
    if (delRes.error) throw delRes.error;
    if (rows.length > 0) {
      const insRes = await sbTimeout(sbClient.from('provider_availability').insert(rows), 10000);
      if (insRes.error) throw insRes.error;
    }
    delete availabilityCache[currentUser.id];
    showToast('✅', 'Availability saved!');
    const mount = document.getElementById('profileAvailabilityMount');
    if (mount) task10RenderAvailabilityCard(mount);
  } catch (err) {
    showToast('❌', err.message || 'Could not save availability.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function task10AddDayOff(e) {
  e.preventDefault();
  if (!currentUser || !sbReady()) return;
  const dateStr = document.getElementById('avOffDate')?.value?.trim();
  const reason = document.getElementById('avOffReason')?.value?.trim() || null;
  const todayStr = formatLocalYYYYMMDD(new Date());
  if (!dateStr || dateStr < todayStr) {
    showToast('⚠️', 'Please choose today or a future date.');
    return;
  }
  try {
    const { error } = await sbTimeout(sbClient.from('provider_time_off').insert({ provider_id: currentUser.id, off_date: dateStr, reason }), 10000);
    if (error) throw error;
    delete availabilityCache[currentUser.id];
    showToast('✅', 'Day off added!');
    const mount = document.getElementById('profileAvailabilityMount');
    if (mount) task10RenderAvailabilityCard(mount);
  } catch (err) { showToast('❌', err.message || 'Could not add day off.'); }
}

async function task10RemoveDayOff(id) {
  if (!currentUser || !sbReady()) return;
  try {
    const { error } = await sbTimeout(sbClient.from('provider_time_off').delete().eq('id', id), 10000);
    if (error) throw error;
    delete availabilityCache[currentUser.id];
    const mount = document.getElementById('profileAvailabilityMount');
    if (mount) task10RenderAvailabilityCard(mount);
  } catch (err) { showToast('❌', err.message || 'Could not remove day off.'); }
}

// ───────── PART C: Earnings Chart Aggregation & SVG ─────────
function aggregateProviderEarnings(bookings, mode = 'months', nowDate = new Date()) {
  const completed = (Array.isArray(bookings) ? bookings : []).filter(b => b && b.status === 'completed');
  if (completed.length === 0) {
    return { buckets: [], thisMonth: 0, lastMonth: 0, pctChange: null, bestService: null, busiestDay: null, hasData: false };
  }

  const buckets = [];
  const bucketMap = {};

  if (mode === 'weeks') {
    // Last 8 weeks (oldest -> newest), anchored on local Monday
    const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const dow = (today.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const thisMon = new Date(today);
    thisMon.setDate(today.getDate() - dow);

    for (let i = 7; i >= 0; i--) {
      const start = new Date(thisMon);
      start.setDate(thisMon.getDate() - i * 7);
      const key = formatLocalYYYYMMDD(start);
      const label = `${start.getDate()}/${start.getMonth() + 1}`;
      const bkt = { key, label, startMs: start.getTime(), endMs: start.getTime() + 7 * 86400000, paid: 0, unpaid: 0, total: 0 };
      buckets.push(bkt);
      bucketMap[key] = bkt;
    }

    for (const b of completed) {
      const parts = parseLocalDateParts(b.booking_date);
      if (!parts) continue;
      const ms = parts.date.getTime();
      const target = buckets.find(bk => ms >= bk.startMs && ms < bk.endMs);
      if (target) {
        const amt = (typeof task11EarningsValue === 'function') ? task11EarningsValue(b, (typeof earningsMeasure !== 'undefined' ? earningsMeasure : 'net')) : (Number(b.total_price) || 0);
        if (b.payment_status === 'paid') target.paid += amt;
        else target.unpaid += amt;
        target.total += amt;
      }
    }
  } else {
    // Last 6 months (oldest -> newest)
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
      const bkt = { key, label, paid: 0, unpaid: 0, total: 0 };
      buckets.push(bkt);
      bucketMap[key] = bkt;
    }

    for (const b of completed) {
      const parts = parseLocalDateParts(b.booking_date);
      if (!parts) continue;
      const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
      const target = bucketMap[key];
      if (target) {
        const amt = (typeof task11EarningsValue === 'function') ? task11EarningsValue(b, (typeof earningsMeasure !== 'undefined' ? earningsMeasure : 'net')) : (Number(b.total_price) || 0);
        if (b.payment_status === 'paid') target.paid += amt;
        else target.unpaid += amt;
        target.total += amt;
      }
    }
  }

  // This month vs last month
  const curKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
  const prevD = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1);
  const prevKey = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;

  let thisMonth = 0;
  let lastMonth = 0;
  const serviceTotals = {};
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

  for (const b of completed) {
    const amt = Number(b.total_price) || 0;
    const parts = parseLocalDateParts(b.booking_date);
    if (parts) {
      const mKey = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
      if (mKey === curKey) thisMonth += amt;
      else if (mKey === prevKey) lastMonth += amt;
      weekdayCounts[parts.dow] += 1;
    }
    const sName = b.services?.service_name || b.service_name || 'Service';
    serviceTotals[sName] = (serviceTotals[sName] || 0) + amt;
  }

  const pctChange = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;
  let bestService = null;
  let bestAmt = -1;
  Object.keys(serviceTotals).forEach(k => {
    if (serviceTotals[k] > bestAmt) { bestAmt = serviceTotals[k]; bestService = k; }
  });

  let busiestDow = 0;
  for (let i = 1; i < 7; i++) {
    if (weekdayCounts[i] > weekdayCounts[busiestDow]) busiestDow = i;
  }

  return {
    buckets,
    thisMonth,
    lastMonth,
    pctChange,
    bestService,
    busiestDay: busiestDow,
    hasData: true
  };
}

function task10SetEarningsMode(mode) {
  earningsChartMode = mode === 'weeks' ? 'weeks' : 'months';
  if (typeof renderBookingsPage === 'function' && currentPage === 'bookings') renderBookingsPage();
  const profileMount = document.getElementById('profileEarningsMount');
  if (profileMount && currentPage === 'profile') task10RenderEarningsWidget(profileMount, userBookings, bookingsLoading);
}

var earningsMeasure = 'net';
function task10SetEarningsMeasure(m) { earningsMeasure = m; if (typeof userBookings !== 'undefined') task10RenderEarningsWidget(document.getElementById('erMount'), userBookings, false); }
function task10RenderEarningsHTML(bookings, loading) {
  if (loading) {
    return `<div class="er-card"><div class="sk-line" style="height:160px;"></div></div>`;
  }
  const stats = aggregateProviderEarnings(bookings, earningsChartMode, new Date());
  if (!stats.hasData) {
    return `
      <div class="er-card">
        <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin-bottom:8px;">${_esc(_t10('earnings_title'))}</h3>
        <div style="text-align:center;padding:28px 16px;color:var(--text-muted);font-size:14px;background:var(--bg);border-radius:12px;">
          📊 ${_esc(_t10('no_earnings_yet'))}
        </div>
      </div>
    `;
  }

  const maxVal = Math.max(100, ...stats.buckets.map(b => b.total));
  const svgW = 560, svgH = 200, padL = 44, padR = 14, padT = 16, padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const barGap = 12;
  const barW = Math.max(16, Math.floor((plotW - barGap * (stats.buckets.length - 1)) / stats.buckets.length));

  const pctBadge = stats.pctChange !== null
    ? `<span class="er-pct ${stats.pctChange >= 0 ? 'up' : 'down'}">${stats.pctChange >= 0 ? '+' : ''}${stats.pctChange}%</span>`
    : '';

  const busiestLabel = typeof tWeekday === 'function'
    ? tWeekday(stats.busiestDay)
    : ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][stats.busiestDay];

  return `
    <div class="er-card">
      <div class="er-header">
        <div>
          <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin:0;">${_esc(_t10('earnings_title'))}</h3>
          <div class="er-legend">
            <span><i style="background:var(--primary);"></i> ${_esc(_t10('paid_label'))}</span>
            <span><i style="background:var(--accent);"></i> ${_esc(_t10('unpaid_label'))}</span>
          </div>
        </div>
        <div class="er-toggle">
          <button type="button" class="filter-chip ${earningsMeasure === 'net' ? 'active' : ''}" onclick="task10SetEarningsMeasure('net')">Net</button>
          <button type="button" class="filter-chip ${earningsMeasure === 'gross' ? 'active' : ''}" onclick="task10SetEarningsMeasure('gross')">Gross</button>
          <button type="button" class="filter-chip ${earningsChartMode === 'months' ? 'active' : ''}" onclick="task10SetEarningsMode('months')">${_esc(_t10('last_6_months'))}</button>
          <button type="button" class="filter-chip ${earningsChartMode === 'weeks' ? 'active' : ''}" onclick="task10SetEarningsMode('weeks')">${_esc(_t10('last_8_weeks'))}</button>
        </div>
      </div>

      <div class="er-summary-grid">
        <div class="er-stat">
          <div class="er-stat-lbl">${_esc(_t10('this_month'))}</div>
          <div class="er-stat-val">₹${stats.thisMonth} ${pctBadge}</div>
        </div>
        <div class="er-stat">
          <div class="er-stat-lbl">${_esc(_t10('last_month'))}</div>
          <div class="er-stat-val">₹${stats.lastMonth}</div>
        </div>
        <div class="er-stat">
          <div class="er-stat-lbl">${_esc(_t10('best_service'))}</div>
          <div class="er-stat-val" style="font-size:14px;">${_esc(stats.bestService || '—')}</div>
        </div>
        <div class="er-stat">
          <div class="er-stat-lbl">${_esc(_t10('busiest_day'))}</div>
          <div class="er-stat-val" style="font-size:15px;">${_esc(busiestLabel)}</div>
        </div>
      </div>

      <div class="er-svg-wrap">
        <svg viewBox="0 0 ${svgW} ${svgH}" role="img" aria-label="${_esc(_t10('earnings_title'))}: ₹${stats.thisMonth} ${_esc(_t10('this_month'))}">
          <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1"/>
          <line x1="${padL}" y1="${padT + plotH}" x2="${svgW - padR}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1"/>
          <text x="${padL - 6}" y="${padT + 8}" text-anchor="end" font-size="10" fill="var(--text-muted)">₹${maxVal}</text>
          <text x="${padL - 6}" y="${padT + plotH / 2}" text-anchor="end" font-size="10" fill="var(--text-muted)">₹${Math.round(maxVal / 2)}</text>
          <text x="${padL - 6}" y="${padT + plotH}" text-anchor="end" font-size="10" fill="var(--text-muted)">₹0</text>
          ${stats.buckets.map((b, i) => {
            const x = padL + i * (barW + barGap) + 4;
            const paidH = Math.round((b.paid / maxVal) * plotH);
            const unpaidH = Math.round((b.unpaid / maxVal) * plotH);
            const yPaid = padT + plotH - paidH;
            const yUnpaid = yPaid - unpaidH;
            return `
              <g>
                <title>${_esc(b.label)}: ₹${b.total} (${_esc(_t10('paid_label'))} ₹${b.paid}, ${_esc(_t10('unpaid_label'))} ₹${b.unpaid})</title>
                ${paidH > 0 ? `<rect x="${x}" y="${yPaid}" width="${barW}" height="${paidH}" rx="3" fill="var(--primary)"/>` : ''}
                ${unpaidH > 0 ? `<rect x="${x}" y="${yUnpaid}" width="${barW}" height="${unpaidH}" rx="3" fill="var(--accent)"/>` : ''}
                <text x="${x + barW / 2}" y="${padT + plotH + 16}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${_esc(b.label)}</text>
              </g>
            `;
          }).join('')}
        </svg>
        <table class="sr-only">
          <caption>${_esc(_t10('earnings_title'))}</caption>
          <thead><tr><th>Period</th><th>Paid</th><th>Unpaid</th><th>Total</th></tr></thead>
          <tbody>
            ${stats.buckets.map(b => `<tr><td>${_esc(b.label)}</td><td>₹${b.paid}</td><td>₹${b.unpaid}</td><td>₹${b.total}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function task10EarningsToggleHTML() {
  return `<div style="display:flex;gap:6px;margin-bottom:10px;">
    <button class="filter-chip ${earningsMeasure==='net'?'active':''}" onclick="task10SetEarningsMeasure('net')">Net</button>
    <button class="filter-chip ${earningsMeasure==='gross'?'active':''}" onclick="task10SetEarningsMeasure('gross')">Gross</button></div>`;
}
function task10RenderEarningsWidget(mountEl, bookings, loading) {
  if (!mountEl) return;
  mountEl.innerHTML = task10RenderEarningsHTML(bookings, loading);
}

// Export for Node logic tests + browser
(function (g) {
  const exp = {
    BOOKING_TIME_SLOTS,
    computePackagePriceBreakdown,
    filterSlotsForDate,
    planSeriesWithAvailability,
    aggregateProviderEarnings,
    parseLocalDateParts
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else Object.assign(g, exp);
})(typeof window !== 'undefined' ? window : globalThis);

// =============================================================
// Sakhi — Services & Dynamic Discovery Module (Task 2)
// =============================================================
// Connects Sakhi service discovery to Supabase 'services' table.
// Depends on: js/supabase-config.js (supabase client)
// =============================================================

// ───────── State ─────────
var servicesList = [];
var servicesLoading = false;
var servicesError = null;

// Category metadata for icons and card banner gradients
const CATEGORY_META = {
  'Cleaning':     { emoji: '🧹', bg: 'linear-gradient(135deg,#e3f2fd,#bbdefb)' },
  'Cooking':      { emoji: '👩‍🍳', bg: 'linear-gradient(135deg,#fff9c4,#fff59d)' },
  'Childcare':    { emoji: '👶', bg: 'linear-gradient(135deg,#fce4ec,#f8bbd0)' },
  'Elderly Care': { emoji: '🧓', bg: 'linear-gradient(135deg,#e8f5e9,#c8e6c9)' },
  'Tutoring':     { emoji: '📚', bg: 'linear-gradient(135deg,#e3f2fd,#bbdefb)' },
  'Beauty':       { emoji: '💅', bg: 'linear-gradient(135deg,#fce4ec,#f8bbd0)' },
  'Yoga':         { emoji: '🧘', bg: 'linear-gradient(135deg,#e8f5e9,#c8e6c9)' }
};

// ───────── Fetch Services from Supabase ─────────
async function fetchServices() {
  if (!sbReady()) {
    servicesLoading = false;
    servicesError = 'Cannot connect to the server. Please refresh.';
    renderAllGrids();
    return;
  }
  servicesLoading = true;
  servicesError = null;
  renderLoadingStates();

  try {
    // Fetch services joined with provider profile (full_name)
    // Supabase RLS returns active listings for all users, plus inactive listings for the owner provider
    const { data, error } = await sbClient
      .from('services')
      .select(`
        id,
        provider_id,
        service_name,
        category,
        description,
        price,
        location,
        skills,
        image_url,
        is_active,
        created_at,
        profiles:provider_id (
          full_name,
          role,
          is_verified
        )
      `)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    // Transform database rows to unified model with backwards-compatibility aliases
    servicesList = (data || []).map(s => {
      const meta = CATEGORY_META[s.category] || { emoji: '🌸', bg: 'linear-gradient(135deg,#fce4ec,#f8bbd0)' };
      const providerName = s.profiles?.full_name || 'Verified Provider';
      const locStr = s.location || 'Bengaluru';
      let parsedSkills = [s.category, locStr.split(',')[0].trim()];
      if (s.skills && typeof s.skills === 'string') {
        const extra = s.skills.split(',').map(x => x.trim()).filter(Boolean);
        parsedSkills = [...new Set([...parsedSkills, ...extra])];
      }

      return {
        id: s.id,
        provider_id: s.provider_id,
        service_name: s.service_name,
        name: s.service_name, // for backwards-compatibility with cart and UI
        category: s.category,
        cat: s.category,      // compatibility
        description: s.description || 'Verified home service on the Sakhi network.',
        about: s.description || 'Verified home service on the Sakhi network.', // compatibility
        price: Number(s.price) || 0,
        location: locStr,
        loc: locStr,          // compatibility
        image_url: s.image_url || null,
        is_active: s.is_active,
        created_at: s.created_at,
        provider_name: providerName,
        role: `${s.category} · By ${providerName}`, // compatibility
        emoji: meta.emoji,
        bg: meta.bg,
        rating: 4.9,
        jobs: 120,
        verified: s.profiles?.is_verified === true,
        exp: '3+ yrs',
        skills: parsedSkills,
        raw_skills: s.skills || ''
      };
    });

    servicesLoading = false;
    servicesError = null;
  } catch (err) {
    console.error('Error fetching services from Supabase:', err);
    servicesLoading = false;
    servicesError = err.message || 'Failed to load services';
  }

  // Render grids with the loaded data or error state
  renderAllGrids();
}

// ───────── Loading, Error & Empty States ─────────
// Shimmer skeleton cards shown in the service grids while fetchServices() runs.
function skeletonCardHtml() {
  return `
    <div class="skel-card">
      <div class="skel-banner"></div>
      <div class="skel-body">
        <div class="skel-line" style="width:70%;"></div>
        <div class="skel-line skel-thin" style="width:45%;"></div>
        <div class="skel-line skel-thin" style="width:60%;"></div>
        <div class="skel-line skel-thin" style="width:35%;"></div>
      </div>
    </div>
  `;
}

function renderLoadingStates() {
  const loadingHtml = new Array(8).fill(0).map(skeletonCardHtml).join('');

  const fg = document.getElementById('featuredGrid');
  const ng = document.getElementById('newGrid');
  const bg = document.getElementById('browseGrid');

  if (fg) fg.innerHTML = loadingHtml;
  if (ng) ng.innerHTML = loadingHtml;
  if (bg) bg.innerHTML = loadingHtml;
}

function renderErrorState(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; background: #fff; border: 1.5px solid var(--border); border-radius: var(--card-radius); box-shadow: var(--shadow);">
      <div style="font-size: 40px; margin-bottom: 12px;">⚠️</div>
      <h3 style="font-family:'Playfair Display',serif; font-size: 20px; font-weight: 700; color: var(--text); margin-bottom: 6px;">Unable to Load Services</h3>
      <p style="font-size: 13px; color: var(--text-muted); max-width: 400px; margin: 0 auto 16px;">${servicesError || 'A network error occurred while connecting to Supabase.'}</p>
      <button class="btn-primary" onclick="fetchServices()" style="margin: 0 auto; display: inline-flex;">
        🔄 Retry Connection
      </button>
    </div>
  `;
}

function renderEmptyState(containerId, isHome = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div style="grid-column: 1 / -1; text-align: center; padding: 50px 20px; background: #fff; border: 1.5px solid var(--border); border-radius: var(--card-radius);">
      <div style="font-size: 54px; margin-bottom: 14px;">🌸</div>
      <h3 style="font-family:'Playfair Display',serif; font-size: 22px; font-weight: 800; color: var(--text); margin-bottom: 8px;">No Services Listed Yet</h3>
      <p style="font-size: 14px; color: var(--text-muted); max-width: 440px; margin: 0 auto 18px; line-height: 1.6;">
        ${isHome
          ? 'Services added by providers in Supabase will appear here automatically.'
          : 'Run the setup script in <code style="background:var(--bg);padding:2px 6px;border-radius:4px;">supabase/sample_services.sql</code> to insert sample listings.'}
      </p>
      <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
        <button class="btn-primary" onclick="fetchServices()">🔄 Refresh</button>
        <button class="btn-outline" style="color:var(--primary);border-color:var(--primary);" onclick="navigate('signup')">Register as Provider</button>
      </div>
    </div>
  `;
}

// ───────── Render Grids ─────────
function renderAllGrids() {
  if (servicesError) {
    renderErrorState('featuredGrid');
    renderErrorState('newGrid');
    renderErrorState('browseGrid');
    return;
  }

  renderFeaturedGrid();
  renderNewGrid();
  renderCatGrid();
  renderBrowseFilters();
  renderBrowseGrid();
  updateSidebarCategories();
}

function renderFeaturedGrid() {
  const el = document.getElementById('featuredGrid');
  if (!el) return;

  const activeServices = servicesList.filter(s => s.is_active !== false);

  if (activeServices.length === 0) {
    renderEmptyState('featuredGrid', true);
    return;
  }

  // Show top listings (up to 8)
  const top = activeServices.slice(0, 8);
  el.innerHTML = top.map(providerCard).join('');
}

function renderNewGrid() {
  const el = document.getElementById('newGrid');
  if (!el) return;

  const activeServices = servicesList.filter(s => s.is_active !== false);

  if (activeServices.length === 0) {
    renderEmptyState('newGrid', true);
    return;
  }

  // Show recent listings
  const newest = activeServices.slice(0, 6);
  el.innerHTML = newest.map(providerCard).join('');
}

function renderCatGrid() {
  const el = document.getElementById('catGrid');
  if (!el) return;

  const categories = getDynamicCategories();
  el.innerHTML = categories.map(c => `
    <div class="cat-card" onclick="filterByCategory('${c.name}',null)" style="background:linear-gradient(135deg,#fff8f5,#fff0f5);">
      <div class="cat-card-icon">${c.emoji}</div>
      <div class="cat-card-name">${c.name}</div>
      <div class="cat-card-count">${c.count} service${c.count !== 1 ? 's' : ''}</div>
    </div>
  `).join('');
}

function renderBrowseFilters() {
  const bar = document.getElementById('browseFilterBar');
  if (!bar) return;

  const cats = ['All', ...getDynamicCategories().map(c => c.name)];
  bar.innerHTML = cats.map(c => {
    const meta = CATEGORY_META[c];
    const emoji = c === 'All' ? '✨' : (meta ? meta.emoji : '🌸');
    return `
      <button class="filter-chip ${currentCategory === c ? 'active' : ''}" onclick="filterByCategory('${c}',null)">
        ${emoji} ${c}
      </button>
    `;
  }).join('');
}

function renderBrowseGrid() {
  const el = document.getElementById('browseGrid');
  if (!el) return;

  if (servicesError) {
    renderErrorState('browseGrid');
    return;
  }

  const activeServices = servicesList.filter(s => s.is_active !== false);

  if (activeServices.length === 0) {
    renderEmptyState('browseGrid', false);
    const countEl = document.getElementById('browseCount');
    if (countEl) countEl.textContent = '0 services available';
    return;
  }

  let filtered = activeServices;

  // 1. Category filter
  if (currentCategory !== 'All') {
    filtered = filtered.filter(p => p.category.toLowerCase() === currentCategory.toLowerCase());
  }

  // 2. Search query filter
  if (searchQuery && searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    filtered = filtered.filter(p =>
      (p.service_name && p.service_name.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.provider_name && p.provider_name.toLowerCase().includes(q)) ||
      (p.location && p.location.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.skills && p.skills.some(s => s.toLowerCase().includes(q)))
    );
  }

  el.innerHTML = filtered.map(providerCard).join('');

  // Handle "no results" state
  const noR = document.getElementById('noResults');
  if (noR) {
    if (filtered.length === 0) {
      noR.style.display = 'block';
      noR.innerHTML = `
        <div class="no-icon">🔍</div>
        <p style="font-size:16px; font-weight:600; color:var(--text); margin-bottom:4px;">No services found</p>
        <p style="font-size:13px; color:var(--text-muted); margin-bottom:14px;">
          ${searchQuery ? `No matches for "${searchQuery}"` : ''} 
          ${currentCategory !== 'All' ? `in category "${currentCategory}"` : ''}
        </p>
        <button class="btn-primary" onclick="clearAllFilters()" style="margin: 0 auto; display: inline-flex;">
          ✨ Clear All Filters
        </button>
      `;
    } else {
      noR.style.display = 'none';
    }
  }

  // Update counter
  const countEl = document.getElementById('browseCount');
  if (countEl) {
    countEl.textContent = `Showing ${filtered.length} service${filtered.length !== 1 ? 's' : ''}`;
  }

  // Update title
  const titleEl = document.getElementById('browseTitle');
  if (titleEl) {
    titleEl.textContent = currentCategory === 'All' ? 'All Services' : currentCategory;
  }
}

// ───────── Service Card Component (Strict UI Preservation) ─────────
function providerCard(p) {
  // Support optional image URL with fallback to emoji
  const hasImage = !!p.image_url;
  const ratingInfo = (typeof getProviderRatingInfo === 'function')
    ? getProviderRatingInfo(p.provider_id)
    : { average: p.rating || '4.9', count: 0, hasReviews: false };

  const safeName = typeof escapeHTML === 'function' ? escapeHTML(p.service_name || p.name || '') : (p.service_name || p.name || '');
  const safeProvider = typeof escapeHTML === 'function' ? escapeHTML(p.provider_name || '') : (p.provider_name || '');
  const safeLocation = typeof escapeHTML === 'function' ? escapeHTML(p.location || '') : (p.location || '');
  const safeCat = typeof escapeHTML === 'function' ? escapeHTML(p.category || '') : (p.category || '');
  const cityShort = safeLocation.split(',')[0].trim();

  return `
    <div class="provider-card" onclick="openDetail('${p.id}')">
      <div class="card-avatar-wrap" style="background:${p.bg}; position:relative; overflow:hidden;">
        ${hasImage ? `
          <img src="${p.image_url}" alt="${safeName}" style="position:absolute; top:0; left:0; width:100%; height:100%; object-fit:cover; z-index:0;" onerror="this.remove()">
        ` : ''}
        <div class="card-avatar" style="animation-delay:${Math.random() * 2}s; position:relative; z-index:0;">${p.emoji}</div>
        ${p.verified ? '<div class="verified-badge" style="z-index:2;">✔ Verified</div>' : ''}
        ${typeof getTrustBadge === 'function' ? getTrustBadge(p.provider_id) : ''}
        ${typeof getServicePackageChipHTML === 'function' ? getServicePackageChipHTML(p.id) : ''}
        ${typeof task11ProBadge === 'function' ? task11ProBadge(p.provider_id) : ''}
        ${typeof task11FeaturedChip === 'function' ? task11FeaturedChip(p) : ''}
      </div>
      <div class="card-body">
        <div class="card-name" title="${safeName}">${safeName}</div>
        <div class="card-role">${safeProvider ? safeProvider + ' · ' : ''}${safeLocation}</div>
        <div class="card-meta">
          <span class="card-rating">⭐ ${ratingInfo.average} ${ratingInfo.hasReviews ? `<span style="color:var(--text-muted);font-size:11px;font-weight:400;">(${ratingInfo.count})</span>` : ''}</span>
          <span style="color:var(--text-muted);font-size:11px;">${safeCat}</span>
          <span class="card-price">₹${Number(p.price) || 0}/hr</span>
        </div>
        <div class="card-tags">
          <span class="card-tag">${safeCat}</span>
          <span class="card-tag">${cityShort}</span>
        </div>
        <button class="card-btn" onclick="event.stopPropagation();openDetail('${p.id}')">🛒 Book Now</button>
      </div>
    </div>
  `;
}

// ───────── Detail View ─────────
function openDetail(id) {
  const p = servicesList.find(x => String(x.id) === String(id));
  if (!p) return;

  prevPage = currentPage;

  const safeName = typeof escapeHTML === 'function' ? escapeHTML(p.service_name || p.name || '') : (p.service_name || p.name || '');
  const safeProvider = typeof escapeHTML === 'function' ? escapeHTML(p.provider_name || '') : (p.provider_name || '');
  const safeLocation = typeof escapeHTML === 'function' ? escapeHTML(p.location || '') : (p.location || '');
  const safeCat = typeof escapeHTML === 'function' ? escapeHTML(p.category || '') : (p.category || '');
  const safeDesc = typeof escapeHTML === 'function' ? escapeHTML(p.description || '') : (p.description || '');

  // Detail Hero Banner
  const heroEl = document.getElementById('detailHero');
  if (heroEl) {
    heroEl.style.background = p.bg;
    heroEl.style.position = 'relative';
    heroEl.style.overflow = 'hidden';
    heroEl.innerHTML = `
      ${p.image_url ? `
        <img src="${p.image_url}" alt="${safeName}" style="position:absolute; top:0; left:0; width:100%; height:100%; object-fit:cover; z-index:0;" onerror="this.remove()">
      ` : ''}
      <div class="detail-avatar" style="position:relative; z-index:0;">${p.emoji}</div>
      ${p.verified ? '<div style="position:absolute;top:14px;right:14px;background:#fff;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;color:#00897b;box-shadow:0 2px 8px rgba(0,0,0,0.12);z-index:2;">✔ Verified</div>' : ''}
    `;
  }

  // Detail Info
  const infoEl = document.getElementById('detailInfo');
  if (infoEl) {
    infoEl.innerHTML = `
      <h2>${safeName}</h2>
      <div class="d-role">${safeCat} · 📍 ${safeLocation} · By ${safeProvider}</div>
      <div class="detail-stats">
        <div class="d-stat"><div class="d-stat-num">⭐ ${p.rating}</div><div class="d-stat-lbl">Rating</div></div>
        <div class="d-stat"><div class="d-stat-num">${safeCat}</div><div class="d-stat-lbl">Category</div></div>
        <div class="d-stat"><div class="d-stat-num">${p.exp}</div><div class="d-stat-lbl">Experience</div></div>
        <div class="d-stat"><div class="d-stat-num">₹${Number(p.price) || 0}</div><div class="d-stat-lbl">Per Hour</div></div>
      </div>
      <p class="detail-about">${safeDesc}</p>
      <div class="detail-skills">
        <span class="detail-skill">🏷 ${safeCat}</span>
        <span class="detail-skill">📍 ${safeLocation}</span>
        <span class="detail-skill">👤 ${safeProvider}</span>
        ${p.verified ? '<span class="detail-skill">🛡 Verified</span>' : ''}
        ${typeof getTrustBadge === 'function' ? getTrustBadge(p.provider_id) : ''}
      </div>
      <div id="trustScoreCard" style="display:none;margin-top:16px;padding:18px;background:#fff8f5;border:1.5px solid var(--border);border-radius:var(--card-radius);"></div>
    `;
    if (typeof renderTrustScoreCard === 'function') renderTrustScoreCard(p.provider_id);
  }

  // Booking Card
  const bookingEl = document.getElementById('bookingCard');
  if (bookingEl) {
    const userAddr = (typeof currentProfile !== 'undefined' && currentProfile?.address) ? currentProfile.address : '';
    const safeUserAddr = typeof escapeHTML === 'function' ? escapeHTML(userAddr) : userAddr;
    bookingEl.innerHTML = `
      <h3>${safeName}</h3>
      <div style="font-size:13px; color:var(--text-muted); margin:4px 0 10px;">By <strong>${safeProvider}</strong> · 📍 ${safeLocation}</div>
      <div class="booking-price">₹${Number(p.price) || 0} <span>/ hour</span></div>
      <div class="form-group">
        <label class="form-label">📅 Booking Date</label>
        <input type="date" class="form-input" id="bookDate" min="${new Date().toISOString().split('T')[0]}" required onchange="task10UpdateDetailSlots('${p.provider_id}', this.value)">
      </div>
      <div class="form-group">
        <label class="form-label">⏰ Preferred Time Slot</label>
        <select class="form-input" id="bookTime" required>
          <option value="8:00 AM – 10:00 AM">8:00 AM – 10:00 AM</option>
          <option value="10:00 AM – 12:00 PM">10:00 AM – 12:00 PM</option>
          <option value="2:00 PM – 4:00 PM">2:00 PM – 4:00 PM</option>
          <option value="4:00 PM – 6:00 PM">4:00 PM – 6:00 PM</option>
          <option value="6:00 PM – 8:00 PM">6:00 PM – 8:00 PM</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">📍 Service Address</label>
        <input type="text" class="form-input" id="bookAddress" placeholder="Enter full address for service" value="${safeUserAddr}" required>
      </div>
      <div class="form-group">
        <label class="form-label">💳 Payment Option</label>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:6px;">
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer;">
            <input type="radio" name="bookPaymentMethod" value="pay_now" checked style="accent-color:var(--primary);">
            <span>⚡ <strong>Pay now (demo)</strong> – Instant simulated checkout</span>
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:13px; cursor:pointer;">
            <input type="radio" name="bookPaymentMethod" value="pay_after_service" style="accent-color:var(--primary);">
            <span>💵 <strong>Pay after service</strong> – Cash/UPI after helper completes work</span>
          </label>
        </div>
      </div>
      <div id="detailSlotNotice" style="display:none;font-size:12px;color:#e65100;margin-bottom:8px;font-weight:600;"></div>
      <button class="book-btn" id="confirmBookingBtn" onclick="submitBooking('${p.id}')">⚡ Confirm Booking</button>
      <button class="add-cart-btn" onclick="addToCart('${p.id}')">🛒 Add to Cart</button>
    `;
  }

  // Live Reviews from Supabase
  if (typeof renderDetailReviews === 'function') {
    renderDetailReviews(p.provider_id, p.provider_name);
  }

  // Task 9: recurring-booking UI on the booking card
  if (typeof fetchAllPackagesAndAddons === 'function') {
    fetchAllPackagesAndAddons().then(() => {
      if (typeof task10RenderPackageSelector === 'function') task10RenderPackageSelector(p);
      if (typeof task10UpdateDetailSlots === 'function') task10UpdateDetailSlots(p.provider_id, document.getElementById('bookDate')?.value || '');
    }).catch(() => {});
  }
  if (typeof task9EnhanceDetail === 'function') task9EnhanceDetail(p);
  // Task 9: also-booked / similar services section
  if (typeof task9RenderAlsoBooked === 'function') task9RenderAlsoBooked(p.id, p.category, p.provider_id);

  navigate('detail');
}
var viewDetail = openDetail; // Backward-compatibility alias

// ───────── Cart Operations (UUID Compatible) ─────────
function addToCart(id) {
  const p = servicesList.find(x => String(x.id) === String(id));
  if (!p) return;

  if (cart.find(c => String(c.id) === String(id))) {
    showToast('ℹ️', `${p.service_name} already in cart!`);
    return;
  }

  cart.push({ ...p, packageId: (typeof detailPackageSelection!=='undefined'&&detailPackageSelection&&detailPackageSelection.serviceId===p.id)?detailPackageSelection.packageId||null:null, addonIds: (typeof detailPackageSelection!=='undefined'&&detailPackageSelection&&detailPackageSelection.serviceId===p.id)?[...(detailPackageSelection.addonIds||[])]:[] });
  updateCartBadge();
  showToast('✅', `${p.service_name} added to cart!`);
}

function removeFromCart(id) {
  cart = cart.filter(c => String(c.id) !== String(id));
  updateCartBadge();
  renderCart();
  showToast('🗑️', 'Removed from cart');
}

function renderCart() {
  const el = document.getElementById('cartContent');
  if (!el) return;

  if (cart.length === 0) {
    el.innerHTML = `
      <div class="empty-cart">
        <div class="empty-icon">🛒</div>
        <h3 style="font-family:'Playfair Display',serif;font-size:22px;font-weight:800;color:var(--text);margin-bottom:8px;">Your cart is feeling light</h3>
        <p style="font-size:15px;margin-bottom:20px;">No services added yet — browse our verified helpers and add a few favourites to get started.</p>
        <button class="btn-primary" onclick="navigate('browse')" style="margin:0 auto;display:flex;">🔍 Browse Services</button>
      </div>
    `;
    return;
  }

  const total = cart.reduce((s, p) => s + p.price, 0);

  el.innerHTML = `
    <div class="cart-layout">
      <div>
        ${cart.map(p => {
          const safeCartName = typeof escapeHTML === 'function' ? escapeHTML(p.service_name || p.name || '') : (p.service_name || p.name || '');
          const safeCartProv = typeof escapeHTML === 'function' ? escapeHTML(p.provider_name || '') : (p.provider_name || '');
          const safeCartLoc = typeof escapeHTML === 'function' ? escapeHTML(p.location || '') : (p.location || '');
          return `
          <div class="cart-item">
            <div class="cart-item-avatar" style="background:${p.bg}; position:relative; overflow:hidden;">
              ${p.image_url ? `
                <img src="${p.image_url}" alt="${safeCartName}" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;" onerror="this.remove()">
              ` : ''}
              <span style="position:relative; z-index:0;">${p.emoji}</span>
            </div>
            <div>
              <div class="cart-item-name">${safeCartName}</div>
              <div class="cart-item-role">${safeCartProv ? 'By ' + safeCartProv + ' · ' : ''}${safeCartLoc}</div>
              <div class="cart-item-price">₹${Number(p.price) || 0}/hr</div>
            </div>
            <button class="cart-remove" onclick="removeFromCart('${p.id}')">🗑️</button>
          </div>
        `;
        }).join('')}
      </div>
      <div>
        <div class="cart-summary">
          <h3>Order Summary</h3>
          <div class="summary-row"><span>Services (${cart.length})</span><span>₹${total}</span></div>
          <div class="summary-row"><span>Platform Fee</span><span>₹${Math.round(total * 0.05)}</span></div>
          <div class="summary-row"><span>GST (18%)</span><span>₹${Math.round(total * 0.18)}</span></div>
          <div class="summary-row total"><span>Total</span><span>₹${Math.round(total * 1.23)}</span></div>
          <button class="checkout-btn" onclick="navigate('checkout')">Proceed to Checkout →</button>
        </div>
      </div>
    </div>
  `;
}

// ───────── Search & Filter Handlers ─────────
function handleSearch(val) {
  searchQuery = val || '';

  // Synchronise both search inputs (sidebar & mobile)
  const s1 = document.getElementById('sidebarSearch');
  const s2 = document.getElementById('mobileSearch');
  if (s1 && s1.value !== val) s1.value = val;
  if (s2 && s2.value !== val) s2.value = val;

  if (val && val.length > 0 && currentPage !== 'browse') {
    navigate('browse');
  }

  renderBrowseGrid();
}

function filterByCategory(cat, el) {
  currentCategory = cat;

  // Update active state in sidebar chips
  document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
  if (el) {
    el.classList.add('active');
  } else {
    document.querySelectorAll('.category-chip').forEach(c => {
      if (c.dataset.cat === cat) c.classList.add('active');
    });
  }

  renderBrowseFilters();
  renderBrowseGrid();

  if (currentPage !== 'browse') {
    navigate('browse');
  }
}

function clearAllFilters() {
  currentCategory = 'All';
  searchQuery = '';

  const s1 = document.getElementById('sidebarSearch');
  const s2 = document.getElementById('mobileSearch');
  if (s1) s1.value = '';
  if (s2) s2.value = '';

  document.querySelectorAll('.category-chip').forEach(c => {
    c.classList.toggle('active', c.dataset.cat === 'All');
  });

  renderBrowseFilters();
  renderBrowseGrid();
  showToast('✨', 'Filters cleared');
}

function cycleSearchCategory() {
  const cats = ['All', ...getDynamicCategories().map(c => c.name)];
  if (typeof searchCategoryIndex === 'undefined') {
    window.searchCategoryIndex = 0;
  }
  searchCategoryIndex = (searchCategoryIndex + 1) % cats.length;
  const cat = cats[searchCategoryIndex];
  const btn = document.getElementById('searchCatBtn');
  if (btn) btn.textContent = cat === 'All' ? 'All' : cat.split(' ')[0];
  filterByCategory(cat, null);
}

// ───────── Category Helpers ─────────
function getDynamicCategories() {
  const baseList = ['Cleaning', 'Cooking', 'Childcare', 'Elderly Care', 'Tutoring', 'Beauty', 'Yoga'];

  // Calculate live count from servicesList
  const counts = {};
  servicesList.forEach(s => {
    counts[s.category] = (counts[s.category] || 0) + 1;
  });

  // Include any new categories present in the database
  Object.keys(counts).forEach(cat => {
    if (!baseList.includes(cat)) {
      baseList.push(cat);
    }
  });

  return baseList.map(name => {
    const meta = CATEGORY_META[name] || { emoji: '🌸', bg: 'linear-gradient(135deg,#fce4ec,#f8bbd0)' };
    return {
      name,
      emoji: meta.emoji,
      count: counts[name] || 0
    };
  });
}

function updateSidebarCategories() {
  const container = document.querySelector('.sidebar-categories');
  if (!container) return;

  const cats = getDynamicCategories();
  const totalCount = servicesList.length;

  container.innerHTML = `
    <div class="nav-section-title">Categories</div>
    <div class="category-chip ${currentCategory === 'All' ? 'active' : ''}" data-cat="All" onclick="filterByCategory('All', this)">
      <span class="cat-emoji">✨</span> All Services <span class="cat-count">${totalCount}</span>
    </div>
    ${cats.map(c => `
      <div class="category-chip ${currentCategory === c.name ? 'active' : ''}" data-cat="${c.name}" onclick="filterByCategory('${c.name}', this)">
        <span class="cat-emoji">${c.emoji}</span> ${c.name} <span class="cat-count">${c.count}</span>
      </div>
    `).join('')}
  `;
}

// =============================================================
// Sakhi — Landing Page Module
// =============================================================
// Live data for the logged-out landing page: stats strip,
// featured providers, categories and testimonials.
// =============================================================

function renderLandingStatic() {
  // Category cards (static list, counts filled by live data if available)
  const grid = document.getElementById('lpCatGrid');
  if (!grid) return;
  const cats = getDynamicCategories();
  grid.innerHTML = cats.map(c => `
    <div class="lp-cat-card lp-reveal" role="button" tabindex="0"
         onclick="lpGoCategory('${c.name}')"
         onkeydown="if(event.key==='Enter'||event.key===' ') { event.preventDefault(); lpGoCategory('${c.name}'); }">
      <span class="cat-emoji">${c.emoji}</span>
      <span class="lp-cat-name">${c.name}</span>
      <span class="lp-cat-count">${c.count} service${c.count !== 1 ? 's' : ''}</span>
    </div>
  `).join('');
}

function lpGoCategory(cat) {
  filterByCategory(cat, null); // navigates to browse internally
}

function initLandingReveal() {
  if (typeof IntersectionObserver === 'undefined') {
    document.querySelectorAll('.lp-reveal').forEach(el => el.classList.add('lp-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('lp-visible'); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll('.lp-reveal').forEach(el => io.observe(el));
}

// Pure formatter (unit-testable): returns stats-strip HTML or null
// when there is no data at all.
function formatLandingStats({ services, providers, reviews, avg }) {
  if (!services && !providers && !reviews) return null;
  const svc = services || 0, prov = providers || 0, rev = reviews || 0;
  if (svc === 0 && prov === 0 && rev === 0) return null;
  return `
    <div class="lp-stat"><div class="lp-stat-num">${svc}+</div><div class="lp-stat-lbl">Services</div></div>
    <div class="lp-stat"><div class="lp-stat-num">${prov}+</div><div class="lp-stat-lbl">Providers</div></div>
    <div class="lp-stat"><div class="lp-stat-num">${rev}+</div><div class="lp-stat-lbl">Reviews</div></div>
    <div class="lp-stat"><div class="lp-stat-num">${avg !== null && avg !== undefined ? Number(avg).toFixed(1) + ' ⭐' : '—'}</div><div class="lp-stat-lbl">Avg Rating</div></div>
  `;
}

// ───────── Live stats strip ─────────
async function fetchLandingStats() {
  const strip = document.getElementById('lpStatsStrip');
  if (!strip || !sbReady()) { if (strip) strip.style.display = 'none'; return; }
  try {
    const [svcRes, provRes, revCountRes, revRatingsRes] = await Promise.all([
      sbClient.from('services').select('id', { count: 'exact', head: true }).eq('is_active', true),
      sbClient.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'provider'),
      sbClient.from('reviews').select('id', { count: 'exact', head: true }),
      sbClient.from('reviews').select('rating').limit(1000)
    ]);
    if (svcRes.error || provRes.error || revCountRes.error) throw new Error('stats query failed');

    const svcCount = svcRes.count || 0;
    const provCount = provRes.count || 0;
    const revCount = revCountRes.count || 0;
    const ratings = (revRatingsRes.data || []).map(r => Number(r.rating)).filter(n => n >= 1 && n <= 5);
    const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length) : null;

    const html = formatLandingStats({ services: svcCount, providers: provCount, reviews: revCount, avg });
    if (!html) { strip.style.display = 'none'; return; }
    strip.innerHTML = html;
    strip.style.display = 'flex';
  } catch (e) {
    console.warn('[Sakhi] Landing stats unavailable:', e);
    strip.style.display = 'none';
  }
}

// ───────── Featured providers ─────────
function renderLandingFeatured() {
  const el = document.getElementById('lpFeaturedGrid');
  if (!el) return;

  if (servicesLoading) {
    el.innerHTML = new Array(4).fill(0).map(skeletonCardHtml).join('');
    return;
  }
  if (servicesError || servicesList.length === 0) {
    const section = document.getElementById('lp-services');
    if (section) section.style.display = 'none';
    return;
  }

  const active = servicesList.filter(s => s.is_active !== false);
  const rated = p => {
    const info = (typeof getProviderRatingInfo === 'function') ? getProviderRatingInfo(p.provider_id) : null;
    return info && info.hasReviews ? parseFloat(info.average) : 0;
  };
  const top = [...active].sort((a, b) =>
    (Number(b.verified) - Number(a.verified)) || (rated(b) - rated(a))
  ).slice(0, 6);

  el.innerHTML = top.map(providerCard).join('');
}

// Pure formatter (unit-testable): one testimonial card, all text escaped.
function formatTestimonialCard(r, serviceName) {
  const rawName = r.customer?.full_name || 'Sakhi Customer';
  const firstName = escapeHTML(rawName.split(' ')[0]);
  const comment = r.comment ? escapeHTML(r.comment) : 'Left a rating without a written review.';
  const svcName = serviceName ? escapeHTML(serviceName) : 'a Sakhi service';
  const provName = r.provider?.full_name ? escapeHTML(r.provider.full_name.split(' ')[0]) : '';
  const stars = '⭐'.repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)));
  return `
    <div class="lp-testi-card lp-reveal">
      <div class="lp-testi-stars">${stars}</div>
      <p class="lp-testi-text">"${comment}"</p>
      <div class="lp-testi-who">
        <div class="lp-testi-avatar">👩</div>
        <div>
          <div class="lp-testi-name">${firstName}</div>
          <div class="lp-testi-sub">${provName ? 'Reviewed ' + provName + "'s " + svcName : 'Reviewed ' + svcName}</div>
        </div>
      </div>
    </div>
  `;
}

// ───────── Testimonials ─────────
async function fetchLandingTestimonials() {
  const section = document.getElementById('lp-testi');
  const grid = document.getElementById('lpTestiGrid');
  if (!section || !grid) return;
  if (!sbReady()) { section.style.display = 'none'; return; }

  try {
    const { data: reviews, error } = await sbClient
      .from('reviews')
      .select('provider_id, rating, comment, created_at, customer:customer_id(full_name), provider:provider_id(full_name)')
      .order('created_at', { ascending: false })
      .limit(3);
    if (error) throw error;
    const list = reviews || [];
    if (list.length === 0) { section.style.display = 'none'; return; }

    // Fetch one active service name per provider for context
    const pids = [...new Set(list.map(r => r.provider_id).filter(Boolean))];
    let serviceByProvider = {};
    if (pids.length) {
      const { data: svcs } = await sbClient
        .from('services')
        .select('provider_id, service_name')
        .in('provider_id', pids)
        .eq('is_active', true);
      (svcs || []).forEach(s => { if (!serviceByProvider[s.provider_id]) serviceByProvider[s.provider_id] = s.service_name; });
    }

    grid.innerHTML = list.map(r => formatTestimonialCard(r, serviceByProvider[r.provider_id])).join('');
    section.style.display = 'block';
    if (typeof initLandingReveal === 'function') initLandingReveal();
  } catch (e) {
    console.warn('[Sakhi] Landing testimonials unavailable:', e);
    section.style.display = 'none';
  }
}

async function fetchLandingData() {
  renderLandingStatic();
  renderLandingFeatured();
  fetchLandingStats();
  fetchLandingTestimonials();
  // Re-render featured once services finish loading
  if (servicesLoading) {
    const check = setInterval(() => {
      if (!servicesLoading) {
        clearInterval(check);
        renderLandingFeatured();
      }
    }, 400);
    setTimeout(() => clearInterval(check), 15000);
  }
}

// ───────── Provider Service Management (Feature 1) ─────────
function openServiceModal(serviceId = null) {
  if (!currentUser) {
    showToast('🔑', 'Please sign in to manage services.');
    navigate('login');
    return;
  }

  const modal = document.getElementById('serviceModal');
  const titleEl = document.getElementById('serviceModalTitle');
  const editIdInput = document.getElementById('serviceEditId');
  const titleInput = document.getElementById('serviceTitleInput');
  const catSelect = document.getElementById('serviceCategorySelect');
  const descInput = document.getElementById('serviceDescriptionInput');
  const priceInput = document.getElementById('servicePriceInput');
  const locInput = document.getElementById('serviceLocationInput');
  const skillsInput = document.getElementById('serviceSkillsInput');
  const imgInput = document.getElementById('serviceImageInput');
  const activeInput = document.getElementById('serviceActiveInput');

  if (!modal) return;

  if (serviceId) {
    // Edit mode
    const s = servicesList.find(x => String(x.id) === String(serviceId));
    if (!s) {
      showToast('⚠️', 'Service not found.');
      return;
    }
    if (titleEl) titleEl.textContent = 'Edit Service';
    if (editIdInput) editIdInput.value = s.id;
    if (titleInput) titleInput.value = s.service_name || s.name || '';
    if (catSelect) catSelect.value = s.category || 'Cleaning';
    if (descInput) descInput.value = s.description || '';
    if (priceInput) priceInput.value = s.price || '';
    if (locInput) locInput.value = s.location || '';
    if (skillsInput) skillsInput.value = s.raw_skills || (Array.isArray(s.skills) ? s.skills.join(', ') : '');
    if (imgInput) imgInput.value = s.image_url || '';
    if (activeInput) activeInput.checked = s.is_active !== false;
  } else {
    // Add mode
    if (titleEl) titleEl.textContent = 'Add New Service';
    if (editIdInput) editIdInput.value = '';
    if (titleInput) titleInput.value = '';
    if (catSelect) catSelect.value = 'Cleaning';
    if (descInput) descInput.value = '';
    if (priceInput) priceInput.value = '';
    if (locInput) {
      locInput.value = (typeof currentProfile !== 'undefined' && currentProfile?.address) ? currentProfile.address : 'Bengaluru';
    }
    if (skillsInput) skillsInput.value = '';
    if (imgInput) imgInput.value = '';
    if (activeInput) activeInput.checked = true;
  }

  modal.style.display = 'flex';
}

function closeServiceModal() {
  const modal = document.getElementById('serviceModal');
  if (modal) modal.style.display = 'none';
}

async function handleSaveService(event) {
  if (event && event.preventDefault) event.preventDefault();

  if (!currentUser) {
    showToast('🔑', 'Please sign in first.');
    navigate('login');
    return;
  }
  if (!sbReady()) return;

  const editId = document.getElementById('serviceEditId')?.value?.trim();
  const serviceName = document.getElementById('serviceTitleInput')?.value?.trim();
  const category = document.getElementById('serviceCategorySelect')?.value?.trim();
  const description = document.getElementById('serviceDescriptionInput')?.value?.trim();
  const priceVal = parseFloat(document.getElementById('servicePriceInput')?.value);
  const location = document.getElementById('serviceLocationInput')?.value?.trim();
  const skills = document.getElementById('serviceSkillsInput')?.value?.trim() || null;
  const imageUrl = document.getElementById('serviceImageInput')?.value?.trim() || null;
  const isActive = document.getElementById('serviceActiveInput')?.checked ?? true;

  if (!serviceName) {
    showToast('⚠️', 'Please enter a service title.');
    return;
  }
  if (!category) {
    showToast('⚠️', 'Please select a category.');
    return;
  }
  if (!description) {
    showToast('⚠️', 'Please enter a service description.');
    return;
  }
  if (isNaN(priceVal) || priceVal <= 0) {
    showToast('⚠️', 'Please enter a valid price greater than 0.');
    return;
  }
  if (!location) {
    showToast('⚠️', 'Please enter a location.');
    return;
  }

  const saveBtn = document.getElementById('saveServiceBtn');
  const origBtnText = saveBtn ? saveBtn.textContent : '';
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
  }

  try {
    const payload = {
      service_name: serviceName,
      category: category,
      description: description,
      price: priceVal,
      location: location,
      skills: skills,
      image_url: imageUrl,
      is_active: isActive
    };

    if (editId) {
      // Update existing
      const { error } = await sbClient
        .from('services')
        .update(payload)
        .eq('id', editId)
        .eq('provider_id', currentUser.id);

      if (error) throw error;
      showToast('✅', 'Service updated successfully!');
    } else {
      // Insert new
      payload.provider_id = currentUser.id;
      const { error } = await sbClient
        .from('services')
        .insert(payload);

      if (error) throw error;
      showToast('🎉', 'New service listed successfully!');
    }

    closeServiceModal();
    await fetchServices();
    if (currentPage === 'profile' && typeof renderProfilePage === 'function') {
      renderProfilePage();
    }
  } catch (err) {
    console.error('Error saving service:', err);
    showToast('❌', err.message || 'Failed to save service.');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = origBtnText;
    }
  }
}

async function toggleServiceStatus(serviceId, newStatus) {
  if (!currentUser || !sbReady()) return;

  const actionName = newStatus ? 'activate' : 'deactivate';
  if (!confirm(`Are you sure you want to ${actionName} this service?`)) return;

  try {
    const { error } = await sbClient
      .from('services')
      .update({ is_active: !!newStatus })
      .eq('id', serviceId)
      .eq('provider_id', currentUser.id);

    if (error) throw error;
    showToast('✅', `Service ${newStatus ? 'activated' : 'deactivated'}!`);
    await fetchServices();
    if (currentPage === 'profile' && typeof renderProfilePage === 'function') {
      renderProfilePage();
    }
  } catch (err) {
    console.error('Error toggling service status:', err);
    showToast('❌', err.message || 'Failed to update service status.');
  }
}

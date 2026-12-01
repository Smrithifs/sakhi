// =============================================================
// Sakhi — Booking System Module (Task 3)
// =============================================================
// Manages customer bookings and provider booking dashboard.
// Depends on: js/supabase-config.js, js/auth.js, js/services.js
// =============================================================

// ───────── State ─────────
var userBookings = [];
var bookingsLoading = false;
var bookingsFilter = 'all'; // 'all', 'pending', 'confirmed', 'completed', 'cancelled'

// ───────── Booking Insertion Helper (Shared by Single & Cart Checkout) ─────────
const SLOT_CONFLICT_MESSAGE = 'That slot is already booked, please pick another time.';

// True when the error is the DB unique-index violation on
// (provider_id, booking_date, booking_time) for active bookings.
function isSlotConflictError(err) {
  if (!err) return false;
  const text = `${err.code || ''} ${err.message || ''} ${err.details || ''} ${err.hint || ''}`;
  return err.code === '23505' || /duplicate key|no_double_booking/i.test(text);
}

function friendlyBookingError(err) {
  if (isSlotConflictError(err)) return SLOT_CONFLICT_MESSAGE;
  const m = (err && err.message) || '';
  if (/timeout|abort/i.test(m)) return 'That took too long. Please check your connection and try again.';
  return m || 'Failed to submit booking.';
}

async function insertBookingRecord({ serviceId, bookingDate, bookingTime, address, paymentMethod = 'pay_now', paymentStatus = 'paid', recurrence = null, packageId = null, addonIds = [] }) {
  if (!currentUser) throw new Error('Please sign in to book a service.');
  if (!sbReady()) throw new Error('Cannot connect to the server. Please refresh.');

  const userRole = currentProfile?.role || 'customer';
  if (userRole === 'provider') throw new Error('Providers cannot book services. Please use a customer account.');

  const todayStr = new Date().toISOString().split('T')[0];
  if (!bookingDate || bookingDate < todayStr) throw new Error('Booking date must be today or a future date.');
  if (!bookingTime) throw new Error('Please select a preferred time slot.');
  if (!address || !address.trim()) throw new Error('Please provide a valid service address.');

  // Fetch actual service row from Supabase to guarantee active status and provider ID
  const { data: service, error: sErr } = await sbClient
    .from('services')
    .select('id, provider_id, service_name, price, is_active')
    .eq('id', serviceId)
    .single();

  if (sErr || !service) throw new Error(`Service (${serviceId}) not found.`);
  if (!service.is_active) throw new Error(`"${service.service_name}" is currently deactivated/unavailable.`);

  // Friendly pre-check for slot conflicts — the partial unique index
  // idx_bookings_no_double_booking on bookings is the real enforcement.
  const { data: conflicts } = await sbClient
    .from('bookings')
    .select('id')
    .eq('provider_id', service.provider_id)
    .eq('booking_date', bookingDate)
    .eq('booking_time', bookingTime)
    .in('status', ['pending', 'confirmed'])
    .limit(1);
  if (conflicts && conflicts.length > 0) {
    throw new Error(SLOT_CONFLICT_MESSAGE);
  }

  // Insert real booking record into Supabase
  // Price and trigger validation run on the DB side
  const { data: newBooking, error: bErr } = await sbClient
    .from('bookings')
    .insert({
      customer_id: currentUser.id,
      provider_id: service.provider_id,
      service_id: service.id,
      booking_date: bookingDate,
      booking_time: bookingTime,
      address: address.trim(),
      total_price: Number(service.price),
      status: 'pending',
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      ...(packageId ? { package_id: packageId } : {}),
      ...(addonIds && addonIds.length ? { addon_ids: addonIds } : {}),
      ...(recurrence ? {
        recurrence_group_id: recurrence.groupId,
        recurrence_index: recurrence.index,
        recurrence_total: recurrence.total
      } : {})
    })
    .select()
    .single();

  if (bErr) throw new Error(friendlyBookingError(bErr));
  return newBooking;
}

// ───────── Demo Payment Modal Trigger ─────────
let pendingPaymentResolver = null;

function promptDemoPayment(amount, details) {
  return new Promise((resolve) => {
    const modal = document.getElementById('demoPaymentModal');
    const amtEl = document.getElementById('demoPaymentAmount');
    const detEl = document.getElementById('demoPaymentDetails');
    const confirmBtn = document.getElementById('confirmDemoPayBtn');

    if (!modal) {
      resolve(true);
      return;
    }

    if (amtEl) amtEl.textContent = `₹${amount}`;
    if (detEl) detEl.textContent = details || 'Service Booking';

    pendingPaymentResolver = resolve;
    modal.style.display = 'flex';

    if (confirmBtn) {
      confirmBtn.onclick = () => {
        modal.style.display = 'none';
        if (pendingPaymentResolver) {
          const res = pendingPaymentResolver;
          pendingPaymentResolver = null;
          res(true);
        }
      };
    }
  });
}

function closeDemoPaymentModal() {
  const modal = document.getElementById('demoPaymentModal');
  if (modal) modal.style.display = 'none';
  if (pendingPaymentResolver) {
    const res = pendingPaymentResolver;
    pendingPaymentResolver = null;
    res(false);
  }
}

// ───────── Customer Booking Submission (Single Service) ─────────
async function submitBooking(serviceId) {
  if (!currentUser) {
    showToast('🔑', 'Please sign in to book a service.');
    navigate('login');
    return;
  }

  const userRole = currentProfile?.role || 'customer';
  if (userRole === 'provider') {
    showToast('⚠️', 'Service providers cannot book services. Please use a customer account.');
    return;
  }

  const dateInput = document.getElementById('bookDate');
  const timeSelect = document.getElementById('bookTime');
  const addrInput = document.getElementById('bookAddress');
  const payMethodInput = document.querySelector('input[name="bookPaymentMethod"]:checked');

  const bookingDate = dateInput ? dateInput.value.trim() : '';
  const bookingTime = timeSelect ? timeSelect.value.trim() : '';
  const address = addrInput ? addrInput.value.trim() : '';
  const paymentMethod = payMethodInput ? payMethodInput.value : 'pay_now';

  const todayStr = new Date().toISOString().split('T')[0];
  if (!bookingDate) {
    showToast('⚠️', 'Please select a booking date.');
    if (dateInput?.focus) dateInput.focus();
    return;
  }
  if (bookingDate < todayStr) {
    showToast('⚠️', 'Booking date cannot be in the past.');
    if (dateInput?.focus) dateInput.focus();
    return;
  }
  if (!bookingTime) {
    showToast('⚠️', 'Please select a preferred time slot.');
    if (timeSelect?.focus) timeSelect.focus();
    return;
  }
  if (!address) {
    showToast('⚠️', 'Please enter your service address.');
    if (addrInput?.focus) addrInput.focus();
    return;
  }

  const sItem = servicesList.find(x => String(x.id) === String(serviceId));
  const sPrice = sItem ? sItem.price : 0;
  const sName = sItem ? sItem.service_name : 'Service Booking';

  let paymentStatus = 'unpaid';
  if (paymentMethod === 'pay_now') {
    const paid = await promptDemoPayment(sPrice, sName);
    if (!paid) {
      showToast('ℹ️', 'Payment was cancelled. Booking not created.');
      return;
    }
    paymentStatus = 'paid';
  }

  const btn = document.getElementById('confirmBookingBtn');
  const originalBtnText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Verifying & Booking…';
  }

  try {
    await insertBookingRecord({
      serviceId,
      bookingDate,
      bookingTime,
      address,
      paymentMethod,
      paymentStatus
    });

    showToast('🎉', 'Booking requested! Waiting for provider confirmation.');
    navigate('bookings');
  } catch (err) {
    console.error('Booking submission error:', err);
    const isConflict = isSlotConflictError(err) || (err && err.message === SLOT_CONFLICT_MESSAGE);
    showToast(isConflict ? '⚠️' : '❌', friendlyBookingError(err));
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = originalBtnText;
    }
  }
}

// ───────── Fetch Bookings from Supabase ─────────
async function fetchBookings() {
  if (!currentUser) return;
  if (!sbReady()) { bookingsLoading = false; renderBookingsPage(); return; }

  bookingsLoading = true;
  renderBookingsPage();

  const userRole = currentProfile?.role || 'customer';

  try {
    if (userRole === 'provider') {
      // Fetch incoming bookings for this provider
      const { data, error } = await sbClient
        .from('bookings')
        .select(`
          id,
          customer_id,
          provider_id,
          service_id,
          booking_date,
          booking_time,
          address,
          total_price,
          status,
          payment_method,
          payment_status,
          arrived_at,
          finished_at,
          recurrence_group_id,
          recurrence_index,
          recurrence_total,
          price_breakdown,
          platform_fee,
          fee_pct,
          commission_pct,
          commission_amount,
          provider_net,
          customer_total,
          created_at,
          services:service_id (
            service_name,
            category,
            image_url
          ),
          customer:customer_id (
            full_name,
            phone
          )
        `)
        .eq('provider_id', currentUser.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      userBookings = data || [];
      if (typeof fetchCustomerReviews === 'function') {
        await fetchCustomerReviews();
      }
    } else {
      // Fetch bookings created by this customer
      const { data, error } = await sbClient
        .from('bookings')
        .select(`
          id,
          customer_id,
          provider_id,
          service_id,
          booking_date,
          booking_time,
          address,
          total_price,
          status,
          payment_method,
          payment_status,
          arrived_at,
          finished_at,
          recurrence_group_id,
          recurrence_index,
          recurrence_total,
          price_breakdown,
          platform_fee,
          fee_pct,
          commission_pct,
          commission_amount,
          provider_net,
          customer_total,
          created_at,
          services:service_id (
            service_name,
            category,
            image_url
          ),
          provider:provider_id (
            full_name,
            phone
          )
        `)
        .eq('customer_id', currentUser.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      userBookings = data || [];
      if (typeof fetchCustomerReviews === 'function') {
        await fetchCustomerReviews();
      }
    }

    bookingsLoading = false;
  } catch (err) {
    console.error('Error fetching bookings:', err);
    bookingsLoading = false;
  }

  // Update profile quick stat if element exists
  const statEl = document.getElementById('profileBookingsCount');
  if (statEl) {
    statEl.textContent = `${userBookings.length} Booking${userBookings.length !== 1 ? 's' : ''}`;
  }

  renderBookingsPage();
}

// ───────── Status Update Operations ─────────

// Customer or Provider cancel
async function cancelBooking(bookingId) {
  if (!sbReady()) return;
  if (!confirm('Are you sure you want to cancel this booking?')) return;

  const { error } = await sbClient
    .from('bookings')
    .update({ status: 'cancelled' })
    .eq('id', bookingId);

  if (error) {
    showToast('❌', error.message || 'Could not cancel booking.');
    return;
  }

  showToast('🗑️', 'Booking cancelled.');
  fetchBookings();
}

// Provider accepts/confirms pending booking
async function confirmBooking(bookingId) {
  if (!sbReady()) return;
  const { error } = await sbClient
    .from('bookings')
    .update({ status: 'confirmed' })
    .eq('id', bookingId);

  if (error) {
    showToast('❌', error.message || 'Could not confirm booking.');
    return;
  }

  showToast('✅', 'Booking confirmed!');
  fetchBookings();
}

// Provider marks confirmed booking as completed
async function completeBooking(bookingId) {
  if (!sbReady()) return;
  if (!confirm('Mark this service booking as successfully completed?')) return;

  const { error } = await sbClient
    .from('bookings')
    .update({ status: 'completed' })
    .eq('id', bookingId);

  if (error) {
    showToast('❌', error.message || 'Could not update status.');
    return;
  }

  showToast('🎉', 'Service marked as completed!');
  fetchBookings();
}

// Provider marks payment received on completed unpaid bookings
async function markPaymentReceived(bookingId) {
  if (!sbReady()) return;
  if (!confirm('Confirm that you have received payment from the customer?')) return;

  try {
    const { error } = await sbClient
      .from('bookings')
      .update({ payment_status: 'paid' })
      .eq('id', bookingId)
      .eq('provider_id', currentUser.id);

    if (error) throw error;
    showToast('💰', 'Payment status updated to Paid!');
    fetchBookings();
  } catch (err) {
    console.error('Error marking payment received:', err);
    showToast('❌', err.message || 'Failed to update payment status.');
  }
}

// ───────── Render Bookings Page UI ─────────
function setBookingsFilter(filter) {
  bookingsFilter = filter;
  renderBookingsPage();
}

function renderBookingsPage() {
  const container = document.getElementById('bookingsContent');
  if (!container) return;

  if (!currentUser) {
    container.innerHTML = `
      <div style="text-align:center;padding:60px 20px;">
        <div style="font-size:70px;margin-bottom:16px;">🔒</div>
        <h2 class="section-title" style="margin-bottom:8px;">Sign In <span>Required</span></h2>
        <p style="color:var(--text-muted);font-size:15px;margin-bottom:24px;">Please sign in to view your bookings.</p>
        <button class="btn-primary" onclick="navigate('login')" style="margin:0 auto;display:inline-flex;">🔑 Sign In</button>
      </div>
    `;
    return;
  }

  const userRole = currentProfile?.role || 'customer';
  const isProvider = userRole === 'provider';
  const pageTitle = isProvider ? 'Incoming Bookings' : 'My Bookings';
  const pageSubtitle = isProvider
    ? 'Manage booking requests from customers across your helper network.'
    : 'Track your scheduled home helper appointments and service status.';

  if (bookingsLoading) {
    const skelBooking = `
      <div class="skel-booking">
        <div class="skel-line" style="width:28%;"></div>
        <div class="skel-line" style="width:55%;"></div>
        <div class="skel-line skel-thin" style="width:80%;"></div>
        <div class="skel-line skel-thin" style="width:65%;"></div>
      </div>
    `;
    container.innerHTML = `
      <div style="margin-bottom: 24px;">
        <h2 class="section-title" style="font-size:26px;">${isProvider ? '🔧 ' : '📋 '}${pageTitle}</h2>
        <p style="color:var(--text-muted);font-size:14px;margin-top:4px;">${pageSubtitle}</p>
      </div>
      <div style="display:flex; flex-direction:column; gap:16px;">
        ${new Array(4).fill(0).map(() => skelBooking).join('')}
      </div>
    `;
    return;
  }

  // Filter items
  let filtered = userBookings;
  if (bookingsFilter !== 'all') {
    filtered = userBookings.filter(b => b.status === bookingsFilter);
  }

  // Status Counts & Financial Metrics
  const counts = {
    all: userBookings.length,
    pending: userBookings.filter(b => b.status === 'pending').length,
    confirmed: userBookings.filter(b => b.status === 'confirmed').length,
    completed: userBookings.filter(b => b.status === 'completed').length,
    cancelled: userBookings.filter(b => b.status === 'cancelled').length
  };

  // Provider Stats Calculation (Feature 4)
  let providerStatsHTML = '';
  if (isProvider) {
    const completedBookings = userBookings.filter(b => b.status === 'completed');
    const totalEarnings = completedBookings.reduce((sum, b) => sum + (Number(b.total_price) || 0), 0);
    const pendingPayments = completedBookings
      .filter(b => b.payment_status === 'unpaid')
      .reduce((sum, b) => sum + (Number(b.total_price) || 0), 0);

    const activeListingsCount = (typeof servicesList !== 'undefined' && Array.isArray(servicesList))
      ? servicesList.filter(s => s.provider_id === currentUser.id && s.is_active !== false).length
      : 0;

    let ratingDisplay = 'New';
    let reviewCountDisplay = '0 reviews';
    if (typeof getProviderRatingInfo === 'function') {
      const rInfo = getProviderRatingInfo(currentUser.id);
      if (rInfo && rInfo.hasReviews) {
        ratingDisplay = `⭐ ${rInfo.average}`;
        reviewCountDisplay = `${rInfo.count} review${rInfo.count !== 1 ? 's' : ''}`;
      }
    }

    providerStatsHTML = `
      <!-- Provider Performance Dashboard Stats -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:12px; margin-bottom:24px;">
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase;">Total Bookings</div>
          <div style="font-size:22px; font-weight:800; color:var(--text); margin-top:4px;">${counts.all}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:#e65100; text-transform:uppercase;">Pending</div>
          <div style="font-size:22px; font-weight:800; color:#e65100; margin-top:4px;">${counts.pending}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:#2e7d32; text-transform:uppercase;">Confirmed</div>
          <div style="font-size:22px; font-weight:800; color:#2e7d32; margin-top:4px;">${counts.confirmed}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:#1565c0; text-transform:uppercase;">Completed</div>
          <div style="font-size:22px; font-weight:800; color:#1565c0; margin-top:4px;">${counts.completed}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:var(--primary); text-transform:uppercase;">Earnings</div>
          <div style="font-size:22px; font-weight:800; color:var(--primary); margin-top:4px;">₹${totalEarnings}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:#d84315; text-transform:uppercase;">Unpaid Due</div>
          <div style="font-size:22px; font-weight:800; color:#d84315; margin-top:4px;">₹${pendingPayments}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase;">Rating</div>
          <div style="font-size:20px; font-weight:800; color:var(--text); margin-top:4px;">${ratingDisplay}</div>
          <div style="font-size:10px; color:var(--text-muted);">${reviewCountDisplay}</div>
        </div>
        <div style="background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:16px; text-align:center; box-shadow:var(--shadow);">
          <div style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase;">Active Listings</div>
          <div style="font-size:22px; font-weight:800; color:var(--text); margin-top:4px;">${activeListingsCount}</div>
        </div>
      </div>
    `;
  }

  container.innerHTML = `
    <!-- Header -->
    <div style="margin-bottom: 24px;">
      <h2 class="section-title" style="font-size:26px;">${isProvider ? '🔧 ' : '📋 '}${pageTitle}</h2>
      <p style="color:var(--text-muted);font-size:14px;margin-top:4px;">${pageSubtitle}</p>
    </div>

    ${providerStatsHTML}

    <!-- Filter Bar -->
    <div style="display:flex; gap:8px; margin-bottom:22px; overflow-x:auto; padding-bottom:4px;">
      <button class="filter-chip ${bookingsFilter === 'all' ? 'active' : ''}" onclick="setBookingsFilter('all')">
        All (${counts.all})
      </button>
      <button class="filter-chip ${bookingsFilter === 'pending' ? 'active' : ''}" onclick="setBookingsFilter('pending')">
        ⏳ Pending (${counts.pending})
      </button>
      <button class="filter-chip ${bookingsFilter === 'confirmed' ? 'active' : ''}" onclick="setBookingsFilter('confirmed')">
        ✅ Confirmed (${counts.confirmed})
      </button>
      <button class="filter-chip ${bookingsFilter === 'completed' ? 'active' : ''}" onclick="setBookingsFilter('completed')">
        🎉 Completed (${counts.completed})
      </button>
      <button class="filter-chip ${bookingsFilter === 'cancelled' ? 'active' : ''}" onclick="setBookingsFilter('cancelled')">
        ❌ Cancelled (${counts.cancelled})
      </button>
    </div>

    <!-- Bookings List -->
    ${filtered.length === 0 ? `
      <div style="text-align:center;padding:50px 20px;background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);">
        <div style="font-size:50px;margin-bottom:12px;">${bookingsFilter === 'all' ? '📋' : ({ pending: '⏳', confirmed: '✅', completed: '🎉', cancelled: '❌' }[bookingsFilter] || '📋')}</div>
        <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin-bottom:6px;">
          ${bookingsFilter === 'all' ? 'No Bookings Yet' : `No ${bookingsFilter.charAt(0).toUpperCase() + bookingsFilter.slice(1)} Bookings`}
        </h3>
        <p style="font-size:13px;color:var(--text-muted);max-width:380px;margin:0 auto 18px;">
          ${bookingsFilter === 'all'
            ? (isProvider ? 'No booking requests yet — when a customer books one of your services, it will show up here.' : 'Nothing here yet! Browse helpers and book your first service.')
            : `You don't have any ${bookingsFilter} bookings right now. Check another tab or book a new service.`}
        </p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          ${bookingsFilter !== 'all' ? `
            <button class="btn-outline" style="color:var(--primary);border-color:var(--primary);" onclick="setBookingsFilter('all')">📋 View All Bookings</button>
          ` : ''}
          ${!isProvider ? `
            <button class="btn-primary" onclick="navigate('browse')" style="margin:0 auto;display:inline-flex;">🔍 Browse Services</button>
          ` : ''}
        </div>
      </div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:16px;">
        ${filtered.map(b => renderBookingCard(b, isProvider)).join('')}
      </div>
    `}
  `;
}

// ───────── Booking Card Component ─────────
function renderBookingCard(b, isProvider) {
  const serviceName = typeof escapeHTML === 'function' ? escapeHTML(b.services?.service_name || 'Service Appointment') : (b.services?.service_name || 'Service Appointment');
  const category = typeof escapeHTML === 'function' ? escapeHTML(b.services?.category || 'Home Service') : (b.services?.category || 'Home Service');
  const rawPartyName = isProvider
    ? (b.customer?.full_name || 'Customer')
    : (b.provider?.full_name || 'Provider');
  const otherPartyName = typeof escapeHTML === 'function' ? escapeHTML(rawPartyName) : rawPartyName;
  const rawPhone = isProvider ? (b.customer?.phone || '') : '';
  const otherPartyPhone = typeof escapeHTML === 'function' ? escapeHTML(rawPhone) : rawPhone;
  const safeAddress = typeof escapeHTML === 'function' ? escapeHTML(b.address || '') : (b.address || '');

  // Status Styling
  let statusBadge = '';
  if (b.status === 'pending') {
    statusBadge = `<span style="background:#fff3e0;color:#e65100;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">⏳ Pending</span>`;
  } else if (b.status === 'confirmed') {
    statusBadge = `<span style="background:#e8f5e9;color:#2e7d32;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">✅ Confirmed</span>`;
  } else if (b.status === 'completed') {
    statusBadge = `<span style="background:#e3f2fd;color:#1565c0;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">🎉 Completed</span>`;
  } else if (b.status === 'cancelled') {
    statusBadge = `<span style="background:#ffebee;color:#c62828;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">❌ Cancelled</span>`;
  }

  // Payment Badge
  const isPaid = b.payment_status === 'paid';
  const paymentBadge = isPaid
    ? `<span style="background:#e8f5e9;color:#2e7d32;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">💳 Paid</span>`
    : `<span style="background:#fff3e0;color:#d84315;padding:4px 10px;border-radius:20px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">💰 Pay after service – Unpaid</span>`;

  // Format Date (e.g. "25 Nov 2026")
  let dateFormatted = b.booking_date;
  try {
    const parts = b.booking_date.split('-');
    if (parts.length === 3) {
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      dateFormatted = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    }
  } catch (e) {}

  return `
    <div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:22px;box-shadow:var(--shadow);transition:all var(--transition);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:14px; flex-wrap:wrap; gap:10px;">
        <div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:11px; font-weight:700; color:var(--primary); text-transform:uppercase; letter-spacing:0.8px;">${category}</span>
            <span style="color:var(--text-muted); font-size:11px;">•</span>
            <span style="font-size:11px; color:var(--text-muted);">ID: ${b.id.substring(0, 8)}</span>
          </div>
          <h3 style="font-family:'Playfair Display',serif; font-size:19px; font-weight:800; color:var(--text); margin-top:2px;">
            ${serviceName}
            ${typeof task9SeriesBadge === 'function' ? task9SeriesBadge(b) : ''}
          </h3>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          ${paymentBadge}
          ${statusBadge}
        </div>
      </div>

      <!-- Info Grid -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:12px; margin-bottom:16px; padding:12px 14px; background:var(--bg); border-radius:12px;">
        <div>
          <div style="font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">📅 Date & Time</div>
          <div style="font-size:13px; font-weight:700; color:var(--text); margin-top:2px;">${dateFormatted} · ${b.booking_time}</div>
        </div>
        <div>
          <div style="font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">${isProvider ? '👤 Customer' : '🔧 Provider'}</div>
          <div style="font-size:13px; font-weight:700; color:var(--text); margin-top:2px;">
            ${otherPartyName} ${otherPartyPhone ? `<span style="font-weight:400; font-size:12px; color:var(--text-muted);">(${otherPartyPhone})</span>` : ''}
          </div>
        </div>
        <div>
          <div style="font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">📍 Service Address</div>
          <div style="font-size:13px; color:var(--text); margin-top:2px; line-height:1.4;">${safeAddress}</div>
        </div>
        <div>
          <div style="font-size:11px; font-weight:600; color:var(--text-muted); text-transform:uppercase;">💰 Total Amount</div>
          <div style="font-size:16px; font-weight:800; color:var(--primary); margin-top:2px;">₹${Number(b.customer_total != null ? b.customer_total : b.total_price) || 0}</div>
          ${b.platform_fee != null && Number(b.platform_fee) > 0 ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">+₹${Number(b.platform_fee)} platform fee</div>` : ''}
          ${b.price_breakdown ? `<div style="font-size:11px;color:var(--text-muted);margin-top:3px;">📦 ${escapeHTML(b.price_breakdown.base_label || 'Package')}${(b.price_breakdown.addons||[]).length ? ' + ' + b.price_breakdown.addons.map(a=>escapeHTML(a.name)).join(', ') : ''}</div>` : ''}
        </div>
      </div>

      ${!isProvider && typeof task8TimelineHTML === 'function' ? task8TimelineHTML(b) : ''}

      <!-- Actions Area -->
      <div style="display:flex; justify-content:flex-end; gap:10px; align-items:center; flex-wrap:wrap; border-top:1px solid var(--border); padding-top:14px;">
        ${typeof task8BookingExtras === 'function' ? task8BookingExtras(b, isProvider) : ''}
        ${isProvider && b.provider_net != null ? `<div style="font-size:11.5px;color:#2e7d32;font-weight:700;margin-top:4px;">💰 You earn ₹${Number(b.provider_net)} after Sakhi fee (${Number(b.commission_pct) || 0}%)</div>` : ''}
        ${typeof task9SeriesActions === 'function' ? task9SeriesActions(b, isProvider) : ''}
        ${!isProvider && typeof task9BookAgain === 'function' ? task9BookAgain(b) : ''}
        ${isProvider ? `
          <!-- Provider Actions -->
          ${b.status === 'pending' ? `
            <button onclick="confirmBooking('${b.id}')" style="background:#2e7d32; color:#fff; border:none; padding:8px 16px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; font-family:'DM Sans',sans-serif;">
              ✅ Accept & Confirm
            </button>
            <button onclick="cancelBooking('${b.id}')" style="background:none; border:1.5px solid #c62828; color:#c62828; padding:8px 14px; border-radius:10px; font-size:13px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif;">
              ❌ Reject Request
            </button>
          ` : ''}
          ${b.status === 'confirmed' ? `
            <button onclick="completeBooking('${b.id}')" style="background:linear-gradient(90deg,var(--primary),var(--accent)); color:#fff; border:none; padding:8px 16px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; font-family:'DM Sans',sans-serif;">
              🎉 Mark Completed
            </button>
            <button onclick="cancelBooking('${b.id}')" style="background:none; border:1.5px solid #c62828; color:#c62828; padding:8px 14px; border-radius:10px; font-size:13px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif;">
              Cancel Booking
            </button>
          ` : ''}
          ${(b.status === 'completed' && b.payment_status === 'unpaid') ? `
            <button onclick="markPaymentReceived('${b.id}')" style="background:#2e7d32; color:#fff; border:none; padding:8px 16px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; font-family:'DM Sans',sans-serif; display:inline-flex; align-items:center; gap:6px;">
              💵 Mark Payment Received
            </button>
          ` : ''}
        ` : `
          <!-- Customer Actions -->
          ${b.status === 'pending' ? `
            <button onclick="cancelBooking('${b.id}')" style="background:none; border:1.5px solid #c62828; color:#c62828; padding:8px 14px; border-radius:10px; font-size:13px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif;">
              ❌ Cancel Booking
            </button>
          ` : ''}
          ${b.status === 'confirmed' ? `
            <span style="font-size:12px; color:#2e7d32; font-weight:600;">Confirmed by helper · Prepare for service</span>
          ` : ''}
          ${b.status === 'completed' ? `
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              <span style="font-size:12px; color:var(--text-muted);">Service completed</span>
              ${(typeof hasReviewedBooking === 'function' && hasReviewedBooking(b.id)) ? `
                <span style="font-size:12px; color:#f57f17; font-weight:700; background:#fff8e1; border:1px solid #ffe082; padding:4px 10px; border-radius:12px;">
                  ⭐ Reviewed (${getBookingReview(b.id).rating}★)
                </span>
              ` : `
                <button onclick="openReviewModal('${b.id}', '${b.provider_id}', '${(b.services?.service_name || 'Service').replace(/'/g, "\\'")}')" class="btn-primary" style="padding:6px 14px; font-size:12px; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                  ⭐ Leave a Review
                </button>
              `}
            </div>
          ` : ''}
        `}
      </div>
    </div>
  `;
}

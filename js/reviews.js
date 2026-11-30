// =============================================================
// Sakhi — Ratings & Reviews System (Task 4)
// =============================================================
// Manages customer reviews submission and provider rating display.
// Depends on: js/supabase-config.js, js/auth.js, js/services.js
// =============================================================

// ───────── State ─────────
var providerRatingsCache = {};   // { provider_id: { average_rating: 4.8, total_reviews: 5 } }
var customerReviewsMap = {};     // { booking_id: { rating: 5, comment: '...' } }
var selectedReviewRating = 5;
var currentReviewBooking = null;

// ───────── Fetch Aggregate Provider Ratings ─────────
async function fetchProviderRatings() {
  if (!sbReady()) return;
  try {
    // Query the database view or compute from reviews
    const { data, error } = await sbClient
      .from('provider_rating_stats')
      .select('provider_id, total_reviews, average_rating');

    if (!error && data) {
      data.forEach(row => {
        providerRatingsCache[row.provider_id] = {
          average_rating: Number(row.average_rating) || 0,
          total_reviews: Number(row.total_reviews) || 0
        };
      });
    } else {
      // Fallback: query reviews directly if view is not accessible
      const { data: revs } = await sbClient
        .from('reviews')
        .select('provider_id, rating');

      if (revs && revs.length > 0) {
        const stats = {};
        revs.forEach(r => {
          if (!stats[r.provider_id]) stats[r.provider_id] = { sum: 0, count: 0 };
          stats[r.provider_id].sum += Number(r.rating);
          stats[r.provider_id].count += 1;
        });
        Object.keys(stats).forEach(pId => {
          providerRatingsCache[pId] = {
            average_rating: Math.round((stats[pId].sum / stats[pId].count) * 10) / 10,
            total_reviews: stats[pId].count
          };
        });
      }
    }
  } catch (err) {
    console.warn('Could not fetch provider ratings:', err);
  }
}

// ───────── Fetch Reviews Placed by Current Customer ─────────
async function fetchCustomerReviews() {
  if (!currentUser || !sbReady()) {
    customerReviewsMap = {};
    return;
  }

  try {
    const { data, error } = await sbClient
      .from('reviews')
      .select('id, booking_id, provider_id, rating, comment')
      .eq('customer_id', currentUser.id);

    if (!error && data) {
      customerReviewsMap = {};
      data.forEach(r => {
        customerReviewsMap[r.booking_id] = r;
      });
    }
  } catch (err) {
    console.warn('Could not fetch customer reviews:', err);
  }
}

// ───────── Rating Lookup Helper ─────────
function getProviderRatingInfo(providerId) {
  if (providerRatingsCache[providerId] && providerRatingsCache[providerId].total_reviews > 0) {
    return {
      average: providerRatingsCache[providerId].average_rating.toFixed(1),
      count: providerRatingsCache[providerId].total_reviews,
      hasReviews: true
    };
  }
  return {
    average: '4.9',
    count: 0,
    hasReviews: false
  };
}

function hasReviewedBooking(bookingId) {
  return !!customerReviewsMap[bookingId];
}

function getBookingReview(bookingId) {
  return customerReviewsMap[bookingId] || null;
}

// ───────── Display Provider Reviews in Detail Page ─────────
async function renderDetailReviews(providerId, providerName) {
  const reviewsEl = document.getElementById('detailReviews');
  if (!reviewsEl) return;

  if (!sbReady()) {
    reviewsEl.innerHTML = `
      <div class="review-card" style="text-align:center; padding:20px; color:var(--text-muted);">
        <p style="font-size:13px;">Cannot connect to the server. Please refresh.</p>
      </div>
    `;
    return;
  }

  reviewsEl.innerHTML = `
    <div style="text-align:center; padding:20px; color:var(--text-muted);">
      <div style="font-size:24px; animation:bounce 1s infinite;">🌸</div>
      <p style="font-size:13px; margin-top:6px;">Loading verified reviews…</p>
    </div>
  `;

  try {
    const { data: reviews, error } = await sbClient
      .from('reviews')
      .select(`
        id,
        rating,
        comment,
        created_at,
        customer:customer_id (
          full_name
        )
      `)
      .eq('provider_id', providerId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const reviewList = reviews || [];
    const count = reviewList.length;

    // Calculate live average
    let avg = '0.0';
    if (count > 0) {
      const sum = reviewList.reduce((acc, r) => acc + Number(r.rating), 0);
      avg = (sum / count).toFixed(1);

      // Update providerRatingsCache
      providerRatingsCache[providerId] = {
        average_rating: Number(avg),
        total_reviews: count
      };
    }

    // Update the rating displayed in the detail stats strip
    const ratingStatEl = document.querySelector('.detail-stats .d-stat-num');
    if (ratingStatEl) {
      ratingStatEl.textContent = count > 0 ? `⭐ ${avg}` : '⭐ New';
    }
    const ratingStatLbl = document.querySelector('.detail-stats .d-stat-lbl');
    if (ratingStatLbl && count > 0) {
      ratingStatLbl.textContent = `${count} Review${count !== 1 ? 's' : ''}`;
    }

    // Render the reviews section
    reviewsEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:8px;">
        <h3 class="section-title" style="font-size:18px; margin-bottom:0;">
          💬 Customer Reviews
        </h3>
        <div style="font-size:14px; font-weight:700; color:var(--text); display:flex; align-items:center; gap:6px;">
          <span style="color:#f57f17; font-size:16px;">⭐ ${count > 0 ? avg : 'New'}</span>
          <span style="color:var(--text-muted); font-size:12px; font-weight:500;">
            (${count} verified review${count !== 1 ? 's' : ''})
          </span>
        </div>
      </div>

      ${count === 0 ? `
        <div class="review-card" style="text-align:center; padding:32px 20px;">
          <div style="font-size:36px; margin-bottom:10px;">🌸</div>
          <h4 style="font-family:'Playfair Display',serif; font-size:17px; font-weight:700; color:var(--text); margin-bottom:4px;">No reviews yet</h4>
          <p style="font-size:13px; color:var(--text-muted); max-width:340px; margin:0 auto;">
            Be the first customer to review ${providerName} after booking this service!
          </p>
        </div>
      ` : `
        <div>
          ${reviewList.map(r => {
            const customerName = r.customer?.full_name || 'Verified Customer';
            let dateStr = '';
            try {
              dateStr = new Date(r.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            } catch (e) {}

            return `
              <div class="review-card">
                <div class="review-header">
                  <div class="review-avatar" style="background:rgba(194,24,91,0.08); font-size:18px;">👩</div>
                  <div style="flex:1;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                      <div class="review-name">${customerName}</div>
                      ${dateStr ? `<span style="font-size:11px; color:var(--text-muted);">${dateStr}</span>` : ''}
                    </div>
                    <div class="review-stars">${'⭐'.repeat(r.rating)}</div>
                  </div>
                </div>
                <div class="review-text">${r.comment ? r.comment : '<span style="color:var(--text-muted); font-style:italic;">Rating left without written feedback.</span>'}</div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
  } catch (err) {
    console.error('Error loading detail reviews:', err);
    reviewsEl.innerHTML = `
      <div class="review-card" style="text-align:center; padding:20px; color:var(--text-muted);">
        <p style="font-size:13px;">Unable to load reviews at this time.</p>
      </div>
    `;
  }
}

// ───────── Review Modal Handlers ─────────
function openReviewModal(bookingId, providerId, serviceName) {
  if (!currentUser) {
    showToast('🔑', 'Please sign in to leave a review.');
    navigate('login');
    return;
  }

  // Verify not already reviewed
  if (hasReviewedBooking(bookingId)) {
    showToast('ℹ️', 'You have already reviewed this booking.');
    return;
  }

  currentReviewBooking = {
    bookingId,
    providerId,
    serviceName
  };

  selectedReviewRating = 5;

  const modal = document.getElementById('reviewModal');
  if (!modal) return;

  const titleEl = document.getElementById('reviewModalService');
  if (titleEl) titleEl.textContent = serviceName;

  const commentEl = document.getElementById('reviewCommentInput');
  if (commentEl) commentEl.value = '';

  updateStarRatingDisplay();
  modal.style.display = 'flex';
}

function closeReviewModal() {
  const modal = document.getElementById('reviewModal');
  if (modal) modal.style.display = 'none';
  currentReviewBooking = null;
}

function setReviewRating(star) {
  selectedReviewRating = Math.max(1, Math.min(5, star));
  updateStarRatingDisplay();
}

function updateStarRatingDisplay() {
  for (let i = 1; i <= 5; i++) {
    const starBtn = document.getElementById('starBtn_' + i);
    if (starBtn) {
      starBtn.style.opacity = i <= selectedReviewRating ? '1' : '0.3';
      starBtn.style.transform = i <= selectedReviewRating ? 'scale(1.15)' : 'scale(1)';
    }
  }

  const labelEl = document.getElementById('ratingDescription');
  if (labelEl) {
    const labels = {
      1: '1 star — Poor service',
      2: '2 stars — Fair experience',
      3: '3 stars — Good service',
      4: '4 stars — Very good service',
      5: '5 stars — Excellent service!'
    };
    labelEl.textContent = labels[selectedReviewRating] || '';
  }
}

// ───────── Submit Review to Supabase ─────────
async function submitReview() {
  if (!currentReviewBooking) return;
  if (!currentUser) {
    showToast('🔑', 'Please sign in first.');
    return;
  }
  if (!sbReady()) return;

  const { bookingId, providerId, serviceName } = currentReviewBooking;

  if (selectedReviewRating < 1 || selectedReviewRating > 5) {
    showToast('⚠️', 'Please select a rating between 1 and 5 stars.');
    return;
  }

  const commentInput = document.getElementById('reviewCommentInput');
  const comment = commentInput ? commentInput.value.trim() : '';

  const submitBtn = document.getElementById('submitReviewBtn');
  const originalBtnText = submitBtn ? submitBtn.textContent : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting Review…';
  }

  try {
    const { data, error } = await sbClient
      .from('reviews')
      .insert({
        booking_id: bookingId,
        customer_id: currentUser.id,
        provider_id: providerId,
        rating: selectedReviewRating,
        comment: comment || null
      })
      .select()
      .single();

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText;
    }

    if (error) {
      console.error('Review submission error:', error);
      showToast('❌', error.message || 'Could not submit review.');
      return;
    }

    // Success
    showToast('🎉', 'Thank you! Your review has been published.');

    // Cache locally
    customerReviewsMap[bookingId] = data;

    closeReviewModal();

    // Refresh provider ratings and re-render bookings
    await fetchProviderRatings();
    if (typeof fetchBookings === 'function') {
      fetchBookings();
    }
  } catch (err) {
    console.error('Unexpected error submitting review:', err);
    showToast('❌', 'An unexpected error occurred.');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText;
    }
  }
}

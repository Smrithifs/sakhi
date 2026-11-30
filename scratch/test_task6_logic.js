/**
 * Sakhi - Task 6 Logic Test Suite (Node.js)
 * NOTE: This is a standalone LOGIC-ONLY test suite validating calculations,
 * validations, state machines, XSS escaping, and constraints.
 * It is NOT a live Supabase integration test.
 */

const assert = require('assert');

console.log('====================================================');
console.log('🧪 Starting Task 6 Standalone Logic Test Suite');
console.log('====================================================\n');

// 1. Test XSS Escaping Logic
console.log('▶ Test 1: XSS Escaping Logic');
function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

assert.strictEqual(escapeHTML('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
assert.strictEqual(escapeHTML("Cooking 'Special' & More"), "Cooking &#039;Special&#039; &amp; More");
assert.strictEqual(escapeHTML(null), '');
assert.strictEqual(escapeHTML(undefined), '');
assert.strictEqual(escapeHTML(123), '123');
console.log('  ✔ XSS escaping correctly handles null, quotes, tags, and amps.\n');

// 2. Test Feature 1: Provider Service Form Validation
console.log('▶ Test 2: Service Form Input Validation');
function validateServiceForm({ serviceName, category, description, price, location }) {
  if (!serviceName || !serviceName.trim()) return { valid: false, error: 'Service title required' };
  if (!category || !category.trim()) return { valid: false, error: 'Category required' };
  if (!description || !description.trim()) return { valid: false, error: 'Description required' };
  const priceNum = parseFloat(price);
  if (isNaN(priceNum) || priceNum <= 0) return { valid: false, error: 'Valid price > 0 required' };
  if (!location || !location.trim()) return { valid: false, error: 'Location required' };
  return { valid: true };
}

assert.strictEqual(validateServiceForm({ serviceName: '', category: 'Cooking', description: 'Desc', price: 400, location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: '', description: 'Desc', price: 400, location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: '', price: 400, location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: 'Desc', price: 0, location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: 'Desc', price: -50, location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: 'Desc', price: 'abc', location: 'Bengaluru' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: 'Desc', price: 450, location: '' }).valid, false);
assert.strictEqual(validateServiceForm({ serviceName: 'Cook', category: 'Cooking', description: 'Desc', price: 450, location: 'Indiranagar' }).valid, true);
console.log('  ✔ Service form validates title, category, description, positive price, and location.\n');

// 3. Test Feature 2: Booking Input Validation (Single & Cart Item)
console.log('▶ Test 3: Booking Input Validation');
function validateBookingInput({ bookingDate, bookingTime, address, todayStr }) {
  if (!bookingDate) return { valid: false, error: 'Date required' };
  if (bookingDate < todayStr) return { valid: false, error: 'Past dates not allowed' };
  if (!bookingTime || !bookingTime.trim()) return { valid: false, error: 'Time required' };
  if (!address || !address.trim()) return { valid: false, error: 'Address required' };
  return { valid: true };
}

const todayStr = '2026-11-29';
assert.strictEqual(validateBookingInput({ bookingDate: '2026-11-28', bookingTime: '10 AM', address: 'Indiranagar', todayStr }).valid, false);
assert.strictEqual(validateBookingInput({ bookingDate: '2026-11-29', bookingTime: '', address: 'Indiranagar', todayStr }).valid, false);
assert.strictEqual(validateBookingInput({ bookingDate: '2026-11-29', bookingTime: '10 AM', address: '  ', todayStr }).valid, false);
assert.strictEqual(validateBookingInput({ bookingDate: '2026-11-30', bookingTime: '10 AM', address: 'Indiranagar', todayStr }).valid, true);
console.log('  ✔ Booking validation enforces future/current dates, non-empty time, and non-empty address.\n');

// 4. Test Feature 2 & 3: Payment Status Mapping
console.log('▶ Test 4: Payment Status Derivation');
function derivePaymentStatus(paymentMethod, simulatedPaymentSuccess = false) {
  if (paymentMethod === 'pay_now') {
    return simulatedPaymentSuccess ? 'paid' : null; // cancelled if not successful
  }
  if (paymentMethod === 'pay_after_service') {
    return 'unpaid';
  }
  return null;
}

assert.strictEqual(derivePaymentStatus('pay_now', true), 'paid');
assert.strictEqual(derivePaymentStatus('pay_now', false), null);
assert.strictEqual(derivePaymentStatus('pay_after_service'), 'unpaid');
console.log('  ✔ Payment status correctly derives paid for confirmed pay_now, and unpaid for pay_after_service.\n');

// 5. Test Feature 3: Trigger State Machine Emulation (validate_booking_update)
console.log('▶ Test 5: Trigger State Machine Emulation (validate_booking_update)');
function emulateTriggerUpdate({ currentUserRole, currentUserId, oldBooking, newBooking }) {
  // Check customer vs provider authorization
  if (currentUserId === oldBooking.customer_id) {
    // Customer can only change status from pending to cancelled
    if (newBooking.payment_status !== oldBooking.payment_status) {
      throw new Error('Customers cannot modify payment status');
    }
    if (newBooking.payment_method !== oldBooking.payment_method) {
      throw new Error('payment_method is immutable');
    }
    if (oldBooking.status === 'pending' && newBooking.status === 'cancelled') {
      return { success: true };
    }
    throw new Error('Customers can only cancel pending bookings');
  } else if (currentUserId === oldBooking.provider_id) {
    if (newBooking.payment_method !== oldBooking.payment_method) {
      throw new Error('payment_method is immutable');
    }

    // Payment status change rule
    if (newBooking.payment_status !== oldBooking.payment_status) {
      if (oldBooking.status !== 'completed' || oldBooking.payment_status !== 'unpaid' || newBooking.payment_status !== 'paid') {
        throw new Error('Providers can only mark unpaid completed bookings as paid');
      }
    }

    // Status transition rule
    if (newBooking.status !== oldBooking.status) {
      if (oldBooking.status === 'pending' && (newBooking.status === 'confirmed' || newBooking.status === 'cancelled')) {
        return { success: true };
      }
      if (oldBooking.status === 'confirmed' && (newBooking.status === 'completed' || newBooking.status === 'cancelled')) {
        return { success: true };
      }
      throw new Error('Invalid status transition');
    }
    return { success: true };
  } else {
    throw new Error('Unauthorized');
  }
}

const bCustomer = 'cust-1';
const bProvider = 'prov-1';
const bBase = {
  id: 'b-1',
  customer_id: bCustomer,
  provider_id: bProvider,
  status: 'pending',
  payment_method: 'pay_after_service',
  payment_status: 'unpaid'
};

// Customer cancel pending -> allowed
assert.doesNotThrow(() => {
  emulateTriggerUpdate({
    currentUserRole: 'customer',
    currentUserId: bCustomer,
    oldBooking: bBase,
    newBooking: { ...bBase, status: 'cancelled' }
  });
});

// Customer modify payment_status -> blocked
assert.throws(() => {
  emulateTriggerUpdate({
    currentUserRole: 'customer',
    currentUserId: bCustomer,
    oldBooking: bBase,
    newBooking: { ...bBase, payment_status: 'paid' }
  });
}, /Customers cannot modify payment status/);

// Provider accept pending -> allowed
assert.doesNotThrow(() => {
  emulateTriggerUpdate({
    currentUserRole: 'provider',
    currentUserId: bProvider,
    oldBooking: bBase,
    newBooking: { ...bBase, status: 'confirmed' }
  });
});

// Provider mark completed -> allowed
const bConfirmed = { ...bBase, status: 'confirmed' };
assert.doesNotThrow(() => {
  emulateTriggerUpdate({
    currentUserRole: 'provider',
    currentUserId: bProvider,
    oldBooking: bConfirmed,
    newBooking: { ...bConfirmed, status: 'completed' }
  });
});

// Provider mark payment received on pending booking -> blocked
assert.throws(() => {
  emulateTriggerUpdate({
    currentUserRole: 'provider',
    currentUserId: bProvider,
    oldBooking: bBase,
    newBooking: { ...bBase, payment_status: 'paid' }
  });
}, /Providers can only mark unpaid completed bookings as paid/);

// Provider mark payment received on completed unpaid booking -> allowed
const bCompletedUnpaid = { ...bBase, status: 'completed', payment_status: 'unpaid' };
assert.doesNotThrow(() => {
  emulateTriggerUpdate({
    currentUserRole: 'provider',
    currentUserId: bProvider,
    oldBooking: bCompletedUnpaid,
    newBooking: { ...bCompletedUnpaid, payment_status: 'paid' }
  });
});

console.log('  ✔ Trigger logic enforces payment immutability, customer restrictions, and provider payment confirmation.\n');

// 6. Test Feature 4: Provider Dashboard Stats Computation
console.log('▶ Test 6: Provider Dashboard Stats Computation');
function calculateProviderStats(bookings, services, providerId, ratingInfo) {
  const counts = {
    all: bookings.length,
    pending: bookings.filter(b => b.status === 'pending').length,
    confirmed: bookings.filter(b => b.status === 'confirmed').length,
    completed: bookings.filter(b => b.status === 'completed').length,
    cancelled: bookings.filter(b => b.status === 'cancelled').length
  };

  const completedBookings = bookings.filter(b => b.status === 'completed');
  const totalEarnings = completedBookings.reduce((sum, b) => sum + (Number(b.total_price) || 0), 0);
  const pendingPayments = completedBookings
    .filter(b => b.payment_status === 'unpaid')
    .reduce((sum, b) => sum + (Number(b.total_price) || 0), 0);

  const activeListingsCount = services.filter(s => s.provider_id === providerId && s.is_active !== false).length;

  let ratingDisplay = 'New';
  let reviewCountDisplay = '0 reviews';
  if (ratingInfo && ratingInfo.hasReviews) {
    ratingDisplay = `⭐ ${ratingInfo.average}`;
    reviewCountDisplay = `${ratingInfo.count} reviews`;
  }

  return {
    counts,
    totalEarnings,
    pendingPayments,
    activeListingsCount,
    ratingDisplay,
    reviewCountDisplay
  };
}

const mockBookings = [
  { id: '1', provider_id: 'p1', status: 'pending', total_price: 300, payment_status: 'unpaid' },
  { id: '2', provider_id: 'p1', status: 'confirmed', total_price: 450, payment_status: 'paid' },
  { id: '3', provider_id: 'p1', status: 'completed', total_price: 500, payment_status: 'paid' },
  { id: '4', provider_id: 'p1', status: 'completed', total_price: 600, payment_status: 'unpaid' },
  { id: '5', provider_id: 'p1', status: 'cancelled', total_price: 350, payment_status: 'unpaid' },
];

const mockServices = [
  { id: 's1', provider_id: 'p1', is_active: true },
  { id: 's2', provider_id: 'p1', is_active: false },
  { id: 's3', provider_id: 'p1', is_active: true },
  { id: 's4', provider_id: 'other', is_active: true }
];

const stats = calculateProviderStats(mockBookings, mockServices, 'p1', { average: '4.8', count: 5, hasReviews: true });

assert.strictEqual(stats.counts.all, 5);
assert.strictEqual(stats.counts.pending, 1);
assert.strictEqual(stats.counts.confirmed, 1);
assert.strictEqual(stats.counts.completed, 2);
assert.strictEqual(stats.counts.cancelled, 1);
assert.strictEqual(stats.totalEarnings, 1100); // 500 + 600
assert.strictEqual(stats.pendingPayments, 600); // 600 (completed but unpaid)
assert.strictEqual(stats.activeListingsCount, 2); // s1 and s3
assert.strictEqual(stats.ratingDisplay, '⭐ 4.8');

// Graceful zeros test when provider is brand new
const emptyStats = calculateProviderStats([], [], 'p2', { average: '0.0', count: 0, hasReviews: false });
assert.strictEqual(emptyStats.counts.all, 0);
assert.strictEqual(emptyStats.totalEarnings, 0);
assert.strictEqual(emptyStats.pendingPayments, 0);
assert.strictEqual(emptyStats.activeListingsCount, 0);
assert.strictEqual(emptyStats.ratingDisplay, 'New');

console.log('  ✔ Provider dashboard stats computed with 100% accuracy and graceful empty/zero states.\n');

console.log('====================================================');
console.log('🎉 ALL LOGIC TESTS PASSED SUCCESSFULLY!');
console.log('====================================================');

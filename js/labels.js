// Sakhi — English-only display labels & formatters (i18n removed in Task 12)
// Category/status/payment display maps + local-date helpers.

const CATEGORY_LABELS_EN = {
  cleaning: 'Cleaning', cooking: 'Cooking', childcare: 'Childcare',
  elderly_care: 'Elderly Care', tutoring: 'Tutoring', beauty: 'Beauty', yoga: 'Yoga'
};
const STATUS_LABELS_EN = {
  pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled'
};
const PAYMENT_LABELS_EN = {
  paid: 'Paid', unpaid: 'Unpaid', pay_now: 'Pay Now', pay_after_service: 'Pay After Service'
};
const WEEKDAY_LABELS_EN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const TIER_LABELS_EN = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze', new: 'New' };

function categoryLabel(v) { return CATEGORY_LABELS_EN[v] || v || ''; }
function statusLabel(v) { return STATUS_LABELS_EN[v] || v || ''; }
function paymentLabel(v) { return PAYMENT_LABELS_EN[v] || v || ''; }
function weekdayLabel(i) { return WEEKDAY_LABELS_EN[Number(i)] || ''; }
function tierLabel(v) { return TIER_LABELS_EN[String(v).toLowerCase()] || v || ''; }
const appLocale = 'en-IN';

// Local-date helpers (never toISOString for calendar dates)
function parseLocalDateParts(dateStr) {
  const p = String(dateStr || '').split('-').map(Number);
  if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return null;
  return new Date(p[0], p[1] - 1, p[2]);
}
function formatDateLocal(dateStr) {
  const d = (dateStr instanceof Date) ? dateStr : parseLocalDateParts(dateStr);
  if (!d || isNaN(d)) return '';
  return d.toLocaleDateString(appLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
// Shared currency/date formatters (Task 12 polish)
function formatINR(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return '₹0';
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}
// Friendly error mapping — never leak raw DB errors to users
function friendlyError(err, fallback) {
  const m = (err && (err.message || err)) || '';
  const s = String(m);
  if (/timeout|abort/i.test(s)) return 'That took too long. Please check your connection and try again.';
  if (/duplicate key|no_double_booking/i.test(s)) return 'That time slot is already booked. Please pick another.';
  if (/permission denied|row-level security|rls/i.test(s)) return 'You do not have permission to do that.';
  if (/not available|on leave/i.test(s)) return String(m);
  if (/^([A-Z]:\\|\/|https?:|SELECT |INSERT |UPDATE |DELETE |ERROR:|relation |column )/i.test(s)) return fallback || 'Something went wrong. Please try again.';
  return s || (fallback || 'Something went wrong. Please try again.');
}

(function (g) {
  const exp = { CATEGORY_LABELS_EN, STATUS_LABELS_EN, PAYMENT_LABELS_EN, WEEKDAY_LABELS_EN, TIER_LABELS_EN,
    categoryLabel, statusLabel, paymentLabel, weekdayLabel, tierLabel, appLocale, parseLocalDateParts, formatDateLocal, formatINR, friendlyError };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp;
  else Object.assign(g, exp);
})(typeof window !== 'undefined' ? window : globalThis);

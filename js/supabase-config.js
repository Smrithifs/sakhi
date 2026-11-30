// =============================================================
// Sakhi — Supabase Configuration
// =============================================================
// This file initialises the Supabase client using the project's
// publishable (anon) key. NEVER place service-role or secret
// keys in frontend code.
//
// IMPORTANT: the client is stored on `window.sbClient` — NOT
// `supabase` — so it can never collide with the supabase-js
// library's own global (`window.supabase`).
// =============================================================

const SUPABASE_URL      = 'https://zwozxecnxhqrvhzeakyb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ouijLXg128EhOU285cnFTw_IyxfkhMr';

// ───────── Fetch wrapper: 15s timeout via AbortController ─────────
function sbFetch(input, init) {
  init = init || {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const upstream = init.signal;
  if (upstream) {
    upstream.addEventListener('abort', () => controller.abort());
  }
  return window.fetch(input, Object.assign({}, init, { signal: controller.signal }))
    .finally(() => clearTimeout(timer));
}

// ───────── Create the client exactly once ─────────
window.sbClient = null;
try {
  if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
    window.sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { fetch: sbFetch }
    });
  } else {
    throw new Error('supabase-js library global (window.supabase) is not available.');
  }
} catch (e) {
  console.error('[Sakhi] Failed to initialise Supabase client:', e);
  window.sbClient = null;

  // Visible banner so users know the app cannot reach the server
  try {
    const banner = document.createElement('div');
    banner.id = 'sb-connection-banner';
    banner.textContent = 'Cannot connect to the server. Please refresh. If this continues, check your internet connection.';
    banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#c62828;color:#fff;padding:12px 16px;font-size:14px;font-weight:600;text-align:center;font-family:sans-serif;box-shadow:0 2px 8px rgba(0,0,0,0.3);';
    (document.body || document.documentElement).appendChild(banner);
  } catch (_) { /* DOM not ready — console.error above still records the reason */ }
}

// ───────── Guard helper: true when the client is usable ─────────
function sbReady() {
  if (window.sbClient) return true;
  if (typeof showToast === 'function') {
    showToast('⚠️', 'Cannot connect to the server. Please refresh.');
  } else {
    console.error('[Sakhi] sbClient is null — Supabase client failed to initialise.');
  }
  return false;
}
if (typeof window !== 'undefined') window.sbReady = sbReady;

// Global HTML Escaping Helper for User-Generated Content
function escapeHTML(str) {
  return String(str == null ? '' : str).replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}
if (typeof window !== 'undefined') window.escapeHTML = escapeHTML;
if (typeof global !== 'undefined') global.escapeHTML = escapeHTML;

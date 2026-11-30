// =============================================================
// Sakhi — Supabase Configuration
// =============================================================
// This file initialises the Supabase client using the project's
// publishable (anon) key. NEVER place service-role or secret
// keys in frontend code.
//
// In production, serve these values through your build pipeline
// or server-side environment. For local development with a
// plain HTML project you can edit the values below directly
// or load them from a config.js override.
// =============================================================

const SUPABASE_URL      = 'https://zwozxecnxhqrvhzeakyb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ouijLXg128EhOU285cnFTw_IyxfkhMr';

// Create the Supabase client (loaded via CDN <script> tag)
var supabase = null;
try {
  if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else if (typeof global !== 'undefined' && global.supabase && typeof global.supabase.createClient === 'function') {
    supabase = global.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else {
    console.warn('[Sakhi] Supabase CDN script not yet loaded or unavailable.');
  }
} catch (e) {
  console.error('[Sakhi] Failed to initialise Supabase client:', e);
}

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


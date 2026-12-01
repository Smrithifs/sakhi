// =============================================================
// Sakhi — Authentication Module
// =============================================================
// Depends on: js/supabase-config.js (must be loaded first)
// =============================================================

// ───────── State ─────────
let currentUser  = null;   // Supabase user object
let currentProfile = null; // profiles row

// ───────── Auth-redirect guard ─────────
// True when the URL looks like a Supabase auth link (email confirm,
// password recovery, OAuth) — the landing redirect must not hijack these.
function isAuthRedirectInProgress() {
  return /[?&#](code=|type=|access_token|error_description|error_code)/.test(window.location.href);
}

// Pure routing decision (unit-testable): returns 'landing' when a
// logged-out visitor on Home should see the landing page, else null.
function landingRedirectTarget(user, page, url) {
  if (user) return null;
  if (page !== 'home') return null;
  if (/[?&#](code=|type=|access_token|error_description|error_code)/.test(url)) return null;
  return 'landing';
}

// ───────── Bootstrap (call from DOMContentLoaded) ─────────
async function initAuth() {
  if (!sbReady()) { updateAuthUI(); return; }
  // 1. Restore existing session
  const { data: { session } } = await sbClient.auth.getSession();
  if (session) {
    currentUser = session.user;
    await fetchProfile();
  }
  updateAuthUI();
  if (typeof task8Init === 'function') task8Init();

  // Logged-out visitors land on the marketing page — but never
  // redirect away when an auth link (recovery/confirm) is in the URL.
  const landingTarget = landingRedirectTarget(currentUser, currentPage, window.location.href);
  if (landingTarget) navigate(landingTarget);

  // 2. Listen for auth state changes (login / logout / token refresh)
  sbClient.auth.onAuthStateChange(async (event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      // User clicked a password-reset link — show the "set new password" form
      currentUser = session?.user || currentUser;
      navigate('reset');
      return;
    }
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      currentUser = session.user;
      await fetchProfile();
      updateAuthUI();
      // If user is on an auth/landing page, redirect to home
      if (['login', 'signup', 'forgot', 'landing'].includes(currentPage)) {
        navigate('home');
      }
    } else if (event === 'SIGNED_OUT') {
      currentUser  = null;
      currentProfile = null;
      updateAuthUI();
      // Redirect away from protected pages
      if (['profile', 'checkout', 'bookings'].includes(currentPage)) {
        navigate('home');
      }
    }
  });
}

// ───────── Fetch profile from DB ─────────
async function fetchProfile() {
  if (!currentUser || !sbReady()) return;
  const { data, error } = await sbClient
    .from('profiles')
    .select('*')
    .eq('id', currentUser.id)
    .single();
  if (!error && data) {
    currentProfile = data;
  }
}

// ───────── Sign Up ─────────
async function handleSignup(e) {
  e.preventDefault();
  if (!sbReady()) return;

  const fullName = document.getElementById('signup-name').value.trim();
  const email    = document.getElementById('signup-email').value.trim();
  const phone    = document.getElementById('signup-phone')?.value.trim() || '';
  const password = document.getElementById('signup-password').value;
  const confirmPw= document.getElementById('signup-confirm-password').value;
  const role     = document.querySelector('input[name="signup-role"]:checked')?.value || 'customer';

  // Validation
  if (!fullName || !email || !password) {
    showToast('⚠️', 'Please fill in all required fields.');
    return;
  }
  if (password.length < 6) {
    showToast('⚠️', 'Password must be at least 6 characters.');
    return;
  }
  if (password !== confirmPw) {
    showToast('⚠️', 'Passwords do not match.');
    return;
  }

  // Show loading
  const btn = document.getElementById('signup-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Creating account…';

  const { data, error } = await sbClient.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, phone, role },
      emailRedirectTo: window.location.origin + window.location.pathname
    }
  });

  btn.disabled = false;
  btn.textContent = originalText;

  if (error) {
    showToast('❌', error.message);
    return;
  }

  // Supabase may require email confirmation
  if (data.user && !data.session) {
    showToast('📧', 'Check your email to confirm your account!');
    navigate('login');
  } else {
    showToast('✅', 'Account created! Welcome to Sakhi.');
  }
}

// ───────── Log In ─────────
async function handleLogin(e) {
  e.preventDefault();
  if (!sbReady()) return;

  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  if (!email || !password) {
    showToast('⚠️', 'Please enter email and password.');
    return;
  }

  const btn = document.getElementById('login-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Signing in…';

  const { error } = await sbClient.auth.signInWithPassword({ email, password });

  btn.disabled = false;
  btn.textContent = originalText;

  if (error) {
    showToast('❌', error.message);
    return;
  }

  showToast('✅', 'Welcome back!');
}

// ───────── Forgot Password ─────────
async function handleForgotPassword(e) {
  e.preventDefault();
  if (!sbReady()) return;

  const email = document.getElementById('forgot-email').value.trim();
  if (!email) {
    showToast('⚠️', 'Please enter your email address.');
    return;
  }

  const btn = document.getElementById('forgot-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Sending…';

  const { error } = await sbClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname
  });

  btn.disabled = false;
  btn.textContent = originalText;

  if (error) {
    showToast('❌', error.message);
    return;
  }

  showToast('📧', 'Password reset link sent! Check your email.');
  navigate('login');
}

// ───────── Reset Password (after email link) ─────────
async function handleResetPassword(e) {
  e.preventDefault();
  if (!sbReady()) return;

  const password  = document.getElementById('reset-password').value;
  const confirmPw = document.getElementById('reset-confirm-password').value;

  if (password.length < 6) {
    showToast('⚠️', 'Password must be at least 6 characters.');
    return;
  }
  if (password !== confirmPw) {
    showToast('⚠️', 'Passwords do not match.');
    return;
  }

  const btn = document.getElementById('reset-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Updating…';

  const { error } = await sbClient.auth.updateUser({ password });

  btn.disabled = false;
  btn.textContent = originalText;

  if (error) {
    showToast('❌', error.message);
    return;
  }

  showToast('✅', 'Password updated! Please sign in.');
  navigate('login');
}

// ───────── Log Out ─────────
async function handleLogout() {
  if (!sbReady()) { showToast('⚠️', 'Cannot connect to the server.'); return; }
  await sbClient.auth.signOut();
  showToast('👋', 'Logged out successfully.');
  navigate('landing');
}

// ───────── Provider signup shortcut (landing page CTA) ─────────
function goProviderSignup() {
  navigate('signup');
  // Preselect the Provider role after the form renders
  setTimeout(() => {
    const radio = document.querySelector('input[name="signup-role"][value="provider"]');
    if (radio) radio.checked = true;
  }, 0);
}

// ───────── Update Profile ─────────
async function handleProfileUpdate(e) {
  e.preventDefault();

  if (!currentUser || !sbReady()) return;

  const fullName = document.getElementById('profile-edit-name').value.trim();
  const phone    = document.getElementById('profile-edit-phone').value.trim();
  const address  = document.getElementById('profile-edit-address').value.trim();

  const btn = document.getElementById('profile-save-btn');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Saving…';

  // Note: role is NOT included — users cannot change their role
  const { error } = await sbClient
    .from('profiles')
    .update({ full_name: fullName, phone, address })
    .eq('id', currentUser.id);

  btn.disabled = false;
  btn.textContent = originalText;

  if (error) {
    showToast('❌', error.message);
    return;
  }

  // Refresh local copy
  currentProfile.full_name = fullName;
  currentProfile.phone = phone;
  currentProfile.address = address;
  updateAuthUI();
  showToast('✅', 'Profile updated!');
  if (typeof task9RenderNearYou === 'function') task9RenderNearYou();
}

// ───────── UI Updates ─────────
function updateAuthUI() {
  const isLoggedIn = !!currentUser;
  const displayName = currentProfile?.full_name || currentUser?.email || 'Guest';
  const userRole = currentProfile?.role || 'customer';

  // Sidebar profile section
  const sidebarProfileName = document.getElementById('profileName');
  if (sidebarProfileName) {
    sidebarProfileName.textContent = isLoggedIn ? displayName : 'Guest';
  }

  // Sidebar profile badge (Admin takes precedence once resolved)
  const sidebarBadge = document.querySelector('.sidebar-profile .profile-badge');
  if (sidebarBadge) {
    if (!isLoggedIn) sidebarBadge.textContent = '🔑 Sign In';
    else if (typeof profileRoleLabel === 'function') sidebarBadge.textContent = profileRoleLabel(isAdminUser === true, userRole).primary;
    else sidebarBadge.textContent = userRole === 'provider' ? '🔧 Service Provider' : '⭐ Customer';
  }
  // Re-check admin status on every auth state change (cached per session)
  if (isLoggedIn && typeof checkIsAdmin === 'function') checkIsAdmin();

  // Profile page name
  const profilePageName = document.getElementById('profilePageName');
  if (profilePageName) {
    profilePageName.textContent = isLoggedIn ? displayName : 'Guest';
  }

  // Show/hide login-dependent elements
  document.querySelectorAll('[data-auth="logged-in"]').forEach(el => {
    el.style.display = isLoggedIn ? '' : 'none';
  });
  document.querySelectorAll('[data-auth="logged-out"]').forEach(el => {
    el.style.display = isLoggedIn ? 'none' : '';
  });

  // Update profile page content if currently on it
  if (currentPage === 'profile') {
    renderProfilePage();
  }
}

// ───────── Render Auth Pages ─────────

function renderLoginPage() {
  return `
    <div class="section" style="max-width:440px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:28px;">
        <div style="font-size:48px;margin-bottom:12px;">🌸</div>
        <h2 class="section-title" style="font-size:28px;">Welcome <span>Back</span></h2>
        <p style="color:var(--text-muted);font-size:14px;margin-top:6px;">Sign in to your Sakhi account</p>
      </div>
      <form onsubmit="handleLogin(event)" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);">
        <div class="form-group">
          <label class="form-label">📧 Email</label>
          <input class="form-input" type="email" id="login-email" placeholder="your@email.com" required>
        </div>
        <div class="form-group">
          <label class="form-label">🔒 Password</label>
          <input class="form-input" type="password" id="login-password" placeholder="Enter your password" required>
        </div>
        <div style="text-align:right;margin-top:-6px;margin-bottom:14px;">
          <a href="#" onclick="event.preventDefault();navigate('forgot')" style="color:var(--primary);font-size:13px;font-weight:600;text-decoration:none;">Forgot password?</a>
        </div>
        <button class="book-btn" type="submit" id="login-btn" style="margin-top:0;">Sign In →</button>
        <p style="text-align:center;margin-top:18px;font-size:13px;color:var(--text-muted);">
          Don't have an account?
          <a href="#" onclick="event.preventDefault();navigate('signup')" style="color:var(--primary);font-weight:600;text-decoration:none;">Create one</a>
        </p>
      </form>
    </div>
  `;
}

function renderSignupPage() {
  return `
    <div class="section" style="max-width:480px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:28px;">
        <div style="font-size:48px;margin-bottom:12px;">🌸</div>
        <h2 class="section-title" style="font-size:28px;">Join <span>Sakhi</span></h2>
        <p style="color:var(--text-muted);font-size:14px;margin-top:6px;">Create your account to get started</p>
      </div>
      <form onsubmit="handleSignup(event)" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);">
        <div class="form-group">
          <label class="form-label">👤 Full Name</label>
          <input class="form-input" type="text" id="signup-name" placeholder="Enter your full name" required>
        </div>
        <div class="form-group">
          <label class="form-label">📧 Email</label>
          <input class="form-input" type="email" id="signup-email" placeholder="your@email.com" required>
        </div>
        <div class="form-group">
          <label class="form-label">📱 Phone Number</label>
          <input class="form-input" type="tel" id="signup-phone" placeholder="+91 98765 43210">
        </div>
        <div class="form-group">
          <label class="form-label">🔒 Password</label>
          <input class="form-input" type="password" id="signup-password" placeholder="Minimum 6 characters" required minlength="6">
        </div>
        <div class="form-group">
          <label class="form-label">🔒 Confirm Password</label>
          <input class="form-input" type="password" id="signup-confirm-password" placeholder="Re-enter your password" required>
        </div>
        <div class="form-group">
          <label class="form-label">🏷 Account Type</label>
          <div style="display:flex;gap:12px;margin-top:4px;">
            <label style="flex:1;display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--bg);border:1.5px solid var(--border);border-radius:12px;cursor:pointer;font-size:14px;font-weight:500;transition:all var(--transition);">
              <input type="radio" name="signup-role" value="customer" checked style="accent-color:var(--primary);">
              🛒 Customer
            </label>
            <label style="flex:1;display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--bg);border:1.5px solid var(--border);border-radius:12px;cursor:pointer;font-size:14px;font-weight:500;transition:all var(--transition);">
              <input type="radio" name="signup-role" value="provider" style="accent-color:var(--primary);">
              🔧 Provider
            </label>
          </div>
        </div>
        <button class="book-btn" type="submit" id="signup-btn" style="margin-top:8px;">Create Account →</button>
        <p style="text-align:center;margin-top:18px;font-size:13px;color:var(--text-muted);">
          Already have an account?
          <a href="#" onclick="event.preventDefault();navigate('login')" style="color:var(--primary);font-weight:600;text-decoration:none;">Sign in</a>
        </p>
      </form>
    </div>
  `;
}

function renderForgotPasswordPage() {
  return `
    <div class="section" style="max-width:440px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:28px;">
        <div style="font-size:48px;margin-bottom:12px;">🔐</div>
        <h2 class="section-title" style="font-size:28px;">Reset <span>Password</span></h2>
        <p style="color:var(--text-muted);font-size:14px;margin-top:6px;">Enter your email and we'll send you a reset link.</p>
      </div>
      <form onsubmit="handleForgotPassword(event)" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);">
        <div class="form-group">
          <label class="form-label">📧 Email</label>
          <input class="form-input" type="email" id="forgot-email" placeholder="your@email.com" required>
        </div>
        <button class="book-btn" type="submit" id="forgot-btn" style="margin-top:8px;">Send Reset Link →</button>
        <p style="text-align:center;margin-top:18px;font-size:13px;color:var(--text-muted);">
          Remembered it?
          <a href="#" onclick="event.preventDefault();navigate('login')" style="color:var(--primary);font-weight:600;text-decoration:none;">Back to Sign In</a>
        </p>
      </form>
    </div>
  `;
}

function renderResetPasswordPage() {
  return `
    <div class="section" style="max-width:440px;margin:0 auto;">
      <div style="text-align:center;margin-bottom:28px;">
        <div style="font-size:48px;margin-bottom:12px;">🔑</div>
        <h2 class="section-title" style="font-size:28px;">Set New <span>Password</span></h2>
        <p style="color:var(--text-muted);font-size:14px;margin-top:6px;">Choose a new password for your Sakhi account.</p>
      </div>
      <form onsubmit="handleResetPassword(event)" style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);">
        <div class="form-group">
          <label class="form-label">🔒 New Password</label>
          <input class="form-input" type="password" id="reset-password" placeholder="Minimum 6 characters" required minlength="6">
        </div>
        <div class="form-group">
          <label class="form-label">🔒 Confirm New Password</label>
          <input class="form-input" type="password" id="reset-confirm-password" placeholder="Re-enter your password" required>
        </div>
        <button class="book-btn" type="submit" id="reset-btn" style="margin-top:8px;">Update Password →</button>
      </form>
    </div>
  `;
}

function _safeMountHtml(fn) {
  try { return fn(); } catch (e) { console.error('[Sakhi] profile widget failed:', e); return '<div class="werr">⚠️ A section failed to load. <a href="#" onclick="event.preventDefault();renderProfilePage()" style="color:var(--primary);font-weight:700;">Retry</a></div>'; }
}
function renderProfilePage() {
  try { _renderProfilePageImpl(); } catch (e) {
    console.error('[Sakhi] renderProfilePage failed:', e);
    const el = document.getElementById('profileSection');
    if (el) el.innerHTML = '<div class="werr">⚠️ Profile failed to render. <a href="#" onclick="event.preventDefault();renderProfilePage()" style="color:var(--primary);font-weight:700;">Retry</a></div>';
  }
}
function _renderProfilePageImpl() {
  const profileEl = document.getElementById('page-profile');
  if (!profileEl) return;

  if (!currentUser) {
    // Not logged in — show login prompt
    profileEl.querySelector('.section').innerHTML = `
      <div style="text-align:center;padding:60px 20px;">
        <div style="font-size:70px;margin-bottom:16px;">🔒</div>
        <h2 class="section-title" style="margin-bottom:8px;">Sign In <span>Required</span></h2>
        <p style="color:var(--text-muted);font-size:15px;margin-bottom:24px;">Please sign in to view your profile.</p>
        <button class="btn-primary" onclick="navigate('login')" style="margin:0 auto;display:inline-flex;">🔑 Sign In</button>
        <p style="margin-top:14px;font-size:13px;color:var(--text-muted);">
          Don't have an account?
          <a href="#" onclick="event.preventDefault();navigate('signup')" style="color:var(--primary);font-weight:600;text-decoration:none;">Create one</a>
        </p>
      </div>
    `;
    return;
  }

  const displayName = currentProfile?.full_name || currentUser.email;
  const userRole    = currentProfile?.role || 'customer';
  const phone       = currentProfile?.phone || '';
  const address     = currentProfile?.address || '';
  const roleInfo    = (typeof profileRoleLabel === 'function')
    ? profileRoleLabel(isAdminUser === true, userRole)
    : { primary: userRole === 'provider' ? '🔧 Service Provider' : '⭐ Customer', secondary: null };
  const roleBadge   = roleInfo.primary;
  const roleBadgeSub = roleInfo.secondary;

  let providerServicesHTML = '';
  if (userRole === 'provider') {
    const myServices = (typeof servicesList !== 'undefined' && Array.isArray(servicesList))
      ? servicesList.filter(s => s.provider_id === currentUser.id)
      : [];

    providerServicesHTML = `
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
          <div>
            <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin:0;">🛠️ My Service Listings (${myServices.length})</h3>
            <p style="font-size:12px;color:var(--text-muted);margin-top:2px;">Manage your offerings, edit details, or toggle active status</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <button onclick="openServiceModal()" class="btn-primary" style="padding:8px 14px;font-size:13px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
              ➕ Add New Service
            </button>
            <button onclick="navigate('browse')" style="background:none;border:none;color:var(--primary);font-weight:600;font-size:13px;cursor:pointer;">Browse Catalog →</button>
          </div>
        </div>
        ${myServices.length === 0 ? `
          <div style="text-align:center;padding:32px 20px;color:var(--text-muted);font-size:14px;background:var(--bg);border-radius:12px;">
            <div style="font-size:36px;margin-bottom:8px;">🌸</div>
            <p style="font-weight:600;color:var(--text);margin-bottom:4px;">No services listed yet.</p>
            <p style="font-size:13px;margin-bottom:16px;">Add your first service to start receiving bookings from customers in your area.</p>
            <button onclick="openServiceModal()" class="btn-primary" style="display:inline-flex;margin:0 auto;">➕ Add Your First Service</button>
          </div>
        ` : `
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px;">
            ${myServices.map(s => {
              const safeName = typeof escapeHTML === 'function' ? escapeHTML(s.service_name || s.name || '') : (s.service_name || s.name || '');
              const safeCat = typeof escapeHTML === 'function' ? escapeHTML(s.category || 'Service') : (s.category || 'Service');
              const safeDesc = typeof escapeHTML === 'function' ? escapeHTML(s.description || '') : (s.description || '');
              const safeLoc = typeof escapeHTML === 'function' ? escapeHTML(s.location || '') : (s.location || '');
              const isActive = s.is_active !== false;

              return `
                <div style="border:1.5px solid var(--border);border-radius:14px;padding:16px;background:var(--bg);display:flex;flex-direction:column;justify-content:space-between;position:relative;">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
                      <div style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase;letter-spacing:0.5px;">${safeCat}</div>
                      <span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:12px;${isActive ? 'background:#e8f5e9;color:#2e7d32;' : 'background:#ffebee;color:#c62828;'}">
                        ${isActive ? '● Active' : '○ Inactive'}
                      </span>
                    </div>
                    <div style="font-weight:700;font-size:15px;color:var(--text);margin-bottom:4px;">${safeName}</div>
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">📍 ${safeLoc}</div>
                    <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;line-height:1.4;">${safeDesc.substring(0, 75)}${safeDesc.length > 75 ? '...' : ''}</div>
                  </div>
                  <div style="border-top:1px solid var(--border);padding-top:10px;margin-top:6px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                      <span style="font-weight:800;font-size:15px;color:var(--primary);">₹${Number(s.price) || 0}/hr</span>
                      <button onclick="openDetail('${s.id}')" style="background:#fff;border:1px solid var(--border);border-radius:6px;padding:3px 8px;font-size:11px;font-weight:600;cursor:pointer;color:var(--text);">Preview</button> ${typeof task10PkgButton === 'function' ? task10PkgButton(s.id) : ''} ${typeof task11BoostButton === 'function' ? task11BoostButton(s.id, s.is_active !== false) : ''}
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button onclick="openServiceModal('${s.id}')" style="flex:1;background:#fff;border:1.5px solid var(--border);border-radius:8px;padding:6px;font-size:12px;font-weight:600;cursor:pointer;color:var(--text);font-family:'DM Sans',sans-serif;">
                        ✏️ Edit
                      </button>
                      <button onclick="toggleServiceStatus('${s.id}', ${!isActive})" style="flex:1;background:none;border:1.5px solid ${isActive ? '#e57373' : '#4caf50'};border-radius:8px;padding:6px;font-size:12px;font-weight:600;cursor:pointer;color:${isActive ? '#c62828' : '#2e7d32'};font-family:'DM Sans',sans-serif;">
                        ${isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  }

  profileEl.querySelector('.section').innerHTML = `
    <!-- Profile Header -->
    <div style="display:flex;align-items:center;gap:20px;background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;margin-bottom:24px;box-shadow:var(--shadow);">
      <div style="width:80px;height:80px;border-radius:20px;background:linear-gradient(135deg,var(--primary),var(--accent));display:flex;align-items:center;justify-content:center;font-size:42px;flex-shrink:0;box-shadow:0 6px 20px rgba(194,24,91,0.3);">
        ${userRole === 'provider' ? '🔧' : '👩'}
      </div>
      <div style="flex:1;">
        <div style="font-family:'Playfair Display',serif;font-size:26px;font-weight:800;" id="profilePageName">${displayName}</div>
        <div style="color:var(--primary);font-weight:600;margin-top:2px;">${roleBadge}${roleBadgeSub ? ` <span style="font-size:11px;color:var(--text-muted);font-weight:500;">· ${roleBadgeSub}</span>` : ''}</div>
        <div style="color:var(--text-muted);font-size:13px;margin-top:4px;">📧 ${currentUser.email}</div>
        ${phone ? `<div style="color:var(--text-muted);font-size:13px;margin-top:2px;">📱 ${phone}</div>` : ''}
        ${address ? `<div style="color:var(--text-muted);font-size:13px;margin-top:2px;">📍 ${address}</div>` : ''}
      </div>
      <button onclick="handleLogout()" style="background:none;border:2px solid #e57373;color:#e57373;padding:8px 16px;border-radius:12px;font-size:13px;font-weight:600;cursor:pointer;font-family:'DM Sans',sans-serif;transition:all var(--transition);white-space:nowrap;">
        🚪 Logout
      </button>
    </div>

    <!-- Quick Stats -->
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:14px;margin-bottom:24px;">
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:16px;padding:20px;text-align:center;cursor:pointer;" onclick="navigate('cart')">
        <div style="font-size:28px;margin-bottom:8px;">🛒</div>
        <div style="font-weight:700;font-size:15px;" id="cartCount2">${cart.length} ${cart.length === 1 ? 'Item' : 'Items'}</div>
        <div style="font-size:12px;color:var(--text-muted);">in Cart</div>
      </div>
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:16px;padding:20px;text-align:center;cursor:pointer;" onclick="navigate('bookings')">
        <div style="font-size:28px;margin-bottom:8px;">📋</div>
        <div style="font-weight:700;font-size:15px;" id="profileBookingsCount">${typeof userBookings !== 'undefined' ? userBookings.length : 0} Bookings</div>
        <div style="font-size:12px;color:var(--text-muted);">${userRole === 'provider' ? 'Requests' : 'Appointments'}</div>
      </div>
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:16px;padding:20px;text-align:center;">
        <div style="font-size:28px;margin-bottom:8px;">🏷</div>
        <div style="font-weight:700;font-size:15px;">${isAdminUser === true ? 'Admin' : (userRole === 'provider' ? 'Provider' : 'Customer')}</div>
        <div style="font-size:12px;color:var(--text-muted);">Account Type</div>
      </div>
      <div style="background:#fff;border:1.5px solid var(--border);border-radius:16px;padding:20px;text-align:center;">
        <div style="font-size:28px;margin-bottom:8px;">📅</div>
        <div style="font-weight:700;font-size:15px;">${new Date(currentProfile?.created_at || Date.now()).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</div>
        <div style="font-size:12px;color:var(--text-muted);">Member Since</div>
      </div>
    </div>

    ${providerServicesHTML}

    ${typeof shouldShowAdminUI === 'function' && shouldShowAdminUI(isAdminUser, isAdminResolved) ? '<div id="profileAdminMount" style="margin-bottom:24px;"></div>' : ''}

    ${_safeMountHtml(() => (typeof task10ProfileWidgetsHTML === 'function' && userRole === 'provider') ? task10ProfileWidgetsHTML() : '')}
    ${_safeMountHtml(() => (typeof task8EmergencyContactCard === 'function') ? task8EmergencyContactCard() : '')}
    ${_safeMountHtml(() => (typeof task8VerificationCard === 'function') ? task8VerificationCard() : '')}

    <!-- Edit Profile Form -->
    <div style="background:#fff;border:1.5px solid var(--border);border-radius:var(--card-radius);padding:28px;box-shadow:var(--shadow);">
      <h3 style="font-family:'Playfair Display',serif;font-size:20px;font-weight:700;margin-bottom:20px;">✏️ Edit Profile</h3>
      <form onsubmit="handleProfileUpdate(event)">
        <div class="form-group">
          <label class="form-label">Full Name</label>
          <input class="form-input" type="text" id="profile-edit-name" value="${displayName}">
        </div>
        <div class="form-group">
          <label class="form-label">Phone Number</label>
          <input class="form-input" type="tel" id="profile-edit-phone" value="${phone}">
        </div>
        <div class="form-group">
          <label class="form-label">Address / locality</label>
          <textarea class="form-input" id="profile-edit-address" rows="2" placeholder="e.g. 12, 4th Cross, Indiranagar, Bengaluru 560038" style="resize:vertical;">${address}</textarea>
          <p style="font-size:11px;color:var(--text-muted);margin-top:4px;">Used to show providers near you. Include your area and pincode.</p>
        </div>
        <div class="form-group">
          <label class="form-label">Account Type</label>
          <input class="form-input" type="text" value="${userRole === 'provider' ? 'Service Provider' : 'Customer'}" disabled style="opacity:0.6;cursor:not-allowed;">
          <p style="font-size:11px;color:var(--text-muted);margin-top:4px;">Account type cannot be changed.</p>
        </div>
        <button class="book-btn" type="submit" id="profile-save-btn">💾 Save Changes</button>
      </form>
    </div>
  `;

  // Mount the admin dashboard inside the profile page (admins only)
  if (typeof task10MountProfileWidgets === 'function') task10MountProfileWidgets();
  if (typeof task11RenderProCard === 'function') task11RenderProCard(document.getElementById('proMount'));
  const adminMount = document.getElementById('profileAdminMount');
  if (adminMount && typeof renderAdminPage === 'function') {
    renderAdminPage(adminMount);
  }
}

// ───────── Navigation Guard ─────────
// Called from the patched navigate() — blocks access if not authenticated
function authGuard(page) {
  // Admin panel lives inside Profile; any 'admin' route redirects appropriately
  if (page === 'admin') {
    const target = (typeof adminRouteTarget === 'function') ? adminRouteTarget(isAdminUser === true) : 'home';
    navigate(target);
    return false;
  }
  // Protected pages that require login
  const protectedPages = ['checkout', 'bookings'];

  if (protectedPages.includes(page) && !currentUser) {
    showToast('🔑', 'Please sign in first.');
    navigate('login');
    return false;
  }
  return true;
}

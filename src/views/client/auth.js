/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { auth as apiAuth } from '../../lib/api.js';
import { getIconSvg } from '../../lib/icons.js';
import { normalizePhilippinePhone } from '../../lib/validation.js';
import { assetUrl } from '../../lib/businessInfo.js';

let isRegisterMode = false;
let authError = '';
let isOwner = false;
let lastAuthMode = null;
let authSubmitting = false;

function showAuthError(message) {
  authError = message;
  const form = document.getElementById('auth-form');
  if (!form) return;
  let banner = document.getElementById('auth-error-msg');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'auth-error-msg';
    banner.className = 'p-3 bg-red-50 border border-red-200 text-[#b3261e] rounded-[8px] text-xs flex items-center gap-2';
    banner.setAttribute('role', 'alert');
    form.parentElement?.insertBefore(banner, form);
  }
  banner.innerHTML = getIconSvg('alertCircle', 'w-4 h-4 shrink-0');
  const span = document.createElement('span');
  span.textContent = message;
  banner.appendChild(span);
}

function clearAuthError() {
  authError = '';
  document.getElementById('auth-error-msg')?.remove();
}

export function renderAuth() {
  isRegisterMode = state.authMode === 'register';
  isOwner = state.authMode === 'owner';
  const modeChanged = lastAuthMode !== null && lastAuthMode !== state.authMode;
  if (modeChanged) authError = '';
  lastAuthMode = state.authMode;
  return `
    <div class="max-w-md mx-auto px-4 py-12${modeChanged ? ' auth-switch' : ''}">
      <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] p-6 sm:p-8 card-shadow space-y-6">
        <!-- Brand / Header -->
        <div class="text-center space-y-2">
          <picture class="mx-auto w-12 h-12 rounded-full overflow-hidden">
            <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
            <img src="${assetUrl('/images/logo2.png')}" alt="Ate My's Kakanin logo" width="48" height="48" loading="eager" class="w-12 h-12 object-contain" />
          </picture>
          <h1 class="font-serif text-2xl font-bold text-[#754426]">
            ${isOwner ? 'Owner Login' : isRegisterMode ? 'Create an Account' : "Welcome to Ate My's"}
          </h1>
          <p class="text-xs text-[#74685e]">
            ${
              isRegisterMode
                ? 'Register to place bulk bilao requests and track pickup status.'
                : 'Log in to manage your bulk pre-orders and track schedules.'
            }
          </p>
        </div>

        ${
          authError
            ? `
          <div class="p-3 bg-red-50 border border-red-200 text-[#b3261e] rounded-[8px] text-xs flex items-center gap-2" role="alert">
            ${getIconSvg('alertCircle', 'w-4 h-4 shrink-0')}
            <span>${authError}</span>
          </div>
        `
            : ''
        }

        <form id="auth-form" class="space-y-4">
          ${
            isRegisterMode
              ? `
            <div>
              <label for="auth-name" class="block text-xs font-semibold text-[#332b25] mb-1">
                Full Name <span class="text-[#754426]">*</span>
              </label>
              <input
                type="text"
                id="auth-name"
                required
                placeholder="Juan Dela Cruz"
                class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-[8px] border border-[#e7ddd1] bg-white focus:outline-none focus:ring-1 focus:ring-[#754426]"
              />
              <p id="auth-name-error" class="text-xs text-[#b3261e] mt-1 hidden"></p>
            </div>

            <div>
              <label for="auth-email-addr" class="block text-xs font-semibold text-[#332b25] mb-1">
                Email (optional) <span class="text-[#754426]">*</span>
              </label>
              <input
                type="email"
                id="auth-email-addr"
                placeholder="you@example.com"
                class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-[8px] border border-[#e7ddd1] bg-white focus:outline-none focus:ring-1 focus:ring-[#754426]"
              />
              <p id="auth-email-addr-error" class="text-xs text-[#b3261e] mt-1 hidden"></p>
              <p class="text-[10px] text-[#74685e] mt-1">Optional. Used for order confirmations and status updates. You can add or change it later in your Profile.</p>
            </div>
          `
              : ''
          }

          <div>
            <label for="auth-email" class="block text-xs font-semibold text-[#332b25] mb-1">
              ${isOwner ? 'Username' : 'Phone Number'} <span class="text-[#754426]">*</span>
            </label>
            <input
              type="${isOwner ? 'text' : 'tel'}"
              id="auth-email"
              required
              placeholder="${isOwner ? 'owner' : '09XXXXXXXXX'}"
              class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-[8px] border border-[#e7ddd1] bg-white focus:outline-none focus:ring-1 focus:ring-[#754426]"
            />
            <p id="auth-email-error" class="text-xs text-[#b3261e] mt-1 hidden"></p>
          </div>

          <div>
            <label for="auth-password" class="block text-xs font-semibold text-[#332b25] mb-1">
              Password <span class="text-[#754426]">*</span>
            </label>
            <input
              type="password"
              id="auth-password"
              required
              placeholder="Enter your password"
              class="w-full px-3.5 py-2 text-xs sm:text-sm rounded-[8px] border border-[#e7ddd1] bg-white focus:outline-none focus:ring-1 focus:ring-[#754426]"
            />
            <p id="auth-password-error" class="text-xs text-[#b3261e] mt-1 hidden"></p>
          </div>

          ${
            isRegisterMode
              ? `
            <!-- Live Password Checklist -->
            <div id="password-checklist" class="p-3 bg-[#f4ede3]/50 rounded-[8px] text-xs text-[#74685e] space-y-1">
              <span class="font-semibold text-[#332b25] block mb-1">Password must include:</span>
              <div id="rule-length" class="flex items-center gap-1.5 text-gray-500">
                <span class="check-icon">○</span> At least 8 characters
              </div>
              <div id="rule-upper" class="flex items-center gap-1.5 text-gray-500">
                <span class="check-icon">○</span> Uppercase letter (A-Z)
              </div>
              <div id="rule-lower" class="flex items-center gap-1.5 text-gray-500">
                <span class="check-icon">○</span> Lowercase letter (a-z)
              </div>
              <div id="rule-number" class="flex items-center gap-1.5 text-gray-500">
                <span class="check-icon">○</span> Number (0-9)
              </div>
              <div id="rule-special" class="flex items-center gap-1.5 text-gray-500">
                <span class="check-icon">○</span> Special character (!@#$%^&*)
              </div>
            </div>
          `
              : ''
          }

          <button
            type="submit"
            data-auth-submit
            class="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors cursor-pointer"
          >
            ${isRegisterMode ? 'Create Account' : 'Log In'}
          </button>
          ${
            isRegisterMode
              ? `<p class="text-center text-xs text-[#74685e]">By creating an account you agree to our <a href="#privacy" class="font-semibold text-[#754426] hover:underline" data-page="privacy">Privacy Notice</a>.</p>`
              : ''
          }
        </form>

        <!-- Toggle mode -->
        <div class="text-center pt-2 border-t border-[#e7ddd1] text-xs text-[#74685e]">
          ${
            isRegisterMode
              ? `
            Already have an account?
            <button type="button" id="auth-mode-toggle" class="font-semibold text-[#754426] hover:underline cursor-pointer ml-1">
              Log in
            </button>
          `
              : `
            Don't have an account yet?
            <button type="button" id="auth-mode-toggle" class="font-semibold text-[#754426] hover:underline cursor-pointer ml-1">
              Create account
            </button>
          `
          }
        </div>
      </div>
    </div>
  `;
}

export function bindAuthEvents() {
  clearAuthError();
  const pw0 = document.getElementById('auth-password');
  if (pw0 && !document.getElementById('show-pw')) {
    pw0.parentElement.insertAdjacentHTML('beforeend', '<label class="flex items-center gap-1.5 mt-2 text-xs text-[#74685e] cursor-pointer"><input type="checkbox" id="show-pw" /> Show password</label>');
    document.getElementById('show-pw').addEventListener('change', (e) => { pw0.type = e.target.checked ? 'text' : 'password'; });
  }
  const card = document.getElementById('auth-form')?.parentElement;
  if (card) {
    if (isOwner) document.getElementById('auth-mode-toggle')?.parentElement.remove();
    card.insertAdjacentHTML('beforeend', `<p class="text-center text-xs text-[#74685e]"><a href="${isOwner ? '#login' : '#owner'}" class="font-semibold text-[#754426] hover:underline">${isOwner ? 'Customer login' : 'Owner login'}</a></p>`);
  }
  const toggleBtn = document.getElementById('auth-mode-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const nextMode = isRegisterMode ? 'login' : 'register';
      state.authMode = nextMode;
      clearAuthError();
      // Keep the URL in sync so reloads and back/forward keep the same mode.
      history.replaceState(null, '', nextMode === 'register' ? '#signup' : '#login');
      state.notify();
    });
  }

  const nameInput = document.getElementById('auth-name');
    const emailInput = document.getElementById('auth-email');
    const emailAddrInput = document.getElementById('auth-email-addr');
    const pwdInput = document.getElementById('auth-password');

  const setFieldError = (input, errorId, message) => {
    if (!input) return;
    const errorEl = document.getElementById(errorId);
    input.setAttribute('aria-invalid', 'true');
    if (errorEl) {
      input.setAttribute('aria-describedby', errorId);
      errorEl.textContent = message;
      errorEl.classList.remove('hidden');
    }
  };

  const clearFieldError = (input, errorId) => {
    if (!input) return;
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    const errorEl = document.getElementById(errorId);
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.classList.add('hidden');
    }
  };

  const validateName = () => (nameInput && !nameInput.value.trim() ? 'Please enter your name.' : '');

  const validateEmailAddr = () => {
    if (!emailAddrInput) return '';
    const value = emailAddrInput.value.trim();
    if (!value) return ''; // Optional
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      return 'Please enter a valid email address.';
    }
    if (value.length > 254) {
      return 'Email address is too long.';
    }
    return '';
  };

  const validateEmail = () => {
    if (!emailInput) return '';
    const value = emailInput.value.trim();
    if (!value) return isOwner ? 'Please enter your username.' : 'Please enter your phone number.';
    if (!isOwner && !normalizePhilippinePhone(value)) {
      return 'Please enter a valid Philippine mobile number (e.g., 09171234567 or +639171234567).';
    }
    return '';
  };

  const validatePassword = () => {
    if (!pwdInput) return '';
    const value = pwdInput.value;
    if (!value) return 'Please enter your password.';
    if (
      isRegisterMode &&
      (value.length < 8 ||
        !/[A-Z]/.test(value) ||
        !/[a-z]/.test(value) ||
        !/[0-9]/.test(value) ||
        !/[^A-Za-z0-9]/.test(value))
    ) {
      return 'Password does not meet all security requirements.';
    }
    return '';
  };

  const validateField = (input, errorId, validate) => {
    const message = validate();
    if (message) setFieldError(input, errorId, message);
    else clearFieldError(input, errorId);
    return !message;
  };

  if (nameInput) {
    nameInput.addEventListener('blur', () => validateField(nameInput, 'auth-name-error', validateName));
    nameInput.addEventListener('input', () => clearFieldError(nameInput, 'auth-name-error'));
  }
  if (emailAddrInput) {
    emailAddrInput.addEventListener('blur', () => validateField(emailAddrInput, 'auth-email-addr-error', validateEmailAddr));
    emailAddrInput.addEventListener('input', () => clearFieldError(emailAddrInput, 'auth-email-addr-error'));
  }
  if (emailInput) {
    emailInput.addEventListener('blur', () => validateField(emailInput, 'auth-email-error', validateEmail));
    emailInput.addEventListener('input', () => clearFieldError(emailInput, 'auth-email-error'));
  }
  if (pwdInput) {
    pwdInput.addEventListener('blur', () => validateField(pwdInput, 'auth-password-error', validatePassword));
    pwdInput.addEventListener('input', () => clearFieldError(pwdInput, 'auth-password-error'));
  }

  if (pwdInput && isRegisterMode) {
    pwdInput.addEventListener('input', () => {
      const val = pwdInput.value;
      const updateRule = (id, valid) => {
        const el = document.getElementById(id);
        if (el) {
          if (valid) {
            el.className = 'flex items-center gap-1.5 text-emerald-600 font-medium';
            el.innerHTML = '<span>✓</span> ' + el.innerText.replace(/^[○✓]\s*/, '');
          } else {
            el.className = 'flex items-center gap-1.5 text-gray-500';
            el.innerHTML = '<span>○</span> ' + el.innerText.replace(/^[○✓]\s*/, '');
          }
        }
      };
      updateRule('rule-length', val.length >= 8);
      updateRule('rule-upper', /[A-Z]/.test(val));
      updateRule('rule-lower', /[a-z]/.test(val));
      updateRule('rule-number', /[0-9]/.test(val));
      updateRule('rule-special', /[^A-Za-z0-9]/.test(val));
    });
  }

  const form = document.getElementById('auth-form');
  if (!form) return;

  // Scroll the auth container into view and focus the first input so the
  // login / sign-up / owner-login page is immediately visible and interactive
  // whenever it becomes active (including hash-switches and back/forward).
  const authContainer = document.querySelector(
    '.max-w-md.mx-auto.px-4.py-12, .max-w-md.mx-auto.px-4.py-12.auth-switch'
  );
  if (authContainer) {
    authContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstInput = authContainer.querySelector('input[required]');
    if (firstInput && !document.activeElement?.isEqualNode(firstInput)) {
      firstInput.focus({ preventScroll: true });
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAuthError();

    if (authSubmitting) return;

    clearFieldError(nameInput, 'auth-name-error');
    clearFieldError(emailInput, 'auth-email-error');
    clearFieldError(pwdInput, 'auth-password-error');

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.textContent : '';

    authSubmitting = true;
    if (submitBtn) {
      submitBtn.setAttribute('aria-busy', 'true');
      submitBtn.disabled = true;
      submitBtn.textContent = isRegisterMode ? 'Creating account...' : 'Signing in...';
    }

    const email = emailInput ? emailInput.value.trim() : '';
    const emailAddr = emailAddrInput ? emailAddrInput.value.trim() : '';
    const password = pwdInput ? pwdInput.value : '';
    const name = nameInput ? nameInput.value.trim() : '';

    if (isRegisterMode) {
      if (!name) {
        showAuthError('Please enter your name.');
        setFieldError(nameInput, 'auth-name-error', 'Please enter your name.');
        authSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
          submitBtn.textContent = originalBtnText;
        }
        nameInput?.focus();
        state.notify();
        return;
      }
      const emailAddrError = validateEmailAddr();
      if (emailAddrError) {
        showAuthError(emailAddrError);
        setFieldError(emailAddrInput, 'auth-email-addr-error', emailAddrError);
        authSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
          submitBtn.textContent = originalBtnText;
        }
        emailAddrInput?.focus();
        state.notify();
        return;
      }
      if (
        password.length < 8 ||
        !/[A-Z]/.test(password) ||
        !/[a-z]/.test(password) ||
        !/[0-9]/.test(password) ||
        !/[^A-Za-z0-9]/.test(password)
      ) {
        showAuthError('Password does not meet all security requirements.');
        setFieldError(pwdInput, 'auth-password-error', 'Password does not meet all security requirements.');
        authSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
          submitBtn.textContent = originalBtnText;
        }
        pwdInput?.focus();
        state.notify();
        return;
      }

      try {
        const user = await apiAuth.signup({ name, phone: email, password, confirm_password: password, email: emailAddr });
        // New customers who were not interrupted on the way to an order get a one-time welcome window.
        let firstTime = state.authRedirectTarget === 'landing';
        try {
          const key = 'amk_welcome_seen_' + user.id;
          if (localStorage.getItem(key)) firstTime = false;
          else localStorage.setItem(key, '1');
        } catch (e) {
          console.warn('Welcome-seen flag unavailable; showing welcome anyway.', e);
        }
        if (firstTime) {
          authSubmitting = false;
          await state.refreshUser();
          state.setPage('menu');
          state.openWelcome(user.name);
        } else {
          state.showToast(`Welcome, ${user.name}!`);
          authSubmitting = false;
          await state.refreshUser();
          state.setPage(state.authRedirectTarget || 'landing');
        }
      } catch (err) {
        authError = err.message || 'Registration failed.';
        showAuthError(authError);
        if (/mobile|phone/i.test(authError)) setFieldError(emailInput, 'auth-email-error', authError);
        else if (/password/i.test(authError)) setFieldError(pwdInput, 'auth-password-error', authError);
        authSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
          submitBtn.textContent = originalBtnText;
        }
        state.notify();
      }
    } else {
      const as = isOwner ? 'owner' : 'customer';
      try {
        const user = await apiAuth.login(email, password, as);
        state.showToast(`Welcome back, ${user.name}!`);
        // Persist scroll so the dashboard can restore it after cross-page redirect.
        sessionStorage.setItem('amk-scroll-login', String(window.scrollY));
        sessionStorage.setItem('amk-auth-mode', state.authMode);
        // Show loading skeleton so the redirect feels seamless, not a blank flash.
        const loader = document.createElement('div');
        loader.className = 'auth-loading';
        document.body.appendChild(loader);
        authSubmitting = false;
        await state.refreshUser();
        state.setPage(user.role === 'owner' ? 'admin' : state.authRedirectTarget || 'landing');
      } catch (err) {
        showAuthError(isOwner ? 'Invalid username or password.' : err.message || 'Invalid phone number or password.');
        authSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.removeAttribute('aria-busy');
          submitBtn.textContent = originalBtnText;
        }
        state.notify();
      }
    }
  });
}
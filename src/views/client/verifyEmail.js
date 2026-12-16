/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { auth as apiAuth } from '../../lib/api.js';
import { getIconSvg } from '../../lib/icons.js';
import { assetUrl } from '../../lib/businessInfo.js';

let verifySubmitting = false;
let verifyCompleted = false;
let verifyResult = null; // 'success' | 'failed'
let verifyToken = null;  // token tied to the completed result

export function renderVerifyEmail() {
  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const token = urlParams.get('token');

  // Preserve a completed result across re-renders (catalog load, state notify)
  // only if the token matches, so a new page navigation starts fresh.
  if (verifyCompleted && verifyResult === 'success' && token && token === verifyToken) {
    return `
      <div class="max-w-md mx-auto px-4 py-12">
        <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] p-6 sm:p-8 card-shadow space-y-6 text-center">
          <picture class="mx-auto w-12 h-12 rounded-full overflow-hidden">
            <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
            <img src="${assetUrl('/images/logo2.png')}" alt="Ate My's Kakanin logo" width="48" height="48" loading="eager" class="w-12 h-12 object-contain" />
          </picture>

          <h1 class="font-serif text-2xl font-bold text-[#754426]">Verify Email</h1>

          <div class="flex justify-center">
            ${getIconSvg('checkCircle', 'w-8 h-8 text-emerald-600')}
          </div>
          <p class="text-sm font-medium text-[#332b25]">Email verified successfully!</p>
          <p class="text-xs text-[#74685e]">You can now receive order updates via email.</p>
          <div class="flex justify-center gap-2 mt-4 pt-4 border-t border-[#e7ddd1]">
            <a href="#login" class="px-4 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors">Log In</a>
            <a href="#profile" class="px-4 py-2 text-xs font-medium text-[#754426] bg-white border border-[#e7ddd1] hover:bg-[#f4ede3] rounded-[8px] transition-colors">Go to Profile</a>
          </div>
        </div>
      </div>
    `;
  }

  if (verifyCompleted && verifyResult === 'failed' && token && token === verifyToken) {
    return `
      <div class="max-w-md mx-auto px-4 py-12">
        <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] p-6 sm:p-8 card-shadow space-y-6 text-center">
          <picture class="mx-auto w-12 h-12 rounded-full overflow-hidden">
            <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
            <img src="${assetUrl('/images/logo2.png')}" alt="Ate My's Kakanin logo" width="48" height="48" loading="eager" class="w-12 h-12 object-contain" />
          </picture>

          <h1 class="font-serif text-2xl font-bold text-[#754426]">Verify Email</h1>

          <div class="flex justify-center">
            ${getIconSvg('xCircle', 'w-8 h-8 text-red-600')}
          </div>
          <p class="text-sm font-medium text-[#332b25]">Verification Failed</p>
          <p class="text-xs text-[#74685e]">${verifyResult === 'failed' ? 'The link may be invalid, expired, or already used.' : ''}</p>
          <div class="flex justify-center gap-2 mt-4 pt-4 border-t border-[#e7ddd1]">
            <a href="#login" class="px-4 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors">Log In</a>
            <a href="#signup" class="px-4 py-2 text-xs font-medium text-[#754426] bg-white border border-[#e7ddd1] hover:bg-[#f4ede3] rounded-[8px] transition-colors">Create Account</a>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="max-w-md mx-auto px-4 py-12">
      <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] p-6 sm:p-8 card-shadow space-y-6 text-center">
        <picture class="mx-auto w-12 h-12 rounded-full overflow-hidden">
          <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
          <img src="${assetUrl('/images/logo2.png')}" alt="Ate My's Kakanin logo" width="48" height="48" loading="eager" class="w-12 h-12 object-contain" />
        </picture>

        <h1 class="font-serif text-2xl font-bold text-[#754426]">Verify Email</h1>

        ${token
          ? `
          <p id="verify-pending" class="text-xs text-[#74685e]">Verifying your email address...</p>
          <div id="verify-status" class="space-y-3">
            <div class="flex justify-center">
              ${getIconSvg('spinner', 'w-8 h-8 text-[#754426] animate-spin')}
            </div>
            <p class="text-xs text-[#74685e]">Please wait while we verify your email.</p>
          </div>
          `
          : `
          <div class="p-4 bg-red-50 border border-red-200 rounded-[8px] text-[#b3261e] text-xs">
            ${getIconSvg('alertCircle', 'w-4 h-4 inline-block align-middle mr-1.5')}
            <span>Invalid verification link. The link may be missing the verification token.</span>
          </div>
          <div class="flex justify-center gap-2 mt-4">
            <a href="#login" class="px-4 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors">Log In</a>
            <a href="#signup" class="px-4 py-2 text-xs font-medium text-[#754426] bg-white border border-[#e7ddd1] hover:bg-[#f4ede3] rounded-[8px] transition-colors">Create Account</a>
          </div>
        `}
      </div>
    </div>
  `;
}

export async function initVerifyEmail() {
  const urlParams = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const token = urlParams.get('token');

  if (!token) return;

  // A new token means a fresh page navigation — reset per-page verification state.
  if (token !== verifyToken) {
    verifySubmitting = false;
    verifyCompleted = false;
    verifyResult = null;
    verifyToken = token;
  }

  if (verifyCompleted || verifySubmitting) return;
  verifySubmitting = true;

  const renderInto = (html) => {
    // Remove the "Verifying..." line — it sits outside #verify-status and
    // would otherwise linger above the result.
    const pending = document.getElementById('verify-pending');
    if (pending) pending.remove();
    // Re-query the element at write time: a re-render triggered while the
    // verify POST was in flight (e.g. catalog load finishing) replaces the
    // DOM, so the element captured before the await may be detached. Writing
    // to a detached node leaves the visible page stuck on the spinner.
    const el = document.getElementById('verify-status');
    if (el) {
      el.innerHTML = html;
    } else {
      // No live #verify-status at all (view was replaced entirely): force a
      // re-render — renderVerifyEmail() now emits the completed result because
      // verifyCompleted/verifyResult are already set.
      state.notify();
    }
  };

  try {
    const result = await apiAuth.verifyEmail(token);
    verifyCompleted = true;
    verifyResult = 'success';

    if (result.ok) {
      renderInto(`
        <div class="flex justify-center">
          ${getIconSvg('checkCircle', 'w-8 h-8 text-emerald-600')}
        </div>
        <p class="text-sm font-medium text-[#332b25]">Email verified successfully!</p>
        <p class="text-xs text-[#74685e]">You can now receive order updates via email.</p>
        <div class="flex justify-center gap-2 mt-4 pt-4 border-t border-[#e7ddd1]">
          <a href="#login" class="px-4 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors">Log In</a>
          <a href="#profile" class="px-4 py-2 text-xs font-medium text-[#754426] bg-white border border-[#e7ddd1] hover:bg-[#f4ede3] rounded-[8px] transition-colors">Go to Profile</a>
        </div>
      `);
    }
  } catch (err) {
    verifyCompleted = true;
    verifyResult = 'failed';

    // Default to the friendly message for any failed verification — never
    // surface raw backend error text (e.g. "An unexpected error occurred."),
    // whatever status code the backend returns. Rate limiting and network
    // failures get their own specific messages below.
    let message = 'The link may be invalid, expired, or already used.';

    if (err.status === 429) {
      const retryAfter = err.retry_after || 3600;
      const minutes = Math.ceil(retryAfter / 60);
      message = `Too many verification attempts. Please wait ${minutes} minute(s) and try again.`;
    } else if (err.status === 0) {
      message = 'Cannot reach the server. Please check your connection and try again.';
    }

    renderInto(`
      <div class="flex justify-center">
        ${getIconSvg('xCircle', 'w-8 h-8 text-red-600')}
      </div>
      <p class="text-sm font-medium text-[#332b25]">Verification Failed</p>
      <p class="text-xs text-[#74685e]">${message}</p>
      <div class="flex justify-center gap-2 mt-4 pt-4 border-t border-[#e7ddd1]">
        <a href="#login" class="px-4 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors">Log In</a>
        <a href="#signup" class="px-4 py-2 text-xs font-medium text-[#754426] bg-white border border-[#e7ddd1] hover:bg-[#f4ede3] rounded-[8px] transition-colors">Create Account</a>
      </div>
    `);
  }
}
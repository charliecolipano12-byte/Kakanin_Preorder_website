/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { StorageService } from '../../lib/storage.js';
import { Catalog, estimateTotals } from '../../lib/catalog.js';
import { getIconSvg } from '../../lib/icons.js';
import { orders as ordersApi } from '../../lib/api.js';
import {
  getGcashNumber,
  getMaribankDetails,
  getPickupNote,
  getPaymentMethods,
} from '../../lib/businessInfo.js';

const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash', desc: 'Pay in cash when you pick up your order.' },
  { value: 'gcash', label: 'GCash', desc: 'Send your payment to the GCash account shown on the confirmation.' },
  { value: 'maribank', label: 'Maribank', desc: 'Send your payment to the Maribank account shown on the confirmation.' },
];

const LAST_ORDER_KEY = 'amk-last-placed-order';

let checkoutError = '';
let submitting = false;

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/`/g, '&#96;');
}

function peso(n) {
  return '₱' + Number(n || 0).toLocaleString();
}

function getEnabledPaymentMethods() {
  const tokens = new Set(
    String(getPaymentMethods() || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (!tokens.size) return PAYMENT_METHOD_OPTIONS.slice();
  const enabled = PAYMENT_METHOD_OPTIONS.filter(
    (o) => tokens.has(o.value) || tokens.has(o.label.toLowerCase())
  );
  return enabled.length ? enabled : PAYMENT_METHOD_OPTIONS.slice();
}

// Build display + payload lines from the cart, resolving against the catalog.
// A line whose package is gone is "No longer available" and is excluded from
// the order payload.
function buildCartLines() {
  const cart = StorageService.getCart();
  const pkgById = new Map(Catalog.packages.map((p) => [Number(p.id), p]));
  const prodById = new Map(Catalog.products.map((p) => [Number(p.id), p]));
  return cart.map((item) => {
    const pkg = pkgById.get(Number(item.package_id));
    const varietyIds = Array.isArray(item.varietyIds) ? item.varietyIds : [];
    const varieties = varietyIds.map((vid) => {
      const id = Number(vid);
      const product = prodById.get(id);
      const pieces = item.varietyPieces && typeof item.varietyPieces === 'object'
        ? Number(
            item.varietyPieces[vid] ??
            item.varietyPieces[String(vid)] ??
            item.varietyPieces[id] ??
            0
          )
        : 0;
      return {
        id,
        name: product ? product.name : 'No longer available',
        pieces: Number(pieces) || 0,
        available: !!product && product.is_available,
      };
    });
    const quantity = Number(item.quantity) || 1;
    return {
      id: item.id,
      package_id: Number(item.package_id),
      pkgName: pkg ? pkg.name : 'No longer available',
      pkgPieces: pkg ? Number(pkg.pieces) : 0,
      pkgAvailable: !!pkg,
      quantity,
      varieties,
      unitPrice: pkg ? Number(pkg.price) : 0,
      totalPrice: pkg ? Number(pkg.price) * quantity : 0,
    };
  });
}

function buildPayloadItems(lines) {
  const items = [];
  for (const line of lines) {
    if (!line.pkgAvailable) continue;
    const varieties = line.varieties
      .filter((v) => v.available && v.pieces > 0)
      .map((v) => ({ product_id: Number(v.id), pieces: Number(v.pieces) }));
    if (!varieties.length) continue;
    items.push({
      package_id: Number(line.package_id),
      quantity: Number(line.quantity) || 1,
      varieties,
    });
  }
  return items;
}

function showCheckoutError(message) {
  checkoutError = message;
  const banner = document.getElementById('checkout-error-msg');
  if (!banner) return;
  banner.textContent = message;
  banner.hidden = false;
}

function clearCheckoutError() {
  checkoutError = '';
  const banner = document.getElementById('checkout-error-msg');
  if (banner) {
    banner.textContent = '';
    banner.hidden = true;
  }
}

function setPlaceOrderBusy(busy) {
  const btn = document.getElementById('place-order-btn');
  if (!btn) return;
  btn.disabled = busy;
  btn.setAttribute('aria-busy', busy ? 'true' : 'false');
}

export function renderCheckout() {
  const user = state.currentUser;

  if (!user) {
    return `
      <div class="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 class="font-serif text-2xl font-bold text-[#754426]">Account Required</h1>
        <p class="text-sm text-[#74685e]">You must have an account to place a bulk kakanin order.</p>
        <button type="button" id="checkout-login-redirect" class="px-6 py-2.5 text-xs font-semibold text-white bg-[#754426] rounded-[10px] cursor-pointer">
          Log in or Sign up
        </button>
      </div>
    `;
  }

  const cart = StorageService.getCart();
  if (cart.length === 0) {
    return `
      <div class="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 class="font-serif text-2xl font-bold text-[#754426]">Cart is Empty</h1>
        <p class="text-sm text-[#74685e]">Add tray packages to your cart before proceeding to checkout.</p>
        <button type="button" id="checkout-menu-redirect" class="px-6 py-2.5 text-xs font-semibold text-white bg-[#754426] rounded-[10px] cursor-pointer">
          View Menu
        </button>
      </div>
    `;
  }

  const lines = buildCartLines();
  const payloadItems = buildPayloadItems(lines);
  const hasAvailableItems = payloadItems.length > 0;

  const availableLines = lines.filter((l) => l.pkgAvailable);
  const totals = estimateTotals(
    availableLines.map((l) => ({ package_id: l.package_id, quantity: l.quantity })),
    Catalog.packages,
    Catalog.discounts
  );

  const paymentMethods = getEnabledPaymentMethods();
  const defaultPayment = paymentMethods.some((m) => m.value === 'cash') ? 'cash' : paymentMethods[0].value;
  const pickupNote = String(getPickupNote() || '').trim();
  const minPickup = state.constructor.minPickupDate();

  const lineRows = lines
    .map((line) => {
      const varieties = line.varieties
        .map((v) => {
          if (!v.available) return `<span class="text-[#b3261e]">No longer available</span>`;
          return `<span>${escapeHtml(v.name)} ${v.pieces} pcs</span>`;
        })
        .join(' + ');
      if (!line.pkgAvailable) {
        return `
          <li class="checkout-summary-line checkout-summary-line--unavailable">
            <div class="checkout-summary-line-head">
              <span>${escapeHtml(line.pkgName)}</span>
              <span>—</span>
            </div>
            <div class="checkout-summary-line-sub">No longer available — removed from this order.</div>
          </li>
        `;
      }
      return `
        <li class="checkout-summary-line">
          <div class="checkout-summary-line-head">
            <span>${line.quantity}× ${escapeHtml(line.pkgName)} <span class="checkout-summary-muted">(${line.pkgPieces} pcs)</span></span>
            <span class="tabular-nums">${peso(line.totalPrice)}</span>
          </div>
          <div class="checkout-summary-line-sub">${varieties}</div>
        </li>
      `;
    })
    .join('');

  const radioCards = paymentMethods
    .map((method) => {
      const checked = method.value === defaultPayment;
      const extra =
        method.value === 'gcash' && getGcashNumber()
          ? `<span class="checkout-radio-meta">GCash ${escapeHtml(getGcashNumber())}</span>`
          : method.value === 'maribank' && getMaribankDetails()
            ? `<span class="checkout-radio-meta">${escapeHtml(getMaribankDetails())}</span>`
            : '';
      return `
        <label class="checkout-radio-card">
          <input type="radio" name="payment-method" value="${escapeAttr(method.value)}"${checked ? ' checked' : ''} />
          <span class="radio-dot" aria-hidden="true"></span>
          <span class="checkout-radio-body">
            <span class="checkout-radio-title">${escapeHtml(method.label)}</span>
            <span class="checkout-radio-desc">${escapeHtml(method.desc)}</span>
            ${extra}
          </span>
        </label>
      `;
    })
    .join('');

  return `
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <h1 class="font-serif text-3xl font-bold text-[#754426]">Checkout</h1>
        <p class="text-xs sm:text-sm text-[#74685e] mt-1">
          Confirm your pickup details and place your kakanin order.
        </p>
      </div>

      <form id="checkout-form" class="checkout-form" novalidate>
        <div class="checkout-main">
          <section class="checkout-card">
            <h2 class="checkout-card-title">
              <span class="text-[#d8994a]">${getIconSvg('calendar', 'w-5 h-5')}</span>
              <span>1. Pickup schedule</span>
            </h2>
            <div class="checkout-grid-2">
              <div>
                <label for="checkout-date" class="checkout-label">Preferred pickup date <span class="text-[#754426]">*</span></label>
                <input type="date" id="checkout-date" name="pickup_date" class="checkout-input" min="${minPickup}" value="${minPickup}" />
                <p class="checkout-hint">Choose a date at least 1 day from today. Every tray is cooked fresh.</p>
              </div>
              <div>
                <label for="checkout-time" class="checkout-label">Preferred pickup time (optional)</label>
                <input type="time" id="checkout-time" name="pickup_time" class="checkout-input" />
                <p class="checkout-hint">Leave blank if you are flexible; we will confirm the time with you.</p>
              </div>
            </div>
            ${pickupNote ? `<p class="checkout-note">${getIconSvg('info', 'w-4 h-4 shrink-0')}<span>${escapeHtml(pickupNote)}</span></p>` : ''}
          </section>

          <section class="checkout-card">
            <h2 class="checkout-card-title">
              <span class="text-[#d8994a]">${getIconSvg('wallet', 'w-5 h-5')}</span>
              <span>2. Payment method</span>
            </h2>
            <div class="checkout-radio-list">${radioCards}</div>
          </section>

          <section class="checkout-card">
            <label for="checkout-notes" class="checkout-label">Notes (optional)</label>
            <textarea id="checkout-notes" name="notes" rows="3" maxlength="500" class="checkout-input" placeholder="Allergies, special requests, or delivery details."></textarea>
            <div class="checkout-notes-meta"><span id="checkout-notes-count">0 / 500</span></div>
          </section>
        </div>

        <aside class="checkout-summary">
          <h2 class="checkout-card-title">Order summary</h2>
          <ul class="checkout-summary-list">${lineRows}</ul>

          <div class="checkout-summary-totals">
            <div class="checkout-summary-row">
              <span>Subtotal</span>
              <span class="tabular-nums">${peso(totals.subtotal)}</span>
            </div>
            ${totals.discount > 0
              ? `<div class="checkout-summary-row checkout-summary-row--discount">
                  <span>Discount (${totals.trays}+ trays)</span>
                  <span class="tabular-nums">-${peso(totals.discount)}</span>
                </div>`
              : ''}
            <div class="checkout-summary-row checkout-summary-row--estimated">
              <span>Estimated total</span>
              <span class="tabular-nums">${peso(totals.total)}</span>
            </div>
          </div>

          <div id="checkout-error-msg" class="checkout-error" role="alert" hidden></div>

          <p class="checkout-final-note">Final total is confirmed when you place your order.</p>

          <button type="submit" id="place-order-btn" class="place-order-btn"${hasAvailableItems ? '' : ' disabled aria-disabled="true"'}>
            ${getIconSvg('check', 'w-4 h-4')}
            <span>Place order</span>
          </button>
          ${hasAvailableItems
            ? ''
            : '<p class="checkout-hint checkout-hint--danger">No available items in your cart. Remove the unavailable trays or add new ones from the menu.</p>'}
        </aside>
      </form>
    </div>
  `;
}

export function bindCheckoutEvents() {
  clearCheckoutError();

  const loginRedirect = document.getElementById('checkout-login-redirect');
  if (loginRedirect) {
    loginRedirect.addEventListener('click', () => {
      state.setAuthRedirectTarget('checkout');
      state.setPage('login');
    });
  }

  const menuRedirect = document.getElementById('checkout-menu-redirect');
  if (menuRedirect) {
    menuRedirect.addEventListener('click', () => state.setPage('menu'));
  }

  const form = document.getElementById('checkout-form');
  if (!form) return;

  const dateInput = document.getElementById('checkout-date');
  const timeInput = document.getElementById('checkout-time');
  const notesInput = document.getElementById('checkout-notes');
  const notesCount = document.getElementById('checkout-notes-count');

  if (notesInput && notesCount) {
    const updateCount = () => {
      notesCount.textContent = `${notesInput.value.length} / 500`;
    };
    notesInput.addEventListener('input', updateCount);
    updateCount();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    clearCheckoutError();

    const dateVal = dateInput ? dateInput.value : '';
    const timeVal = timeInput ? timeInput.value : '';
    const notesVal = notesInput ? notesInput.value.trim() : '';
    const paymentRadio = document.querySelector('input[name="payment-method"]:checked');
    const paymentMethod = paymentRadio ? paymentRadio.value : 'cash';

    const minPickup = state.constructor.minPickupDate();

    if (!dateVal) {
      showCheckoutError('Please choose a pickup date.');
      dateInput?.focus();
      return;
    }
    if (dateVal < minPickup) {
      showCheckoutError('Please choose a pickup date at least 1 day from today.');
      dateInput?.focus();
      return;
    }

    const lines = buildCartLines();
    const payloadItems = buildPayloadItems(lines);
    if (payloadItems.length === 0) {
      showCheckoutError('No available items in your cart. Remove the unavailable trays or add new ones from the menu.');
      return;
    }

    const payload = {
      pickup_date: dateVal,
      payment_method: paymentMethod,
      items: payloadItems,
    };
    if (timeVal) payload.pickup_time = timeVal;
    if (notesVal) payload.notes = notesVal;

    // Snapshot the cart so a session-ended (401) response does not lose it.
    const cartSnapshot = StorageService.getCart();
    const ownerId = state.currentUser?.id ?? null;

    submitting = true;
    setPlaceOrderBusy(true);

    try {
      const order = await ordersApi.createOrder(payload);
      try { sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order)); } catch (e) { /* storage unavailable */ }
      StorageService.clearCart();
      state.setPage('confirmation');
    } catch (err) {
      if (err && err.status === 401) {
        // The shared 401 handler clears the session and redirects to login.
        // Restore the cart (and its owner) so it is still there afterwards.
        try {
          if (cartSnapshot.length) {
            StorageService.setCart(cartSnapshot);
            if (ownerId != null) StorageService.setCartOwner(ownerId);
          }
        } catch (e) { /* storage unavailable */ }
        return;
      }
      const message = err && err.message ? err.message : 'Could not place your order. Please try again.';
      showCheckoutError(message);
    } finally {
      submitting = false;
      if (state.page === 'checkout') setPlaceOrderBusy(false);
    }
  });
}
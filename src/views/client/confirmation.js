/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { getIconSvg } from '../../lib/icons.js';
import { getGcashNumber, getMaribankDetails } from '../../lib/businessInfo.js';

const LAST_ORDER_KEY = 'amk-last-placed-order';

const PAYMENT_LABELS = {
  cash: 'Cash',
  gcash: 'GCash',
  maribank: 'Maribank',
};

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

function readLastOrder() {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    if (!raw) return null;
    const order = JSON.parse(raw);
    return order && typeof order === 'object' && order.id != null ? order : null;
  } catch (e) {
    return null;
  }
}

// Format a YYYY-MM-DD string like "Thu, Dec 24, 2026". Parsed from parts and
// built as a local date so the weekday/day never shift across timezones.
function formatPickupDate(dateStr) {
  const s = String(dateStr || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return s;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

// Format an "HH:MM" string (e.g. "10:30" -> "10:30 AM") without building a JS
// Date from the time, which would produce Invalid Date / 1899 dates.
function formatPickupTime(timeStr) {
  const s = String(timeStr || '').trim();
  if (!s) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return s;
  let hour = Number(m[1]);
  const minute = m[2];
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${suffix}`;
}

function paymentDetails(method) {
  if (method === 'gcash') {
    const n = String(getGcashNumber() || '').trim();
    return n ? `GCash ${n}` : '';
  }
  if (method === 'maribank') {
    const d = String(getMaribankDetails() || '').trim();
    return d ? `Maribank ${d}` : '';
  }
  return '';
}

export function renderConfirmation() {
  const order = readLastOrder();

  if (!order) {
    return `
      <div class="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 class="font-serif text-2xl font-bold text-[#754426]">No Recent Order Found</h1>
        <p class="text-sm text-[#74685e]">You can view your full order history in My Orders.</p>
        <button type="button" id="confirmation-orders-btn" class="px-6 py-2.5 text-xs font-semibold text-white bg-[#754426] rounded-[10px] cursor-pointer">
          View my orders
        </button>
      </div>
    `;
  }

  const items = Array.isArray(order.items) ? order.items : [];
  const subtotal = Number(order.subtotal) || 0;
  const discount = Number(order.discount) || 0;
  const total = Number(order.total) || 0;
  const method = String(order.payment_method || '').toLowerCase();
  const methodLabel = PAYMENT_LABELS[method] || (order.payment_method ? String(order.payment_method) : '');
  const details = paymentDetails(method);
  const fulfillment = order.fulfillment || 'pickup';
  const isDelivery = fulfillment === 'delivery';

  const itemRows = items
    .map((item) => {
      const qty = Number(item.quantity) || 1;
      const pieces = Number(item.package_pieces) || 0;
      const varieties = Array.isArray(item.varieties) ? item.varieties : [];
      const varietyLine = varieties
        .map((v) => `${escapeHtml(v.name)} — ${Number(v.pieces) || 0} pcs`)
        .join(' + ');
      return `
        <li class="confirmation-item">
          <div class="confirmation-item-head">
            <span class="confirmation-item-name">${qty}× ${escapeHtml(item.package_name)}</span>
            <span class="confirmation-item-pieces">${pieces} pcs</span>
          </div>
          ${varietyLine ? `<div class="confirmation-item-varieties">${varietyLine}</div>` : ''}
        </li>
      `;
    })
    .join('');

  return `
    <div id="order-confirmation" class="order-confirmation max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div class="confirmation-head">
        <div class="confirmation-check">${getIconSvg('check', 'w-8 h-8')}</div>
        <h1 class="confirmation-title">Order received</h1>
        <p class="confirmation-subtitle">Thank you! Your kakanin order has been placed. We will confirm the details with you.</p>
      </div>

      <div class="confirmation-card">
        ${isDelivery ? `
        <div class="confirmation-delivery mb-4 p-4 bg-[#f4ede3] rounded-[10px] border border-[#e7ddd1] space-y-1">
          <div class="confirmation-pickup-row">
            <span class="confirmation-pickup-label">${getIconSvg('truck', 'w-4 h-4')}</span>
            <span>Delivery to ${escapeHtml(order.delivery_barangay || '')}</span>
          </div>
          <div class="confirmation-pickup-row">
            <span class="confirmation-pickup-label">${getIconSvg('mapPin', 'w-4 h-4')}</span>
            <span>${escapeHtml(order.delivery_address || '')}${order.delivery_landmark ? ` (${escapeHtml(order.delivery_landmark)})` : ''}</span>
          </div>
          <div class="confirmation-pickup-row">
            <span class="confirmation-pickup-label">${getIconSvg('calendar', 'w-4 h-4')}</span>
            <span>${escapeHtml(formatPickupDate(order.pickup_date))}${order.pickup_time ? ` · ${escapeHtml(formatPickupTime(order.pickup_time))}` : " · No set time; we'll confirm with you"}</span>
          </div>
          <div class="confirmation-total-row">
            <span>Delivery fee</span>
            <span class="tabular-nums">${Number(order.delivery_fee || 0) === 0 ? 'Free' : peso(order.delivery_fee || 0)}</span>
          </div>
        </div>
        ` : `
        <div class="confirmation-pickup">
          <div class="confirmation-pickup-row">
            <span class="confirmation-pickup-label">${getIconSvg('calendar', 'w-4 h-4')}</span>
            <span>${escapeHtml(formatPickupDate(order.pickup_date))}</span>
          </div>
          <div class="confirmation-pickup-row">
            <span class="confirmation-pickup-label">${getIconSvg('clock', 'w-4 h-4')}</span>
            <span>${order.pickup_time ? escapeHtml(formatPickupTime(order.pickup_time)) : "No set time; we'll confirm with you"}</span>
          </div>
        </div>
        `}

        <div class="confirmation-section">
          <h2 class="confirmation-section-title">Your trays</h2>
          <ul class="confirmation-items">${itemRows || '<li class="confirmation-item">No items.</li>'}</ul>
        </div>

        <div class="confirmation-totals">
          <div class="confirmation-total-row">
            <span>Subtotal</span>
            <span class="tabular-nums">${peso(subtotal)}</span>
          </div>
          ${discount > 0
            ? `<div class="confirmation-total-row confirmation-total-row--discount">
                <span>Discount</span>
                <span class="tabular-nums">-${peso(discount)}</span>
              </div>`
            : ''}
          <div class="confirmation-total-row confirmation-total-row--grand">
            <span>Total</span>
            <span class="tabular-nums">${peso(total)}</span>
          </div>
        </div>

        <div class="confirmation-payment">
          <span class="confirmation-payment-label">Payment method</span>
          <span class="confirmation-payment-value">${escapeHtml(methodLabel || '—')}</span>
          ${details ? `<span class="confirmation-payment-details">${escapeHtml(details)}</span>` : ''}
        </div>

        ${order.notes ? `<div class="confirmation-notes"><span class="confirmation-payment-label">Notes</span><p>${escapeHtml(order.notes)}</p></div>` : ''}

        <div class="confirmation-actions">
          <button type="button" id="confirmation-orders-btn" class="confirmation-action-btn confirmation-action-btn--primary">
            ${getIconSvg('arrowRight', 'w-4 h-4')}
            <span>View my orders</span>
          </button>
          <button type="button" id="confirmation-menu-btn" class="confirmation-action-btn confirmation-action-btn--secondary">
            <span>Back to menu</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function bindConfirmationEvents() {
  const ordersBtn = document.getElementById('confirmation-orders-btn');
  if (ordersBtn) ordersBtn.addEventListener('click', () => state.setPage('orders'));

  const menuBtn = document.getElementById('confirmation-menu-btn');
  if (menuBtn) menuBtn.addEventListener('click', () => state.setPage('menu'));
}
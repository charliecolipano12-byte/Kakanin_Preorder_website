/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { escapeHtml, formatPickupDate, statusInfo } from '../../lib/orderFormat.js';
import { orderCardHtml, bindOrderCardEvents } from '../shared/orderCard.js';

// Picker shown when the customer has more than one order so any order can be
// opened. The latest order (newest first) is selected by default.
function orderPickerHtml(orders, currentId) {
  if (!Array.isArray(orders) || orders.length < 2) return '';
  const options = orders
    .map((o) => {
      const info = statusInfo(o.status);
      const selected = String(o.id) === String(currentId) ? ' selected' : '';
      return `<option value="${escapeHtml(o.id)}"${selected}>#${escapeHtml(o.id)} · ${escapeHtml(info.label)} · ${escapeHtml(formatPickupDate(o.pickup_date))}</option>`;
    })
    .join('');
  return `
    <div class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] p-4 sm:p-5 space-y-1">
      <label for="track-order-picker" class="block text-xs font-semibold text-[#332b25]">Order to track</label>
      <select id="track-order-picker" class="w-full mt-1 px-3 py-2.5 text-sm rounded-[10px] border border-[#e7ddd1] bg-white">${options}</select>
      <p class="text-xs text-[#74685e]">${orders.length} orders on your account. The latest is selected by default.</p>
    </div>
  `;
}

export function renderTrackOrder() {
  const user = state.currentUser;
  if (!user) {
    return `<div class="max-w-xl mx-auto px-4 py-16 text-center space-y-4"><h1 class="font-serif text-2xl font-bold text-[#754426]">Log in to track orders</h1><p class="text-sm text-[#74685e]">You must be logged in to track your order.</p><button type="button" id="track-login-btn" class="min-h-[44px] px-6 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Log in</button></div>`;
  }

  let head = `<div><h1 class="font-serif text-3xl font-bold text-[#754426]">Track my order</h1><p class="text-sm text-[#74685e] mt-1">Follow your bilao from the kitchen to pickup.</p></div>`;
  const wrap = (inner) => `<div class="min-h-[70vh] py-10 sm:py-14 bg-[#fffdf9]"><div class="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">${head}${inner}</div>`;

  if (user.role !== 'customer') {
    return wrap(`<div id="track-empty" class="rounded-[18px] border border-dashed border-[#d8c3a5] bg-[#fffdf9] p-12 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-[#754426]">No orders to track yet</h2><p class="text-xs text-[#74685e]">Place an order and it will appear here.</p><button type="button" id="track-menu-btn" class="min-h-[44px] px-5 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Explore Menu</button></div>`);
  }

  const query = (state.trackingQuery || '').trim();
  const orders = Array.isArray(state.myOrders) ? state.myOrders : [];
  let order = null;
  let kind = 'active';

  if (query) {
    const st = state.trackedOrderStatus;
    if (st === 'loading' || st === 'idle') kind = 'loading';
    else if (st === 'error') kind = 'error';
    else if (st === 'notfound') kind = 'notfound';
    else if (state.trackedOrder) order = state.trackedOrder;
    else kind = 'notfound';
  } else {
    const st = state.myOrdersStatus;
    if (st === 'loading' || st === 'idle') kind = 'loading';
    else if (st === 'error') kind = 'error';
    else {
      order = orders[0] || null;
      if (!order) kind = 'empty';
    }
  }

  if (kind === 'loading') {
    return wrap(`<div class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] p-6 space-y-3" aria-busy="true" aria-live="polite"><div class="h-5 w-32 bg-[#f4ede3] rounded animate-pulse"></div><div class="h-3 w-full bg-[#f4ede3] rounded animate-pulse"></div><div class="h-3 w-3/4 bg-[#f4ede3] rounded animate-pulse"></div><div class="h-10 w-40 bg-[#f4ede3] rounded-full animate-pulse"></div></div>`);
  }
  if (kind === 'error') {
    const msg = query ? state.trackedOrderError : state.myOrdersError;
    return wrap(`<div class="rounded-[18px] border border-rose-200 bg-rose-50 p-8 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-rose-800">Could not load this order</h2><p class="text-sm text-rose-700">${escapeHtml(msg || 'Please try again.')}</p><button type="button" id="track-retry-btn" class="min-h-[44px] px-6 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Retry</button></div>`);
  }
  if (kind === 'notfound') {
    return wrap(`<div class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] p-8 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-[#754426]">Order not found</h2><p class="text-sm text-[#74685e]">We could not find that order for your account.</p><button type="button" id="track-orders-btn" class="min-h-[44px] px-6 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Back to My Orders</button></div>`);
  }
  if (kind === 'empty') {
    return wrap(`<div id="track-empty" class="rounded-[18px] border border-dashed border-[#d8c3a5] bg-[#fffdf9] p-12 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-[#754426]">No orders to track yet</h2><p class="text-xs text-[#74685e]">Place an order and it will appear here.</p><button type="button" id="track-menu-btn" class="min-h-[44px] px-5 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Explore Menu</button></div>`);
  }

  if (order && (order.fulfillment || 'pickup') === 'delivery') {
    head = `<div><h1 class="font-serif text-3xl font-bold text-[#754426]">Track my order</h1><p class="text-sm text-[#74685e] mt-1">Follow your order from the kitchen to your door.</p></div>`;
  }
  return wrap(`${orderPickerHtml(orders, order.id)}${orderCardHtml(order, { mode: 'detail' })}`);
}

export function bindTrackOrderEvents() {
  document.getElementById('track-login-btn')?.addEventListener('click', () => {
    state.setAuthRedirectTarget('track');
    state.setPage('login');
  });

  document.getElementById('track-retry-btn')?.addEventListener('click', () => {
    const q = (state.trackingQuery || '').trim();
    if (q) state.loadTrackedOrder(q, true);
    else state.loadMyOrders(true);
  });

  document.getElementById('track-refresh-btn')?.addEventListener('click', () => {
    const q = (state.trackingQuery || '').trim();
    if (q) state.loadTrackedOrder(q, true);
    state.loadMyOrders(true);
  });

  document.getElementById('track-orders-btn')?.addEventListener('click', () => state.setPage('orders'));
  document.getElementById('track-menu-btn')?.addEventListener('click', () => state.setPage('menu'));

  document.getElementById('track-order-picker')?.addEventListener('change', (e) => {
    state.setTrackingQuery(e.target.value);
  });

  // Same order detail, confirm step and cancel API call as the My Orders list;
  // reload the tracked order afterwards so the status and button update.
  bindOrderCardEvents(document, {
    onCancelled: (id) => state.loadTrackedOrder(id, true).then(() => state.loadMyOrders(true)),
  });
}
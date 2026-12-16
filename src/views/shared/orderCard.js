/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Single order card used by My Orders (profile) and Track my order. Both
// screens render the same detail — status chip, pickup details, items, totals,
// the pending-only Cancel flow — so there is one order detail screen, not two.

import { state } from '../../lib/state.js';
import { getBusinessPhone } from '../../lib/businessInfo.js';
import { escapeHtml, peso, formatPickupDate, formatPickupTime, paymentLabel, statusInfo } from '../../lib/orderFormat.js';

const TRACK_STEPS = [
  { status: 'pending', label: 'Pending' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'ready', label: 'Ready for pickup' },
  { status: 'completed', label: 'Completed' },
];

const CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>';

export function orderItemHtml(item) {
  const qty = Number(item.quantity) || 1;
  const pieces = Number(item.package_pieces) || 0;
  const varieties = Array.isArray(item.varieties) ? item.varieties : [];
  const varietyLine = varieties
    .map((v) => `${escapeHtml(v.name)} — ${Number(v.pieces) || 0} pcs`)
    .join(' + ');
  return `
    <li class="flex items-start justify-between gap-3 py-2 border-b border-[#e7ddd1]/60 last:border-0">
      <div class="min-w-0">
        <div class="text-sm font-semibold text-[#332b25]">${qty}× ${escapeHtml(item.package_name)}</div>
        <div class="text-xs text-[#74685e] mt-0.5">${varietyLine || '—'}</div>
      </div>
      <span class="text-xs font-semibold text-[#74685e] whitespace-nowrap">${pieces} pcs</span>
    </li>
  `;
}

export function orderStepsHtml(order) {
  const cancelled = order.status === 'cancelled';
  const isDelivery = (order.fulfillment || 'pickup') === 'delivery';
  const readyLabel = isDelivery ? 'Out for delivery' : 'Ready for pickup';
  const lastIdx = TRACK_STEPS.length - 1;
  const idx = cancelled ? -1 : Math.max(0, TRACK_STEPS.findIndex((s) => s.status === order.status));
  // The track line runs from 12.5% to 87.5% (75% of the width) across 4 steps.
  const pct = cancelled || idx < 0 ? 0 : Math.round((idx / lastIdx) * 75);
  const steps = TRACK_STEPS
    .map((s, i) => {
      const done = !cancelled && (i < idx || (i === idx && idx === lastIdx));
      const cls = cancelled ? '' : done ? 'done' : i === idx ? 'now' : '';
      const current = !cancelled && i === idx;
      const label = s.status === 'ready' ? readyLabel : s.label;
      return `
        <li>
          <div class="trk-step" ${current ? 'aria-current="step"' : ''}>
            <span class="trk-dot ${cls}">${done ? CHECK : i + 1}</span>
            <span class="trk-label">${label}</span>
          </div>
        </li>
      `;
    })
    .join('');
  return `
    <div class="relative">
      <div class="absolute left-[12.5%] right-[12.5%] top-[18px] h-1 rounded-full bg-[#eadfce]"></div>
      <div class="trk-fill absolute left-[12.5%] top-[18px] h-1 rounded-full bg-gradient-to-r from-[#d8994a] to-[#754426]" style="width:${pct}%"></div>
      <ol class="relative grid grid-cols-4 gap-1">${steps}</ol>
    </div>
  `;
}

function cancelledBannerHtml() {
  return `<div class="rounded-[12px] bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800"><strong class="block">Order cancelled</strong><span>This order was cancelled. You can place a new order from the menu.</span></div>`;
}

function cancelBtnHtml(order) {
  return `<button type="button" class="order-cancel-btn min-h-[44px] px-4 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-full cursor-pointer" data-action="ask-cancel" data-order-id="${escapeHtml(order.id)}">Cancel</button>`;
}

function cancelConfirmHtml(order) {
  return `
    <div class="order-cancel-confirm rounded-[12px] border border-rose-200 bg-rose-50 p-3 space-y-2" data-role="cancel-confirm" data-order-id="${escapeHtml(order.id)}" hidden>
      <p class="text-sm font-semibold text-rose-800">Cancel this order?</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="min-h-[44px] px-4 text-xs font-semibold text-[#754426] bg-white border border-[#754426] rounded-full cursor-pointer" data-action="keep" data-order-id="${escapeHtml(order.id)}">Keep order</button>
        <button type="button" class="min-h-[44px] px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full cursor-pointer" data-action="confirm-cancel" data-order-id="${escapeHtml(order.id)}">Yes, cancel</button>
      </div>
      <p class="order-cancel-error text-xs text-rose-700" data-role="cancel-error" role="alert" hidden></p>
    </div>`;
}

function actionsHtml(order, mode) {
  const canCancel = order.status === 'pending';
  if (mode === 'detail') {
    return `
      <div class="order-card-actions flex flex-wrap items-center gap-2">
        <button type="button" id="track-refresh-btn" class="min-h-[44px] px-4 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-full cursor-pointer">Refresh</button>
        <button type="button" id="track-orders-btn" class="min-h-[44px] px-4 text-xs font-semibold text-[#754426] border border-[#754426] hover:bg-[#f4ede3] rounded-full cursor-pointer">My Orders</button>
        <button type="button" id="track-menu-btn" class="min-h-[44px] px-4 text-xs font-semibold text-[#754426] border border-[#d8c3a5] hover:bg-[#f4ede3] rounded-full cursor-pointer">Menu</button>
        ${canCancel ? cancelBtnHtml(order) : ''}
      </div>
    `;
  }
  return `
    <div class="order-card-actions flex flex-wrap items-center gap-2">
      <button type="button" class="order-details-btn min-h-[44px] px-4 text-xs font-semibold text-[#754426] border border-[#754426] hover:bg-[#f4ede3] rounded-full cursor-pointer" data-action="details" data-order-id="${escapeHtml(order.id)}">View details</button>
      ${canCancel ? cancelBtnHtml(order) : ''}
    </div>
  `;
}

function bodyHtml(order, mode) {
  const items = (order.items || []).map(orderItemHtml).join('') || '<li class="text-xs text-[#74685e] py-2">No items.</li>';
  const time = order.pickup_time
    ? escapeHtml(formatPickupTime(order.pickup_time))
    : mode === 'detail' ? "No set time; we'll confirm with you" : 'No set time';
  
  const fulfillment = order.fulfillment || 'pickup';
  const fulfillmentLabel = fulfillment === 'delivery' ? 'Delivery' : 'Pickup';
  const fulfillmentIcon = fulfillment === 'delivery' ? 'truck' : 'mapPin';
  
  let fulfillmentHtml = '';
  if (fulfillment === 'delivery') {
    const barangay = escapeHtml(order.delivery_barangay || '');
    const address = escapeHtml(order.delivery_address || '');
    const landmark = escapeHtml(order.delivery_landmark || '');
    const fee = order.delivery_fee ? peso(order.delivery_fee) : '';
    fulfillmentHtml = `
      <div class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#74685e] mb-2">
        <span><span class="font-semibold text-[#332b25]">Fulfillment:</span> ${fulfillmentLabel}</span>
        <span><span class="font-semibold text-[#332b25]">Barangay:</span> ${barangay}</span>
        <span><span class="font-semibold text-[#332b25]">Address:</span> ${address}</span>
        ${landmark ? `<span><span class="font-semibold text-[#332b25]">Landmark:</span> ${landmark}</span>` : ''}
        ${fee ? `<span><span class="font-semibold text-[#332b25]">Delivery fee:</span> ${fee}</span>` : ''}
      </div>
      <div class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#74685e] mb-2">
        <span><span class="font-semibold text-[#332b25]">Schedule:</span> ${escapeHtml(formatPickupDate(order.pickup_date))}</span>
        <span><span class="font-semibold text-[#332b25]">Time:</span> ${time}</span>
      </div>
    `;
  } else {
    fulfillmentHtml = `
      <div class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#74685e] mb-2">
        <span><span class="font-semibold text-[#332b25]">Fulfillment:</span> ${fulfillmentLabel}</span>
        <span><span class="font-semibold text-[#332b25]">Pickup location:</span> P 2 Cawayan, Calinan, Davao City</span>
      </div>
      <div class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#74685e] mb-2">
        <span><span class="font-semibold text-[#332b25]">Pickup:</span> ${escapeHtml(formatPickupDate(order.pickup_date))}</span>
        <span><span class="font-semibold text-[#332b25]">Time:</span> ${time}</span>
      </div>
    `;
  }
  
  const notes = mode === 'detail' && order.notes && String(order.notes).trim()
    ? `<div class="rounded-[10px] bg-[#f4ede3]/60 border border-[#e7ddd1] p-3 text-xs text-[#74685e]"><span class="font-semibold text-[#332b25]">Notes:</span> ${escapeHtml(order.notes)}</div>`
    : '';
  const phone = mode === 'detail' ? getBusinessPhone() : '';

  return `
    ${fulfillmentHtml}

    <ul class="order-card-items">${items}</ul>

    <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e7ddd1]">
      <span class="text-xs text-[#74685e]">Total</span>
      <span class="order-card-total font-serif text-xl font-bold text-[#754426] tabular-nums">${peso(order.total)}</span>
    </div>
    <div class="text-xs text-[#74685e]"><span class="font-semibold text-[#332b25]">Payment:</span> ${escapeHtml(paymentLabel(order.payment_method))}</div>
    ${notes}
    ${phone ? `<p class="text-xs text-[#74685e]">Questions? Call ${escapeHtml(phone)}.</p>` : ''}
    ${actionsHtml(order, mode)}
    ${order.status === 'pending' ? cancelConfirmHtml(order) : ''}
  `;
}

// mode: 'list' (My Orders card) | 'detail' (Track my order detail)
export function orderCardHtml(order, options = {}) {
  const mode = options.mode === 'detail' ? 'detail' : 'list';
  const detail = mode === 'detail';
  const cancelled = order.status === 'cancelled';
  const info = statusInfo(order.status);
  const shell = detail
    ? 'rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] card-shadow overflow-hidden'
    : 'rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] card-shadow p-4 sm:p-5 space-y-3';
  const head = detail
    ? 'px-5 sm:px-7 py-5 bg-gradient-to-r from-[#f4ede3] via-[#f1e2cb] to-[#ead2ad] flex flex-wrap items-center justify-between gap-3'
    : 'flex flex-wrap items-start justify-between gap-3';
  const bodyWrap = detail ? 'px-5 sm:px-7 py-4 space-y-3' : 'space-y-3';

  return `
    <article class="order-card ${shell}" data-order-id="${escapeHtml(order.id)}" data-status="${escapeHtml(order.status)}">
      <div class="${head}">
        <div>
          <div class="text-xs uppercase tracking-widest text-[#a8794a] font-bold">Order</div>
          <div class="order-card-number font-mono text-lg font-bold text-[#754426]">#${escapeHtml(order.id)}</div>
        </div>
        <span class="order-status-chip inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${info.chip}" data-role="status-chip">
          <span class="w-2 h-2 rounded-full ${info.dot}" data-role="status-dot"></span><span data-role="status-label">${info.label}</span>
        </span>
      </div>

      ${detail ? `<div class="px-4 sm:px-7 pt-6 pb-2 ${cancelled ? 'trk-dim' : ''}">${cancelled ? cancelledBannerHtml() : orderStepsHtml(order)}</div>` : ''}

      <div class="${bodyWrap}">${bodyHtml(order, mode)}</div>
    </article>
  `;
}

// Shared Cancel flow: same confirm step and same cancel API call as the profile
// orders list. `onCancelled` lets the track screen reload its own order.
async function handleCancel(id, card, onCancelled) {
  const confirm = card.querySelector('[data-role="cancel-confirm"]');
  const errEl = card.querySelector('[data-role="cancel-error"]');
  const buttons = confirm ? confirm.querySelectorAll('button') : [];
  buttons.forEach((b) => { b.disabled = true; });

  try {
    await state.cancelMyOrder(id);
    // state.myOrders / state.trackedOrder now hold the cancelled order, so the
    // next render shows the Cancelled status and drops the Cancel button.
    if (typeof onCancelled === 'function') await onCancelled(id);
  } catch (err) {
    if (err && err.status === 409) {
      if (errEl) { errEl.textContent = err.message; errEl.hidden = false; }
      state.showToast(err.message);
      state.loadMyOrders(true);
    } else {
      state.showToast(err && err.message ? err.message : 'Could not cancel the order.');
      buttons.forEach((b) => { b.disabled = false; });
    }
  }
}

// Bind every order card under `root` (default: the whole document).
export function bindOrderCardEvents(root = document, options = {}) {
  const scope = root || document;
  scope.querySelectorAll('.order-card [data-action]').forEach((btn) => {
    const action = btn.dataset.action;
    const id = btn.dataset.orderId;
    const card = btn.closest('.order-card');
    if (!card) return;

    if (action === 'details') {
      btn.addEventListener('click', () => state.setTrackingQuery(String(id)));
    } else if (action === 'ask-cancel') {
      btn.addEventListener('click', () => {
        const confirm = card.querySelector('[data-role="cancel-confirm"]');
        const cancelBtn = card.querySelector('.order-cancel-btn');
        if (confirm) confirm.hidden = false;
        if (cancelBtn) cancelBtn.hidden = true;
      });
    } else if (action === 'keep') {
      btn.addEventListener('click', () => {
        const confirm = card.querySelector('[data-role="cancel-confirm"]');
        const cancelBtn = card.querySelector('.order-cancel-btn');
        if (confirm) confirm.hidden = true;
        if (cancelBtn) cancelBtn.hidden = false;
      });
    } else if (action === 'confirm-cancel') {
      btn.addEventListener('click', () => handleCancel(id, card, options.onCancelled));
    }
  });
}
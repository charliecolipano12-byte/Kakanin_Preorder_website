/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { escapeHtml } from '../../lib/orderFormat.js';
import { orderCardHtml, bindOrderCardEvents } from '../shared/orderCard.js';

function skeletonCards() {
  return Array.from({ length: 2 })
    .map(
      () => `
    <div class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] p-5 space-y-3">
      <div class="h-4 w-24 bg-[#f4ede3] rounded animate-pulse"></div>
      <div class="h-6 w-40 bg-[#f4ede3] rounded animate-pulse"></div>
      <div class="h-3 w-full bg-[#f4ede3] rounded animate-pulse"></div>
      <div class="h-3 w-3/4 bg-[#f4ede3] rounded animate-pulse"></div>
      <div class="h-9 w-32 bg-[#f4ede3] rounded-full animate-pulse"></div>
    </div>`
    )
    .join('');
}

export function renderOrders() {
  const user = state.currentUser;
  if (!user) {
    return `<section id="track-my-order" tabindex="-1" class="max-w-xl mx-auto px-4 py-16 text-center space-y-4 scroll-mt-24"><h1 class="font-serif text-2xl font-bold text-[#754426]">Log in to view orders</h1><p class="text-sm text-[#74685e]">You must be logged in to view your order history.</p><button type="button" id="orders-login-btn" class="min-h-[44px] px-6 text-xs font-semibold text-white bg-[#754426] rounded-full cursor-pointer">Log in</button></section>`;
  }

  const head = `<div class="flex flex-wrap items-end justify-between gap-3"><div><h1 class="font-serif text-3xl font-bold text-[#754426]">My Orders</h1><p class="text-sm text-[#74685e] mt-1">Your kakanin orders and their status.</p></div></div>`;
  const shell = (inner) => `<section id="track-my-order" tabindex="-1" class="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6 scroll-mt-24">${head}${inner}</section>`;

  const status = state.myOrdersStatus;
  const orders = Array.isArray(state.myOrders) ? state.myOrders : [];

  if (status === 'loading') {
    return shell(`<div class="space-y-3" aria-busy="true" aria-live="polite">${skeletonCards()}</div>`);
  }

  if (status === 'error') {
    return shell(`<div class="rounded-[18px] border border-rose-200 bg-rose-50 p-8 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-rose-800">Could not load your orders</h2><p class="text-sm text-rose-700">${escapeHtml(state.myOrdersError || 'Please try again.')}</p><button type="button" id="orders-retry-btn" class="min-h-[44px] px-6 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-full cursor-pointer">Retry</button></div>`);
  }

  if (!orders.length) {
    return shell(`<div id="orders-empty" class="rounded-[18px] border border-dashed border-[#d8c3a5] bg-[#fffdf9] p-12 text-center space-y-3"><h2 class="font-serif text-xl font-bold text-[#754426]">No orders yet</h2><p class="text-xs text-[#74685e]">Explore our menu to place your first party bilao.</p><button type="button" id="orders-menu-btn" class="min-h-[44px] px-5 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-full cursor-pointer">Explore Menu</button></div>`);
  }

  const cards = orders.map((o) => orderCardHtml(o, { mode: 'list' })).join('');
  return shell(`<div class="order-list grid gap-3">${cards}</div>`);
}

export function bindOrdersEvents() {
  document.getElementById('orders-login-btn')?.addEventListener('click', () => {
    state.setAuthRedirectTarget('orders');
    state.setPage('login');
  });
  document.getElementById('orders-menu-btn')?.addEventListener('click', () => state.setPage('menu'));
  document.getElementById('orders-retry-btn')?.addEventListener('click', () => state.loadMyOrders(true));

  // Cancel/confirm, Keep and View details are shared with the track screen.
  bindOrderCardEvents(document);
}
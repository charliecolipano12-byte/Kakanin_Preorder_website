/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { StorageService } from '../../lib/storage.js';
import { Catalog } from '../../lib/catalog.js';
import { estimateTotals } from '../../lib/catalog.js';
import { getIconSvg } from '../../lib/icons.js';
import { esc } from '../../lib/escape.js';
import { getDeliveryEnabled } from '../../lib/businessInfo.js';

export function renderCart() {
  const cart = StorageService.getCart();
  const user = state.currentUser;
  const packages = Catalog.packages;
  const products = Catalog.products;
  const pkgById = new Map(packages.map((p) => [Number(p.id), p]));
  const prodById = new Map(products.map((p) => [Number(p.id), p]));

  // Build line items with catalog lookups
  const lines = cart.map((item) => {
    const pkg = pkgById.get(Number(item.package_id));
    const unavailable = !pkg;
    const varietyLines = Array.isArray(item.varietyIds)
      ? item.varietyIds.map((vid) => {
          const p = prodById.get(Number(vid));
          const vPieces = item.varietyPieces && typeof item.varietyPieces === 'object'
            ? (item.varietyPieces[vid] ?? item.varietyPieces[String(vid)] ?? item.varietyPieces[Number(vid)])
            : 0;
          return {
            id: Number(vid),
            name: p ? p.name : 'No longer available',
            unavailable: !p || !p.is_available,
            pieces: Number(vPieces) || 0,
          };
        })
      : [];

    return {
      id: item.id,
      package_id: Number(item.package_id),
      pkgName: pkg ? pkg.name : 'No longer available',
      pkgUnavailable: unavailable,
      trayPieces: Number(item.trayPieces) || (pkg ? pkg.pieces : 0),
      unitPrice: pkg ? Number(pkg.price) : 0,
      quantity: item.quantity || 1,
      totalPrice: pkg ? Number(pkg.price) * (item.quantity || 1) : 0,
      varieties: varietyLines,
      unavailable,
    };
  });

  const totals = estimateTotals(
    lines.map((l) => ({ package_id: l.package_id, quantity: l.quantity })),
    packages,
    Catalog.discounts
  );
  const totalAmount = totals.total;
  const totalPieces = lines.reduce((sum, l) => l.unavailable ? sum : sum + (l.trayPieces * l.quantity), 0);

  if (lines.length === 0) {
    return `
      <div class="max-w-3xl mx-auto px-4 py-16 text-center space-y-6">
        <div class="w-16 h-16 rounded-full bg-[#f4ede3] text-[#754426] mx-auto flex items-center justify-center">
          ${getIconSvg('shoppingBag', 'w-8 h-8')}
        </div>
        <div class="space-y-2">
          <h1 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426]">Your Cart is Empty</h1>
          <p class="text-sm text-[#74685e] max-w-md mx-auto">
            You haven't customized any kakanin bilao trays yet. Start building your party tray package now!
          </p>
        </div>
        <div>
          <button
            type="button"
            id="cart-explore-btn"
            class="px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] transition-colors cursor-pointer inline-flex items-center gap-2"
          >
            <span>Explore Menu & Trays</span>
            ${getIconSvg('arrowRight', 'w-4 h-4')}
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pt-28 space-y-8">
      <div>
        <h1 class="font-serif text-3xl font-bold text-[#754426]">Your Pre-order Cart</h1>
        <p class="text-xs sm:text-sm text-[#74685e] mt-1">
          Review your customized bulk trays before proceeding to request pickup.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <!-- Line Items List -->
        <div class="lg:col-span-2 space-y-4">
          ${lines
            .map(
              (item) => `
            <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] p-4 sm:p-5 card-shadow flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div class="space-y-1.5 flex-1">
                <div class="flex items-center gap-2">
                  <h3 class="font-serif text-base sm:text-lg font-bold text-[#332b25]">${esc(item.pkgName)}</h3>
                  <span class="text-xs font-semibold text-[#74685e] bg-[#f4ede3] px-2 py-0.5 rounded-full">${item.trayPieces} pcs</span>
                </div>
                ${item.unavailable
                  ? `<p class="text-xs text-[#b3261e]"><strong>No longer available</strong> — this tray package is no longer in the catalog.</p>`
                  : `
                  <p class="text-xs text-[#74685e]">
                    <span class="font-medium text-[#332b25]">Varieties:</span>
                    ${item.varieties.map((v) => {
                      if (v.unavailable) return `<span class="text-[#b3261e]">No longer available</span>`;
                      const pcs = v.pieces ? ` ${v.pieces} pcs` : '';
                      return `<span>${esc(v.name)}${pcs}</span>`;
                    }).join(' + ')}
                  </p>
                  <div class="text-xs text-[#74685e]">
                    Unit price: <strong>₱${item.unitPrice.toLocaleString()}</strong>
                  </div>
                `}
              </div>

              <!-- Quantity Controls & Total -->
              <div class="flex items-center justify-between sm:justify-end w-full sm:w-auto gap-4 pt-3 sm:pt-0 border-t sm:border-0 border-[#e7ddd1]/50">
                ${item.unavailable
                  ? `
                  <button
                    type="button"
                    data-item-id="${item.id}"
                    class="cart-remove-btn p-2 text-[#b3261e] hover:text-[#b3261e] hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Remove item" aria-label="Remove item"
                  >
                    ${getIconSvg('trash', 'w-4 h-4')}
                  </button>
                  <div class="text-right min-w-[80px]">
                    <span class="text-xs text-[#74685e] block">Line total</span>
                    <div class="text-base font-bold font-serif text-[#b3261e] tabular-nums">—</div>
                  </div>
                  `
                  : `
                  <div class="inline-flex items-center border border-[#e7ddd1] rounded-[8px] overflow-hidden bg-white">
                    <button
                      type="button"
                      data-item-id="${item.id}"
                      data-current-qty="${item.quantity}"
                      class="cart-qty-minus-btn p-1.5 text-[#74685e] hover:bg-[#f4ede3] transition-colors cursor-pointer" aria-label="Decrease quantity"
                    >
                      ${getIconSvg('minus', 'w-3.5 h-3.5')}
                    </button>
                    <span class="w-10 text-center text-xs font-bold text-[#332b25]">${item.quantity}</span>
                    <button
                      type="button"
                      data-item-id="${item.id}"
                      data-current-qty="${item.quantity}"
                      class="cart-qty-plus-btn p-1.5 text-[#74685e] hover:bg-[#f4ede3] transition-colors cursor-pointer" aria-label="Increase quantity"
                    >
                      ${getIconSvg('plus', 'w-3.5 h-3.5')}
                    </button>
                  </div>

                  <div class="text-right min-w-[80px]">
                    <span class="text-xs text-[#74685e] block">Line total</span>
                    <div class="text-base font-bold font-serif text-[#754426] tabular-nums">₱${item.totalPrice.toLocaleString()}</div>
                  </div>

                  <button
                    type="button"
                    data-item-id="${item.id}"
                    class="cart-remove-btn p-2 text-[#74685e] hover:text-[#b3261e] hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Remove item" aria-label="Remove item"
                  >
                    ${getIconSvg('trash', 'w-4 h-4')}
                  </button>
                  `}
              </div>
            </div>
          `
            )
            .join('')}

          <div class="pt-2 flex items-center justify-between">
            <button
              type="button"
              id="cart-continue-btn"
              class="text-xs font-semibold text-[#754426] hover:text-[#d8994a] transition-colors cursor-pointer flex items-center gap-1.5"
            >
              ${getIconSvg('arrowRight', 'w-3.5 h-3.5 rotate-180')}
              <span>Add more trays from menu</span>
            </button>
            <button
              type="button"
              id="cart-clear-btn"
              class="text-xs font-semibold text-[#b3261e] hover:underline cursor-pointer"
            >
              Clear Cart
            </button>
          </div>
        </div>

        <!-- Order Summary Sidebar -->
        <div class="bg-[#f4ede3] rounded-[10px] border border-[#e7ddd1] p-6 space-y-5 sticky top-24">
          <h2 class="font-serif text-lg font-bold text-[#754426]">Order Summary</h2>

          <div class="space-y-2 text-xs text-[#74685e] border-b border-[#e7ddd1] pb-4">
            <div class="flex justify-between">
              <span>Tray packages:</span>
              <span class="font-semibold text-[#332b25]">${lines.filter((l) => !l.unavailable).length} package(s)</span>
            </div>
            <div class="flex justify-between">
              <span>Total kakanin pieces:</span>
              <span class="font-semibold text-[#332b25]">${totalPieces} pieces</span>
            </div>
            <div class="flex justify-between">
              <span>Delivery fee:</span>
              <span class="font-semibold text-[#332b25]">shown at checkout (Pickup is free)</span>
            </div>
          </div>

          <div class="space-y-3 text-xs text-[#74685e]">
            <div class="flex justify-between">
              <span>Subtotal:</span>
              <span class="font-semibold text-[#332b25]">₱${totals.subtotal.toLocaleString()}</span>
            </div>
            ${totals.discount > 0
              ? `
              <div class="flex justify-between text-emerald-700">
                <span>Discount (${totals.trays}+ trays):</span>
                <span class="font-semibold">-₱${totals.discount.toLocaleString()}</span>
              </div>
              `
              : ''}
          </div>

          <div class="flex items-center justify-between text-base font-bold text-[#332b25] pt-1 border-t border-[#e7ddd1] pt-4">
            <span>Estimated total</span>
            <span class="text-2xl font-serif text-[#754426] tabular-nums">₱${totals.total.toLocaleString()}</span>
          </div>

          <p class="text-xs text-[#9a5f1a] text-center italic leading-relaxed">
            Final total is confirmed when you place your order.
          </p>

          <div class="p-3.5 bg-[#fffdf9] rounded-[8px] border border-[#e7ddd1] text-xs text-[#74685e] leading-relaxed space-y-1">
            <div class="flex items-center gap-1.5 font-semibold text-[#332b25]">
              <span class="text-[#d8994a]">${getIconSvg('mapPin', 'w-3.5 h-3.5')}</span>
              <span>${getDeliveryEnabled() ? 'Pickup daily or delivery within Calinan District' : 'Pickup daily'}</span>
            </div>
            <p class="text-xs text-[#9a5f1a] font-medium">Flexible times, pay on pickup or delivery.</p>
            ${getDeliveryEnabled() ? '<p class="text-xs text-[#9a5f1a] font-medium">Delivery fee shown at checkout</p>' : ''}
          </div>

          <button
            type="button"
            id="cart-checkout-btn"
            class="w-full py-3 px-4 text-xs sm:text-sm font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <span>Proceed to Checkout</span>
            ${getIconSvg('arrowRight', 'w-4 h-4')}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function bindCartEvents() {
  const exploreBtn = document.getElementById('cart-explore-btn');
  if (exploreBtn) exploreBtn.addEventListener('click', () => state.setPage('menu'));

  const continueBtn = document.getElementById('cart-continue-btn');
  if (continueBtn) continueBtn.addEventListener('click', () => state.openTrayModal(null, continueBtn));

  const clearBtn = document.getElementById('cart-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      StorageService.clearCart();
      state.showToast('Cart cleared.');
    });
  }

  const minusBtns = document.querySelectorAll('.cart-qty-minus-btn');
  minusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.itemId;
      const current = parseInt(btn.dataset.currentQty, 10);
      StorageService.updateCartQuantity(itemId, current - 1);
    });
  });

  const plusBtns = document.querySelectorAll('.cart-qty-plus-btn');
  plusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.itemId;
      const current = parseInt(btn.dataset.currentQty, 10);
      StorageService.updateCartQuantity(itemId, current + 1);
    });
  });

  const removeBtns = document.querySelectorAll('.cart-remove-btn');
  removeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const itemId = btn.dataset.itemId;
      StorageService.removeFromCart(itemId);
      state.showToast('Item removed from cart.');
    });
  });

  const checkoutBtn = document.getElementById('cart-checkout-btn');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      // Signed-in state comes from the shared session (GET /auth/me), not
      // localStorage; wait for the initial check before deciding.
      await state.waitForSession();
      const user = state.currentUser;
      if (!user) {
        state.setAuthRedirectTarget('checkout');
        state.showToast('Please log in or sign up first to proceed to checkout.');
        window.location.hash = '#signup';
      } else {
        state.setPage('checkout');
      }
    });
  }
}

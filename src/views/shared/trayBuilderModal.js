/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { Catalog } from '../../lib/catalog.js';
import { StorageService } from '../../lib/storage.js';
import { getIconSvg } from '../../lib/icons.js';
import { TRAY_PHOTOS } from '../../data/trayPhotos.js';
import { assetUrl } from '../../lib/businessInfo.js';

const MAX_VARIETIES = 3;

const OWNER_ORDER_MESSAGE = 'Owner accounts cannot place orders. Please use a customer account.';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'seasonal', label: 'Seasonal' },
];

let modalState = {
  selectedTrayId: '',
  selectedVarietyIds: [],
  quantity: 1,
  pieces: {},
  activeTab: 'all',
  errorMsg: '',
  focusError: false,
};

let lastKey = '';

// Pending cart item awaiting the user's "add another bilao" / "proceed to cart"
// confirmation. Survives state.notify() re-renders like modalState/lastKey.
let confirmAdd = null;
let focusAddOnClose = false;

// After "Add another bilao": land on the varieties section once the re-render and scroll restore are done.
let focusVarieties = false;

// When true, the next render of an open modal applies the open animation;
// reset to false after that render so internal state.notify() re-renders do not replay it.
let playOpenAnimation = false;

// Global modal behavior (keydown focus trap, Escape close, scroll lock) is
// attached once when the modal opens and torn down when it closes, so listeners
// are never leaked across innerHTML re-renders.
let globalBound = false;
let stateUnsub = null;

const MODAL_CLOSE_MS = 240;

// The signed-in user is the shared in-memory session (GET /auth/me via
// state.currentUser) — the same source the navbar uses. It is never read from
// localStorage and never captured once at import time.
let sessionResolved = false;
let sessionWaitPending = false;

// If the builder opens before the initial session check finishes, wait for it
// and re-render once so the CTA is not stuck on the guest label.
function ensureSessionResolved() {
  if (sessionResolved || sessionWaitPending) return;
  sessionWaitPending = true;
  state.waitForSession().then(() => {
    sessionWaitPending = false;
    sessionResolved = true;
    if (state.trayModal.open && !state.trayModal.closing) state.notify();
  }).catch(() => {
    sessionWaitPending = false;
    sessionResolved = true;
  });
}

function resetSessionSync() {
  sessionResolved = false;
  sessionWaitPending = false;
}

export function initTrayModalState(initialVarietyId = null, initialTrayId = null) {
  const trays = Catalog.packages;
  const products = Catalog.products;
  const availableVarietyIds = new Set(products.filter((p) => p.is_available).map((p) => Number(p.id)));
  const defaultTray = trays[1] || trays[0];
  const chosenTray = (initialTrayId && trays.find((t) => Number(t.id) === Number(initialTrayId))) || defaultTray;
  // Ignore stale/unavailable variety IDs so a reopened builder never starts
  // with selections that cannot be rendered.
  const initialVariety = initialVarietyId && availableVarietyIds.has(Number(initialVarietyId)) ? Number(initialVarietyId) : null;
  modalState = {
    selectedTrayId: chosenTray ? Number(chosenTray.id) : (trays[0] ? Number(trays[0].id) : ''),
    selectedVarietyIds: initialVariety ? [initialVariety] : [],
    quantity: 1,
    pieces: {},
    activeTab: 'all',
    errorMsg: '',
    focusError: false,
  };
  lastKey = '';
  confirmAdd = null;
  focusAddOnClose = false;
  focusVarieties = false;
  playOpenAnimation = true;
  resetSessionSync();
}

// Restore a guest's saved tray build after they log in / sign up.
export function restoreGuestTray() {
  let raw = null;
  try { raw = sessionStorage.getItem('amk_guest_tray'); } catch (e) { /* ignore */ }
  if (!raw) return false;
  try {
    const saved = JSON.parse(raw);
    const trays = Catalog.packages;
    const products = Catalog.products;
    const availableVarietyIds = new Set(products.filter((p) => p.is_available).map((p) => Number(p.id)));
    const varietyIds = Array.isArray(saved.varietyIds)
      ? saved.varietyIds.map(Number).filter((id) => availableVarietyIds.has(id))
      : [];
    const tray = trays.find((t) => Number(t.id) === Number(saved.trayId)) || trays[1] || trays[0];
    modalState = {
      selectedTrayId: Number(tray.id),
      selectedVarietyIds: varietyIds,
      quantity: saved.quantity || 1,
      pieces: saved.pieces || {},
      activeTab: 'all',
      errorMsg: '',
      focusError: false,
    };
    lastKey = '';
    confirmAdd = null;
    focusAddOnClose = false;
    focusVarieties = false;
    playOpenAnimation = true;
    resetSessionSync();
    try { sessionStorage.removeItem('amk_guest_tray'); } catch (e) { /* ignore */ }
    return true;
  } catch (e) { return false; }
}

// Apply a freshly-authenticated user's saved guest tray: validate the
// persisted data, seed the modal state, remove the session key, and open
// the builder so the user's selections are preserved across the login flow.
export function applyGuestTrayIfPresent() {
  let raw = null;
  try { raw = sessionStorage.getItem('amk_guest_tray'); } catch (e) { /* ignore */ }
  if (!raw) return false;
  try { sessionStorage.removeItem('amk_guest_tray'); } catch (e) { /* ignore */ }
  let saved = null;
  try { saved = JSON.parse(raw); } catch (e) { return false; }
  if (!saved || typeof saved !== 'object') return false;

  const trays = Catalog.packages;
  const products = Catalog.products;
  const tray = trays.find((t) => Number(t.id) === Number(saved.trayId));
  if (!tray) return false;
  const availableVarietyIds = new Set(products.filter((p) => p.is_available).map((p) => Number(p.id)));
  const varietyIds = Array.isArray(saved.varietyIds)
    ? saved.varietyIds.map(Number).filter((id) => availableVarietyIds.has(id))
    : [];
  if (varietyIds.length === 0) return false;
  const pieces = (saved.pieces && typeof saved.pieces === 'object')
    ? Object.fromEntries(Object.entries(saved.pieces).filter(([k, v]) => varietyIds.includes(Number(k)) && Number.isFinite(Number(v)) && Number(v) > 0).map(([k, v]) => [Number(k), Number(v)]))
    : {};
  const quantity = Number.isFinite(Number(saved.quantity)) && Number(saved.quantity) >= 1 ? Math.min(99, Math.floor(Number(saved.quantity))) : 1;

  // Seed modal state directly so the restored guest selections survive the
  // open-transition render cycle (initTrayModalState would otherwise clear them).
  modalState = {
    selectedTrayId: Number(tray.id),
    selectedVarietyIds: varietyIds,
    quantity,
    pieces,
    activeTab: 'all',
    errorMsg: '',
    focusError: false,
  };
  lastKey = '';
  confirmAdd = null;
  focusAddOnClose = false;
  focusVarieties = false;
  playOpenAnimation = true;
  resetSessionSync();
  return true;
}

function ensurePieces() {
  const key = modalState.selectedTrayId + '|' + modalState.selectedVarietyIds.join(',');
  if (key === lastKey) return;
  lastKey = key;
  const t = Catalog.packages.find((x) => Number(x.id) === Number(modalState.selectedTrayId));
  const step = t && t.pieces % 5 !== 0 ? 1 : 5;
  const ids = modalState.selectedVarietyIds, n = ids.length || 1;
  const u = Math.floor((t ? t.pieces : 30) / step), b = Math.floor(u / n), r = u % n;
  modalState.pieces = {};
  ids.forEach((id, i) => { modalState.pieces[id] = (b + (i < r ? 1 : 0)) * step; });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function filterProducts(products) {
  if (modalState.activeTab === 'classic') return products.filter((p) => !p.is_seasonal);
  if (modalState.activeTab === 'seasonal') return products.filter((p) => p.is_seasonal);
  return products;
}

function tabCount(products, tabId) {
  if (tabId === 'classic') return products.filter((p) => !p.is_seasonal).length;
  if (tabId === 'seasonal') return products.filter((p) => p.is_seasonal).length;
  return products.length;
}

function toggleVariety(vId) {
  const idNum = Number(vId);
  const index = modalState.selectedVarietyIds.findIndex((id) => Number(id) === idNum);
  if (index >= 0) {
    modalState.selectedVarietyIds.splice(index, 1);
    delete modalState.pieces[idNum];
    modalState.errorMsg = '';
  } else if (modalState.selectedVarietyIds.length >= MAX_VARIETIES) {
    modalState.errorMsg = '';
  } else {
    modalState.selectedVarietyIds.push(idNum);
    modalState.errorMsg = '';
  }
}

function adjustPiece(id, d) {
  const nId = Number(id);
  const n = (modalState.pieces[nId] || 0) + d;
  if (n >= Math.abs(d)) {
    modalState.pieces[nId] = n;
  }
}

async function handleAddToCart() {
  // Read the live session from shared state at click time. The initial
  // GET /auth/me may still be in flight, so wait for it before deciding.
  await state.waitForSession();
  if (!state.trayModal.open || state.trayModal.closing) return;
  const user = state.currentUser;

  if (!user) {
    // Persist the guest's in-progress tray build so it survives the
    // login/signup redirect and can be restored after authentication.
    try {
      const trays = Catalog.packages;
      const selectedTray = trays.find((t) => Number(t.id) === Number(modalState.selectedTrayId)) || trays[0];
      const products = Catalog.products;
      const varietyIds = modalState.selectedVarietyIds.map(Number);
      const pieces = {};
      for (const id of varietyIds) pieces[id] = Number(modalState.pieces[id] || 0);
      sessionStorage.setItem('amk_guest_tray', JSON.stringify({
        trayId: Number(selectedTray.id),
        varietyIds,
        pieces,
        quantity: modalState.quantity,
      }));
    } catch (e) { /* storage unavailable */ }
    state.closeTrayModal({ immediate: true });
    state.setAuthRedirectTarget('menu');
    state.showToast('Please log in or sign up first to start building your order.');
    window.location.hash = '#login';
    return;
  }

  if (user.role === 'owner') {
    state.showToast(OWNER_ORDER_MESSAGE);
    return;
  }

  if (modalState.selectedVarietyIds.length === 0) {
    modalState.errorMsg = 'Please select at least 1 variety.';
    modalState.focusError = true;
    state.notify();
    return;
  }

  const trays = Catalog.packages;
  const products = Catalog.products;
  const selectedTray = trays.find((t) => Number(t.id) === Number(modalState.selectedTrayId)) || trays[0];
  const sum = modalState.selectedVarietyIds.reduce((a, id) => a + (modalState.pieces[Number(id)] ?? modalState.pieces[id] ?? 0), 0);
  if (modalState.selectedVarietyIds.length === 0) {
    modalState.errorMsg = '';
    modalState.focusError = true;
    state.notify();
    return;
  }
  if (!selectedTray || sum !== selectedTray.pieces) {
    modalState.errorMsg = '';
    modalState.focusError = true;
    state.notify();
    return;
  }
  const varietyIds = modalState.selectedVarietyIds.map(Number);
  const varietyPieces = {};
  for (const id of varietyIds) varietyPieces[id] = Number(modalState.pieces[id] || 0);
  const varietyNames = varietyIds.map((id) => {
    const p = products.find((x) => Number(x.id) === id);
    const name = p ? p.name : 'No longer available';
    return `${name} (${varietyPieces[id]} pcs)`;
  });

  confirmAdd = {
    item: {
      package_id: Number(selectedTray.id),
      product_id: Number(varietyIds[0]),
      trayPackageName: selectedTray.name,
      trayPieces: Number(selectedTray.pieces),
      pieces: Number(selectedTray.pieces),
      unitPrice: Number(selectedTray.price),
      varietyIds,
      varietyNames,
      varietyPieces,
      quantity: modalState.quantity,
      totalPrice: Number(selectedTray.price) * modalState.quantity,
    },
    trayName: selectedTray.name,
    trayPieces: Number(selectedTray.pieces),
    qty: modalState.quantity,
    totalPrice: Number(selectedTray.price) * modalState.quantity,
    varietyLines: varietyNames.slice(),
    varieties: varietyNames.join(' + '),
  };
  state.notify();
}


function resetBuilderForNewBilao() {
  modalState.selectedVarietyIds = [];
  modalState.pieces = {};
  modalState.quantity = 1;
  modalState.errorMsg = '';
  // Keep the tray size and the category tab so the customer does not lose context.
  lastKey = '';
}

function commitPending(addAnother) {
  if (!confirmAdd) return;
  const { item, trayName, trayPieces, qty } = confirmAdd;
  const user = state.currentUser;
  if (user) StorageService.setCartOwner(user.id);
  const label = qty > 1
    ? `${trayName} (${trayPieces} pcs) x${qty}`
    : `${trayName} (${trayPieces} pcs)`;
  StorageService.addToCart(item);
  if (user) StorageService.setCartOwner(user.id);
  if (addAnother) {
    state.showToast(`Added: ${label}`, {
      action: { label: 'View cart', goto: 'cart' },
    });
    resetBuilderForNewBilao();
    focusVarieties = true;
    confirmAdd = null;
    state.notify();
    return;
  }
  confirmAdd = null;
  state.closeTrayModal();
  state.setPage('cart');
  state.showToast(`Added: ${label}`);
}

function cancelPending() {
  confirmAdd = null;
  focusAddOnClose = true;
  state.notify();
}

function buildVarietyCard(product, inert, atMax, maxNoteId) {
  const isChecked = modalState.selectedVarietyIds.some((id) => Number(id) === Number(product.id));
  const disabled = (atMax && !isChecked) || !!inert;
  const nameAttr = escapeHtml(product.name);
  const image = String(product.image || '');
  const hasImage = Boolean(image);
  const webpSource = hasImage && image.endsWith('.jpg')
    ? `<source type="image/webp" srcset="${assetUrl(image.replace(/\.jpg$/, '.webp'))}" />`
    : '';
  const photo = hasImage
    ? `<picture class="tray-modal-variety-picture">${webpSource}<img src="${assetUrl(image)}" alt="" class="tray-modal-variety-photo" loading="lazy" /></picture>`
    : `<div class="tray-modal-variety-placeholder">${escapeHtml(product.name.slice(0, 1))}</div>`;
  const label = `${nameAttr}${isChecked ? ', selected' : ', not selected'}${atMax && !isChecked ? ', maximum 3 varieties reached' : ''}`;
  return `
    <button
      type="button"
      role="checkbox"
      data-variety-id="${product.id}"
      aria-checked="${isChecked}"
      aria-label="${label}"
      ${atMax && !isChecked ? `aria-describedby="${maxNoteId}"` : ''}
      ${disabled ? 'disabled' : ''}
      ${inert ? 'tabindex="-1"' : ''}
      class="tray-modal-variety-card ${isChecked ? 'tray-modal-variety-card--selected' : ''}${atMax && !isChecked ? ' tray-modal-variety-card--maxed' : ''}"
      title="${atMax && !isChecked ? 'Maximum 3 varieties per tray' : ''}"
    >
      <div class="tray-modal-selection-ring" aria-hidden="true">${isChecked ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}</div>
      ${photo}
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="tray-modal-variety-name" title="${nameAttr}">${nameAttr}</span>
          ${product.is_seasonal ? '<span class="tray-modal-tag">Seasonal</span>' : ''}
        </div>
        <p class="tray-modal-variety-desc">${escapeHtml(product.description)}</p>
      </div>
    </button>
  `;
}

function emptyState(heading, hint) {
  return `
    <div class="tray-modal-empty flex flex-col items-center gap-2 py-6 rounded-[10px] border border-[#e7ddd1]/60 bg-[#f4ede3]/40">
      <p class="text-xs font-semibold text-[#332b25]">${escapeHtml(heading)}</p>
      <p class="text-xs text-[#74685e] text-center">${escapeHtml(hint)}</p>
    </div>
  `;
}

function pieceRows(tray, products, inert) {
  const step = tray.pieces % 5 === 0 ? 5 : 1;
  const ids = modalState.selectedVarietyIds;
  const sum = ids.reduce((a, id) => a + (modalState.pieces[id] || 0), 0);
  const ok = sum === tray.pieces;
  const tab = inert ? ' tabindex="-1"' : '';
  const rows = ids.map((id) => {
    const nId = Number(id);
    const product = products.find((p) => Number(p.id) === nId);
    const name = escapeHtml(product ? product.name : 'No longer available');
    const value = modalState.pieces[nId] ?? modalState.pieces[id] ?? 0;
    return `<div class="tray-modal-piece-row"><span class="text-sm font-semibold text-[#332b25]" data-product-id="${nId}">${name}</span><div class="inline-flex items-center gap-2"><button type="button" class="tray-modal-piece-btn" data-piece-id="${nId}" data-dir="-${step}" aria-label="Decrease pieces for ${name}" title="&#8722;"${tab}>&#8722;</button><b class="w-10 text-center tabular-nums text-sm font-bold">${value}</b><button type="button" class="tray-modal-piece-btn" data-piece-id="${nId}" data-dir="${step}" aria-label="Increase pieces for ${name}" title="&#43;"${tab}>&#43;</button></div></div>`;
  }).join('');
  return `<div class="tray-modal-piece-panel"><div class="flex items-center justify-between mb-1"><label class="tray-modal-label">Pieces of each kakanin</label><span class="text-xs font-bold tabular-nums ${ok ? 'text-emerald-700' : 'text-[#b3261e]'}">${sum} / ${tray.pieces} pcs</span></div><div class="space-y-2">${rows}</div></div>`;
}

function renderConfirmDialog() {
  if (!confirmAdd) return '';
  const { trayName, trayPieces, qty, totalPrice, varietyLines } = confirmAdd;
  const lines = Array.isArray(varietyLines) ? varietyLines : [];
  const varietyHtml = lines.length
    ? '<div class="tray-modal-confirm-varieties"><div class="tray-modal-confirm-varieties-label">Varieties</div><ul class="tray-modal-confirm-variety-list">' +
      lines.map((line) => '<li>' + escapeHtml(line) + '</li>').join('') +
      '</ul></div>'
    : '';
  return '<div id="tray-add-confirm-backdrop" class="tray-modal-confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="tray-add-confirm-title" aria-describedby="tray-add-confirm-desc">' +
    '<div class="tray-modal-confirm-panel">' +
    '<div class="tray-modal-confirm-body">' +
    '<h3 id="tray-add-confirm-title" class="font-serif font-bold text-lg text-[#332b25]">Add this bilao to your order?</h3>' +
    '<p id="tray-add-confirm-desc" class="sr-only">Review your bilao selection, then proceed to cart, add another bilao, or cancel to return to the tray builder.</p>' +
    '<div class="tray-modal-confirm-card">' +
    '<div class="tray-modal-confirm-card-row"><div class="tray-modal-confirm-card-main"><div class="tray-modal-confirm-card-title">' + escapeHtml(trayName) + ', ' + trayPieces + ' pcs x ' + qty + '</div>' +
    varietyHtml +
    '</div><div class="tray-modal-confirm-card-price">&#8369;' + Number(totalPrice || 0).toLocaleString() + '</div></div>' +
    '</div>' +
    '</div>' +
    '<footer class="tray-modal-confirm-actions">' +
    '<button type="button" data-action="proceed-cart" class="tray-modal-btn tray-modal-btn-primary">Proceed to cart</button>' +
    '<button type="button" data-action="add-another" class="tray-modal-btn tray-modal-btn-secondary">Add another bilao</button>' +
    '<button type="button" data-action="confirm-cancel" class="tray-modal-confirm-cancel" aria-label="Cancel and return to tray builder">Cancel</button>' +
    '</footer>' +
    '</div>' +
    '</div>';
}

export function renderTrayBuilderModal() {
  if (!state.trayModal.open) return '';
  // Read the live session from shared state on every render (modal open, any
  // interaction, and once the initial session check resolves).
  const user = state.currentUser;
  const isOwner = !!user && user.role === 'owner';
  const closing = !!state.trayModal.closing;
  const inert = closing || confirmAdd;
  const animate = playOpenAnimation && !closing;
  playOpenAnimation = false;

  const trays = Catalog.packages;
  if (!trays.length) {
    const cls = `tray-modal-overlay${animate ? ' tray-modal--animate' : ''}${closing ? ' tray-modal--closing' : ''}`;
    return `
      <div id="tray-modal-backdrop" class="${cls}" role="dialog" aria-modal="true" aria-labelledby="tray-modal-title"${closing ? ' aria-hidden="true"' : ''}>
        <div id="tray-modal-dialog" class="tray-modal-panel flex flex-col overflow-hidden">
          <header class="tray-modal-header">
            <div><h2 id="tray-modal-title" class="font-serif font-bold text-base sm:text-lg text-[#332b25]">Build Your Tray</h2></div>
            <button type="button" data-action="close" class="tray-modal-close-btn" aria-label="Close dialog"${closing ? ' tabindex="-1"' : ''}>
              ${getIconSvg('x', 'w-5 h-5')}
            </button>
          </header>
          <div class="tray-modal-body">${emptyState('Tray packages unavailable', 'We could not load tray sizes right now. Please try again later.')}</div>
        </div>
      </div>
    `;
  }

  const allProducts = Catalog.products;
  const products = allProducts.filter((p) => p.is_available);
  const filtered = filterProducts(products);
  const selectedTray = trays.find((t) => Number(t.id) === Number(modalState.selectedTrayId)) || trays[0];
  ensurePieces();
  const sum = modalState.selectedVarietyIds.reduce((a, id) => a + (modalState.pieces[Number(id)] ?? modalState.pieces[id] ?? 0), 0);
  const hasPkg = !!selectedTray;
  const hasVariety = modalState.selectedVarietyIds.length > 0;
  const piecesOk = !hasPkg || (modalState.selectedVarietyIds.length === 0 ? false : sum === selectedTray.pieces);
  const qtyValid = Number.isFinite(modalState.quantity) && modalState.quantity >= 1 && modalState.quantity <= 99;
  // Owners cannot order, so adding stays disabled no matter what is selected.
  const addDisabled = isOwner || !hasPkg || !hasVariety || !piecesOk || !qtyValid;

  let validationHint = '';
  if (isOwner) {
    validationHint = OWNER_ORDER_MESSAGE;
  } else if (!hasVariety) {
    validationHint = 'Choose at least 1 kakanin.';
  } else if (hasPkg && sum < selectedTray.pieces) {
    const diff = selectedTray.pieces - sum;
    validationHint = `Add ${diff} more ${diff === 1 ? 'piece' : 'pieces'} to complete the tray.`;
  } else if (hasPkg && sum > selectedTray.pieces) {
    const diff = sum - selectedTray.pieces;
    validationHint = `Remove ${diff} ${diff === 1 ? 'piece' : 'pieces'}.`;
  } else if (!qtyValid) {
    validationHint = 'Set quantity from 1 to 99.';
  }

  const currentPrice = selectedTray ? selectedTray.price * modalState.quantity : 0;
  const atMax = modalState.selectedVarietyIds.length >= MAX_VARIETIES;
  const maxNoteId = 'tray-max-varieties-note';

  const tabsHtml = TABS.map((tab) => {
    const active = modalState.activeTab === tab.id;
    return `
      <button
        type="button"
        data-tab="${tab.id}"
        class="tray-modal-tab ${active ? 'tray-modal-tab--active' : ''}"
        aria-pressed="${active}"
        ${inert ? 'tabindex="-1"' : ''}
      >
        ${escapeHtml(tab.label)} <span class="tray-modal-tab-count">${tabCount(products, tab.id)}</span>
      </button>
    `;
  }).join('');

  const cardsHtml = filtered.length
    ? filtered.map((product) => buildVarietyCard(product, inert, atMax, maxNoteId)).join('')
    : emptyState(
        modalState.activeTab === 'all' ? 'No kakanin varieties available' : `No ${modalState.activeTab} varieties available`,
        modalState.activeTab === 'all' ? 'Check back later for more kakanin varieties.' : 'Try another category.'
      );

  const cls = `tray-modal-overlay${animate ? ' tray-modal--animate' : ''}${closing ? ' tray-modal--closing' : ''}`;
  return `
    <div
      id="tray-modal-backdrop"
      class="${cls}"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tray-modal-title"${closing ? ' aria-hidden="true"' : ''}
    >
      <div id="tray-modal-dialog" class="tray-modal-panel flex flex-col overflow-hidden">
        <!-- Sticky header: tray name + running total -->
        <header class="tray-modal-header">
          <div>
            <h2 id="tray-modal-title" class="font-serif font-bold text-base sm:text-lg text-[#332b25]">Build Your Tray</h2>
            <p class="tray-modal-hint">
              ${escapeHtml(selectedTray.name)} &middot; ${selectedTray.pieces} pieces &middot; ${escapeHtml(selectedTray.description)}
            </p>
          </div>
          <button type="button" data-action="close" class="tray-modal-close-btn" aria-label="Close dialog"${inert ? ' tabindex="-1"' : ''}>
            ${getIconSvg('x', 'w-5 h-5')}
          </button>
        </header>

        <!-- Scrollable body -->
        <div class="tray-modal-body">
          <!-- 1. Tray size -->
          <div class="tray-modal-section">
            <div class="flex items-center gap-1.5 mb-1">
              <span class="tray-modal-label">Tray size</span>
              <span class="text-xs text-[#74685e] font-bold">Price per tray size</span>
            </div>
            <div role="radiogroup" aria-label="Tray size" class="tray-modal-size-grid grid grid-cols-1 sm:grid-cols-3 gap-2">
              ${trays.map((tray) => {
                const isSelected = Number(modalState.selectedTrayId) === Number(tray.id);
                return `
                  <button
                    type="button"
                    data-tray-id="${tray.id}"
                    role="radio"
                    aria-checked="${isSelected}"
                    class="tray-modal-size-btn ${isSelected ? 'tray-modal-size-btn--selected' : ''}"${inert ? ' tabindex="-1"' : ''}
                  >
                    <div class="flex items-center justify-between mb-1">
                      <span class="font-serif font-bold text-sm text-[#332b25]">${escapeHtml(tray.name)}</span>
                      ${isSelected ? getIconSvg('check', 'w-4 h-4') : ''}
                    </div>
                    <div class="text-xs text-[#74685e]">${tray.pieces} pieces</div>
                    <div class="mt-1.5 text-sm font-bold text-[#754426] tabular-nums">&#8369;${tray.price.toLocaleString()}</div>
                    <p class="text-xs text-[#74685e] mt-0.5 line-clamp-1">${escapeHtml(tray.description)}</p>
                  </button>
                `;
              }).join('')}
            </div>
            <p class="tray-modal-hint">Price depends on the tray size, not the kakanin variety.</p>
          </div>

          <!-- Example trays strip -->
          <div class="tray-modal-section tray-modal-section--examples">
            <div class="flex items-center justify-between mb-2">
              <span class="tray-modal-label">Example trays</span>
              <span class="text-xs text-[#74685e] italic">Tap to view larger</span>
            </div>
            <div class="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              ${TRAY_PHOTOS.map((photo, idx) => `
                <button
                  type="button"
                  data-photo-index="${idx}"
                  class="tray-modal-example-btn group"
                  aria-label="View example tray: ${escapeHtml(photo.alt)}"${inert ? ' tabindex="-1"' : ''}
                >
                  <picture class="w-full h-full block">
                    <source type="image/webp" srcset="${assetUrl(photo.webp)}" />
                    <img
                      src="${assetUrl(photo.jpg)}"
                      alt="${escapeHtml(photo.alt)}"
                      width="${photo.width}"
                      height="${photo.height}"
                      loading="lazy"
                      class="tray-modal-example-img"
                    />
                  </picture>
                  <div class="tray-modal-example-overlay">${getIconSvg('eye', 'w-3.5 h-3.5')}</div>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- 2. Kakanin varieties (category tabs) -->
          <div class="tray-modal-section" id="tray-varieties-section" tabindex="-1" style="scroll-margin-top:0.5rem;outline:none">
            <div class="flex items-center justify-between mb-1">
              <span class="tray-modal-label">Kakanin varieties</span>
              <span class="tray-modal-count">${modalState.selectedVarietyIds.length} of ${MAX_VARIETIES} selected</span>
            </div>
            <div class="tray-modal-tabs">${tabsHtml}</div>
            ${atMax ? `<p id="${maxNoteId}" class="tray-modal-max-note text-xs text-[#9a5f1a]" role="status">You can choose up to 3 kakanin per tray.</p>` : ''}
            <div class="tray-modal-variety-grid">${cardsHtml}</div>
            ${modalState.errorMsg ? `
              <div id="tray-error" class="tray-modal-alert tray-modal-error scroll-mt-24" role="alert" tabindex="-1">
                ${getIconSvg('alertCircle', 'w-4 h-4 shrink-0')}
                <span>${escapeHtml(modalState.errorMsg)}</span>
              </div>
            ` : ''}
            ${modalState.selectedVarietyIds.length > 0 ? pieceRows(selectedTray, products, inert) : ''}
          </div>

          <!-- 3. Quantity of trays -->
          <div class="tray-modal-section">
            <label class="tray-modal-label">Quantity of trays</label>
            <p class="tray-modal-hint">1 to 99 trays</p>
            <div class="flex items-center gap-3">
              <button type="button" data-action="qty-minus" ${modalState.quantity <= 1 || inert ? 'disabled' : ''} class="tray-modal-qty-btn" aria-label="Decrease tray quantity"${inert ? ' tabindex="-1"' : ''}>&#8722;</button>
              <input type="number" data-qty="input" min="1" max="99" value="${modalState.quantity}" class="tray-modal-qty-input" aria-label="Tray quantity"${inert ? ' tabindex="-1"' : ''} />
              <button type="button" data-action="qty-plus" ${modalState.quantity >= 99 || inert ? 'disabled' : ''} class="tray-modal-qty-btn" aria-label="Increase tray quantity"${inert ? ' tabindex="-1"' : ''}>&#43;</button>
              <span class="tray-modal-hint">Total: <strong class="text-[#754426] font-bold">${(selectedTray ? selectedTray.pieces : 0) * modalState.quantity} pieces</strong></span>
            </div>
          </div>
        </div>

        <!-- Sticky footer: summary + total + CTA -->
        <footer class="tray-modal-footer">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div class="tray-modal-summary">
              <div class="text-xs text-[#74685e]">Order summary</div>
              <div class="font-semibold text-[#332b25]">${modalState.quantity}&times; ${escapeHtml(selectedTray.name)} (${selectedTray.pieces} pcs${modalState.quantity > 1 ? ' each' : ''})</div>
              ${modalState.selectedVarietyIds.length > 0 ? `<div class="tray-modal-selections text-xs text-[#74685e] whitespace-normal"><span class="font-semibold">Varieties:</span> ${varietyNamesHtml(true, products)}</div>` : ''}
            </div>
            <div class="tray-modal-actions flex flex-col items-stretch gap-2 w-full sm:w-auto sm:items-end">
              <div class="flex items-center gap-2 w-full sm:w-auto">
                <button type="button" data-action="cancel" class="tray-modal-btn tray-modal-btn-secondary flex-1 sm:flex-none"${inert ? ' tabindex="-1"' : ''}>Cancel</button>
                <button type="button" data-action="add" class="tray-modal-btn tray-modal-btn-primary flex-1 sm:flex-none" ${inert ? 'tabindex="-1"' : ''} ${addDisabled ? 'disabled aria-disabled="true"' : 'aria-disabled="false"'}>${user ? 'Add to order' : 'Log in to add to order'}</button>
              </div>
              <p id="tray-add-hint" class="tray-modal-add-hint text-xs text-[#b3261e] w-full" ${validationHint ? '' : 'hidden'}>${escapeHtml(validationHint)}</p>
            </div>
          </div>
          <div class="tray-modal-footer-total text-right sm:text-left">
            <span class="text-xs text-[#74685e]">Total</span>
            <div class="font-bold font-serif text-[#754426] tabular-nums">&#8369;${currentPrice.toLocaleString()}</div>
          </div>
        </footer>
      </div>
      ${confirmAdd && !closing ? renderConfirmDialog() : ''}
    </div>
  `;
}

function varietyNamesHtml(multi, products) {
  return modalState.selectedVarietyIds.map((id) => {
    const nId = Number(id);
    const product = products.find((p) => Number(p.id) === nId);
    const name = product ? product.name : 'No longer available';
    const pcs = modalState.pieces[nId] ?? modalState.pieces[id] ?? 0;
    return `${escapeHtml(name)} ${pcs}`;
  }).join(' + ');
}

export function revealTrayError() {
  if (!modalState.focusError) return;
  modalState.focusError = false;
  const err = document.getElementById('tray-error');
  if (!err) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  err.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  err.focus({ preventScroll: true });
}

// Called by main.js AFTER the modal re-render AND its scroll restore (an earlier scroll would be overwritten).
export function revealVarietySection() {
  if (!focusVarieties) return;
  focusVarieties = false;
  const el = document.getElementById('tray-varieties-section');
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}

export function bindTrayBuilderEvents() {
  const backdrop = document.getElementById('tray-modal-backdrop');
  if (!backdrop) return;

  bindGlobalModal();
  ensureSessionResolved();

  // Delegated image-error handler (capture phase: img 'error' does not bubble).
  // Swaps a failed variety photo for the letter placeholder without breaking
  // the modal's innerHTML re-render flow.
  backdrop.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('tray-modal-variety-photo')) return;
    const card = img.closest('.tray-modal-variety-card');
    const nameEl = card?.querySelector('.tray-modal-variety-name');
    const letter = nameEl ? String(nameEl.textContent || '').slice(0, 1) : '?';
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `<div class="tray-modal-variety-placeholder">${escapeHtml(letter)}</div>`;
    img.replaceWith(wrapper.firstElementChild);
  }, true);

  if (state.trayModal.closing) {
    scheduleModalCloseFinalize(backdrop);
    return;
  }

  // Delegated clicks: safe across innerHTML re-renders since the root is stable
  // for the life of a single render and replaced wholesale on the next one.
  backdrop.addEventListener('click', (e) => {
    if (state.trayModal.closing) return;
    if (e.target === backdrop) {
      if (confirmAdd) {
        cancelPending();
        return;
      }
      state.closeTrayModal();
      return;
    }
    const btn = e.target.closest('button[data-action], button[data-tray-id], button[data-variety-id], button[data-photo-index], button[data-piece-id], button[data-qty], button[data-tab]');
    if (!btn || btn.disabled) return;

    const action = btn.dataset.action;
    if (action === 'close' || action === 'cancel') {
      cancelPending();
      state.closeTrayModal();
      return;
    }
    if (action === 'add') {
      handleAddToCart().catch((err) => console.error('Add to order failed:', err));
      return;
    }
    if (confirmAdd) {
      if (action === 'add-another') {
        commitPending(true);
        return;
      }
      if (action === 'proceed-cart') {
        commitPending(false);
        return;
      }
      if (action === 'confirm-cancel') {
        cancelPending();
        return;
      }
      return;
    }
    if (action === 'qty-minus') {
      if (modalState.quantity > 1) { modalState.quantity -= 1; state.notify(); }
      return;
    }
    if (action === 'qty-plus') {
      if (modalState.quantity < 99) { modalState.quantity += 1; state.notify(); }
      return;
    }

    if (btn.dataset.trayId !== undefined) {
      modalState.selectedTrayId = btn.dataset.trayId;
      state.notify();
      return;
    }
    if (btn.dataset.tab !== undefined) {
      modalState.activeTab = btn.dataset.tab;
      state.notify();
      return;
    }
    if (btn.dataset.photoIndex !== undefined) {
      state.openLightbox(Number(btn.dataset.photoIndex), btn);
      return;
    }
    if (btn.dataset.pieceId !== undefined) {
      adjustPiece(btn.dataset.pieceId, Number(btn.dataset.dir));
      state.notify();
      return;
    }
    if (btn.dataset.varietyId !== undefined) {
      toggleVariety(btn.dataset.varietyId);
      state.notify();
      return;
    }
  });

  backdrop.addEventListener('change', (e) => {
    if (state.trayModal.closing || confirmAdd) return;
    const input = e.target.closest('[data-qty="input"]');
    if (!input) return;
    const val = parseInt(input.value, 10);
    modalState.quantity = Math.max(1, Math.min(99, Number.isNaN(val) ? 1 : val));
    input.value = String(modalState.quantity);
    state.notify();
  });

  // Manage focus on open: only grab focus if nothing inside the modal is
  // already focused (avoids stealing focus mid-interaction on re-renders).
  if (confirmAdd) {
    const first = backdrop.querySelector('[data-action="proceed-cart"]') || backdrop.querySelector('[data-action="add-another"]');
    if (first) first.focus({ preventScroll: true });
  } else if (focusAddOnClose) {
    focusAddOnClose = false;
    const addBtn = backdrop.querySelector('[data-action="add"]');
    if (addBtn) addBtn.focus({ preventScroll: true });
  } else if (!state.trayModal.closing && !backdrop.contains(document.activeElement)) {
    const first = backdrop.querySelector('.tray-modal-size-btn') || backdrop.querySelector('[data-action="close"]') || backdrop.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  }
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function bindGlobalModal() {
  if (globalBound) return;
  globalBound = true;
  window.addEventListener('keydown', onModalKeydown);
  document.documentElement.classList.add('tray-body-lock');

  if (!stateUnsub) {
    let prevOpen = true;
    stateUnsub = state.subscribe(() => {
      const cur = !!state.trayModal.open;
      if (prevOpen && !cur) teardownGlobalModal();
      prevOpen = cur;
    });
  }
}

function teardownGlobalModal() {
  globalBound = false;
  confirmAdd = null;
  window.removeEventListener('keydown', onModalKeydown);
  document.documentElement.classList.remove('tray-body-lock');
  if (stateUnsub) {
    stateUnsub();
    stateUnsub = null;
  }
}

function onModalKeydown(e) {
  if (!state.trayModal.open || state.trayModal.closing || state.lightboxIndex !== null) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (confirmAdd) {
      cancelPending();
      return;
    }
    state.closeTrayModal();
  } else if (e.key === 'Tab') {
    trapFocus(e, confirmAdd ? document.getElementById('tray-add-confirm-backdrop') : null);
  }
}

function scheduleModalCloseFinalize(backdrop) {
  let done = false;
  const finish = () => {
    if (done || !state.trayModal.closing) return;
    done = true;
    if (state.trayModalCloseTimer) {
      clearTimeout(state.trayModalCloseTimer);
      state.trayModalCloseTimer = null;
    }
    state._finalizeTrayModalClose();
  };

  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    finish();
    return;
  }

  backdrop.addEventListener('animationend', (e) => {
    if (e.target === backdrop) finish();
  }, { once: true });

  if (state.trayModalCloseTimer) clearTimeout(state.trayModalCloseTimer);
  state.trayModalCloseTimer = setTimeout(finish, MODAL_CLOSE_MS + 80);
}

function trapFocus(e, scopeEl) {
  const dialog = scopeEl || document.getElementById('tray-modal-dialog');
  if (!dialog) return;
  const focusables = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
  if (!focusables.length) return;
  e.preventDefault();
  const active = document.activeElement;
  const inside = dialog.contains(active);
  let idx = inside ? focusables.indexOf(active) : -1;
  let next;
  if (!inside) {
    next = focusables[0];
  } else if (e.shiftKey) {
    next = idx <= 0 ? focusables[focusables.length - 1] : focusables[idx - 1];
  } else {
    next = idx >= focusables.length - 1 ? focusables[0] : focusables[idx + 1];
  }
  next?.focus({ preventScroll: true });
}

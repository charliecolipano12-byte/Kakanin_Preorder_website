/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import './index.css';
import { state } from './lib/state.js';
import { Catalog } from './lib/catalog.js';
import { renderNavbar, bindNavbarEvents } from './views/shared/navbar.js';
import { renderFooter } from './views/shared/footer.js';
import { renderLanding, bindLandingEvents } from './views/client/landing.js';
import { renderMenu, bindMenuEvents } from './views/client/menu.js';
import {
  renderTrayBuilderModal,
  bindTrayBuilderEvents,
  initTrayModalState,
  revealTrayError,
  revealVarietySection,
  applyGuestTrayIfPresent,
} from './views/shared/trayBuilderModal.js';
import { renderLightbox, bindLightboxEvents } from './views/shared/lightbox.js';
import { renderCart, bindCartEvents } from './views/client/cart.js';
import { renderCheckout, bindCheckoutEvents } from './views/client/checkout.js';
import { renderConfirmation, bindConfirmationEvents } from './views/client/confirmation.js';
import { renderOrders, bindOrdersEvents } from './views/client/orders.js';
import { renderAuth, bindAuthEvents } from './views/client/auth.js';
import { renderAboutContact, bindAboutContactEvents } from './views/client/aboutContact.js';
import { renderTrackOrder, bindTrackOrderEvents } from './views/client/trackOrder.js';
import { renderProfile, bindProfileEvents } from './views/client/profile.js';
import { renderVerifyEmail, initVerifyEmail } from './views/client/verifyEmail.js';
import { renderPrivacy, bindPrivacyEvents } from './views/client/privacy.js';
import { renderToast } from './views/shared/toast.js';
import { renderWelcomeModal, bindWelcomeEvents } from './views/shared/welcomeModal.js';

let prevTrayModalOpen = false;
let prevWelcomeOpen = false;
let lastViewKey = null;
let lastNavSig = null;
let lastFooterHtml = null;
let initialRender = true;
let lastCartSig = null;
let lastOrdersSig = null;
let guestTrayJustApplied = false;
let fatalErrorShown = false;

function isBenignError(error) {
  if (!error) return false;
  const name = error.name || '';
  const message = String(error.message || error);
  return name === 'AbortError' && /transition was skipped/i.test(message);
}

function showFatalError(error) {
  console.error('Application error:', error);
  if (fatalErrorShown) return;
  fatalErrorShown = true;

  try {
    const viewContainer = document.getElementById('view-container');
    if (!viewContainer) return;
    viewContainer.innerHTML = `
      <section class="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div class="w-14 h-14 mx-auto rounded-full bg-red-50 border border-red-200 text-[#b3261e] flex items-center justify-center text-2xl font-bold">!</div>
        <h1 class="font-serif text-2xl font-bold text-[#754426]">Something went wrong</h1>
        <p class="text-sm text-[#74685e]">
          The page could not be displayed. Your saved data is safe. Reload the page to continue.
        </p>
        <button
          type="button"
          id="fatal-reload-btn"
          class="px-5 py-2.5 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] cursor-pointer"
        >
          Reload page
        </button>
      </section>`;
    document.getElementById('fatal-reload-btn')?.addEventListener('click', () => window.location.reload());
  } catch (renderError) {
    console.error('Unable to render fallback UI.', renderError);
  }
}

function safeRenderViewContent(viewContainer) {
  try {
    renderViewContent(viewContainer);
  } catch (error) {
    showFatalError(error);
  }
}

function cartSignature() {
  return JSON.stringify(
    (state.cart || []).map((i) => [i.id, i.quantity, i.totalPrice])
  );
}

// Navbar only depends on these values. Using the total cart quantity (not the
// number of cart lines) and the customer's order count keeps the badge and the
// "Track my order" link correct without rebuilding the nav on every notify.
function navbarSignature() {
  const u = state.currentUser;
  const cartQty = (state.cart || []).reduce((sum, i) => sum + (i.quantity || 1), 0);
  const orderCount = u && u.role === 'customer' ? (state.myOrders || []).length : 0;
  return `${state.page}|${u?.id ?? ''}|${u?.role ?? ''}|${u?.name ?? ''}|${cartQty}|${orderCount}`;
}

// Signature of the API order data shown on the orders/track/profile views. Used
// to re-render those views in place when an order loads or changes status.
function ordersSignature() {
  const list = state.myOrders || [];
  const t = state.trackedOrder;
  return [
    state.myOrdersStatus,
    state.myOrdersError || '',
    list.map((o) => `${o.id}:${o.status}`).join(','),
    state.trackedOrderStatus,
    state.trackedOrderError || '',
    t ? `${t.id}:${t.status}` : '',
  ].join('|');
}

// Re-render the current view without a page transition and keep scroll positions.
function rerenderViewInPlace(viewContainer) {
  const innerScroll = viewContainer.scrollTop;
  const pageScroll = window.scrollY;
  safeRenderViewContent(viewContainer);
  viewContainer.scrollTop = innerScroll;
  window.scrollTo(0, pageScroll);
}

// Unique key for the currently rendered view content. login/auth renders
// differently depending on authMode, so login <-> sign-up toggles count as
// a view change and get a transition too.
function viewKey() {
  const p = state.page;
  if (p === 'login' || p === 'auth') {
    return `${p}:${state.authMode}`;
  }
  if (p === 'track') {
    return `${p}:${state.trackingQuery || ''}`;
  }
  return p;
}

// Per-route scroll position memory (Map for SPA, sessionStorage for full reloads)
const scrollMemory = new Map();

function saveScroll() {
  const el = document.getElementById('view-container');
  if (!el || !lastViewKey) return;
  sessionStorage.setItem(`amk-scroll-${lastViewKey}`, String(el.scrollTop));
}

function restoreScroll(key) {
  const el = document.getElementById('view-container');
  if (!el) return;
  const raw = sessionStorage.getItem(`amk-scroll-${key}`);
  const saved = raw != null ? Number(raw) : null;
  if (saved != null) {
    el.scrollTop = saved;
    sessionStorage.removeItem(`amk-scroll-${key}`);
  } else {
    el.scrollTop = 0;
  }
}

function resetScrollToTop(key) {
  try { sessionStorage.removeItem(`amk-scroll-${key}`); } catch (e) { /* ignore */ }
  requestAnimationFrame(() => {
    const el = document.getElementById('view-container');
    if (el) el.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  });
}

function applyScrollForNavigation(key, isReload) {
  // Restore saved position only for browser Back/Forward (popstate) or full reload.
  // Nav taps and in-app links always start at top.
  const restore = state.navWasPop || isReload;
  state.navWasPop = false;
  if (state.pendingScrollTop === key) {
    state.pendingScrollTop = null;
  }
  if (restore) {
    restoreScroll(key);
  } else {
    resetScrollToTop(key);
  }
}

function ensureMenuTopSpacing() {
  if (state.page !== 'menu') return;
  const root = document.querySelector('#view-container > div');
  if (root) root.style.scrollMarginTop = '5rem';
}

function focusFirstInteractive(container) {
  const target =
    container.querySelector('h1, h2, [autofocus]') ||
    container.querySelector('button, a, input, select') ||
    container;
  if (target && typeof target.focus === 'function') {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }
}

// Capture/restore tray modal body scroll across innerHTML re-renders
// so interactions (tray size, tabs, varieties, pieces, qty) do not
// reset the user scroll position.
function captureTrayModalScroll() {
  const body = document.querySelector('.tray-modal-body');
  return body && state.trayModal.open ? body.scrollTop : null;
}

function restoreTrayModalScroll(saved) {
  if (saved == null) return;
  const body = document.querySelector('.tray-modal-body');
  if (!body) return;
  const maxScroll = Math.max(body.scrollHeight - body.clientHeight, 0);
  body.scrollTop = Math.min(Math.max(saved, 0), maxScroll);
}

function renderViewContent(viewContainer) {
  switch (state.page) {
    case 'landing':
      viewContainer.innerHTML = renderLanding();
      bindLandingEvents();
      break;
    case 'menu':
      viewContainer.innerHTML = renderMenu();
      bindMenuEvents();
      break;
    case 'cart':
      viewContainer.innerHTML = renderCart();
      bindCartEvents();
      lastCartSig = cartSignature();
      break;
    case 'checkout':
      viewContainer.innerHTML = renderCheckout();
      bindCheckoutEvents();
      break;
    case 'confirmation':
      viewContainer.innerHTML = renderConfirmation();
      bindConfirmationEvents();
      break;
    case 'orders':
      viewContainer.innerHTML = renderOrders();
      bindOrdersEvents();
      break;
    case 'login':
    case 'auth':
      viewContainer.innerHTML = renderAuth();
      bindAuthEvents();
      break;
    case 'profile':
      viewContainer.innerHTML = renderProfile();
      bindProfileEvents();
      break;
    case 'verify-email':
      viewContainer.innerHTML = renderVerifyEmail();
      initVerifyEmail();
      break;
    case 'admin':
      // The owner dashboard now lives in the standalone admin/ pages.
      window.location.replace(new URL('admin/index.html', document.baseURI).href);
      break;
    case 'about':
      viewContainer.innerHTML = renderAboutContact('about');
      bindAboutContactEvents();
      break;
    case 'contact':
      viewContainer.innerHTML = renderAboutContact('contact');
      bindAboutContactEvents();
      break;
    case 'track':
      viewContainer.innerHTML = renderTrackOrder();
      bindTrackOrderEvents();
      break;
    case 'privacy':
      viewContainer.innerHTML = renderPrivacy();
      bindPrivacyEvents();
      break;
    default:
      viewContainer.innerHTML = renderLanding();
      bindLandingEvents();
      break;
  }

  // Restore focus so the new page is immediately interactive without a
  // refresh or extra click (e.g. focus the email/phone input on auth pages,
  // or the main heading on other pages for screen reader users).
  if (state.page === 'login' || state.page === 'auth') {
    const firstInput = viewContainer.querySelector(
      '#auth-name, #auth-email, #auth-password'
    );
    if (firstInput) {
      firstInput.focus({ preventScroll: true });
    }
  } else {
    const focusTarget =
      viewContainer.querySelector('h1, h2, [autofocus]') ||
      viewContainer.querySelector('button, a, input, select') ||
      viewContainer;
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.tabIndex = -1;
      focusTarget.focus({ preventScroll: true });
    }
  }
}

function renderAppContent() {
  const navContainer = document.getElementById('nav-container');
  const viewContainer = document.getElementById('view-container');
  const footerContainer = document.getElementById('footer-container');
  const modalContainer = document.getElementById('modal-container');
  const lightboxContainer = document.getElementById('lightbox-container');
  const toastContainer = document.getElementById('toast-container');

  if (!viewContainer) return;

  // 1. Navbar ï¿½ only rebuild when the signals that drive it change (page,
  // current user, cart size) so auth mode toggles and toasts do not tear down
  // and re-bind the whole nav on every notify.
  let navNeedsBind = false;
  if (navContainer) {
    const sig = navbarSignature();
    if (sig !== lastNavSig) {
      const wasMobileOpen = document.getElementById('nav-mobile-toggle')?.getAttribute('aria-expanded') === 'true';
      navContainer.innerHTML = renderNavbar();
      lastNavSig = sig;
      navNeedsBind = true;
      // The new toggle is not bound until bindNavbarEvents() runs below.
      // Re-open it afterwards so a cart/badge update does not close the
      // mobile menu while the user is interacting with it.
      if (wasMobileOpen) {
        requestAnimationFrame(() => document.getElementById('nav-mobile-toggle')?.click());
      }
    }
  }

  // 2. Active Page View ï¿½ View Transitions API with CSS fallback, plus
  // per-route scroll preservation. Toast/cart/modal/lightbox re-renders
  // do not touch the view.
  const key = viewKey();
  const viewChanged = key !== lastViewKey;

  if (viewContainer) {
    const orderSig = ordersSignature();
    const ordersView = state.page === 'orders' || state.page === 'track' || state.page === 'profile';
    if (viewChanged) {
      saveScroll();
      const isReload = initialRender;

      if (document.startViewTransition && !initialRender) {
        document.startViewTransition(() => {
          safeRenderViewContent(viewContainer);
          lastViewKey = key;
          lastOrdersSig = orderSig;
          applyScrollForNavigation(key, isReload);
          ensureMenuTopSpacing();
        });
      } else {
        if (!initialRender) {
          viewContainer.classList.add('page-exit');
        }
        requestAnimationFrame(() => {
          if (!initialRender) {
            viewContainer.classList.remove('page-exit');
          }
          safeRenderViewContent(viewContainer);
          lastViewKey = key;
          lastOrdersSig = orderSig;
          applyScrollForNavigation(key, isReload);
          ensureMenuTopSpacing();
          if (!initialRender) {
            viewContainer.classList.add('page-enter');
          }
        });
      }
    } else {
      // Same page / in-page update
      if (state.page === 'cart' && cartSignature() !== lastCartSig) {
        rerenderViewInPlace(viewContainer);
      } else if (ordersView && orderSig !== lastOrdersSig) {
        // Orders/track/profile views read from the shared API cache; re-render
        // in place when a list loads or an order status changes.
        lastOrdersSig = orderSig;
        rerenderViewInPlace(viewContainer);
      }
      lastViewKey = key;
    }
  }
initialRender = false;

  // 3. Footer — only rebuild when its markup changes. The footer is static
  // for a given page/user/settings, so this avoids recreating and re-binding
  // every footer nav link on unrelated state notifications.
  if (footerContainer) {
    const footerHtml = state.page === 'admin' && state.currentUser?.role === 'owner' ? '' : renderFooter();
    if (footerHtml !== lastFooterHtml) {
      footerContainer.innerHTML = footerHtml;
      lastFooterHtml = footerHtml;
      navNeedsBind = true;
    }
  }
  if (navNeedsBind) bindNavbarEvents();

  // 4. Tray Builder Modal
  if (modalContainer) {
    const savedScroll = captureTrayModalScroll();

    // 4a. Restore a guest's saved tray build after they log in / sign up.
    // Runs before initTrayModalState so the saved selections are not wiped,
    // and only once per auth transition; the session key is removed on apply
    // so a later reload or back/forward never reopens the builder.
    if (state.page === 'menu' && state.currentUser && !state.trayModal.open && !guestTrayJustApplied) {
      if (applyGuestTrayIfPresent()) {
        guestTrayJustApplied = true;
        state.openTrayModal();
        state.showToast("We kept your tray selection");
      }
    }
    if (state.page !== 'menu') {
      guestTrayJustApplied = false;
    }

    if (state.trayModal.open && !prevTrayModalOpen) {
      initTrayModalState(state.trayModal.initialVarietyId, state.trayModal.initialTrayId);
    }
    prevTrayModalOpen = state.trayModal.open;

    modalContainer.innerHTML = renderTrayBuilderModal();
    if (state.trayModal.open) {
      bindTrayBuilderEvents();
      restoreTrayModalScroll(savedScroll);
      revealTrayError();
      revealVarietySection();
    }
  }

  // 4b. Welcome window for new sign-ups. Redrawn only when it opens or closes, so it never replays.
  let welcomeContainer = document.getElementById("welcome-container");
  if (!welcomeContainer) {
    welcomeContainer = document.createElement("div");
    welcomeContainer.id = "welcome-container";
    document.getElementById("app")?.appendChild(welcomeContainer);
  }
  if (state.welcome.open !== prevWelcomeOpen) {
    welcomeContainer.innerHTML = renderWelcomeModal();
    if (state.welcome.open) bindWelcomeEvents();
    prevWelcomeOpen = state.welcome.open;
  }

  // 5. Lightbox Modal
  if (lightboxContainer) {
    lightboxContainer.innerHTML = renderLightbox();
    if (state.lightboxIndex !== null) {
      bindLightboxEvents();
    }
  }

// 6. Toast Notification
  if (toastContainer) {
    toastContainer.innerHTML = renderToast();
    const actionBtn = toastContainer.querySelector('#toast-action-btn');
    if (actionBtn && state.toast.action) {
      actionBtn.addEventListener('click', () => {
        const action = state.toast.action;
        state.clearToast();
        if (action.goto) state.setPage(action.goto);
      });
    }
  }
}

function renderApp() {
  try {
    renderAppContent();
  } catch (error) {
    showFatalError(error);
  }
}

// Global error handling: surface unexpected failures instead of leaving a
// half-rendered or blank screen.
window.addEventListener('error', (event) => {
  if (isBenignError(event.error)) return;
  if (!event.error) {
    // Cross-origin script errors do not expose details. Log them without
    // replacing the app, since they may come from browser extensions.
    console.error('Uncaught error:', event.message || 'unknown error');
    return;
  }
  showFatalError(event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  if (isBenignError(event.reason)) return;
  showFatalError(event.reason || new Error('Unhandled promise rejection'));
});

// Subscribe to state changes
state.subscribe(() => {
  renderApp();
});

// Subscribe to catalog changes so views re-render when data loads
let lastCatalogSig = null;
Catalog.subscribe(() => {
  const sig = `${Catalog.isLoading}|${Catalog.isLoaded}|${Catalog.lastError ? Catalog.lastError.message : ''}`;
  if (sig !== lastCatalogSig) {
    lastCatalogSig = sig;
    lastViewKey = null; // force full re-render of current view
  }
  renderApp();
});

// Initial boot — kick off catalog load (async), then render.
// The catalog subscriber triggers a re-render once data arrives.
function boot() {
  // One-time cleanup: the pre-R1 local session key is no longer written or
  // read anywhere, so drop any stale copy left behind by an older build.
  try { localStorage.removeItem('amk_current_user_v2'); } catch (e) { /* storage unavailable */ }
  // Demo-only key no longer read by the current client; remove leftover data.
  try { localStorage.removeItem('amk_orders_v2'); } catch (e) { /* storage unavailable */ }
  checkSessionEnded();
  Catalog.loadCatalog();
  renderApp();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

function checkSessionEnded() {
  if (sessionStorage.getItem('amk-session-ended')) {
    sessionStorage.removeItem('amk-session-ended');
    state.showToast('Your session ended. Please log in again.', { goto: 'login' });
  }
}





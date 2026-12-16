/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { StorageService } from './storage.js';
import { auth as apiAuth, orders as apiOrders, setUnauthorizedHandler } from './api.js';

function safeSessionRemove(key) {
  try { sessionStorage.removeItem(key); } catch (e) { /* ignore */ }
}

const SESSION_MARKER_KEY = 'amk-had-session';

function markSessionPresent() {
  try { sessionStorage.setItem(SESSION_MARKER_KEY, '1'); } catch (e) { /* ignore */ }
}

function clearSessionMarker() {
  try { sessionStorage.removeItem(SESSION_MARKER_KEY); } catch (e) { /* ignore */ }
}

function hasSessionMarker() {
  try { return sessionStorage.getItem(SESSION_MARKER_KEY) === '1'; } catch (e) { return false; }
}

function clearCartBadgeDom() {
  if (typeof document === 'undefined') return;
  const nav = document.querySelector('#nav-container nav.site-nav');
  if (!nav) return;
  nav.querySelectorAll('.nav-badge').forEach((el) => el.remove());
  const cartLinks = nav.querySelectorAll('a[href="#cart"], a[data-page="cart"]');
  cartLinks.forEach((a) => {
    const hadBadge = !!a.querySelector('.nav-badge');
    if (hadBadge) a.setAttribute('aria-label', 'Cart');
    const mobileLabel = a.classList.contains('nav-m') && /^\s*Cart\s*\(\d+\)\s*$/.test(a.textContent || '');
    if (mobileLabel) a.textContent = 'Cart';
  });
}

// Preferred-pickup lead time: every tray is cooked fresh to order.
// Single constant in one place; checkout uses it for the date input `min`
// and for validation on submit.
export const MIN_LEAD_DAYS = 1;

export class AppState {
  constructor() {
    const route = this.parseRoute();
    this.page = route.page;
    this.authMode = route.authMode || 'login';
    this.currentUser = null;
    this.cart = StorageService.getCart();
    this.lightboxIndex = null;
    this.lightboxTriggerEl = null;
    this.trayModal = { open: false, closing: false, initialVarietyId: null, initialTrayId: null, triggerEl: null };
    this.toast = { message: null };
    this.welcome = { open: false, name: '' };
    this.trackingQuery = route.trackingQuery || '';
    this.authRedirectTarget = 'landing';
    this.listeners = new Set();
    this.toastTimer = null;
    this.trayModalCloseTimer = null;
    this._sessionReady = false;
    this._sessionGeneration = 0;
    this._currentRequestGeneration = 0;

    // Customer orders come from the API (GET /orders/mine). Kept in memory so
    // the navbar, My Orders, Track my order and the profile all share one copy.
    this.myOrders = [];
    this.myOrdersStatus = 'idle'; // idle | loading | loaded | error
    this.myOrdersError = '';
    this._myOrdersPromise = null;
    this.trackedOrder = null;
    this.trackedOrderStatus = 'idle'; // idle | loading | loaded | error | notfound
    this.trackedOrderError = '';
    this._trackedOrderPromise = null;
    this.pendingScrollTop = null;
    this.navWasPop = false;
    this._popNavigation = false;

    this._sessionPromise = this._initSession();

    this.scheduleScrollToHashTarget(route.scrollTargetId);

    window.addEventListener('popstate', () => {
      this._popNavigation = true;
    });

    // Listen to hash changes for browser back/forward
    window.addEventListener('hashchange', () => {
      this.navWasPop = this._popNavigation;
      this._popNavigation = false;
      const route = this.parseRoute();
      const prevAuthMode = this.authMode;
      const prevTrackingQuery = this.trackingQuery;
      const nextAuthMode = route.authMode || 'login';
      const nextTrackingQuery = route.trackingQuery || '';
      const pageChanged = route.page !== this.page;

      // Apply route state before deciding whether a re-render is needed.
      this.authMode = nextAuthMode;
      this.trackingQuery = nextTrackingQuery;

      if (pageChanged) {
        this.page = route.page;
        // Tear down transient overlays so no stale modal/lightbox/toast
        // is left behind on the next view.
        this.closeTrayModal({ immediate: true });
        this.closeLightbox();
        this.closeWelcome();
        this.clearToast();
        if (['orders', 'track', 'profile', 'confirmation'].includes(this.page) && this.currentUser?.role === 'customer') {
          this.loadMyOrders(true);
        }
        if (this.page === 'track' && nextTrackingQuery) {
          this.loadTrackedOrder(nextTrackingQuery, true);
        }
        this.notify();
      } else if (prevAuthMode !== nextAuthMode || prevTrackingQuery !== nextTrackingQuery) {
        if (nextTrackingQuery !== prevTrackingQuery) {
          this.loadTrackedOrder(nextTrackingQuery, true);
        }
        this.notify();
      }

      this.scheduleScrollToHashTarget(route.scrollTargetId);
    });

    // Listen to localStorage changes for cart only (user comes from API)
    StorageService.onStorageChange(() => {
      this.cart = StorageService.getCart();
      this.notify();
    });

    // Global 401 handler: clear user and redirect to appropriate login.
    // Only a 401 from a protected API call is a session-ended event. The
    // public /auth/me check on page load returns 401 for every signed-out
    // visitor, so it must not redirect (or report "session ended") unless
    // this tab actually held a session (marked in sessionStorage, which
    // survives a reload but not a fresh visit).
    setUnauthorizedHandler((path) => {
      if (this._currentRequestGeneration < this._sessionGeneration) return;
      const hadSession = this.currentUser != null || this._sessionGeneration > 0 || hasSessionMarker();
      if (path === '/auth/me' && !hadSession) return;
      this._clearUserForSessionEnded({ clearCart: false });
      // Do not redirect away when already on a login page; changing the hash
      // would clobber the intended auth mode (e.g. #owner → #login).
      if (this.page === 'login') {
        sessionStorage.setItem('amk-session-ended', '1');
        return;
      }
      // Keep the token in the hash (e.g. #/verify-email?token=...): the
      // redirect below would rewrite it to '#verify-email' and the
      // verification view would lose the token it reads from the hash.
      if (this.page === 'verify-email') return;
      // Pages that require authentication: redirect to login on 401.
      // Cart is deliberately absent: it works for signed-out visitors.
      const authRequiredPages = ['profile', 'orders', 'track', 'checkout', 'confirmation'];
      if (authRequiredPages.includes(this.page)) {
        sessionStorage.setItem('amk-session-ended', '1');
        this.showToast('Your session ended. Please log in again.');
        window.location.hash = '#login';
        return;
      }
      const targetPage = this.page === 'admin' ? 'landing' : this.page;
      const redirectHash = targetPage === 'landing' ? '#home' : `#${targetPage}`;
      sessionStorage.setItem('amk-session-ended', '1');
      window.location.hash = redirectHash;
      this.showToast('Your session ended. Please log in again.');
    });
  }

  async _initSession() {
    try {
      this.currentUser = await apiAuth.me();
      if (this.currentUser) {
        this._sessionGeneration++;
        markSessionPresent();
      }
    } catch (err) {
      console.warn('Session check failed:', err);
      this.currentUser = null;
    }
    this._sessionReady = true;
    this._syncCartWithSession();
    this._initOrders();
    this.notify();
  }

  // Load the customer's orders once the session is known, and a specific order
  // when the track route carries an id. Safe to call repeatedly.
  _initOrders(force = false) {
    if (this.currentUser?.role !== 'customer') return;
    this.loadMyOrders(force);
    if (this.trackingQuery) this.loadTrackedOrder(this.trackingQuery, true);
  }

  // Adopt a cart owned by the signed-in user, or discard one that belongs to
  // a different account / has no owner while non-empty. An empty cart is left
  // untouched so a same-user reload does not churn storage.
  _syncCartWithSession() {
    const userId = this.currentUser?.id ?? null;
    const cart = StorageService.getCart();
    if (cart.length === 0) {
      // Drop a dangling owner id when signed out; keep a signed-in owner id.
      if (userId == null && StorageService.getCartOwner() != null) {
        StorageService.setCartOwner(null);
      }
      return;
    }
    const owner = StorageService.getCartOwner();
    if (userId == null) {
      StorageService.clearCartData();
      this.cart = StorageService.getCart();
      clearCartBadgeDom();
      return;
    }
    if (owner == null || owner !== String(userId)) {
      StorageService.clearCartData();
      this.cart = StorageService.getCart();
      clearCartBadgeDom();
    }
  }

  // Wait for the initial session check to complete. Call this before rendering
  // routes that depend on the user (e.g., admin pages).
  async waitForSession() {
    await this._sessionPromise;
  }

  // Refresh the current user from the API (after login/logout).
  async refreshUser() {
    const previousUserId = this.currentUser?.id ?? null;
    this.currentUser = await apiAuth.me();
    if (this.currentUser) {
      this._sessionGeneration++;
      markSessionPresent();
    } else {
      clearSessionMarker();
    }
    const nextUserId = this.currentUser?.id ?? null;
    const identityChanged = previousUserId !== nextUserId;
    const hadGuestTray = (() => {
      try { return !!sessionStorage.getItem('amk_guest_tray'); } catch (e) { return false; }
    })();
    this._syncCartWithSession();
    // A guest tray is only for the restore-after-login flow. If the signed-in
    // account changed and no restore is pending, drop it so it cannot leak
    // into another account's session.
    if (identityChanged && !hadGuestTray) {
      try { sessionStorage.removeItem('amk_guest_tray'); } catch (e) { /* ignore */ }
    }
    this.cart = StorageService.getCart();
    this._initOrders(true);
    this.notify();
  }

  // Clear the in-memory user (after logout) so every view, including the
  // tray builder and navbar, immediately reflects the signed-out state.
  clearUser() {
    this.currentUser = null;
    clearSessionMarker();
    StorageService.clearCartData();
    this.cart = StorageService.getCart();
    this._resetOrders();
    clearCartBadgeDom();
    this.notify();
  }

  // Clear the in-memory user when a 401 session-ended response arrives.
  // Same cart cleanup as an explicit logout, but without an API call.
  _clearUserForSessionEnded({ clearCart = true } = {}) {
    this.currentUser = null;
    clearSessionMarker();
    if (clearCart) {
      StorageService.clearCartData();
      this.cart = StorageService.getCart();
      clearCartBadgeDom();
    }
    this._resetOrders();
    this.notify();
  }

  _resetOrders() {
    this.myOrders = [];
    this.myOrdersStatus = 'idle';
    this.myOrdersError = '';
    this._myOrdersPromise = null;
    this.trackedOrder = null;
    this.trackedOrderStatus = 'idle';
    this.trackedOrderError = '';
    this._trackedOrderPromise = null;
  }

  // Load the customer's orders from GET /orders/mine. Cached in memory; pass
  // force=true to re-fetch (after placing or cancelling an order).
  async loadMyOrders(force = false) {
    if (this.currentUser?.role !== 'customer') {
      this.myOrders = [];
      this.myOrdersStatus = 'idle';
      this.myOrdersError = '';
      this.notify();
      return [];
    }
    if (this.myOrdersStatus === 'loading' && this._myOrdersPromise) return this._myOrdersPromise;
    if (!force && this.myOrdersStatus === 'loaded') return this.myOrders;

    this.myOrdersStatus = 'loading';
    this.myOrdersError = '';
    this._currentRequestGeneration = this._sessionGeneration;
    this.notify();

    this._myOrdersPromise = (async () => {
      try {
        const list = await apiOrders.getMyOrders();
        this.myOrders = Array.isArray(list) ? list : [];
        this.myOrdersStatus = 'loaded';
        this.myOrdersError = '';
      } catch (err) {
        if (err && err.status === 401) {
          // The shared 401 handler cleared the session and redirected.
          this.myOrders = [];
          this.myOrdersStatus = 'idle';
          this.myOrdersError = '';
        } else {
          this.myOrdersStatus = 'error';
          this.myOrdersError = err && err.message ? err.message : 'Could not load your orders.';
        }
      } finally {
        this._myOrdersPromise = null;
        this.notify();
      }
      return this.myOrders;
    })();
    return this._myOrdersPromise;
  }

  // Load one order by id from GET /orders/{id} for the Track my order page.
  async loadTrackedOrder(id, force = false) {
    const key = id != null ? String(id).trim() : '';
    if (!key) {
      this.trackedOrder = null;
      this.trackedOrderStatus = 'idle';
      this.trackedOrderError = '';
      this.notify();
      return null;
    }
    if (!force && this.trackedOrderStatus === 'loaded' && this.trackedOrder && String(this.trackedOrder.id) === key) {
      return this.trackedOrder;
    }
    if (this.trackedOrderStatus === 'loading' && this._trackedOrderPromise) return this._trackedOrderPromise;

    this.trackedOrderStatus = 'loading';
    this.trackedOrderError = '';
    this._currentRequestGeneration = this._sessionGeneration;
    this.notify();

    this._trackedOrderPromise = (async () => {
      try {
        const order = await apiOrders.getOrder(key);
        this.trackedOrder = order || null;
        this.trackedOrderStatus = order ? 'loaded' : 'notfound';
      } catch (err) {
        if (err && err.status === 401) {
          this.trackedOrder = null;
          this.trackedOrderStatus = 'idle';
          this.trackedOrderError = '';
        } else if (err && err.status === 404) {
          this.trackedOrder = null;
          this.trackedOrderStatus = 'notfound';
          this.trackedOrderError = err.message || 'Order not found.';
        } else {
          this.trackedOrder = null;
          this.trackedOrderStatus = 'error';
          this.trackedOrderError = err && err.message ? err.message : 'Could not load this order.';
        }
      } finally {
        this._trackedOrderPromise = null;
        this.notify();
      }
      return this.trackedOrder;
    })();
    return this._trackedOrderPromise;
  }

  hasOrders() {
    return Array.isArray(this.myOrders) && this.myOrders.length > 0;
  }

  // Most recent active order (pending, confirmed or ready); orders are newest first.
  activeOrder() {
    const active = ['pending', 'confirmed', 'ready'];
    return (this.myOrders || []).find((o) => active.includes(o.status)) || null;
  }

  // Cancel a pending order (PATCH /orders/{id}/cancel) and update the cache.
  async cancelMyOrder(id) {
    this._currentRequestGeneration = this._sessionGeneration;
    const updated = await apiOrders.cancelOrder(id);
    if (updated && updated.id != null) {
      this.myOrders = (this.myOrders || []).map((o) =>
        String(o.id) === String(updated.id) ? updated : o
      );
      if (this.trackedOrder && String(this.trackedOrder.id) === String(updated.id)) {
        this.trackedOrder = updated;
      }
    }
    this.notify();
    return updated;
  }

  // Parse the current hash into route data without mutating state.
  parseRoute() {
    const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
    const lowerHash = rawHash.toLowerCase();
    const route = { page: 'landing', authMode: null, trackingQuery: '', scrollTargetId: null };

    // Support #how-it-works and #faq hash targets
    if (lowerHash === 'how-it-works' || lowerHash === 'howitworks' || lowerHash === 'faq' || lowerHash === 'features') {
      route.scrollTargetId = lowerHash === 'faq' ? 'faq' : lowerHash === 'features' ? 'features' : 'how-it-works';
      return route;
    }

    // Support #track or #track/ORDER-ID or #track?id=ORDER-ID
    if (lowerHash.startsWith('track')) {
      route.page = 'track';
      const parts = rawHash.split('/');
      if (parts.length > 1 && parts[1]) {
        route.trackingQuery = decodeURIComponent(parts[1]).trim();
      } else {
        const queryMatch = rawHash.match(/[?&]id=([^&]+)/i);
        if (queryMatch) {
          route.trackingQuery = decodeURIComponent(queryMatch[1]).trim();
        }
      }
      return route;
    }

    if (lowerHash === 'signup') {
      route.page = 'login';
      route.authMode = 'register';
      return route;
    }
    if (lowerHash === 'owner') {
      route.page = 'login';
      route.authMode = 'owner';
      return route;
    }
    if (lowerHash === 'login') {
      route.page = 'login';
      route.authMode = 'login';
      return route;
    }

    const pathOnly = lowerHash.split('?')[0];
    if (pathOnly === 'verify-email') { route.page = 'verify-email'; return route; }

    const validPages = [
      'landing',
      'menu',
      'cart',
      'checkout',
      'confirmation',
      'orders',
      'about',
      'contact',
      'login',
      'admin',
      'track',
      'profile',
      'privacy',
    ];
    if (lowerHash === '' || lowerHash === 'home') return route;
    if (validPages.includes(lowerHash)) route.page = lowerHash;
    return route;
  }

  getInitialPage() {
    return this.parseRoute().page;
  }

  scheduleScrollToHashTarget(targetId) {
    if (!targetId) return;
    setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 150);
  }

  setTrackingQuery(query, updateHash = true) {
    this.trackingQuery = (query || '').trim();
    if (this.page !== 'track') {
      this.page = 'track';
    }
    if (updateHash) {
      window.location.hash = this.trackingQuery ? `track/${encodeURIComponent(this.trackingQuery)}` : '#track';
    }
    this.loadTrackedOrder(this.trackingQuery, true);
    this.notify();
  }

  // Preferred-pickup lead time: every tray is cooked fresh to order.
  static MIN_LEAD_DAYS = 1;

  static minPickupDate() {
    const msInDay = 24 * 60 * 60 * 1000;
    const manilaOffsetMs = 8 * 60 * 60 * 1000;
    const manilaNow = new Date(Date.now() + manilaOffsetMs);
    return `${manilaNow.getUTCFullYear()}-${String(manilaNow.getUTCMonth() + 1).padStart(2, '0')}-${String(manilaNow.getUTCDate()).padStart(2, '0')}`;
  }

  setPage(page, updateHash = true) {
    this.navWasPop = false;
    const prevPage = this.page;
    this.page = page;
    // The explicit login page always starts in login mode. Sign-up and owner
    // login are represented by the #signup and #owner hash routes.
    if (page === 'login') this.authMode = 'login';
    if (updateHash) {
      if (page === 'track' && this.trackingQuery) {
        window.location.hash = `track/${encodeURIComponent(this.trackingQuery)}`;
      } else {
        window.location.hash = page === 'landing' ? '#home' : `${page}`;
      }
    }
    // On every genuine page change, tear down transient overlays so no
    // stale modal/lightbox/toast is left behind on the next view.
    if (prevPage !== page) {
      this.closeTrayModal({ immediate: true });
      this.closeLightbox();
      this.closeWelcome();
      this.clearToast();
      // Refresh the shared order cache when entering a customer order screen,
      // so the navbar link and the profile counts stay current.
      if (['orders', 'track', 'profile', 'confirmation'].includes(page) && this.currentUser?.role === 'customer') {
        this.loadMyOrders(true);
      }
      if (page === 'track') {
        this.loadTrackedOrder(this.trackingQuery || '', true);
      }
    }
    this.notify();
  }

  clearToast() {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.toast.message) {
      this.toast = { message: null };
      this.notify();
    }
  }

  setAuthRedirectTarget(target) {
    this.authRedirectTarget = target;
  }

  openLightbox(index, triggerEl = null) {
    this.lightboxIndex = index;
    this.lightboxTriggerEl = triggerEl;
    this.notify();
  }

  closeLightbox() {
    const el = this.lightboxTriggerEl;
    this.lightboxIndex = null;
    this.lightboxTriggerEl = null;
    this.notify();
    if (el && typeof el.focus === 'function') {
      setTimeout(() => el.focus(), 50);
    }
  }

  openWelcome(name) {
    this.welcome = { open: true, name };
    this.notify();
  }

  closeWelcome() {
    this.welcome = { open: false, name: '' };
    this.notify();
  }

  openTrayModal(initialVarietyId = null, triggerEl = null, initialTrayId = null) {
    if (this.trayModalCloseTimer) {
      clearTimeout(this.trayModalCloseTimer);
      this.trayModalCloseTimer = null;
    }
    this.trayModal = { open: true, closing: false, initialVarietyId, initialTrayId, triggerEl };
    this.notify();
  }

  closeTrayModal(options = {}) {
    if (!this.trayModal.open || this.trayModal.closing) return;
    if (options.immediate) {
      this._finalizeTrayModalClose();
      return;
    }
    this.trayModal = { ...this.trayModal, closing: true };
    this.notify();
  }

  _finalizeTrayModalClose() {
    if (this.trayModalCloseTimer) {
      clearTimeout(this.trayModalCloseTimer);
      this.trayModalCloseTimer = null;
    }
    const triggerEl = this.trayModal.triggerEl;
    this.trayModal = { open: false, closing: false, initialVarietyId: null, initialTrayId: null, triggerEl: null };
    this.notify();
    if (triggerEl && typeof triggerEl.focus === 'function') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => triggerEl.focus({ preventScroll: true }));
      });
    }
  }

  showToast(message, options = {}) {
    this.toast = { message, id: Date.now(), action: options.action || null };
    this.notify();
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = { message: null };
      this.notify();
    }, options.duration || 4000);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    // currentUser is now managed by API; only cart comes from localStorage
    this.cart = StorageService.getCart();
    for (const listener of this.listeners) {
      listener(this);
    }
  }
}

export const state = new AppState();
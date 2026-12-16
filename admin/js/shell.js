import { auth as apiAuth, admin as apiAdmin, api, ApiError, catalog, orders, setUnauthorizedHandler } from '../../src/lib/api.js';
import { StorageService } from '../../src/lib/storage.js';
import Data from './data.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BADGE_KEY = 'amk-admin-badges';
let _badgeCounts = { pendingCount: 0, activeCount: 0 };

function readStoredBadges() {
  try {
    const raw = sessionStorage.getItem(BADGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && typeof p === 'object') return { pendingCount: Number(p.pendingCount) || 0, activeCount: Number(p.activeCount) || 0 };
  } catch (_) {}
  return null;
}
function storeBadges(c) {
  _badgeCounts = { pendingCount: Number(c.pendingCount) || 0, activeCount: Number(c.activeCount) || 0 };
  try { sessionStorage.setItem(BADGE_KEY, JSON.stringify(_badgeCounts)); } catch (_) {}
}
const stored = readStoredBadges();
if (stored) _badgeCounts = stored;

export function getBadgeCounts() { return { ..._badgeCounts }; }

export function updateBadges(counts) {
  if (counts) storeBadges(counts);
  const c = _badgeCounts;
  document.querySelectorAll('[data-badge="pending"]').forEach((el) => { el.textContent = String(c.pendingCount); });
  document.querySelectorAll('[data-badge="active"]').forEach((el) => { el.textContent = String(c.activeCount); });
}

export async function loadBadgeCounts() {
  try {
    let ov = null;
    if (Data && Data.isLoaded && Data.isLoaded()) ov = Data.getOverview();
    if (!ov) ov = await apiAdmin.overview();
    const pendingCount = Number(ov && ov.pending_count) || 0;
    const activeCount = (Number(ov && ov.confirmed_count) || 0) + (Number(ov && ov.ready_count) || 0);
    storeBadges({ pendingCount, activeCount });
  } catch (_) {
    // keep last known (or zeros), never throw
  }
  return { ..._badgeCounts };
}

const NAV_LINKS = [
  { id: 'overview', label: 'Overview', icon: 'layout-dashboard', badge: 'pending', url: 'index.html' },
  { id: 'orders', label: 'Orders', icon: 'clipboard-list', badge: 'active', url: 'orders.html' },
  { id: 'products', label: 'Kakanin Products', icon: 'package', badge: null, url: 'products.html' },
  { id: 'customers', label: 'Customers', icon: 'users', badge: null, url: 'customers.html' },
  { id: 'audit-log', label: 'Activity Log', icon: 'activity', badge: null, url: 'audit-log.html' },
  { id: 'settings', label: 'Store Settings', icon: 'settings', group: 'management', badge: null, url: 'settings.html' },
];

export async function ownerGuard() {
  // Client-side convenience only. Once a backend exists, the server must
  // enforce the owner role on every admin route; this check cannot be trusted.
  try {
    const user = await apiAuth.me();
    if (!user || user.role !== 'owner') {
      location.href = '../index.html#owner';
      return null;
    }
    return user;
  } catch (err) {
    location.href = '../index.html#owner';
    return null;
  }
}

export async function logout(triggerEl) {
  const user = await apiAuth.me();
  const name = user && user.name ? user.name : 'Owner';
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'logoutModalTitle');
  overlay.innerHTML = `
    <div class="logout-dialog__card" id="logoutModal" role="dialog" aria-modal="true" aria-labelledby="logoutModalTitle">
      <h2 id="logoutModalTitle" class="logout-dialog__title">Sign out of ${name}?</h2>
      <p class="logout-dialog__message">Any unsaved changes will be lost. You will be redirected to the login page.</p>
      <div class="logout-dialog__actions">
        <button type="button" class="btn-cancel" id="logoutCancelBtn">Cancel</button>
        <button type="button" class="btn-confirm" id="logoutConfirmBtn">Sign out</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.setAttribute('open', 'true');
  openModal(overlay.querySelector('.modal-dialog'));

  const confirmBtn = document.getElementById('logoutConfirmBtn');
  const cancelBtn = document.getElementById('logoutCancelBtn');

  const close = () => {
    overlay.removeAttribute('open');
    closeModal(overlay.querySelector('.modal-dialog'), () => overlay.remove());
    if (triggerEl && typeof triggerEl.focus === 'function') {
      triggerEl.focus({ preventScroll: true });
    }
  };

  const doLogout = async () => {
    try {
      await apiAuth.logout();
    } catch (err) {
      // clear cart even if the API call fails
    }
    StorageService.clearCartData();
    window.location.replace('../index.html#owner');
  };

  confirmBtn.addEventListener('click', () => { doLogout(); });
  cancelBtn.addEventListener('click', () => { close(); });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  // Focus the confirm button by default; cancel is the safer default.
  cancelBtn.focus({ preventScroll: true });
}

export const EMPTY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="empty-icon" aria-hidden="true"><circle cx="12" cy="12" r="10"/></svg>';

export function emptyState(iconSvg, message) {
  return '<div class="empty-state"><div class="empty-icon-wrap">' + (iconSvg || EMPTY_ICON) + '</div><div class="empty-msg">' + message + '</div></div>';
}

export function renderShell(pageId, bodyHtml, user = null, counts = null) {
  // Use provided counts (from loaded API data) or defaults
  const stats = counts || getBadgeCounts();

  const groups = `
    <div class="nav-group">
      <p class="nav-label">OPERATIONS</p>
      ${NAV_LINKS.filter((n) => !n.group).map((n) => {
        const active = pageId === n.id ? 'active' : '';
        let badgeHtml = '';
        if (n.badge === 'pending') badgeHtml = `<b class="count" data-badge="pending">${stats.pendingCount}</b>`;
        else if (n.badge === 'active') badgeHtml = `<b class="count orange" data-badge="active">${stats.activeCount}</b>`;
        return `<a class="nav-link ${active}" href="${n.url}" data-nav="${n.id}"><i data-lucide="${n.icon}"></i><span>${n.label}</span>${badgeHtml}</a>`;
      }).join('')}
    </div>
    <div class="nav-group management">
      <p class="nav-label">MANAGEMENT</p>
      ${NAV_LINKS.filter((n) => n.group === 'management').map((n) => {
        const active = pageId === n.id ? 'active' : '';
        return `<a class="nav-link ${active}" href="${n.url}" data-nav="${n.id}"><i data-lucide="${n.icon}"></i><span>${n.label}</span></a>`;
      }).join('')}
    </div>
  `;

  const ownerName = user && user.name ? user.name : 'Owner';
  const ownerInitials = ownerName.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0,2);

  return `
    <div class="app-shell">
      <aside class="sidebar" id="adminSidebar">
        <a class="brand" href="index.html">
          <picture>
            <source srcset="../images/logo2.webp" type="image/webp">
            <img src="../images/logo2.png" alt="Ate My's Kakanin logo" width="48" height="48" loading="eager" class="brand-mark">
          </picture>
          <span><strong>Ate My's<br>Kakanin</strong><small>OWNER PORTAL</small></span>
        </a>
        ${groups}
      </aside>
      <div class="drawer-overlay" id="drawerOverlay"></div>
      <main class="main-content">
        <header class="topbar">
          <button type="button" class="mobile-hamburger" id="mobileHamburger" aria-label="Open navigation"><i data-lucide="menu"></i></button>
          <label class="global-search" id="globalSearch">
            <i data-lucide="search"></i>
            <input type="search" placeholder="Search orders or customers">
          </label>
          <div class="top-actions">
            <div class="owner-chip">
              <div class="avatar photo">${ownerInitials}</div>
              <div>
                <strong>${ownerName}</strong>
                <small>Owner</small>
              </div>
            </div>
            <button type="button" id="topbarLogoutBtn" class="logout-btn" aria-label="Log out">
              <i data-lucide="log-out"></i>
              <span>Log out</span>
            </button>
          </div>
        </header>

        ${bodyHtml}
      </main>
    </div>
  `;
}

export function bindShell() {
  if (REDUCED_MOTION) document.documentElement.classList.add('reduced-motion');
  const hamburger = document.getElementById('mobileHamburger');
  const sidebar = document.getElementById('adminSidebar');
  const overlay = document.getElementById('drawerOverlay');
  const focusableSelector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-"])';

  function openDrawer() {
    if (!sidebar || !overlay) return;
    if (REDUCED_MOTION) {
      sidebar.classList.add('open');
      overlay.classList.add('open');
    } else {
      sidebar.classList.add('drawer-enter');
      sidebar.classList.add('open');
      overlay.classList.add('drawer-enter');
      overlay.classList.add('open');
    }
    document.body.style.overflow = 'hidden';
    const first = sidebar.querySelector(focusableSelector);
    if (first) first.focus();
  }

  function closeDrawer() {
    if (!sidebar || !overlay) return;
    if (REDUCED_MOTION) {
      sidebar.classList.remove('open');
      overlay.classList.remove('open');
    } else {
      sidebar.classList.remove('drawer-enter');
      sidebar.classList.add('drawer-exit');
      overlay.classList.remove('drawer-enter');
      overlay.classList.add('drawer-exit');
      setTimeout(() => {
        sidebar.classList.remove('drawer-exit');
        sidebar.classList.remove('open');
        overlay.classList.remove('drawer-exit');
        overlay.classList.remove('open');
      }, 150);
    }
    document.body.style.overflow = '';
    hamburger && hamburger.focus();
  }

  hamburger?.addEventListener('click', openDrawer);
  overlay?.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar && sidebar.classList.contains('open')) closeDrawer();
  });

  // Trap focus inside drawer
  sidebar?.addEventListener('keydown', (e) => {
    if (!sidebar.classList.contains('open')) return;
    if (e.key === 'Tab') {
      const focusables = sidebar.querySelectorAll(focusableSelector);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.getElementById('topbarLogoutBtn')?.addEventListener('click', (e) => logout(e.currentTarget));

  // Global search: dispatch to the active page; pages without their own
  // handler (e.g. overview/products/settings) navigate to the orders page.
  const searchInput = document.querySelector('#globalSearch input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      window.dispatchEvent(new CustomEvent('amk-global-search', { detail: { q } }));
      if (q && !window.__amkGlobalSearchHandled) {
        window.location.href = `orders.html?q=${encodeURIComponent(q)}`;
      }
    });
  }
}

export function initIcons() {
  if (window.lucide) window.lucide.createIcons();
}

/* Count-up number animation (600ms, ease-out quad). Skipped under reduced motion. */
export function countUp(el, finalValue, format, duration = 600) {
  if (!el) return;
  if (REDUCED_MOTION) { el.textContent = format(finalValue); return; }
  let startTime = null;
  const frame = (now) => {
    if (!startTime) startTime = now;
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = progress * (2 - progress);
    const current = Math.round(finalValue * eased);
    el.textContent = format(current);
    if (progress < 1) requestAnimationFrame(frame);
    else el.textContent = format(finalValue);
  };
  requestAnimationFrame(frame);
}

/* Modal open: fade + scale 0.96 -> 1. Skipped under reduced motion. */
export function openModal(dialogEl) {
  if (!dialogEl) return;
  dialogEl.style.display = 'flex';
  if (!REDUCED_MOTION) dialogEl.classList.add('modal-enter');
}

/* Modal close: play short reverse animation before removing/hiding. Skipped under reduced motion. */
export function closeModal(dialogEl, onAfter) {
  if (!dialogEl) return;
  if (REDUCED_MOTION) {
    dialogEl.style.display = 'none';
    if (onAfter) onAfter();
    return;
  }
  dialogEl.classList.add('modal-exit');
  setTimeout(() => {
    dialogEl.style.display = 'none';
    dialogEl.classList.remove('modal-exit');
    if (onAfter) onAfter();
  }, 150);
}

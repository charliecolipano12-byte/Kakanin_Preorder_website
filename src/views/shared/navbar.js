/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { assetUrl } from '../../lib/businessInfo.js';

const pageKeyOf = (href) => String(href || '').replace(/^#\/?/, '').toLowerCase();

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const isActive = (key) => (key === 'home' ? state.page === 'landing' : state.page === key);
const ICON_BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="w-[18px] h-[18px]" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';

export function renderNavbar() {
  const u = state.currentUser;
  if (u && u.role === 'owner' && state.page === 'admin') return '';

const n = state.cart.reduce((a, i) => a + (i.quantity || 1), 0);
  const hasOrders = !!(u && u.role === 'customer' && state.hasOrders());

let links, actions;
    // Unified link set for guests and logged-in users.
    links = [['#home', 'Home'], ['#menu', 'Menu'], ['#how-it-works', 'How it works'], ['#faq', 'FAQ'], ['#contact', 'Contact']];
    if (hasOrders) {
      links.push(['#track', 'Track my order']);
    }
    if (u) {
      actions = [['#cart', 'Cart', 'cart'], ['#profile', 'Profile', 'avatar']];
    } else {
      actions = [['#cart', 'Cart', 'cart'], ['#login', 'Login', 'ghost'], ['#signup', 'Sign up', 'cta']];
    }
  const attrs = (href) => {
    const key = pageKeyOf(href);
    return `href="${href}" data-page="${key}"${isActive(key) ? ' aria-current="page"' : ''}`;
  };
  const initial = u ? esc((u.name || '?').trim().charAt(0).toUpperCase() || '?') : '';

  const desktopLinks = links.map(([h, l]) => `<a ${attrs(h)} class="nav-link nav-item">${l}</a>`).join('');
  const desktopActions = actions.map(([h, l, kind]) => {
    if (kind === 'ghost') return `<a ${attrs(h)} class="nav-link nav-item">${l}</a>`;
    if (kind === 'cta') return `<a ${attrs(h)} class="nav-link nav-cta">${l}</a>`;
    if (kind === 'cart') return `<a ${attrs(h)} class="nav-link nav-icon" aria-label="Cart${n ? `, ${n} item${n === 1 ? '' : 's'}` : ''}">${ICON_BAG}${n ? `<span class="nav-badge">${n}</span>` : ''}</a>`;
    return `<a ${attrs(h)} class="nav-link nav-avatar" aria-label="Profile">${initial}</a>`;
  }).join('');

  const mobileLinks = links.map(([h, l]) => `<a ${attrs(h)} class="nav-link nav-m">${l}</a>`).join('');
  const mobileActions = actions.map(([h, l, kind]) => {
    const label = kind === 'cart' ? `Cart${n ? ` (${n})` : ''}` : l;
    return `<a ${attrs(h)} class="nav-link nav-m${kind === 'cta' ? ' nav-m-cta' : ''}">${label}</a>`;
  }).join('');

return `
    <nav class="site-nav sticky top-0 z-40" data-testid="site-nav">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between gap-6 h-[68px]">
            <a href="#home" class="brand-link" aria-label="Ate My's Kakanin home">
              <picture>
                <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
                <img src="${assetUrl('/images/logo2.png')}" alt="" width="44" height="44" loading="eager" class="nav-logo">
              </picture>
              <span class="brand-text">Ate My's Kakanin</span>
            </a>

          <div class="hidden md:flex items-center gap-7 lg:gap-9 mx-auto">${desktopLinks}</div>
          <div class="hidden md:flex items-center gap-3">${desktopActions}</div>

          <button type="button" id="nav-mobile-toggle" class="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#332b25] border border-[#e7ddd1] bg-white/70 hover:text-[#754426] hover:bg-[#f4ede3] rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#754426]/40" aria-label="Open main menu" aria-expanded="false" aria-controls="nav-mobile-menu">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="w-5 h-5"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/></svg>
          </button>
        </div>

        <div id="nav-mobile-menu" class="absolute left-0 right-0 top-full z-50 md:hidden opacity-0 -translate-y-2 pointer-events-none transition-all duration-200 ease-out bg-[#fffdf9] border-b border-[#e7ddd1] shadow-lg px-4 sm:px-6 py-3" aria-hidden="true">
          ${mobileLinks}
          <div class="nav-m-sep"></div>
          ${mobileActions}
        </div>
      </div>
    </nav>
  `;
}

let navLastY = 0
let navHidden = false
let navScrollBound = false

function navRevealThreshold() {
  const nav = document.querySelector('#nav-container nav.site-nav')
  return nav ? Math.round(nav.offsetHeight) : 80
}

function getNavEl() {
  return document.querySelector('#nav-container nav.site-nav')
}

function setNavHidden(hidden) {
  const nav = getNavEl()
  if (!nav) return
  if (hidden) nav.classList.add('site-nav--hidden')
  else nav.classList.remove('site-nav--hidden')
}

function mobileMenuOpen() {
  const toggle = document.getElementById('nav-mobile-toggle')
  return toggle ? toggle.getAttribute('aria-expanded') === 'true' : false
}

function focusInsideNav() {
  const nav = getNavEl()
  return nav ? nav.contains(document.activeElement) : false
}

function onNavScroll() {
  const y = window.scrollY
  const nav = getNavEl()
  if (!nav) return
  // Large jumps (programmatic scroll, hash nav, scroll-to-top races, or
  // stale direction after non-natural movement) must not be misclassified
  // as a user scroll direction. Resync position/state and skip this event.
  // The jump is still direction-aware: a large upward jump while hidden
  // past threshold reveals the nav (user intent is scrolling up), while a
  // large downward jump past threshold hides it.
  if (Math.abs(y - navLastY) > 200) {
    const jumpedUp = y < navLastY
    navLastY = y
    if (y <= navRevealThreshold()) {
      if (navHidden) { setNavHidden(false); navHidden = false }
    } else if (jumpedUp && navHidden) {
      setNavHidden(false)
      navHidden = false
    } else if (!jumpedUp && !navHidden) {
      setNavHidden(true)
      navHidden = true
    }
    return
  }
  const threshold = navRevealThreshold()
  const pastThreshold = y > threshold
  const delta = y - navLastY
  const movedDown = delta > 5
  const movedUp = delta < 0
  if (!pastThreshold) {
    if (navHidden) { setNavHidden(false); navHidden = false }
  } else if (mobileMenuOpen() || focusInsideNav()) {
    if (navHidden) { setNavHidden(false); navHidden = false }
  } else if (movedDown && !navHidden) {
    setNavHidden(true)
    navHidden = true
  } else if (movedUp && navHidden) {
    // Reveal immediately on any upward scroll while hidden past threshold.
    setNavHidden(false)
    navHidden = false
  }
  navLastY = y
}

function bindNavScroll() {
  if (!navScrollBound) {
    navScrollBound = true
    window.addEventListener('scroll', onNavScroll, { passive: true })
  }
  const nav = getNavEl()
  if (!nav) return
  // Sync module scroll state to the live scroll position on every (re)bind.
  // main.js re-renders the navbar innerHTML on every state notify, so a stale
  // navLastY (e.g. 0 from module init while the page is already scrolled)
  // would report the wrong scroll direction on the next scroll event and
  // break hide/reveal. Module-scope state (navHidden) is intentionally
  // preserved across re-renders.
  navLastY = window.scrollY
  const atTop = window.scrollY <= navRevealThreshold()
  const forced = mobileMenuOpen() || focusInsideNav()
  if (navHidden && (atTop || forced)) {
    setNavHidden(false)
    navHidden = false
  } else if (navHidden && !atTop && !forced) {
    setNavHidden(true)
  }
}
export function bindNavbarEvents() {
  const toggle = document.getElementById('nav-mobile-toggle');
  const menu = document.getElementById('nav-mobile-menu');

  const openMenu = () => {
    if (menu) {
      menu.classList.remove('opacity-0', '-translate-y-2', 'pointer-events-none');
      menu.classList.add('opacity-100', 'translate-y-0', 'pointer-events-auto');
      menu.setAttribute('aria-hidden', 'false');
    }
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
  };

  const closeMenu = () => {
    if (menu) {
      menu.classList.remove('opacity-100', 'translate-y-0', 'pointer-events-auto');
      menu.classList.add('opacity-0', '-translate-y-2', 'pointer-events-none');
      menu.setAttribute('aria-hidden', 'true');
    }
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  };

const goTo = (page) => {
    closeMenu();
    if (page === 'signup') {
      state.authMode = 'register';
      window.location.hash = '#signup';
      state.notify();
      return;
    }
    if (page === 'login') {
      state.authMode = 'login';
      state.setPage('login');
      return;
    }
    if (page === 'home') {
      state.setPage('landing');
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      return;
    }
    if (page === 'about') {
      const scrollToAbout = () => {
        const aboutSection = document.getElementById('about');
        if (!aboutSection) return;
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        aboutSection.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start'
        });
        aboutSection.focus({ preventScroll: true });
      };
      if (state.page === 'about') {
        scrollToAbout();
        return;
      }
      state.setPage('about');
      setTimeout(scrollToAbout, 100);
      return;
    }
    if (page === 'contact') {
      // Scroll to footer contact section, fallback to footer container
      const scrollToContact = () => {
        const contactSection = document.getElementById('contact');
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (contactSection) {
          contactSection.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
          });
          contactSection.focus({ preventScroll: true });
        } else {
          const footer = document.getElementById('footer-container') || document.querySelector('footer');
          if (footer) {
            footer.scrollIntoView({
              behavior: prefersReducedMotion ? 'auto' : 'smooth',
              block: 'end'
            });
          }
        }
      };
      if (state.page === 'landing') {
        scrollToContact();
        return;
      }
      state.setPage('landing');
      setTimeout(scrollToContact, 100);
      return;
    }
    if (page === 'track') {
      // "Track my order" always opens the most recent active order.
      state.setTrackingQuery('');
      return;
    }
    if (page === 'orders') {
      sessionStorage.removeItem('amk-scroll-orders');
      const scrollToOrders = () => {
        const section = document.getElementById('track-my-order');
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (section) {
          section.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
          });
          section.focus({ preventScroll: true });
        } else {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
        }
      };
      if (state.page === 'orders') {
        scrollToOrders();
        return;
      }
      state.setPage('orders');
      setTimeout(scrollToOrders, 100);
      return;
    }
    if (page === 'features' || page === 'how-it-works' || page === 'faq') {
      const scrollToSection = () => {
        const el = document.getElementById(page);
        if (el) {
          const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
        } else {
          console.warn(`navbar: scroll target #${page} not found`);
        }
      };
      if (state.page === 'landing') {
        scrollToSection();
        return;
      }
      state.setPage('landing');
      setTimeout(scrollToSection, 100);
      return;
    }
    if (page === 'cart') {
      state.setPage('cart');
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      return;
    }
    if (page === 'menu') {
      try { sessionStorage.removeItem('amk-scroll-menu'); } catch (e) { /* ignore */ }
      state.pendingScrollTop = 'menu';
      state.setPage('menu');
      return;
    }
    state.setPage(page);
  };

  // Bind the toggle exactly once per element (idempotent across double calls
  // and re-renders). Navbar is re-rendered on state changes, so a fresh
  // toggle element will not carry this flag.
  if (toggle && menu && !toggle.dataset.navToggleBound) {
    toggle.dataset.navToggleBound = 'true';
    toggle.addEventListener('click', () => {
      if (toggle.getAttribute('aria-expanded') === 'true') closeMenu(); else openMenu();
    });
  }

  // Bind each .nav-link once via a data-bound guard, so calling
  // bindNavbarEvents() again (e.g. after footer render) does not double-bind.
  document.querySelectorAll('.nav-link:not([data-bound])').forEach((link) => {
    link.dataset.bound = 'true';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      goTo(link.dataset.page || pageKeyOf(link.getAttribute('href') || '#'));
    });
  });
  bindNavScroll();
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { Catalog } from '../../lib/catalog.js';
import { TRAY_PHOTOS } from '../../data/trayPhotos.js';
import { getIconSvg } from '../../lib/icons.js';
import { assetUrl } from '../../lib/businessInfo.js';
import { renderVarietyImageArea } from './menu.js';
import { esc } from '../../lib/escape.js';

let activeFaqIndex = null;
let isStorageTipsOpen = false;

const FAQS = [
  {
    q: 'Is this delivery or pickup only?',
    a: 'We offer both pickup and delivery. Pickup is at our home kitchen in P-2 Cawayan, Calinan, Davao City. Delivery is available for Calinan District barangays (see checkout for the list). Flexible hours are arranged directly with Ate My once your order is placed.'
  },
  {
    q: 'What payment methods do you accept?',
    a: 'Pay on pickup or on delivery: Cash, GCash, or Maribank transfer. If you pay by GCash or bank transfer, send your screenshot and Ate My confirms receipt directly on Facebook Messenger.'
  },
  {
    q: 'Can I order in bulk for birthdays, fiestas, or Christmas?',
    a: 'Yes. There is no minimum order, and bulk packages (Aluminum Tray 30 pcs, Medium Bilao 50 pcs, Large Bilao 100 pcs) are built for celebrations. Message us for bulk pricing and special requests.'
  },
  {
    q: 'How much lead time do you need?',
    a: 'Every tray is cooked fresh to order, so please place your request in advance and share your preferred pickup/delivery time window. Ate My will confirm availability before your scheduled time.'
  },
  {
    q: 'Can I mix different kakanin in one tray?',
    a: 'Yes. Choose 1 to 3 varieties per tray package (for example Puto Cheese, Biko, and Sapin-Sapin), and we will divide the pieces accordingly.'
  }
];

const STORAGE_TIPS = [
  'Keep kakanin covered at room temperature if eating the same day.',
  'Refrigerate coconut-rich items such as Biko, Sapin-Sapin, and Maja Blanca; best within 2-3 days.',
  'Reheat gently by steaming for a few minutes, or microwave covered with a damp paper towel.',
  'Pichi-Pichi and Kutsinta are best fresh and chewy; avoid long refrigeration.'
];

export function renderLanding() {
  if (Catalog.isLoading) {
    return `
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
        <div class="w-12 h-12 rounded-full bg-[#f4ede3] text-[#754426] mx-auto flex items-center justify-center animate-pulse">
          ${getIconSvg('sparkles', 'w-6 h-6')}
        </div>
        <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426] animate-pulse">Loading…</h2>
        <p class="text-sm text-[#74685e]">Please wait while we load the menu.</p>
      </div>
    `;
  }
  if (Catalog.lastError && !Catalog.isLoaded) {
    return `
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
        <div class="w-16 h-16 rounded-full bg-red-50 border border-red-200 text-[#b3261e] mx-auto flex items-center justify-center text-2xl font-bold">!</div>
        <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426]">We could not load the menu.</h2>
        <p class="text-sm sm:text-base text-[#74685e] max-w-md mx-auto leading-relaxed">${esc(Catalog.lastError.message) || 'Please check your connection and try again.'}</p>
        <button type="button" id="landing-retry-btn" class="px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] transition-colors cursor-pointer inline-flex items-center gap-2"><span>Retry</span> ${getIconSvg('arrowRight', 'w-4 h-4')}</button>
      </div>
    `;
  }

  const products = Catalog.products.filter((p) => p.is_available);
  const trays = Catalog.packages;
  const featured = products.slice(0, 4);
  const trackBtn = state.currentUser
    ? `<button type="button" id="hero-track-order-btn" class="w-full sm:w-auto px-5 py-3 text-sm font-semibold text-[#fffdf9] hover:text-white bg-[#754426]/85 hover:bg-[#754426] border border-[#d8994a] rounded-[10px] backdrop-blur-xs transition-all cursor-pointer shadow-xs flex items-center justify-center gap-2"><span class="w-2 h-2 rounded-full bg-[#d8994a] animate-pulse"></span><span>Track Pre-Order</span></button>`
    : '';

  return `
    <div class="space-y-0">
      <!-- Hero -->
      <section class="relative h-[640px] flex items-center justify-center overflow-hidden">
        <picture class="absolute inset-0 w-full h-full z-0">
          <source type="image/webp" srcset="${assetUrl('/images/tray-17.webp')}" />
          <img src="${assetUrl('/images/tray-17.jpg')}" alt="Assorted Filipino kakanin on a serving tray" width="1600" height="900" loading="eager" fetchpriority="high" class="w-full h-full object-cover" />
        </picture>
        <div class="absolute inset-0 z-10" style="background: linear-gradient(rgba(51, 43, 37, 0.88), rgba(51, 43, 37, 0.68));"></div>
        <div class="relative z-20 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 class="font-serif text-3xl sm:text-5xl font-bold text-[#fffdf9] leading-tight drop-shadow-md">Handcrafted Filipino Rice Cakes for Celebrations & Gatherings</h1>
          <p class="mt-6 text-sm sm:text-base text-[#fffdf9]/90 max-w-2xl mx-auto leading-relaxed drop-shadow-sm">Authentic homemade kakanin prepared fresh in batches. Bulk bilao and tray packages with flexible daily pickup in Calinan, Davao City.</p>
          <div class="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button type="button" id="hero-order-now-btn" class="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-[#754426] bg-[#fffdf9] hover:bg-white rounded-[10px] transition-colors cursor-pointer shadow-sm flex items-center justify-center gap-2">
              Order Now ${getIconSvg('arrowRight', 'w-4.5 h-4.5')}
            </button>
            <button type="button" id="hero-explore-menu-btn" class="w-full sm:w-auto px-7 py-3.5 text-sm font-semibold text-[#fffdf9] border border-[#fffdf9]/70 hover:bg-[#fffdf9]/10 rounded-[10px] transition-colors cursor-pointer flex items-center justify-center gap-2 backdrop-blur-xs">
              Explore our menu
            </button>
            ${trackBtn}
          </div>
<div class="mt-10 flex items-center justify-center gap-2 text-xs text-[#fffdf9]/80">
            ${getIconSvg('mapPin', 'w-4 h-4')}
            <span>Pickup in Calinan, Davao City &middot; Delivery to Calinan District barangays</span>
          </div>
        </div>
      </section>

      <!-- Hero highlights -->
      <section class="py-8 border-y border-[#e7ddd1]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            ${[
              ['Fresh batches', 'Cooked to order in small batches with pure coconut milk and traditional techniques.'],
              ['Bulk trays & bilao', 'Aluminum Tray (30 pcs), Medium Bilao (50 pcs), and Large Bilao (100 pcs) for parties and gatherings.'],
              ['Flexible pickup & delivery', 'Daily pickup in P-2 Cawayan, Calinan, Davao City with hours arranged directly with each customer. Delivery available to Calinan District barangays.'],
              ['Pay on pickup / on delivery', 'Pay with Cash, GCash, or Maribank when you collect your order or upon delivery.']
            ].map(([title, desc]) => `
              <div class="flex flex-col items-center gap-2">
                <div class="w-8 h-8 rounded-full bg-[#f4ede3] text-[#754426] flex items-center justify-center">${getIconSvg('sparkles', 'w-4 h-4')}</div>
                <h4 class="font-serif text-xs sm:text-sm font-bold text-[#332b25]">${title}</h4>
                <p class="text-xs text-[#74685e] leading-relaxed">${desc}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- How ordering works (merged Features + How it works) -->
      <span id="features" class="scroll-mt-24"></span>
      <section id="how-it-works" class="scroll-mt-24 py-16 border-y border-[#e7ddd1]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="text-center max-w-3xl mx-auto mb-14">
            <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">How Ordering Works</span>
            <h2 class="font-serif text-3xl sm:text-4xl font-bold text-[#754426] mt-2">Fresh, Homemade, Made for Sharing</h2>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-8">
            ${[
              ['Pick your tray', 'Choose Aluminum Tray, Medium Bilao, or Large Bilao and 1 to 3 kakanin varieties.', getIconSvg('packageIcon', 'w-6 h-6')],
              ['Place your request', 'Order online and share your preferred pickup/delivery time window in Calinan, Davao City.', getIconSvg('edit', 'w-6 h-6')],
              ['Confirm with Ate My', 'Details and schedule are confirmed directly by the owner via Facebook Messenger.', getIconSvg('phone', 'w-6 h-6')],
              ['Pick up / delivery & pay', 'Collect your fresh kakanin or have it delivered, and pay on pickup or on delivery: Cash, GCash, or Maribank.', getIconSvg('wallet', 'w-6 h-6')]
            ].map(([title, desc, icon]) => `
              <div class="flex flex-col items-center gap-3">
                <div class="w-12 h-12 rounded-full bg-[#f4ede3] text-[#754426] flex items-center justify-center">${icon}</div>
                <h3 class="font-serif text-base font-bold text-[#332b25]">${title}</h3>
                <p class="text-xs text-[#74685e] text-center leading-relaxed">${desc}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- Varieties & tray preview -->
      <section class="scroll-mt-24 py-16 border-y border-[#e7ddd1]">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex items-center justify-between mb-10">
            <div>
              <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">Popular Varieties</span>
              <h2 class="font-serif text-3xl sm:text-4xl font-bold text-[#754426] mt-2">Choose Your Kakanin</h2>
            </div>
            <a href="#menu" class="nav-link text-sm font-semibold text-[#754426] hover:text-[#60351d] transition-colors cursor-pointer flex items-center gap-1.5" data-page="menu">
              View full menu ${getIconSvg('arrowRight', 'w-4 h-4')}
            </a>
          </div>

          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 mb-16">
${featured.map((product) => `
              <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] card-shadow flex flex-col h-full overflow-hidden">
                ${renderVarietyImageArea(product)}
                <div class="p-3.5 sm:p-4 flex-1 flex flex-col space-y-3">
                  <div class="space-y-1.5">
                    <h3 class="font-serif text-sm sm:text-base font-bold text-[#332b25] line-clamp-1">${esc(product.name)}</h3>
                    <p class="text-xs text-[#74685e] line-clamp-2 leading-relaxed">${esc(product.description)}</p>
                  </div>
                  <button type="button" data-variety-id="${product.id}" class="add-variety-btn mt-auto w-full py-2 px-3 text-xs font-semibold text-[#754426] bg-[#f4ede3] hover:bg-[#e7ddd1] rounded-[10px] transition-colors cursor-pointer flex items-center justify-center gap-1.5">
                    ${getIconSvg('plus', 'w-3.5 h-3.5')} <span>Add to order</span>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            ${trays.map((tray) => `
              <div class="bg-[#fffdf9] p-5 rounded-[10px] border border-[#e7ddd1] card-shadow flex flex-col justify-between">
                <div>
                  <h3 class="font-serif text-lg font-bold text-[#332b25]">${esc(tray.name)}</h3>
                  ${tray.pieces ? `<p class="text-xs text-[#74685e] mt-1">${tray.pieces} pieces</p>` : ''}
                </div>
                <div class="pt-3 border-t border-[#e7ddd1]/60 flex items-center justify-between">
                  <div>
                    <span class="text-xs text-[#74685e]">Fixed price</span>
                    <div class="text-xl font-bold font-serif text-[#754426] tabular-nums">₱${Number(tray.price || 0).toLocaleString()}</div>
                  </div>
                  <button type="button" data-tray-id="${tray.id}" class="build-tray-btn px-3.5 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] transition-colors cursor-pointer flex items-center gap-1">
                    ${getIconSvg('plus', 'w-3.5 h-3.5')} <span>Build tray</span>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- FAQ -->
      <section id="faq" class="scroll-mt-24 py-16">
        <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="text-center mb-14">
            <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">Frequently Asked Questions</span>
            <h2 class="font-serif text-3xl sm:text-4xl font-bold text-[#754426] mt-2">Good to Know</h2>
          </div>
          <div class="space-y-3">
            ${FAQS.map((item, i) => `
              <div class="faq-item border border-[#e7ddd1] rounded-[10px] overflow-hidden">
                <button type="button" class="faq-btn w-full flex items-center justify-between px-4 py-3 text-left bg-[#fffdf9] hover:bg-[#f4ede3] transition-colors cursor-pointer" data-index="${i}" aria-expanded="${activeFaqIndex === i}" aria-controls="faq-answer-${i}">
                  <span class="font-semibold text-[#332b25]">${item.q}</span>
                  ${getIconSvg('chevronDown', 'w-4 h-4 text-[#d8994a] accordion-chevron')}
                </button>
                <div class="accordion-content${activeFaqIndex === i ? ' open' : ''}" id="faq-answer-${i}">
                  <div class="inner px-4 pb-3 text-xs text-[#74685e]">${item.a}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- Storage tips -->
      <section class="py-16 border-y border-[#e7ddd1]">
        <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="text-center mb-6">
            <div>
              <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">Storage Tips</span>
              <h3 class="font-serif text-2xl font-bold text-[#754426] mt-2">Keeping Your Kakanin Fresh</h3>
            </div>
            <button type="button" id="storage-tips-toggle" class="text-sm font-semibold text-[#754426] hover:text-[#60351d] transition-colors cursor-pointer flex items-center gap-2 mx-auto" aria-expanded="${isStorageTipsOpen}" aria-controls="storage-tips-panel">
              <span class="tips-toggle-text">${isStorageTipsOpen ? 'Hide tips' : 'Show tips'}</span> ${getIconSvg('chevronDown', 'w-4 h-4 accordion-chevron')}
            </button>
          </div>
          <div class="accordion-content${isStorageTipsOpen ? ' open' : ''}" id="storage-tips-panel">
            <div class="inner">
              <ul class="space-y-3 text-xs text-[#74685e]">${STORAGE_TIPS.map((tip) => `<li class="flex items-start gap-2"><span class="text-[#d8994a] shrink-0 mt-0.5">${getIconSvg('check', 'w-4 h-4')}</span><span>${tip}</span></li>`).join('')}</ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}

export function bindLandingEvents() {
  const retryBtn = document.getElementById('landing-retry-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', async () => {
      await Catalog.refresh();
      state.notify();
    });
    return;
  }

  const orderNow = document.getElementById('hero-order-now-btn');
  if (orderNow) orderNow.addEventListener('click', () => state.openTrayModal(null, orderNow));

  const explore = document.getElementById('hero-explore-menu-btn');
  if (explore) explore.addEventListener('click', () => state.setPage('menu'));

  const track = document.getElementById('hero-track-order-btn');
  if (track) track.addEventListener('click', () => state.setPage('track'));

  document.querySelectorAll('.add-variety-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.openTrayModal(btn.dataset.varietyId, btn);
    });
  });

  document.querySelectorAll('.build-tray-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.openTrayModal(null, btn, btn.dataset.trayId);
    });
  });

  document.querySelectorAll('.faq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.index);
      activeFaqIndex = activeFaqIndex === idx ? null : idx;

      // Directly toggle accordion classes on existing DOM elements so CSS
      // grid-template-rows transitions run smoothly (no innerHTML destroy/recreate).
      document.querySelectorAll('.faq-item .accordion-content').forEach((content) => {
        const contentIdx = Number(content.id.replace('faq-answer-', ''));
        if (contentIdx === activeFaqIndex) {
          content.classList.add('open');
        } else {
          content.classList.remove('open');
        }
      });

      // Sync aria-expanded on all FAQ buttons
      document.querySelectorAll('.faq-btn').forEach((b, bIdx) => {
        b.setAttribute('aria-expanded', String(bIdx === activeFaqIndex));
      });

      // Deliberately NOT calling state.notify() ï¿½ we mutate the DOM directly
      // so CSS transitions can run. State variable stays in sync for re-renders.
    });
  });

  const tipsToggle = document.getElementById('storage-tips-toggle');
  const tipsPanel = document.getElementById('storage-tips-panel');
  const tipsLabel = tipsToggle?.querySelector('.tips-toggle-text');
  if (tipsToggle && tipsPanel) {
    tipsToggle.addEventListener('click', () => {
      isStorageTipsOpen = !isStorageTipsOpen;

      if (isStorageTipsOpen) {
        tipsPanel.classList.add('open');
      } else {
        tipsPanel.classList.remove('open');
      }
      tipsToggle.setAttribute('aria-expanded', String(isStorageTipsOpen));
      if (tipsLabel) {
        tipsLabel.textContent = isStorageTipsOpen ? 'Hide tips' : 'Show tips';
      }

      // Deliberately NOT calling state.notify() ï¿½ direct DOM mutation for CSS
      // transitions. State variable stays in sync for re-renders.
    });
  }
}

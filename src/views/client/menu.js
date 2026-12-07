/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { Catalog } from '../../lib/catalog.js';
import { TRAY_PHOTOS } from '../../data/trayPhotos.js';
import { getIconSvg } from '../../lib/icons.js';
import { assetUrl } from '../../lib/businessInfo.js';
import { esc } from '../../lib/escape.js';

window.onProductImageMissing = (img) => {
  img.onerror = null;
  const wrapper = img.closest('.menu-variety-image');
  if (wrapper) wrapper.classList.add('menu-variety-image--missing');
};

export function renderVarietyImageArea(product, { showUnavailable = false } = {}) {
  const hasImage = Boolean(product.image);
  const webpSource = hasImage && String(product.image).endsWith('.jpg')
    ? `<source type="image/webp" srcset="${assetUrl(String(product.image).replace(/\.jpg$/, '.webp'))}" />`
    : '';
  const placeholder = `
    <div class="menu-variety-placeholder absolute inset-0 flex flex-col items-center justify-center space-y-1 text-center">
      <span class="text-[#754426]/70">${getIconSvg('sparkles', 'w-5 h-5')}</span>
      <h4 class="font-serif text-sm sm:text-base font-bold text-[#332b25]">${esc(product.name)}</h4>
      <span class="text-xs text-[#74685e] uppercase tracking-wider">Photo coming soon</span>
    </div>
  `;
  return `
    <div class="aspect-[4/3] bg-[#f4ede3] relative flex items-center justify-center border-b border-[#e7ddd1] menu-variety-image${hasImage ? '' : ' menu-variety-image--missing'}">
      ${hasImage ? `
        <picture class="menu-variety-photo w-full h-full block">
          ${webpSource}
          <img
            src="${assetUrl(product.image)}"
            alt="${esc(product.name)} kakanin"
            loading="lazy"
            decoding="async"
            onerror="window.onProductImageMissing?.(this)"
            class="w-full h-full object-cover object-center block menu-variety-img"
          />
        </picture>
        ${placeholder}
      ` : placeholder}
      ${product.is_seasonal
        ? '<div class="absolute top-2 right-2 bg-[#d8994a] text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-xs">Seasonal</div>'
        : ''}
      ${showUnavailable && !product.is_available
        ? '<div class="absolute inset-0 bg-[#332b25]/70 flex items-center justify-center text-white font-medium text-xs p-2 text-center">Unavailable</div>'
        : ''}
    </div>
  `;
}

function renderLoadingSkeleton() {
  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
      <div class="w-12 h-12 rounded-full bg-[#f4ede3] text-[#754426] mx-auto flex items-center justify-center animate-pulse">
        ${getIconSvg('sparkles', 'w-6 h-6')}
      </div>
      <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426] animate-pulse">Loading menu…</h2>
      <p class="text-sm text-[#74685e]">Please wait while we load the menu.</p>
    </div>
  `;
}

function renderError(message) {
  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center space-y-6">
      <div class="w-16 h-16 rounded-full bg-red-50 border border-red-200 text-[#b3261e] mx-auto flex items-center justify-center text-2xl font-bold">!</div>
      <h1 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426]">We could not load the menu.</h1>
      <p class="text-sm sm:text-base text-[#74685e] max-w-md mx-auto leading-relaxed">${message}</p>
      <button
        type="button"
        id="menu-retry-btn"
        class="px-6 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] transition-colors cursor-pointer inline-flex items-center gap-2"
      >
        <span>Retry</span> ${getIconSvg('arrowRight', 'w-4 h-4')}
      </button>
    </div>
  `;
}

export function renderMenu() {
  if (Catalog.isLoading) {
    return renderLoadingSkeleton();
  }
  if (Catalog.lastError && !Catalog.isLoaded) {
    return renderError(Catalog.lastError.message || 'Please check your connection and try again.');
  }

  const products = Catalog.products;
  const trayPackages = Catalog.packages;
  const settings = Catalog.settings;

  return `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      <!-- Page Header -->
      <div class="max-w-3xl space-y-3">
        <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">
          Bulk Bilao & Trays
        </span>
        <h1 class="font-serif text-3xl sm:text-5xl font-bold text-[#754426]">
          Our Kakanin Menu
        </h1>
        <p class="text-sm sm:text-base text-[#74685e] leading-relaxed">
          Order authentic homemade Filipino rice cakes in bulk. Price depends strictly on the tray
          package, and you can mix 1 to 3 kakanin varieties of your choice in every tray!
        </p>
      </div>

      <!-- Tray Sizes & Pricing Banner -->
      <div class="bg-[#f4ede3] rounded-[10px] border border-[#e7ddd1] p-6 sm:p-8 space-y-6">
        <div>
          <h2 class="font-serif text-xl sm:text-2xl font-bold text-[#754426]">
            Tray Packages & Pricing
          </h2>
          <p class="text-xs text-[#74685e] mt-1">
            Price depends on the tray size, not the varieties you pick.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          ${trayPackages
            .map((tray) => `
            <div class="bg-[#fffdf9] p-5 rounded-[10px] border border-[#e7ddd1] card-shadow flex flex-col justify-between space-y-3">
              <div>
                <div class="flex items-center justify-between">
                  <h3 class="font-serif text-lg font-bold text-[#332b25]">${esc(tray.name)}</h3>
                  <span class="text-xs font-semibold text-[#74685e] bg-[#f4ede3] px-2.5 py-0.5 rounded-full">
                    ${tray.pieces} pcs
                  </span>
                </div>
                ${
                  tray.description
                    ? `<p class="text-xs text-[#74685e] mt-1.5 leading-relaxed">${esc(tray.description)}</p>`
                    : ''
                }
              </div>

              <div class="pt-3 border-t border-[#e7ddd1]/60 flex items-center justify-between">
                <div>
                  <span class="text-xs text-[#74685e]">Fixed price</span>
                  <div class="text-xl font-bold font-serif text-[#754426] tabular-nums">
                    ₱${tray.price.toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  data-tray-id="${tray.id}"
                  class="menu-build-tray-btn px-3.5 py-2 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[10px] transition-colors cursor-pointer flex items-center gap-1"
                >
                  ${getIconSvg('plus', 'w-3.5 h-3.5')}
                  <span>Build Tray</span>
                </button>
              </div>
            </div>
          `)
            .join('')}
        </div>

        <!-- Note required by business rules -->
        <div class="p-4 bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] flex items-start gap-3 text-xs sm:text-sm text-[#332b25]/85">
          <span class="text-[#d8994a] shrink-0 mt-0.5">${getIconSvg('info', 'w-5 h-5')}</span>
          <p class="leading-relaxed">${esc(settings.bulkPricingNote) || 'No minimum order. Bulk orders are welcome for birthdays, fiestas, Christmas, and family gatherings. Discounts depend on quantity; message us for bulk pricing and special requests.'}</p>
        </div>
      </div>

      <!-- Tray Photo Gallery Section -->
      <section id="tray-gallery" class="space-y-6 scroll-mt-24">
        <div class="space-y-2">
          <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">
            Handcrafted Bilao Showcase
          </span>
          <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426]">
            See what your tray could look like
          </h2>
          <p class="text-xs sm:text-sm text-[#74685e] max-w-2xl leading-relaxed">
            These are real trays we've made. Your tray will be arranged based on the kakanin you choose and what is available.
          </p>
        </div>

        <div class="relative">
          <button type="button" id="tray-gallery-prev" class="tray-gallery-nav hidden sm:inline-flex absolute left-0 top-1/2 -translate-y-1/2 z-10" aria-label="Previous photo">
            ${getIconSvg('chevronLeft', 'w-5 h-5')}
          </button>
          <button type="button" id="tray-gallery-next" class="tray-gallery-nav hidden sm:inline-flex absolute right-0 top-1/2 -translate-y-1/2 z-10" aria-label="Next photo">
            ${getIconSvg('chevronRight', 'w-5 h-5')}
          </button>
          <div
            id="tray-gallery-track"
            class="tray-gallery-track flex gap-3 sm:gap-5 overflow-x-auto sm:mx-12"
            tabindex="0"
            role="region"
            aria-roledescription="carousel"
            aria-label="Tray photo gallery"
          >
            ${TRAY_PHOTOS.map((photo, index) => `
              <button
                type="button"
                data-gallery-index="${index}"
                class="gallery-photo-btn tray-gallery-slide group text-left bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] card-shadow overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-[#754426]/50 focus-visible:ring-2 focus-visible:ring-[#754426] cursor-pointer flex flex-col"
                aria-label="View photo: ${photo.alt}"
              >
                <div class="relative w-full aspect-[4/5] overflow-hidden bg-[#f4ede3]/40">
                  <picture class="w-full h-full block">
                    <source type="image/webp" srcset="${assetUrl(photo.webp)}" />
                    <img
                      src="${assetUrl(photo.jpg)}"
                      alt="${photo.alt}"
                      width="${photo.width}"
                      height="${photo.height}"
                      loading="${index === 0 ? 'eager' : 'lazy'}"
                      decoding="async"
                      class="w-full h-full object-cover block transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </picture>
                  <div class="absolute inset-0 bg-[#332b25]/0 group-hover:bg-[#332b25]/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                    <span class="p-2 rounded-full bg-white/90 text-[#754426] shadow-sm transform scale-90 group-hover:scale-100 transition-transform">
                      ${getIconSvg('eye', 'w-4 h-4')}
                    </span>
                  </div>
                </div>
                <div class="p-2.5 sm:p-3 bg-[#fffdf9] border-t border-[#e7ddd1]/50">
                  <p class="text-xs text-[#74685e] leading-snug line-clamp-2">${photo.alt}</p>
                </div>
              </button>
            `).join('')}
          </div>
        </div>

        <div id="tray-gallery-dots" class="flex items-center justify-center gap-1" aria-label="Gallery navigation">
          ${TRAY_PHOTOS.map((_, index) => `
            <button type="button" class="tray-gallery-dot${index === 0 ? ' is-active' : ''}" data-dot-index="${index}" aria-label="Go to photo ${index + 1}" aria-current="${index === 0 ? 'true' : 'false'}">
              <span class="tray-gallery-dot-inner"></span>
            </button>
          `).join('')}
        </div>

        <p class="text-xs text-[#74685e] text-center italic pt-1">
          Photos are examples. Actual arrangement may vary.
        </p>
      </section>

      <!-- Product Grid (2 columns on mobile) -->
      <div class="space-y-6">
        <div>
          <h2 class="font-serif text-2xl font-bold text-[#754426]">
            Available Kakanin Varieties
          </h2>
          <p class="text-xs sm:text-sm text-[#74685e]">
            Click "Add to order" to customize your tray with this variety.
          </p>
        </div>

        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          ${products
            .map((product) => `
            <div class="bg-[#fffdf9] rounded-[10px] border border-[#e7ddd1] card-shadow flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5">
              ${renderVarietyImageArea(product, { showUnavailable: true })}

              <div class="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
                <div class="space-y-1.5">
                  <h3 class="font-serif text-sm sm:text-base font-bold text-[#332b25] line-clamp-1">
                    ${esc(product.name)}
                  </h3>
                  <p class="text-xs text-[#74685e] line-clamp-2 leading-relaxed">
                    ${esc(product.description)}
                  </p>
                  ${String(product.allergens || '').trim()
                    ? `<p class="text-xs text-[#74685e]/90 line-clamp-2 pt-1 border-t border-[#e7ddd1]/50"><span class="font-medium text-[#332b25]">Allergens:</span> ${esc(String(product.allergens).trim())}</p>`
                    : ''}
                </div>

                <button
                  type="button"
                  data-variety-id="${product.id}"
                  ${!product.is_available ? 'disabled' : ''}
                  class="menu-add-variety-btn w-full py-2 px-3 text-xs font-semibold text-[#754426] bg-[#f4ede3] hover:bg-[#e7ddd1] disabled:opacity-40 disabled:cursor-not-allowed rounded-[10px] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  ${getIconSvg('plus', 'w-3.5 h-3.5')}
                  <span>Add to order</span>
                </button>
              </div>
            </div>
          `)
            .join('')}
        </div>
      </div>
    </div>
  `;
}

export function bindMenuEvents() {
  const retryBtn = document.getElementById('menu-retry-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', async () => {
      await Catalog.refresh();
      state.notify();
    });
    return;
  }

  const buildBtns = document.querySelectorAll('.menu-build-tray-btn');
  buildBtns.forEach((btn) => {
    btn.addEventListener('click', () => state.openTrayModal(null, btn, btn.dataset.trayId));
  });

  const photoBtns = document.querySelectorAll('.gallery-photo-btn');
  photoBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(btn.dataset.galleryIndex, 10);
      state.openLightbox(idx, e.currentTarget);
    });
  });

  bindTrayGalleryCarousel();

  const addVarietyBtns = document.querySelectorAll('.menu-add-variety-btn');
  addVarietyBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const vId = btn.dataset.varietyId;
      state.openTrayModal(vId, btn);
    });
  });
}

function bindTrayGalleryCarousel() {
  const track = document.getElementById('tray-gallery-track');
  if (!track) return;
  const prev = document.getElementById('tray-gallery-prev');
  const next = document.getElementById('tray-gallery-next');
  const dots = Array.from(document.querySelectorAll('#tray-gallery-dots .tray-gallery-dot'));
  const slides = Array.from(track.querySelectorAll('.tray-gallery-slide'));
  if (!slides.length) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = prefersReduced ? 'auto' : 'smooth';

  function getActiveIndex() {
    const trackRect = track.getBoundingClientRect();
    const trackCenter = trackRect.left + trackRect.width / 2;
    let best = 0;
    let bestDist = Infinity;
    slides.forEach((slide, i) => {
      const r = slide.getBoundingClientRect();
      const center = r.left + r.width / 2;
      const dist = Math.abs(center - trackCenter);
      if (dist < bestDist) { bestDist = dist; best = i; }
    });
    return best;
  }

  function getStep() {
    if (slides.length < 2) return slides[0].getBoundingClientRect().width;
    return slides[1].offsetLeft - slides[0].offsetLeft || slides[0].getBoundingClientRect().width;
  }

  function scrollToIndex(i, b = behavior) {
    const idx = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: slides[idx].offsetLeft - (track.clientLeft || 0), behavior: b });
  }

  function wrapTo(i) {
    if (prefersReduced) {
      scrollToIndex(i, 'auto');
      update();
      return;
    }
    track.style.opacity = '0';
    setTimeout(() => {
      scrollToIndex(i, 'auto');
      track.style.opacity = '1';
      requestAnimationFrame(update);
    }, 120);
  }

  function atStart() { return track.scrollLeft <= 2; }
  function atEnd() { return track.scrollLeft + track.clientWidth >= track.scrollWidth - 2; }

  function goPrev() {
    if (atStart()) wrapTo(slides.length - 1);
    else scrollToIndex(getActiveIndex() - 1);
  }
  function goNext() {
    if (atEnd()) wrapTo(0);
    else scrollToIndex(getActiveIndex() + 1);
  }

  function update() {
    const active = getActiveIndex();
    dots.forEach((dot, i) => {
      const on = i === active;
      dot.classList.toggle('is-active', on);
      dot.setAttribute('aria-current', on ? 'true' : 'false');
    });
  }

  let ticking = false;
  track.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { update(); ticking = false; });
  }, { passive: true });

  if (prev) prev.addEventListener('click', goPrev);
  if (next) next.addEventListener('click', goNext);

  dots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const i = parseInt(dot.dataset.dotIndex, 10);
      scrollToIndex(i);
    });
  });

  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
  });

  update();
}

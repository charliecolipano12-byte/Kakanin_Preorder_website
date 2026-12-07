/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { TRAY_PHOTOS } from '../../data/trayPhotos.js';
import { getIconSvg } from '../../lib/icons.js';
import { assetUrl } from '../../lib/businessInfo.js';

let touchStartX = null;
let touchEndX = null;
let isKeyBound = false;

function setupLightboxListeners() {
  if (isKeyBound) return;
  isKeyBound = true;

  window.addEventListener('keydown', (e) => {
    if (state.lightboxIndex === null) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      state.closeLightbox();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = (state.lightboxIndex - 1 + TRAY_PHOTOS.length) % TRAY_PHOTOS.length;
      state.openLightbox(prev);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = (state.lightboxIndex + 1) % TRAY_PHOTOS.length;
      state.openLightbox(next);
    }
  });
}

export function renderLightbox() {
  setupLightboxListeners();

  if (state.lightboxIndex === null || state.lightboxIndex < 0 || state.lightboxIndex >= TRAY_PHOTOS.length) {
    return '';
  }

  const index = state.lightboxIndex;
  const photo = TRAY_PHOTOS[index];

  return `
    <div 
      id="lightbox-backdrop"
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
    >
      <!-- Top controls & counter -->
      <div class="absolute top-4 right-4 z-20 flex items-center gap-3">
        <span class="text-xs font-mono font-medium text-white/70">
          ${index + 1} of ${TRAY_PHOTOS.length}
        </span>
        <button
          type="button"
          id="lightbox-close-btn"
          class="p-2.5 rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors cursor-pointer border border-white/20"
          aria-label="Close photo viewer (Escape)"
        >
          ${getIconSvg('x', 'w-5 h-5')}
        </button>
      </div>

      <!-- Previous Arrow -->
      <button
        type="button"
        id="lightbox-prev-btn"
        class="absolute left-2 sm:left-6 z-20 p-2.5 sm:p-3 rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors cursor-pointer border border-white/20 hover:scale-105 active:scale-95"
        aria-label="Previous photo (Left arrow)"
      >
        ${getIconSvg('chevronLeft', 'w-6 h-6')}
      </button>

      <!-- Main Photo Image -->
      <div 
        id="lightbox-content"
        class="relative max-w-5xl max-h-[85vh] flex flex-col items-center justify-center select-none"
      >
        <picture class="flex items-center justify-center max-h-[75vh] max-w-full">
          <source type="image/webp" srcset="${assetUrl(photo.webp)}" />
          <img
            src="${assetUrl(photo.jpg)}"
            alt="${photo.alt}"
            width="${photo.width}"
            height="${photo.height}"
            class="max-h-[75vh] w-auto max-w-full object-contain rounded-[10px] shadow-2xl transition-transform"
          />
        </picture>
        <figcaption id="lightbox-title" class="mt-3 text-center text-xs sm:text-sm text-white/90 max-w-xl px-4 py-1.5 bg-black/40 backdrop-blur-xs rounded-full border border-white/10">
          ${photo.alt}
        </figcaption>
      </div>

      <!-- Next Arrow -->
      <button
        type="button"
        id="lightbox-next-btn"
        class="absolute right-2 sm:right-6 z-20 p-2.5 sm:p-3 rounded-full bg-black/50 hover:bg-black/75 text-white transition-colors cursor-pointer border border-white/20 hover:scale-105 active:scale-95"
        aria-label="Next photo (Right arrow)"
      >
        ${getIconSvg('chevronRight', 'w-6 h-6')}
      </button>
    </div>
  `;
}

export function bindLightboxEvents() {
  const backdrop = document.getElementById('lightbox-backdrop');
  if (!backdrop) return;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      state.closeLightbox();
    }
  });

  const closeBtn = document.getElementById('lightbox-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => state.closeLightbox());
    setTimeout(() => closeBtn.focus(), 50);
  }

  const prevBtn = document.getElementById('lightbox-prev-btn');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const prev = (state.lightboxIndex - 1 + TRAY_PHOTOS.length) % TRAY_PHOTOS.length;
      state.openLightbox(prev);
    });
  }

  const nextBtn = document.getElementById('lightbox-next-btn');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const next = (state.lightboxIndex + 1) % TRAY_PHOTOS.length;
      state.openLightbox(next);
    });
  }

  const content = document.getElementById('lightbox-content');
  if (content) {
    content.addEventListener('touchstart', (e) => {
      touchEndX = null;
      touchStartX = e.targetTouches[0].clientX;
    }, { passive: true });

    content.addEventListener('touchmove', (e) => {
      touchEndX = e.targetTouches[0].clientX;
    }, { passive: true });

    content.addEventListener('touchend', () => {
      if (!touchStartX || !touchEndX) return;
      const distance = touchStartX - touchEndX;
      const minSwipeDistance = 45;
      if (distance > minSwipeDistance) {
        const next = (state.lightboxIndex + 1) % TRAY_PHOTOS.length;
        state.openLightbox(next);
      } else if (distance < -minSwipeDistance) {
        const prev = (state.lightboxIndex - 1 + TRAY_PHOTOS.length) % TRAY_PHOTOS.length;
        state.openLightbox(prev);
      }
    });
  }
}

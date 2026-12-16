/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { Catalog } from '../../lib/catalog.js';
import { getIconSvg } from '../../lib/icons.js';
import { getBusinessPhone, getGcashNumber, getMaribankDetails, getContactAddress, getPickupNote } from '../../lib/businessInfo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

export function renderAboutContact(subview = 'about') {
  const settings = Catalog.settings || {};
  const phone = getBusinessPhone();
  const gcash = getGcashNumber();
  const maribank = getMaribankDetails();
  const address = getContactAddress();
  const pickup = getPickupNote();

  return `
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <!-- Section 1: Story -->
      <section id="about" class="space-y-6">
        <div class="max-w-2xl">
          <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">
            Our Roots in Calinan
          </span>
          <h1 class="font-serif text-3xl sm:text-4xl font-bold text-[#754426] mt-1">
            About Ate My's Kakanin
          </h1>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div class="space-y-4 text-xs sm:text-sm text-[#74685e] leading-relaxed">
            <p>
              In our home in <strong>P-2 Cawayan, Calinan, Davao City</strong>, preparing kakanin was once a simple family tradition—steaming fresh puto cheese, stirring biko in a heavy pan, and assembling vibrant sapin-sapin layers for Sunday get-togethers and fiestas.
            </p>
            <p>
              Word spread among neighbors and relatives who began requesting whole bilao trays for birthdays, weddings, school events, and Christmas gatherings. Today, <strong>Ate My's Kakanin</strong> operates strictly as a home-based, bulk pre-order business.
            </p>
            <p>
              We cook each batch to order with pure coconut milk, authentic glutinous rice, and traditional techniques. There is <strong>no minimum order</strong>, but because every tray is prepared fresh, we require advance notice for pickup arrangements.
            </p>
          </div>

          <div class="bg-[#f4ede3] rounded-[10px] border border-[#e7ddd1] p-6 card-shadow space-y-4">
            <h3 class="font-serif text-lg font-bold text-[#754426]">Business Guarantees</h3>
            <ul class="space-y-3 text-xs text-[#332b25]">
              <li class="flex items-start gap-2.5">
                <span class="text-[#754426] shrink-0 mt-0.5">${getIconSvg('check', 'w-4 h-4')}</span>
                <span><strong>Bulk party sizes only:</strong> Aluminum Tray (30 pcs), Medium Bilao (50 pcs), and Large Bilao (100 pcs).</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="text-[#754426] shrink-0 mt-0.5">${getIconSvg('check', 'w-4 h-4')}</span>
                <span><strong>Flexible pickup hours:</strong> Arranged directly with each customer.</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="text-[#754426] shrink-0 mt-0.5">${getIconSvg('check', 'w-4 h-4')}</span>
                <span><strong>Delivery available:</strong> Calinan District barangays (see checkout for list).</span>
              </li>
              <li class="flex items-start gap-2.5">
                <span class="text-[#754426] shrink-0 mt-0.5">${getIconSvg('check', 'w-4 h-4')}</span>
                <span><strong>Pay on pickup / on delivery:</strong> Cash, GCash, or Maribank transfer upon receipt.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- Section 2: Contact, Pickup Location & Directions -->
      <section id="contact-details" class="space-y-6 pt-8 border-t border-[#e7ddd1]">
        <div>
          <span class="text-xs uppercase tracking-wider font-semibold text-[#9a5f1a]">
            Location & Schedule
          </span>
          <h2 class="font-serif text-2xl sm:text-3xl font-bold text-[#754426] mt-1">
            Pickup & Contact Information
          </h2>
          <p class="text-xs sm:text-sm text-[#74685e] mt-1">
            We offer both pickup and delivery. Pickup is at our home kitchen in P-2 Cawayan, Calinan, Davao City. Delivery is available for Calinan District barangays (see checkout for the list). Please review our location details below.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          ${address || pickup ? `
          <div class="bg-[#fffdf9] p-6 rounded-[10px] border border-[#e7ddd1] card-shadow space-y-3">
            <div class="w-10 h-10 rounded-full bg-[#754426] text-white flex items-center justify-center">
              ${getIconSvg('mapPin', 'w-5 h-5')}
            </div>
            <h3 class="font-serif text-base font-bold text-[#332b25]">Kitchen Location</h3>
            <p class="text-xs text-[#74685e] leading-relaxed">
              ${address ? `<strong>${esc(address)}</strong>` : 'P-2 Cawayan, Calinan, Davao City, Philippines'}
            </p>
            ${pickup ? `<p class="text-xs text-[#74685e]">${esc(pickup)}</p>` : '<p class="text-xs text-[#74685e]">Located near central Calinan district. Detailed landmarks provided upon order confirmation.</p>'}
          </div>
          ` : ''}

          ${phone || gcash || maribank ? `
          <div class="bg-[#fffdf9] p-6 rounded-[10px] border border-[#e7ddd1] card-shadow space-y-3">
            <div class="w-10 h-10 rounded-full bg-[#d8994a] text-white flex items-center justify-center">
              ${getIconSvg('clock', 'w-5 h-5')}
            </div>
            <h3 class="font-serif text-base font-bold text-[#332b25]">Flexible Pickup Hours</h3>
            <p class="text-xs text-[#74685e] leading-relaxed">
              <strong>Daily pickup available</strong>
            </p>
            <p class="text-xs text-[#74685e]">
              We do not use rigid booking time slots. When placing your request, indicate your preferred time window and Ate My will confirm availability.
            </p>
          </div>
          ` : ''}

          ${phone || gcash || maribank ? `
          <div class="bg-[#fffdf9] p-6 rounded-[10px] border border-[#e7ddd1] card-shadow space-y-3">
            <div class="w-10 h-10 rounded-full bg-[#754426] text-white flex items-center justify-center">
              ${getIconSvg('wallet', 'w-5 h-5')}
            </div>
            <h3 class="font-serif text-base font-bold text-[#332b25]">Payment Methods</h3>
            <p class="text-xs text-[#74685e] leading-relaxed">
              <strong>Pay on pickup / on delivery:</strong>
            </p>
            <ul class="text-xs text-[#74685e] space-y-1 list-disc list-inside">
              <li>Cash on pickup / on delivery</li>
              ${gcash ? `<li>GCash (${esc(gcash)})</li>` : ''}
              ${maribank ? `<li>Maribank transfer</li>` : ''}
            </ul>
          </div>
          ` : ''}
        </div>

        <!-- Messenger Confirmation Callout -->
        <div class="p-5 bg-[#f4ede3] rounded-[10px] border border-[#e7ddd1] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <strong class="font-serif text-sm font-bold text-[#754426] block">
              Confirming via Facebook Messenger
            </strong>
            <p class="text-xs text-[#74685e] max-w-xl">
              For online GCash or bank payments, customers send their screenshot proof of payment, and Ate My confirms receipt directly on Messenger.
            </p>
          </div>
          <button
            type="button"
            id="about-explore-menu-btn"
            class="px-5 py-2.5 text-xs font-semibold text-white bg-[#754426] hover:bg-[#60351d] rounded-[8px] transition-colors cursor-pointer whitespace-nowrap"
          >
            Explore Menu & Pre-order
          </button>
        </div>
      </section>
    </div>
  `;
}

export function bindAboutContactEvents() {
  const menuBtn = document.getElementById('about-explore-menu-btn');
  if (menuBtn) menuBtn.addEventListener('click', () => state.setPage('menu'));
}

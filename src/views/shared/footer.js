/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { getIconSvg } from '../../lib/icons.js';
import { assetUrl, getBusinessPhone, getBusinessPhoneHref, getBusinessName, getContactEmail, getContactAddress, getPaymentMethods, getGcashNumber, getGcashHref, getMaribankDetails, getPickupNote, getFacebookInfo } from '../../lib/businessInfo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

export function renderFooter() {
  const phone = getBusinessPhone();
  const phoneHref = getBusinessPhoneHref();
  const businessName = getBusinessName();
  const email = getContactEmail();
  const address = getContactAddress();
  const paymentMethods = getPaymentMethods();
  const gcashNumber = getGcashNumber();
  const gcashHref = getGcashHref();
  const maribank = getMaribankDetails();
  const pickupNote = getPickupNote();
  const facebook = getFacebookInfo();

  const brandName = businessName || 'Ate My\'s Kakanin';
  const brandDesc = 'Authentic handcrafted Filipino rice cakes. Made fresh for your family celebrations, fiestas, and special gatherings.';

  // Build contact lines as HTML strings (avoid nested template literal issues)
  const contactLines = [];
  if (phone) {
    contactLines.push(`Phone: ${phoneHref ? `<a href="${phoneHref}" class="text-[#d8994a] underline underline-offset-2 hover:text-[#c58739]">${esc(phone)}</a>` : esc(phone)}<br>`);
  }
  if (email) {
    contactLines.push(`Email: <a href="mailto:${email}" class="text-[#d8994a] underline underline-offset-2 hover:text-[#c58739]">${esc(email)}</a><br>`);
  }
  if (gcashNumber) {
    const gcashHtml = gcashHref ? `<a href="${gcashHref}" target="_blank" rel="noopener noreferrer" class="text-[#d8994a] underline underline-offset-2 hover:text-[#c58739]">${esc(gcashNumber)}</a><br>` : `${esc(gcashNumber)}<br>`;
    contactLines.push(`GCash: ${gcashHtml}`);
  }
  if (maribank) {
    contactLines.push(`Maribank: ${esc(maribank)}<br>`);
  }
  if (facebook.name) {
    const fbHtml = facebook.isPlaceholder
      ? `<span class="text-[#f4ede3]/80">${esc(facebook.name)}</span>`
      : `<a href="${facebook.url}" target="_blank" rel="noopener noreferrer" class="text-[#d8994a] underline underline-offset-2 hover:text-[#c58739]">${esc(facebook.name)}</a>`;
    contactLines.push(`Facebook: ${fbHtml}<br>`);
  }
  const contactHtml = contactLines.join('');
  const hasContact = contactHtml.length > 0;
  const hasConfirmation = phone || email || gcashNumber || maribank;

  return `
    <footer class="bg-[#332b25] text-[#f4ede3] pt-14 pb-10 border-t border-[#754426]/30">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-8 pb-12 border-b border-white/10">
          <!-- Column 1: Brand -->
          <div class="space-y-3 md:col-span-1">
            <div class="flex items-center gap-2.5">
              <picture>
                <source srcset="${assetUrl('/images/logo2.webp')}" type="image/webp">
                <img src="${assetUrl('/images/logo2.png')}" alt="${esc(brandName)} logo" width="48" height="48" loading="eager" class="w-12 h-12 object-contain">
              </picture>
              <span class="font-serif text-lg font-bold text-white tracking-tight">${esc(brandName)}</span>
            </div>
            <p class="text-xs text-[#f4ede3]/80 leading-relaxed">${esc(brandDesc)}</p>
            <div class="text-xs text-[#9a5f1a] font-medium pt-1">
              Bulk orders only · No minimum order
            </div>
          </div>

          <!-- Column 2: Pickup & Location -->
          ${address || pickupNote || paymentMethods ? `
          <div class="space-y-2.5">
            <h4 class="font-serif text-sm font-bold text-white tracking-wide uppercase">
              Pickup Location
            </h4>
            ${address ? `<div class="flex items-start gap-2 text-xs text-[#f4ede3]/85"><span class="text-[#d8994a] shrink-0 mt-0.5">${getIconSvg('mapPin', 'w-4 h-4')}</span><p>${esc(address)}</p></div>` : ''}
            ${pickupNote ? `<div class="flex items-start gap-2 text-xs text-[#f4ede3]/85"><span class="text-[#d8994a] shrink-0 mt-0.5">${getIconSvg('clock', 'w-4 h-4')}</span><p>${esc(pickupNote)}</p></div>` : ''}
            ${paymentMethods ? `<div class="flex items-start gap-2 text-xs text-[#f4ede3]/85"><span class="text-[#d8994a] shrink-0 mt-0.5">${getIconSvg('wallet', 'w-4 h-4')}</span><p>Payment on pickup / on delivery (${esc(paymentMethods)})</p></div>` : ''}
          </div>
          ` : ''}

          <!-- Column 3: Quick Links -->
          <div class="space-y-2.5">
            <h4 class="font-serif text-sm font-bold text-white tracking-wide uppercase">
              Quick Links
            </h4>
            <ul class="space-y-1.5 text-xs text-[#f4ede3]/85">
              <li><a href="#menu" class="nav-link hover:text-[#d8994a] transition-colors" data-page="menu">Menu & Bulk Trays</a></li>
              <li><a href="#how-it-works" class="nav-link hover:text-[#d8994a] transition-colors" data-page="how-it-works">How Ordering Works</a></li>
              <li><a href="#faq" class="nav-link hover:text-[#d8994a] transition-colors" data-page="faq">FAQ</a></li>
              <li><a href="#contact" class="nav-link hover:text-[#d8994a] transition-colors" data-page="contact">Pickup Directions</a></li>
              <li><a href="#cart" class="nav-link hover:text-[#d8994a] transition-colors" data-page="cart">Shopping Cart</a></li>
              <li><a href="#track" class="nav-link hover:text-[#d8994a] transition-colors flex items-center gap-1.5" data-page="track"><span class="w-1.5 h-1.5 rounded-full bg-[#d8994a]"></span><span>Track Pre-Order Status</span></a></li>
              <li><a href="#orders" class="nav-link hover:text-[#d8994a] transition-colors" data-page="orders">My Orders (Account)</a></li>
              <li><a href="#privacy" class="nav-link hover:text-[#d8994a] transition-colors" data-page="privacy">Privacy Notice</a></li>
            </ul>
          </div>

          <!-- Column 4: Contact & Social -->
          ${hasContact ? `
          <section id="contact" tabindex="-1" class="space-y-2.5" aria-labelledby="contact-heading">
            <h4 id="contact-heading" class="font-serif text-sm font-bold text-white tracking-wide uppercase">
              Contact</h4>
            <p class="text-xs text-[#f4ede3]/90 leading-relaxed">${contactHtml}</p>
            ${hasConfirmation ? `<p class="text-xs text-[#f4ede3]/80 leading-relaxed">Pickup schedules and digital payment receipts are confirmed directly by the owner.</p>` : ''}
            <div class="pt-2">
              <a
                href="#contact"
                data-page="contact"
                class="nav-link inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#332b25] bg-[#d8994a] hover:bg-[#c58739] rounded-[8px] transition-colors cursor-pointer"
              >
                ${getIconSvg('phone', 'w-3.5 h-3.5')}
                <span>Message & Contact</span>
              </a>
            </div>
          </section>
          ` : ''}
        </div>

        <!-- Bottom bar -->
        <div class="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[#f4ede3]/60 gap-3">
          <p>© ${new Date().getFullYear()} ${esc(brandName)}. All rights reserved.</p>
          <div class="flex items-center gap-4 text-center sm:text-right">
            <a href="#owner" class="hover:text-[#d8994a] transition-colors" data-page="owner">Owner Access</a>
            <span>·</span>
            <span>Home-based Filipino Rice Cake Business in Calinan, Davao City</span>
          </div>
        </div>
      </div>
    </footer>
  `;
}

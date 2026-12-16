/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { esc } from '../../lib/escape.js';

const PRIVACY_DATE = 'December 10, 2026';

export function renderPrivacy() {
  return `
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <header class="space-y-3">
        <h1 class="font-serif text-3xl sm:text-4xl font-bold text-[#754426]">Privacy Notice</h1>
        <p class="text-xs sm:text-sm text-[#74685e]">Last updated: ${esc(PRIVACY_DATE)}</p>
      </header>

      <section class="space-y-3" aria-labelledby="who-heading">
        <h2 id="who-heading" class="font-serif text-xl font-bold text-[#332b25]">Who we are</h2>
        <p class="text-xs sm:text-sm text-[#74685e] leading-relaxed">
          Ate My's Kakanin, P 2 Cawayan, Calinan, Davao City.
        </p>
        <p class="text-xs sm:text-sm text-[#74685e] leading-relaxed">
          Contact: 09518864526 / rayvillarante119@gmail.com / Messenger: Mylen Villarante
        </p>
      </section>

      <section class="space-y-3" aria-labelledby="collect-heading">
        <h2 id="collect-heading" class="font-serif text-xl font-bold text-[#332b25]">What we collect</h2>
        <ul class="list-disc list-inside space-y-2 text-xs sm:text-sm text-[#74685e] leading-relaxed">
          <li>Your name and phone number</li>
          <li>Your password (stored only as a secure hash, never readable by us)</li>
          <li>Your email address (optional) and verification status</li>
          <li>Your order details (items, quantities, pickup/delivery schedule, payment method)</li>
          <li>For delivery orders: barangay, address, and landmark</li>
          <li>Basic technical logs (IP address, time) for security and fraud prevention</li>
        </ul>
      </section>

      <section class="space-y-3" aria-labelledby="why-heading">
        <h2 id="why-heading" class="font-serif text-xl font-bold text-[#332b25]">Why we collect it</h2>
        <ul class="list-disc list-inside space-y-2 text-xs sm:text-sm text-[#74685e] leading-relaxed">
          <li>Processing your orders</li>
          <li>Coordinating delivery</li>
          <li>Contacting you about your order</li>
          <li>Sending order confirmations and status updates via email (only if you add and verify an email address and opt in)</li>
          <li>Keeping the site secure and preventing fraud</li>
        </ul>
      </section>

      <section class="space-y-3" aria-labelledby="retention-heading">
        <h2 id="retention-heading" class="font-serif text-xl font-bold text-[#332b25]">How long we keep it</h2>
        <p class="text-xs sm:text-sm text-[#74685e] leading-relaxed">
          Up to 1 year after your last transaction, unless needed longer for legal or accounting purposes.
          Then securely deleted. Security and audit logs are kept for the same period.
          <br><br>
          Email addresses and verification status are retained as part of your account. If you remove your email,
          it is cleared immediately along with any pending verification tokens and the verified timestamp.
        </p>
      </section>

      <section class="space-y-3" aria-labelledby="sharing-heading">
        <h2 id="sharing-heading" class="font-serif text-xl font-bold text-[#332b25]">Sharing</h2>
        <p class="text-xs sm:text-sm text-[#74685e] leading-relaxed">
          Never sold or shared with unauthorized parties. Delivery details are used only by the shop for your delivery.
        </p>
      </section>

      <section class="space-y-3" aria-labelledby="choices-heading">
        <h2 id="choices-heading" class="font-serif text-xl font-bold text-[#332b25]">Your choices</h2>
        <p class="text-xs sm:text-sm text-[#74685e] leading-relaxed">
          You can ask us to view, correct, or delete your data using the contacts above.
          <br><br>
          You can add, change, or remove your email address at any time in your Profile. You can also toggle
          "Email me order updates" on or off there. Removing your email clears the address, verification status,
          and any pending verification tokens immediately.
        </p>
      </section>

      <section class="space-y-3 border-t border-[#e7ddd1] pt-6" aria-labelledby="email-heading">
        <h2 id="email-heading" class="font-serif text-xl font-bold text-[#332b25]">Email</h2>
        <ul class="list-disc list-inside space-y-2 text-xs sm:text-sm text-[#74685e] leading-relaxed">
          <li>Providing an email address is <strong>completely optional</strong>. You can place orders and use the service without one.</li>
          <li>If you add an email, we send a one-time verification link (valid for 24 hours). You must click it to confirm ownership.</li>
          <li>Order emails (order received, status changes) are only sent to <strong>verified</strong> email addresses where you have enabled "Email me order updates".</li>
          <li>You can turn email notifications on/off or remove your email entirely in your Profile. Removing your email clears the address, verification status, and any pending verification tokens immediately.</li>
          <li>Email data is retained as part of your account. See "How long we keep it" above.</li>
        </ul>
      </section>
    </div>
  `;
}

export function bindPrivacyEvents() {
  // No interactive events needed for this static page
}
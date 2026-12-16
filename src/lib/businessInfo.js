/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Single source of truth for the business contact details shown to customers.
 * Contact details come from the catalog settings (fetched from
 * GET /settings/public) and are never hardcoded here.
 */

import { Catalog } from './catalog.js';

// Resolve a public asset path so it works for root and subdirectory deployments.
export function assetUrl(path) {
  const base = import.meta.env.BASE_URL || '/';
  const clean = String(path || '').replace(/^\/+/, '');
  return base.endsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
}

function settings() {
  return Catalog.settings || {};
}

export function getBusinessPhone() {
  const configured = String(settings().contact_phone || '').trim();
  return configured;
}

export function getBusinessPhoneHref() {
  const digits = String(settings().contact_phone || '').replace(/\D/g, '');
  return digits ? `tel:${digits}` : '';
}

export function getBusinessName() {
  return String(settings().business_name || '').trim();
}

export function getContactEmail() {
  return String(settings().contact_email || '').trim();
}

export function getContactAddress() {
  return String(settings().contact_address || '').trim();
}

export function getPaymentMethods() {
  return String(settings().payment_methods || '').trim();
}

export function getGcashNumber() {
  return String(settings().gcash_number || '').trim();
}

export function getGcashHref() {
  const digits = String(settings().gcash_number || '').replace(/\D/g, '');
  return digits ? `https://gcash.com/?phone=${digits}` : '';
}

export function getMaribankDetails() {
  return String(settings().maribank_details || '').trim();
}

export function getPickupNote() {
  return String(settings().pickup_note || '').trim();
}

export function getDeliveryEnabled() {
  const val = String(settings().delivery_enabled || '').trim();
  return val === '1' || val.toLowerCase() === 'true';
}

export function getDeliveryFee() {
  const val = Number(settings().delivery_fee || 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function getDeliveryBarangays() {
  const raw = settings().delivery_barangays || '[]';
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function getDeliveryNote() {
  return String(settings().delivery_note || '').trim();
}

export function getFacebookInfo() {
  const s = settings();
  const name = String(s.facebook_name || s.facebookName || '').trim();
  const url = String(s.facebook_url || s.facebookUrl || '').trim();
  const hasUrl = /^https?:\/\//i.test(url);
  return {
    name: name,
    url: hasUrl ? url : '',
    isPlaceholder: !name && !hasUrl,
  };
}

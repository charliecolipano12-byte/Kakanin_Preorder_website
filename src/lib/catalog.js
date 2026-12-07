/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * In-memory catalog store: products (kakanin varieties), packages (tray
 * sizes & prices), discounts (bulk tiers) and public settings (contact info)
 * are fetched once from the API and kept in memory — never in localStorage.
 * The cart still lives in localStorage, but its lines now reference real
 * package_id / product_id values resolved against this catalog.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost/kakanin-api/public';

async function fetchJson(path) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error || 'Request failed.');
    err.status = response.status;
    throw err;
  }
  return data;
}

let products = [];
let packages = [];
let discounts = [];
let settings = {};

let loading = false;
let error = null;
let loaded = false;

const listeners = new Set();

function normalizeProduct(p) {
  return {
    id: Number(p.id),
    name: String(p.name ?? ''),
    description: String(p.description ?? ''),
    image: p.image ?? null,
    allergens: String(p.allergens ?? '').trim(),
    is_available: p.hasOwnProperty('is_available') ? Boolean(p.is_available) : true,
    is_seasonal: Boolean(p.is_seasonal),
    sort_order: Number(p.sort_order ?? 0),
  };
}

function normalizePackage(pkg) {
  return {
    id: Number(pkg.id),
    name: String(pkg.name ?? ''),
    pieces: Number(pkg.pieces ?? 0),
    price: Number(pkg.price ?? 0),
    is_active: Boolean(pkg.is_active),
    sort_order: Number(pkg.sort_order ?? 0),
  };
}

function normalizeDiscount(d) {
  return {
    min_quantity: Number(d.min_quantity ?? 0),
    percent_off: Number(d.percent_off ?? 0),
  };
}

function notify() {
  for (const cb of listeners) cb();
}

export const Catalog = {
  get products() { return products; },
  get packages() { return packages; },
  get discounts() { return discounts; },
  get settings() { return settings; },
  get isLoading() { return loading; },
  get lastError() { return error; },
  get isLoaded() { return loaded; },

  subscribe(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },

  async loadCatalog() {
    loading = true;
    error = null;
    try {
      const [prods, pkgs, disc, st] = await Promise.all([
        fetchJson('/products'),
        fetchJson('/packages'),
        fetchJson('/discounts'),
        fetchJson('/settings/public'),
      ]);
      products = Array.isArray(prods) ? prods.map(normalizeProduct) : [];
      packages = Array.isArray(pkgs) ? pkgs.map(normalizePackage) : [];
      discounts = Array.isArray(disc) ? disc.map(normalizeDiscount) : [];
      const rawSettings = st && typeof st === 'object' && !Array.isArray(st) ? st : {};
      const cleanedSettings = {};
      for (const [k, v] of Object.entries(rawSettings)) {
        cleanedSettings[k] = typeof v === 'string' ? v.trim() : v;
      }
      settings = cleanedSettings;
      loaded = true;
      error = null;
    } catch (err) {
      error = err;
      loaded = false;
    } finally {
      loading = false;
      notify();
    }
  },

  async refresh() {
    return this.loadCatalog();
  },

  getProductById(id) {
    const n = Number(id);
    return products.find((p) => Number(p.id) === n) || null;
  },

  getPackageById(id) {
    const n = Number(id);
    return packages.find((p) => Number(p.id) === n) || null;
  },
};

/**
 * estimateTotals(cartLines, packages, discounts)
 *
 * cartLines: array of { package_id, quantity, ... }
 * packages: array of { id, price, pieces }
 * discounts: array of { min_quantity, percent_off }
 *
 * Returns { subtotal, discount, total, trays } where:
 *  - subtotal = sum(price * quantity) over lines
 *  - trays = sum of quantities
 *  - discount = tier with highest min_quantity <= trays, percent_off of subtotal
 *  - total = subtotal - discount, rounded to 2 decimals
 */
export function estimateTotals(cartLines, pkgs, disc) {
  const byId = new Map();
  for (const p of pkgs) byId.set(p.id, p);

  let subtotal = 0;
  let trays = 0;
  for (const line of cartLines) {
    const pkg = byId.get(line.package_id);
    if (!pkg) continue;
    const qty = Number(line.quantity) || 1;
    subtotal += Number(pkg.price) * qty;
    trays += qty;
  }

  let discountPercent = 0;
  for (const tier of disc) {
    if (tier.min_quantity <= trays && tier.percent_off > discountPercent) {
      discountPercent = tier.percent_off;
    }
  }

  const discount = Math.round((subtotal * discountPercent) / 100 * 100) / 100;
  const total = Math.round((subtotal - discount) * 100) / 100;

  return { subtotal, discount, total, trays };
}

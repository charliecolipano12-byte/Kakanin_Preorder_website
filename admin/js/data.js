import { auth as apiAuth, admin as apiAdmin, api, ApiError, catalog, orders, setUnauthorizedHandler } from '../../src/lib/api.js';

const STATUS = ['pending', 'confirmed', 'ready', 'completed', 'cancelled'];
const AWAITING = new Set(['pending', 'confirmed', 'ready']);
const MAX_PER_PAGE = 100;

let _orders = [];
let _customers = [];
let _products = [];
let _trayPackages = [];
let _overview = null;
let _customerOrders = new Map();
let _ownerNotes = new Map();
let _loadError = null;
let _loaded = false;
let _settings = {};

function escPhone(p) { return String(p ?? ''); }

function shares(it) {
  const q = Number(it.quantity) || 1;
  const names = it.varietyNames || [];
  const trayPieces = Number(it.trayPieces) || names.length;
  return names.map((raw) => {
    const m = /^(.*?)\s*\((\d+)\s*pcs\)\s*$/i.exec(String(raw));
    const name = m ? m[1].trim() : String(raw).trim();
    const pcs = m ? Number(m[2]) : trayPieces / Math.max(names.length, 1);
    return [name, pcs * q];
  });
}

function mapVarietyNames(varieties) {
  if (!Array.isArray(varieties)) return [];
  return varieties.map((v) => `${String(v.name ?? '').trim()} (${Number(v.pieces) || 0} pcs)`);
}

function mapOrder(o) {
  const items = Array.isArray(o.items) ? o.items : [];
  const mappedItems = items.map((it) => {
    const quantity = Number(it.quantity ?? it.qty) || 1;
    const unit = Number(it.unit_price ?? it.unitPrice) || 0;
    const trayPieces = Number(it.package_pieces ?? it.trayPieces ?? it.packagePieces) || 0;
    const varietyNames = Array.isArray(it.varieties)
      ? mapVarietyNames(it.varieties)
      : Array.isArray(it.varietyNames)
      ? it.varietyNames
      : [];
    return {
      trayPackageName: String(it.package_name ?? it.trayPackageName ?? it.packageName ?? ''),
      trayPieces,
      quantity,
      unitPrice: unit,
      totalPrice: Number(it.total_price ?? it.totalPrice) || unit * quantity,
      varietyNames,
    };
  });
  const total = Number(o.total) || 0;
  const cust = o.customer && typeof o.customer === 'object' ? o.customer : {};
  return {
    id: String(o.id ?? ''),
    status: String(o.status ?? 'pending').toLowerCase(),
    preferredPickupDate: o.pickup_date || o.preferredPickupDate || '',
    preferredPickupTime: o.pickup_time || o.preferredPickupTime || '',
    paymentMethod: String(o.payment_method ?? o.paymentMethod ?? ''),
    allergiesOrNotes: String(o.notes ?? o.allergiesOrNotes ?? ''),
    notes: String(o.notes ?? o.allergiesOrNotes ?? ''),
    subtotal: Number(o.subtotal) || 0,
    discount: Number(o.discount) || 0,
    total,
    totalPrice: total,
    createdAt: o.created_at || o.createdAt || '',
    items: mappedItems,
    customerId: cust.id != null ? String(cust.id) : (o.customerId != null ? String(o.customerId) : ''),
    customerName: String(cust.name ?? o.customerName ?? ''),
    customerPhone: escPhone(cust.phone ?? o.customerPhone),
    customerEmail: String(cust.email ?? o.customerEmail ?? ''),
    customerEmailVerifiedAt: cust.email_verified_at || cust.emailVerifiedAt || o.customerEmailVerifiedAt || null,
    customerEmailNotifications: cust.email_notifications === 1 || cust.emailNotifications === true,
    fulfillment: String(o.fulfillment ?? 'pickup').toLowerCase(),
    deliveryBarangay: String(o.delivery_barangay ?? o.deliveryBarangay ?? ''),
    deliveryAddress: String(o.delivery_address ?? o.deliveryAddress ?? ''),
    deliveryLandmark: String(o.delivery_landmark ?? o.deliveryLandmark ?? ''),
    deliveryFee: Number(o.delivery_fee ?? o.deliveryFee) || 0,
    history: Array.isArray(o.history) ? o.history : [],
  };
}

function mapCustomer(c) {
  return {
    id: String(c.id ?? ''),
    name: String(c.name ?? ''),
    phone: escPhone(c.phone),
    createdAt: c.created_at || '',
    created_at: c.created_at || '',
    orderCount: Number(c.order_count) || 0,
    order_count: Number(c.order_count) || 0,
    lastOrderDate: c.last_order_date || null,
    last_order_date: c.last_order_date || null,
    totalSpent: Number(c.total_spent) || 0,
    total_spent: Number(c.total_spent) || 0,
  };
}

function mapProduct(p) {
  return {
    id: p.id != null ? String(p.id) : '',
    name: String(p.name ?? ''),
    description: String(p.description ?? ''),
    allergenNote: String(p.allergens ?? ''),
    photoUrl: String(p.image ?? ''),
    isAvailable: Boolean(p.is_available),
    isSeasonal: Boolean(p.is_seasonal),
    displayOrder: Number(p.sort_order) || 0,
  };
}

function toApiProduct(product, changedOnly) {
  const body = {};
  const set = (key, val) => { body[key] = val; };
  const base = changedOnly || {};
  const has = (k) => !changedOnly || Object.prototype.hasOwnProperty.call(base, k);
  if (has('name')) set('name', String(product.name ?? '').trim());
  if (has('description')) set('description', String(product.description ?? ''));
  if (has('allergenNote')) set('allergens', String(product.allergenNote ?? ''));
  if (has('photoUrl')) set('image', String(product.photoUrl ?? ''));
  if (has('isAvailable')) set('is_available', Boolean(product.isAvailable));
  if (has('isSeasonal')) set('is_seasonal', Boolean(product.isSeasonal));
  if (has('displayOrder')) set('sort_order', Number(product.displayOrder) || 0);
  return body;
}

function mapTrayPackage(p) {
  return {
    id: Number(p.id),
    name: String(p.name ?? ''),
    pieces: Number(p.pieces) || 0,
    price: Number(p.price) || 0,
  };
}

async function fetchTrayPackages() {
  const pkgs = await catalog.getPackages();
  return Array.isArray(pkgs) ? pkgs.map(mapTrayPackage) : [];
}

async function fetchAllOrders() {
  const all = [];
  let page = 1;
  while (true) {
    const res = await apiAdmin.orders({ page, per_page: MAX_PER_PAGE });
    const chunk = Array.isArray(res.orders) ? res.orders : [];
    all.push(...chunk);
    const total = Number(res.total) || 0;
    const per = Number(res.per_page) || MAX_PER_PAGE;
    if (!chunk.length || page * per >= total) break;
    page += 1;
  }
  return all.map(mapOrder);
}

async function fetchAllCustomers() {
  const all = [];
  let page = 1;
  while (true) {
    const res = await apiAdmin.customers({ page, per_page: MAX_PER_PAGE });
    const chunk = Array.isArray(res.customers) ? res.customers : [];
    all.push(...chunk);
    const total = Number(res.total) || 0;
    const per = Number(res.per_page) || MAX_PER_PAGE;
    if (!chunk.length || page * per >= total) break;
    page += 1;
  }
  return all.map(mapCustomer);
}

function handleAuthError(err) {
  if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
    location.href = '../index.html#owner';
    return true;
  }
  return false;
}

function ensureLoaded() {
  if (!_loaded && _loadError) throw _loadError;
}

function orderDay(o) { return o.preferredPickupDate || (o.createdAt ? String(o.createdAt).slice(0, 10) : ''); }

function inRange(o, days) {
  if (!days) return true;
  const d = orderDay(o);
  if (!d) return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return false;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const from = now.getTime() - days * 86400000;
  return t >= from && t <= now.getTime() + 86400000;
}

function ordersById(id) {
  return _orders.find((o) => String(o.id) === String(id)) || null;
}

function buildAnalytics(days) {
  const scoped = _orders.filter((o) => inRange(o, days));
  const valid = scoped.filter((o) => o.status !== 'cancelled');
  const revenue = valid.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
  const status = {};
  scoped.forEach((o) => { status[o.status] = (status[o.status] || 0) + 1; });
  const cancelled = status.cancelled || 0;
  const aov = valid.length ? revenue / valid.length : 0;

  const byName = new Map();
  valid.forEach((o) => (o.items || []).forEach((it) => shares(it).forEach(([name, pcs]) => {
    if (!byName.has(name)) byName.set(name, { name, pieces: 0, orders: 0 });
    const row = byName.get(name);
    row.pieces += pcs;
    row.orders += (Number(it.quantity) || 1);
  })));
  const bestArr = [...byName.values()].sort((a, b) => b.pieces - a.pieces);
  const totalPieces = bestArr.reduce((s, r) => s + r.pieces, 0);
  const best = bestArr.map((r) => ({ ...r, pct: totalPieces ? Math.round((r.pieces / totalPieces) * 100) : 0 }));

  const trays = {};
  valid.forEach((o) => (o.items || []).forEach((it) => {
    const k = String(it.trayPackageName || 'Tray');
    trays[k] = (trays[k] || 0) + (Number(it.quantity) || 1);
  }));

  const wd = [0, 0, 0, 0, 0, 0, 0];
  valid.forEach((o) => {
    const d = orderDay(o);
    if (!d) return;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    if (!m) return;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!isNaN(dt)) wd[dt.getDay()] += 1;
  });

  const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const dayLabel = (dt) => MON[dt.getMonth()] + ' ' + dt.getDate();
  const ymdKey = (y, m, d) => y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const weekStart = (dt) => { const w = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()); w.setDate(w.getDate() - ((w.getDay() + 6) % 7)); return w; };
  const weekly = !days || days > 45;
  let spanDays = 0;
  const trendMap = new Map();
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const addDay = (dt) => { const key = ymdKey(dt.getFullYear(), dt.getMonth(), dt.getDate()); if (!trendMap.has(key)) trendMap.set(key, { label: dayLabel(dt), value: 0, orders: 0 }); };

  if (weekly) {
    let first = null;
    valid.forEach((o) => {
      const d = orderDay(o);
      if (!d) return;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
      if (!m) return;
      const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
      if (!isNaN(t) && (first === null || t < first)) first = t;
    });
    if (first != null) {
      spanDays = Math.round((now.getTime() - first) / 86400000) + 1;
      if (spanDays <= 90) {
        const start = new Date(first);
        for (let i = 0; i < spanDays; i++) { const d = new Date(start); d.setDate(start.getDate() + i); addDay(d); }
      } else {
        let d = weekStart(new Date(first)); const end = weekStart(now);
        while (d <= end) { addDay(d); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7); }
      }
    }
  } else {
    for (let i = days - 1; i >= 0; i--) { const d = new Date(now); d.setDate(now.getDate() - i); addDay(d); }
  }

  valid.forEach((o) => {
    const d = orderDay(o);
    if (!d) return;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    if (!m) return;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (isNaN(dt)) return;
    let key = ymdKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
    if (weekly && spanDays > 90) key = ymdKey(weekStart(dt).getFullYear(), weekStart(dt).getMonth(), weekStart(dt).getDate());
    const b = trendMap.get(key);
    if (!b) return;
    b.value += Number(o.totalPrice) || 0;
    b.orders += 1;
  });
  const trend = [...trendMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v);

  const buyerCounts = new Map();
  valid.forEach((o) => {
    const k = o.customerId || o.customerPhone || o.customerName;
    if (!k) return;
    buyerCounts.set(k, (buyerCounts.get(k) || 0) + 1);
  });
  const buyers = buyerCounts.size;
  const repeaters = [...buyerCounts.values()].filter((n) => n > 1).length;
  const repeatPct = buyers ? Math.round((repeaters / buyers) * 100) : 0;
  const cancelRate = scoped.length ? Math.round((cancelled / scoped.length) * 100) : 0;

  return { orders: scoped.length, valid: valid.length, revenue, aov, status, best, trays, wd, trend, buyers, repeatPct, cancelled, cancelRate, weekly, totalPieces };
}

function buildRows() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const thirtyAgo = today.getTime() - 30 * 86400000;
  return _customers.map((c) => {
    const orders = _orders.filter((o) => String(o.customerId) === String(c.id));
    const sorted = [...orders].sort((a, b) => new Date(b.createdAt || b.preferredPickupDate || 0) - new Date(a.createdAt || a.preferredPickupDate || 0));
    const lastOrder = sorted[0] || null;
    const lifetimeSpend = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
    const orderCount = Number(c.orderCount) || orders.length;
    const type = orderCount >= 3 ? 'Frequent' : 'New';
    const lastTs = lastOrder ? new Date(lastOrder.createdAt || lastOrder.preferredPickupDate || 0).getTime() : 0;
    const recent = lastTs >= thirtyAgo;

    const favMap = new Map();
    orders.forEach((o) => (o.items || []).forEach((it) => shares(it).forEach(([name, pcs]) => {
      favMap.set(name, (favMap.get(name) || 0) + pcs);
    })));
    const fav = [...favMap.entries()].sort((a, b) => b[1] - a[1])[0];
    const favoriteName = fav ? fav[0] : '\u2014';
    const favoriteDetail = fav ? `${Math.round(fav[1])} pcs ordered` : 'No orders yet';

    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      createdAt: c.createdAt,
      orderCount,
      lifetimeSpend,
      lastOrder,
      favoriteName,
      favoriteDetail,
      type,
      recent,
    };
  });
}

const Data = {
  mapOrder(order) { return mapOrder(order); },
  isLoaded() { return _loaded; },

  async load() {
    _loadError = null;
    try {
      const [ov, ords, custs, prods, settings, pkgs] = await Promise.all([
        apiAdmin.overview(),
        fetchAllOrders(),
        fetchAllCustomers(),
        apiAdmin.products().catch((e) => { if (handleAuthError(e)) throw e; return []; }),
        apiAdmin.getSettings(),
        fetchTrayPackages().catch((e) => { if (handleAuthError(e)) throw e; return []; }),
      ]);
      _overview = ov || null;
      _orders = ords;
      _customers = custs;
      _products = Array.isArray(prods) ? prods.map(mapProduct) : [];
      _trayPackages = Array.isArray(pkgs) ? pkgs : [];
      _settings = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
      _customerOrders = new Map();
      _loaded = true;
      return true;
    } catch (err) {
      if (handleAuthError(err)) return false;
      _loadError = err;
      _loaded = false;
      throw err;
    }
  },

  async loadProducts() {
    try {
      const prods = await apiAdmin.products();
      _products = Array.isArray(prods) ? prods.map(mapProduct) : [];
      return _products;
    } catch (err) {
      if (handleAuthError(err)) return _products;
      throw err;
    }
  },

  getCurrentUser() { return null; },
  isOwner(user) { return Boolean(user && user.role === 'owner'); },
  async logout() { await apiAuth.logout(); },

  getCustomers() { ensureLoaded(); return _customers; },
  getOrders() { ensureLoaded(); return _orders; },
  getOrderById(id) { ensureLoaded(); return ordersById(id); },
  getOrdersByStatus(status) { ensureLoaded(); return _orders.filter((o) => o.status === status); },

  async updateOrderStatusAsync(orderId, status) {
    try {
      const updated = await apiAdmin.updateOrderStatus(orderId, status);
      const mapped = mapOrder(updated);
      const idx = _orders.findIndex((o) => String(o.id) === String(orderId));
      if (idx >= 0) _orders[idx] = mapped; else _orders.unshift(mapped);
      // refresh overview counts opportunistically
      try { _overview = await apiAdmin.overview(); } catch (_) {}
      return { ok: true, order: mapped };
    } catch (err) {
      if (handleAuthError(err)) return { ok: false, error: err };
      return { ok: false, error: err };
    }
  },

  // sync shim for existing callers; fires async update and returns a promise-like indicator via event
  updateOrderStatus(orderId, status) {
    // legacy sync signature used by UI; perform async and surface errors via toast/alert in callers that we patch
    const p = this.updateOrderStatusAsync(orderId, status);
    // attach for callers that can await
    this._lastStatusPromise = p;
    return p;
  },

  getCustomerOrders(customerId) {
    ensureLoaded();
    // return cached mapped orders for this customer from global list synchronously
    const fromGlobal = _orders.filter((o) => String(o.customerId) === String(customerId));
    const cached = _customerOrders.get(String(customerId));
    return cached || fromGlobal;
  },

  async fetchCustomerOrders(customerId) {
    try {
      const res = await apiAdmin.customerOrders(customerId);
      const list = Array.isArray(res) ? res.map(mapOrder) : [];
      _customerOrders.set(String(customerId), list);
      // merge into global cache
      list.forEach((o) => {
        const idx = _orders.findIndex((x) => String(x.id) === String(o.id));
        if (idx >= 0) _orders[idx] = o; else _orders.push(o);
      });
      return list;
    } catch (err) {
      if (handleAuthError(err)) return [];
      throw err;
    }
  },

  saveOwnerNotes(customerId, notes) { _ownerNotes.set(String(customerId), String(notes ?? '')); },
  getOwnerNotes(customerId) { return _ownerNotes.get(String(customerId)) || ''; },

  computeStats() {
    ensureLoaded();
    const rows = buildRows();
    const totalCustomers = _overview ? Number(_overview.customers_count) || rows.length : rows.length;
    const returning = rows.filter((r) => r.orderCount >= 2).length;
    const repeatRate = rows.length ? Math.round((returning / rows.length) * 100) : 0;
    const valid = _orders.filter((o) => o.status !== 'cancelled');
    const avgOrderValue = valid.length ? valid.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0) / valid.length : 0;
    const pendingCount = _overview ? Number(_overview.pending_count) || 0 : _orders.filter((o) => o.status === 'pending').length;
    return { totalCustomers, returning, repeatRate, avgOrderValue, pendingCount };
  },

  getTodayPickups() {
    ensureLoaded();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return _orders.filter((o) => o.preferredPickupDate === today && AWAITING.has(o.status));
  },

  getCompletedRevenueThisMonth() {
    ensureLoaded();
    if (_overview && _overview.completed_sales_total != null) return Number(_overview.completed_sales_total) || 0;
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return _orders.filter((o) => o.status === 'completed' && String(o.preferredPickupDate || '').startsWith(ym))
      .reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
  },

  getUpcomingPickups(days = 7) {
    ensureLoaded();
    const grouped = {};
    const start = new Date(); start.setHours(0, 0, 0, 0);
    for (let i = 0; i < days; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      grouped[key] = _orders.filter((o) => o.preferredPickupDate === key && AWAITING.has(o.status));
    }
    return grouped;
  },

  buildCustomerRows() { ensureLoaded(); return buildRows(); },

  getAnalytics(days) { ensureLoaded(); return buildAnalytics(days); },

  computeMostOrdered() {
    ensureLoaded();
    const a = buildAnalytics(0);
    const best = a.best.slice(0, 8);
    const max = best[0] ? best[0].pieces : 1;
    return best.map((b) => ({ name: b.name, pct: max ? Math.round((b.pieces / max) * 100) : 0, orders: b.orders, pieces: b.pieces }));
  },

  getOverview() { return _overview; },
  getProducts() { return _products; },
  async saveProduct(product) {
    try {
      if (!product.id) {
        const created = await apiAdmin.createProduct(toApiProduct(product));
        const mapped = mapProduct(created);
        _products.push(mapped);
        return { ok: true, product: mapped };
      }
      const existing = _products.find((p) => String(p.id) === String(product.id));
      const changed = {};
      if (existing) {
        for (const k of ['name','description','allergenNote','photoUrl','isAvailable','isSeasonal','displayOrder']) {
          if (product[k] !== existing[k]) changed[k] = true;
        }
      } else {
        ['name','description','allergenNote','photoUrl','isAvailable','isSeasonal','displayOrder'].forEach((k) => changed[k] = true);
      }
      const body = toApiProduct(product, changed);
      const updated = await apiAdmin.updateProduct(product.id, body);
      const mapped = mapProduct(updated);
      const idx = _products.findIndex((p) => String(p.id) === String(product.id));
      if (idx >= 0) _products[idx] = mapped; else _products.push(mapped);
      return { ok: true, product: mapped };
    } catch (err) {
      if (handleAuthError(err)) return { ok: false, error: err, redirected: true };
      return { ok: false, error: err };
    }
  },
  async deleteProduct(id) {
    try {
      await apiAdmin.deleteProduct(id);
      _products = _products.filter((p) => String(p.id) !== String(id));
      return { ok: true };
    } catch (err) {
      if (handleAuthError(err)) return { ok: false, error: err, redirected: true };
      return { ok: false, error: err };
    }
  },
  getSettings() { return _settings; },
  async updateSettings(patch) {
    try {
      const updated = await apiAdmin.updateSettings(patch);
      _settings = { ..._settings, ...updated };
      return updated;
    } catch (err) {
      if (handleAuthError(err)) return { ok: false, error: err, redirected: true };
      throw err;
    }
  },
  getTrayPackages() { ensureLoaded(); return _trayPackages; },
  async saveTrayPackage(t) {
    try {
      const updated = await api.patch(`/admin/packages/${t.id}`, { price: Number(t.price) || 0 });
      const tray = updated && typeof updated === 'object' ? updated : t;
      const idx = _trayPackages.findIndex((x) => Number(x.id) === Number(t.id));
      if (idx >= 0) _trayPackages[idx] = { ...t, price: Number(tray.price) || Number(t.price) || 0 };
      else _trayPackages.push({ ...t });
      return { ok: true, tray: _trayPackages.find((x) => Number(x.id) === Number(t.id)) || t };
    } catch (err) {
      if (handleAuthError(err)) return { ok: false, error: err, redirected: true };
      return { ok: false, error: err };
    }
  },
};

export default Data;

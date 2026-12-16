/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { normalizePhilippinePhone } from './validation.js';

const INITIAL_PRODUCTS = [
  {
    id: "puto-cheese",
    name: "Puto Cheese",
    description: "Soft, fluffy steamed rice cakes topped with creamy cheese.",
    allergenNote: "May contain milk, wheat, and eggs.",
    photoUrl: "/images/puto.jpg",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 1
  },
  {
    id: "pichi-pichi",
    name: "Pichi-Pichi",
    description: "Soft, chewy cassava delicacy coated with grated coconut.",
    allergenNote: "Commonly contains coconut or coconut products.",
    photoUrl: "",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 2
  },
  {
    id: "kutsinta",
    name: "Kutsinta",
    description: "Soft, chewy, slightly sweet rice cake, best with grated coconut.",
    allergenNote: "Commonly contains coconut or coconut products.",
    photoUrl: "/images/kutsinta.jpg",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 3
  },
  {
    id: "palitaw",
    name: "Palitaw",
    description: "Chewy glutinous rice cakes with grated coconut, sugar, and toasted sesame seeds.",
    allergenNote: "Commonly contains coconut; contains sesame.",
    photoUrl: "/images/palitaw.jpg",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 4
  },
  {
    id: "sapin-sapin",
    name: "Sapin-Sapin",
    description: "Colorful layered rice cake with glutinous rice flour and coconut milk.",
    allergenNote: "Commonly contains coconut or coconut products.",
    photoUrl: "",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 5
  },
  {
    id: "tikoy",
    name: "Tikoy",
    description: "Soft, sticky, sweet glutinous rice cake. Slices can be pan-fried.",
    allergenNote: "Mainly glutinous rice flour and sugar.",
    photoUrl: "",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 6
  },
  {
    id: "biko",
    name: "Biko",
    description: "Glutinous rice, coconut milk, and brown sugar with a caramelized coconut topping.",
    allergenNote: "Commonly contains coconut or coconut products.",
    photoUrl: "/images/biko.jpg",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 7
  },
  {
    id: "suman",
    name: "Suman",
    description: "Glutinous rice and coconut milk wrapped in banana leaves.",
    allergenNote: "Commonly contains coconut or coconut products.",
    photoUrl: "/images/suman.jpg",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 8
  },
  {
    id: "maja-blanca",
    name: "Maja Blanca",
    description: "Creamy coconut pudding made with coconut milk and cornstarch.",
    allergenNote: "May contain milk and corn.",
    photoUrl: "",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 9
  },
  {
    id: "cassava-flan",
    name: "Cassava Flan",
    description: "Grated cassava with creamy custard flan.",
    allergenNote: "Typically contains cassava, eggs, and milk.",
    photoUrl: "",
    isAvailable: true,
    isSeasonal: false,
    displayOrder: 10
  },
  {
    id: "bibingka",
    name: "Bibingka",
    description: "Available during the Christmas season, popular after Simbang Gabi, order in advance.",
    allergenNote: "Please ask us about Bibingka ingredients and allergens before ordering.",
    photoUrl: "/images/bibingka.jpg",
    isAvailable: true,
    isSeasonal: true,
    displayOrder: 11
  }
];
const INITIAL_USERS = [
  {
    id: "user-owner",
    name: "Ate My",
    username: "owner",
    phone: "",
    passwordHash: "",
    role: "owner",
    createdAt: "2026-01-01T08:00:00.000Z"
  },
  {
    id: "user-customer-charlie",
    name: "Charlie Colipano",
    phone: "09916522302",
    passwordHash: "",
    role: "customer",
    createdAt: "2026-01-01T08:00:00.000Z"
  }
];
const INITIAL_SETTINGS = {
  gcashNumber: "0946 435 1750",
  // Business contact details shown to customers. Update these in Store Settings
  // once the owner confirms the official information.
  businessPhone: "09518864526",
  facebookName: "Mylen Villarante",
  facebookUrl: "",
  pickupLocation: "P-2 Cawayan, Calinan, Davao City",
  pickupHoursNote: "Daily, flexible hours arranged with customer (no rigid time slots)",
  bulkPricingNote: "No minimum order. Bulk orders are welcome for birthdays, fiestas, Christmas, and family gatherings. Discounts depend on quantity; message us for bulk pricing and special requests."
};
const INITIAL_ORDERS = [];
const STORAGE_KEYS = {
  PRODUCTS: "amk_products_v2",
  TRAYS: "amk_trays_v2",
  ORDERS: "amk_orders_v2",
  USERS: "amk_users_v2",
  CART: "amk_cart_v2",
  CART_OWNER: "amk_cart_owner_v2",
  SETTINGS: "amk_settings_v2",
  TESTIMONIALS: "amk_testimonials_v2",
  DAILY_COUNTER: "amk_daily_counter_v2"
};
function notifyStorageChange(key) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("amk-data-updated", { detail: { key } }));
  }
}
function getItem(key, defaultValue) {
  if (typeof window === "undefined") return defaultValue;

  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch (err) {
    console.error(`Storage read failed for "${key}".`, err);
    return defaultValue;
  }

  if (!raw) {
    try {
      localStorage.setItem(key, JSON.stringify(defaultValue));
    } catch (err) {
      console.error(`Unable to initialize storage key "${key}".`, err);
    }
    return defaultValue;
  }

  try {
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Corrupted storage value for "${key}". Resetting to defaults.`, err);
    try {
      localStorage.removeItem(key);
    } catch (removeErr) {
      console.error(`Unable to clear corrupted storage key "${key}".`, removeErr);
    }
    return defaultValue;
  }
}

function getArrayItem(key, defaultValue) {
  const value = getItem(key, defaultValue);
  if (Array.isArray(value)) return value;
  const fallback = Array.isArray(defaultValue) ? defaultValue : [];
  console.error(`Storage value for "${key}" is not an array. Resetting to defaults.`);
  setItem(key, fallback);
  return fallback;
}

function getObjectItem(key, defaultValue) {
  const value = getItem(key, defaultValue);
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  const fallback = defaultValue && typeof defaultValue === "object" && !Array.isArray(defaultValue) ? defaultValue : {};
  console.error(`Storage value for "${key}" is not an object. Resetting to defaults.`);
  setItem(key, fallback);
  return fallback;
}

function setItem(key, value) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    notifyStorageChange(key);
  } catch (err) {
    console.error("Storage write error", err);
  }
}
export const StorageService = {
  // Products
  getProducts() {
    const products = getArrayItem(STORAGE_KEYS.PRODUCTS, INITIAL_PRODUCTS);
    let changed = false;
    const merged = products.map((p) => {
      const init = INITIAL_PRODUCTS.find((ip) => ip.id === p.id);
      if (!init) return p;
      // Only backfill a default photo when the stored record has no photo
      // value at all. An explicit empty string means the administrator
      // cleared the photo, and a non-empty value is an administrator change;
      // both must be preserved instead of being overwritten by the seed.
      const hasPhotoValue = Object.prototype.hasOwnProperty.call(p, "photoUrl") && p.photoUrl !== undefined && p.photoUrl !== null;
      if (!hasPhotoValue && init.photoUrl) {
        changed = true;
        return { ...p, photoUrl: init.photoUrl };
      }
      return p;
    });
    if (changed) {
      setItem(STORAGE_KEYS.PRODUCTS, merged);
    }
    return [...merged].sort((a, b) => a.displayOrder - b.displayOrder);
  },
  getProductById(id) {
    return this.getProducts().find((p) => p.id === id);
  },
  saveProduct(product) {
    const products = this.getProducts();
    const index = products.findIndex((p) => p.id === product.id);
    if (index >= 0) {
      products[index] = product;
    } else {
      products.push(product);
    }
    setItem(STORAGE_KEYS.PRODUCTS, products);
  },
  deleteProduct(id) {
    const products = this.getProducts().filter((p) => p.id !== id);
    setItem(STORAGE_KEYS.PRODUCTS, products);
  },
  // Tray Packages
  getTrayPackages() {
    return getArrayItem(STORAGE_KEYS.TRAYS, []);
  },
  saveTrayPackage(tray) {
    const trays = this.getTrayPackages();
    const index = trays.findIndex((t) => t.id === tray.id);
    if (index >= 0) {
      trays[index] = tray;
    } else {
      trays.push(tray);
    }
    setItem(STORAGE_KEYS.TRAYS, trays);
  },
  // Settings
  getSettings() {
    const stored = getObjectItem(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS);
    return { ...INITIAL_SETTINGS, ...stored };
  },
  updateSettings(settings) {
    const current = this.getSettings();
    const updated = { ...current, ...settings };
    setItem(STORAGE_KEYS.SETTINGS, updated);
    return updated;
  },
  // Users & Auth
  // The signed-in user lives in src/lib/state.js (GET /auth/me). This service
  // no longer creates, reads or writes a local session.
  getUsers() {
    return getArrayItem(STORAGE_KEYS.USERS, INITIAL_USERS);
  },
  normalizePhone(v) {
    return normalizePhilippinePhone(v);
  },
  getCustomers() {
    return this.getUsers().filter((u) => u.role === "customer");
  },
  // TODO: Remove when backend provides reset password endpoint
  resetCustomerPassword(id) {
    const users = this.getUsers();
    const u = users.find((x) => x.id === id);
    if (u) { u.passwordHash = ""; setItem(STORAGE_KEYS.USERS, users); }
    return !!u;
  },
  updateCustomerName(id, name) {
    const users = this.getUsers();
    const u = users.find((x) => x.id === id);
    if (!u) return null;
    u.name = name.trim();
    setItem(STORAGE_KEYS.USERS, users);
    return u;
  },
  changePassword(id, current, next) {
    const users = this.getUsers();
    const u = users.find((x) => x.id === id);
    if (!u || u.passwordHash !== current) return false;
    u.passwordHash = next;
    setItem(STORAGE_KEYS.USERS, users);
    return true;
  },
  deleteAccount(userId) {
    const users = this.getUsers().filter((u) => u.id !== userId);
    setItem(STORAGE_KEYS.USERS, users);
    return true;
  },
  // Cart
  getCart() {
    const cart = getArrayItem(STORAGE_KEYS.CART, []);
    const valid = cart.filter((item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        && item.package_id != null && item.product_id != null
    );
    if (valid.length !== cart.length) {
      this.setCart(valid);
    }
    return valid;
  },
  setCart(cart) {
    setItem(STORAGE_KEYS.CART, cart);
  },
  addToCart(item) {
    const cart = this.getCart();
    const newItem = {
      ...item,
      id: "cart-item-" + Date.now().toString(36) + Math.random().toString(36).substring(2, 6)
    };
    cart.push(newItem);
    this.setCart(cart);
  },
  updateCartItemQuantity(id, quantity) {
    let cart = this.getCart();
    if (quantity <= 0) {
      cart = cart.filter((i) => i.id !== id);
    } else {
      cart = cart.map((i) => {
        if (i.id === id) {
          const clamped = Math.min(Math.max(1, quantity), 99);
          return {
            ...i,
            quantity: clamped,
            totalPrice: i.unitPrice * clamped
          };
        }
        return i;
      });
    }
    this.setCart(cart);
  },
  updateCartQuantity(id, quantity) {
    return this.updateCartItemQuantity(id, quantity);
  },
  removeFromCart(id) {
    const cart = this.getCart().filter((i) => i.id !== id);
    this.setCart(cart);
  },
  clearCart() {
    this.setCart([]);
  },
  clearCartData() {
    try {
      localStorage.removeItem(STORAGE_KEYS.CART_OWNER);
      localStorage.removeItem('amk_guest_tray');
    } catch (e) { /* storage unavailable */ }
    this.setCart([]);
  },
  setCartOwner(userId) {
    try {
      if (userId != null) localStorage.setItem(STORAGE_KEYS.CART_OWNER, String(userId));
      else localStorage.removeItem(STORAGE_KEYS.CART_OWNER);
    } catch (e) { /* storage unavailable */ }
  },
  getCartOwner() {
    try { return localStorage.getItem(STORAGE_KEYS.CART_OWNER) || null; }
    catch (e) { return null; }
  },
  cartMatchesUser(userId) {
    if (userId == null) return false;
    const owner = this.getCartOwner();
    return owner === String(userId);
  },
  adoptCartForUser(userId) {
    if (userId == null) return;
    const cart = this.getCart();
    this.setCartOwner(userId);
    if (cart.length > 0) this.setCart(cart);
  },
  discardCartIfNotOwnedBy(userId) {
    const cart = this.getCart();
    if (cart.length === 0) {
      if (userId == null) this.setCartOwner(null);
      return false;
    }
    const hasOwner = this.getCartOwner() != null;
    const owner = this.getCartOwner();
    if (userId == null) {
      this.clearCartData();
      return true;
    }
    if (!hasOwner || owner !== String(userId)) {
      this.clearCartData();
      return true;
    }
    return false;
  },
  // Orders & Numbering: AMK-YYYYMMDD-001
  generateNextOrderId() {
    const now = /* @__PURE__ */ new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const dateKey = `${yyyy}${mm}${dd}`;
    const counterMap = getObjectItem(STORAGE_KEYS.DAILY_COUNTER, {});
    const currentCount = (counterMap[dateKey] || 0) + 1;
    counterMap[dateKey] = currentCount;
    setItem(STORAGE_KEYS.DAILY_COUNTER, counterMap);
    const paddedSequence = String(currentCount).padStart(3, "0");
    return `AMK-${dateKey}-${paddedSequence}`;
  },
  getOrders() {
    return getArrayItem(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
  },
  getOrderById(id) {
    if (!id || typeof id !== 'string') return null;
    const cleanId = id.trim().toUpperCase();
    return this.getOrders().find((o) => (o.id || '').toUpperCase() === cleanId) || null;
  },
  getCustomerOrders(customerId) {
    return this.getOrders()
      .filter((o) => o.customerId === customerId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
  getOrdersByCustomer(customerId) {
    return this.getCustomerOrders(customerId);
  },
  createOrder(orderData) {
    const orders = this.getOrders();
    const orderId = this.generateNextOrderId();
    const cartSnapshot = this.getCart();
    const snapshotItems = Array.isArray(cartSnapshot)
      ? cartSnapshot.map((item) => {
          const { id: _cartLineId, ...rest } = item || {};
          return {
            trayPackageId: rest.trayPackageId,
            trayPackageName: rest.trayPackageName,
            trayPieces: rest.trayPieces ?? rest.pieces,
            pieces: rest.pieces ?? rest.trayPieces,
            unitPrice: Number(rest.unitPrice) || 0,
            quantity: Number(rest.quantity) || 1,
            totalPrice: Number(rest.totalPrice) || ((Number(rest.unitPrice) || 0) * (Number(rest.quantity) || 1)),
            varietyIds: Array.isArray(rest.varietyIds) ? rest.varietyIds : [],
            varietyNames: Array.isArray(rest.varietyNames) ? rest.varietyNames : [],
            varietyPieces: rest.varietyPieces && typeof rest.varietyPieces === 'object' ? rest.varietyPieces : undefined,
          };
        })
      : [];
    const safeOrderData = orderData && typeof orderData === 'object' ? orderData : {};
    const hasItems = Object.prototype.hasOwnProperty.call(safeOrderData, 'items');
    const hasTotalPrice = Object.prototype.hasOwnProperty.call(safeOrderData, 'totalPrice');
    const hasCustomerId = Object.prototype.hasOwnProperty.call(safeOrderData, 'customerId');
    const items = hasItems && Array.isArray(safeOrderData.items) ? safeOrderData.items : snapshotItems;
    const totalPrice = hasTotalPrice && typeof safeOrderData.totalPrice === 'number'
      ? safeOrderData.totalPrice
      : items.reduce((sum, item) => sum + (Number(item?.totalPrice) || 0), 0);
    // The signed-in customer id comes from the caller (src/lib/state.js);
  // this service no longer reads a local session.
    const customerId = hasCustomerId ? safeOrderData.customerId : null;
    // Keep the cart owner only when this customer still owns the cart being
    // checked out. A recycled cart from another account must not keep its id.
    if (customerId != null && this.cartMatchesUser(customerId)) {
      this.setCartOwner(customerId);
    } else {
      this.setCartOwner(null);
    }
    const newOrder = {
      ...safeOrderData,
      items,
      totalPrice,
      customerId,
      id: orderId,
      status: "pending",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    orders.unshift(newOrder);
    setItem(STORAGE_KEYS.ORDERS, orders);
    this.clearCart();
    return newOrder;
  },
  updateOrderStatus(orderId, status) {
    const orders = this.getOrders();
    const target = orders.find((o) => (o.id || '').toUpperCase() === (orderId || '').toUpperCase());
    if (!target) return false;
    target.status = status;
    target.statusUpdatedAt = (/* @__PURE__ */ new Date()).toISOString();
    setItem(STORAGE_KEYS.ORDERS, orders);
    return true;
  },
  // Testimonials
  getTestimonials() {
    return getArrayItem(STORAGE_KEYS.TESTIMONIALS, []);
  },
  addTestimonial(testimonial) {
    const list = this.getTestimonials();
    const newItem = {
      ...testimonial,
      id: "testim-" + Date.now().toString(36),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    list.push(newItem);
    setItem(STORAGE_KEYS.TESTIMONIALS, list);
    return newItem;
  },
  deleteTestimonial(id) {
    const list = this.getTestimonials().filter((t) => t.id !== id);
    setItem(STORAGE_KEYS.TESTIMONIALS, list);
  },
  // Event listeners for real-time reactivity across components and tabs
  onStorageChange(callback) {
    if (typeof window === "undefined") return () => {};
    const handler = (e) => callback(e?.detail);
    window.addEventListener("amk-data-updated", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("amk-data-updated", handler);
      window.removeEventListener("storage", handler);
    };
  },
  // Reset to initial seeds (useful for testing)
  resetAllData() {
    localStorage.removeItem(STORAGE_KEYS.PRODUCTS);
    localStorage.removeItem(STORAGE_KEYS.TRAYS);
    localStorage.removeItem(STORAGE_KEYS.ORDERS);
    localStorage.removeItem(STORAGE_KEYS.USERS);
    localStorage.removeItem(STORAGE_KEYS.CART);
    localStorage.removeItem(STORAGE_KEYS.SETTINGS);
    localStorage.removeItem(STORAGE_KEYS.TESTIMONIALS);
    localStorage.removeItem(STORAGE_KEYS.DAILY_COUNTER);
    localStorage.removeItem(STORAGE_KEYS.CART_OWNER);
    localStorage.removeItem('amk_guest_tray');
    notifyStorageChange("all");
  }
};


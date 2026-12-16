/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost/kakanin-api/public';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(method, path, body) {
  const url = `${API_BASE}${path}`;
  const options = {
    method,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
  };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  try {
    const response = await fetch(url, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message = data?.error || 'Something went wrong. Please try again.';
      throw new ApiError(message, response.status);
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Cannot reach the server. Please check your connection and try again.', 0);
  }
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};

export const auth = {
  async signup(data) {
    return api.post('/auth/signup', data);
  },
  async login(phone, password, as) {
    return api.post('/auth/login', { phone, password, as });
  },
  async logout() {
    return api.post('/auth/logout');
  },
  async me() {
    try {
      return await api.get('/auth/me');
    } catch (err) {
      if (err.status === 401) return null;
      throw err;
    }
  },
  async updateProfile(data) {
    return api.patch('/auth/profile', data);
  },
  async verifyEmail(token) {
    return api.post('/auth/verify-email', { token });
  },
  async resendVerification() {
    return api.post('/auth/resend-verification');
  },
};

export const catalog = {
  async getProducts() {
    return api.get('/products');
  },
  async getPackages() {
    return api.get('/packages');
  },
  async getDiscounts() {
    return api.get('/discounts');
  },
  async getPublicSettings() {
    return api.get('/settings/public');
  },
};

// Customer orders. The signed-in customer is derived from the session cookie;
// the client never sends a user id, prices or totals — the server recomputes
// everything from the cart payload.
export const orders = {
  async createOrder(payload) {
    return api.post('/orders', payload);
  },
  async getMyOrders() {
    return api.get('/orders/mine');
  },
  async getOrder(id) {
    return api.get(`/orders/${encodeURIComponent(id)}`);
  },
  async cancelOrder(id) {
    return api.patch(`/orders/${encodeURIComponent(id)}/cancel`);
  },
};

// Admin (owner-only). Session cookie auth; server enforces owner role.
function toQuery(params) {
  if (!params) return '';
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const admin = {
  overview() {
    return api.get('/admin/overview');
  },
  orders(params) {
    return api.get(`/admin/orders${toQuery(params)}`);
  },
  order(id) {
    return api.get(`/admin/orders/${encodeURIComponent(id)}`);
  },
  updateOrderStatus(id, status) {
    return api.patch(`/admin/orders/${encodeURIComponent(id)}/status`, { status });
  },
  customers(params) {
    return api.get(`/admin/customers${toQuery(params)}`);
  },
  customerOrders(id) {
    return api.get(`/admin/customers/${encodeURIComponent(id)}/orders`);
  },
  products() {
    return api.get('/admin/products');
  },
  createProduct(body) {
    return api.post('/admin/products', body);
  },
  updateProduct(id, body) {
    return api.patch(`/admin/products/${encodeURIComponent(id)}`, body);
  },
  deleteProduct(id) {
    return api.delete(`/admin/products/${encodeURIComponent(id)}`);
  },
  auditLog(params) {
    return api.get(`/admin/audit-log${toQuery(params)}`);
  },
  updateSettings(body) {
    return api.patch('/admin/settings', body);
  },
  getSettings() {
    return api.get('/admin/settings');
  },
};

let onUnauthorizedCallback = null;

export function setUnauthorizedHandler(callback) {
  onUnauthorizedCallback = callback;
}

function handleUnauthorized(path) {
  if (onUnauthorizedCallback) {
    onUnauthorizedCallback(path);
  }
}

const originalRequest = request;
async function requestWith401Handler(method, path, body) {
  try {
    return await originalRequest(method, path, body);
  } catch (err) {
    // /auth/login and /auth/signup are public credential endpoints: a 401
    // there means bad credentials (handled by the auth view), not an ended
    // session. /auth/me is passed through so the state handler can ignore
    // the signed-out-visitor page-load check.
    if (err instanceof ApiError && err.status === 401 && path !== '/auth/login' && path !== '/auth/signup') {
      handleUnauthorized(path);
    }
    throw err;
  }
}

api.get = (path) => requestWith401Handler('GET', path);
api.post = (path, body) => requestWith401Handler('POST', path, body);
api.patch = (path, body) => requestWith401Handler('PATCH', path, body);
api.put = (path, body) => requestWith401Handler('PUT', path, body);
api.delete = (path) => requestWith401Handler('DELETE', path);
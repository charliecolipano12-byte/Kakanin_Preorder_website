import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const SIGNUP_PW = 'SignupTest1ab!';
const require = createRequire(import.meta.url);
const { request: apiRequest } = require('playwright');
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');

test.beforeAll(async () => {
  resetLimits();
  OWNER = createUser('owner');
  CUSTOMER = createUser('customer');

  // Resolve real catalog entries so order payloads are valid against the DB.
  const ctx = await apiRequest.newContext();
  const [pkgsRes, prodsRes] = await Promise.all([
    ctx.get(`${API}/packages`),
    ctx.get(`${API}/products`),
  ]);
  const pkgsJson = await pkgsRes.json().catch(() => []);
  const prodsJson = await prodsRes.json().catch(() => []);
  PACKAGES = Array.isArray(pkgsJson) ? pkgsJson : [];
  PRODUCTS = Array.isArray(prodsJson) ? prodsJson : [];
});
test.afterAll(async () => {
  cleanupUsers();
});

const API = 'http://localhost/kakanin-api/public';
const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';
import { resetLimits, createUser, cleanupUsers, trackPhone } from './helpers/fixtures.js';
let OWNER = null;
let CUSTOMER = null;
let PACKAGES = [];
let PRODUCTS = [];

const AUTH_DIR = resolve(root, 'test-results', 'security');
const OWNER_STATE = resolve(AUTH_DIR, 'owner-storage.json');
const CUSTOMER_STATE = resolve(AUTH_DIR, 'customer-storage.json');

async function shot(page, name) {
  try { await page.screenshot({ path: `test-results/security/${name}.png`, fullPage: true, timeout: 5000 }); } catch (e) { console.log('screenshot skipped:', name, e.message); }
}

async function apiPost(path, data, cookies = []) {
  const context = await apiRequest.newContext();
  if (cookies.length) {
    await context.addCookies(cookies);
  }
  const res = await context.post(`${API}${path}`, { data, headers: { 'Content-Type': 'application/json' } });
  return { status: res.status(), body: await res.json().catch(() => ({})) };
}

async function apiGet(path, cookies = []) {
  const context = await apiRequest.newContext();
  if (cookies.length) {
    await context.addCookies(cookies);
  }
  const res = await context.get(`${API}${path}`);
  return { status: res.status(), body: await res.json().catch(() => ({})) };
}

// API-based login: cookies are shared with the page context so non-UI tests
// do not depend on the fragile login form. Used for every test that is not
// itself testing the login UI.
async function loginViaApi(phone, password, as = 'customer') {
  const context = await apiRequest.newContext();
  const res = await context.post(`${API}/auth/login`, {
    data: { phone, password, as },
    headers: { 'Content-Type': 'application/json' }
  });
  if (res.status() !== 200) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`login failed: ${res.status()} ${JSON.stringify(body)}`);
  }
  const cookies = await context.cookies();
  return { cookies, body: await res.json().catch(() => ({})) };
}

async function loginOwner(page, phone, password) {
  const { cookies } = await loginViaApi(phone, password, 'owner');
  await page.context().addCookies(cookies);
  return cookies;
}

async function loginUser(page, phone, password) {
  // UI login flow (customer form). Kept for tests that exercise the login UI.
  await page.goto(`${BASE_URL}#/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#auth-email').waitFor({ state: 'visible' });
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  const [res] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/auth/login') && r.request().method() === 'POST', { timeout: 15000 }),
    page.locator('[data-auth-submit]').click(),
  ]);
  if (res.status() !== 200) {
    throw new Error(`login failed: ${res.status()} ${await res.text()}`);
  }
  await page.locator('.nav-avatar').waitFor({ state: 'visible', timeout: 15000 });
}

function tomorrowDate() {
  // Today's date in Asia/Manila timezone (server timezone), then +1 day.
  const manilaToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = manilaToday.split('-').map(Number);
  const tomorrow = new Date(y, m - 1, d + 1);
  return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
}

// Build a fully valid order from the real catalog: one active package, one
// available variety whose pieces sum to exactly package.pieces, qty within
// 1-50, and a pickup date satisfying ORDER_MIN_LEAD_DAYS.
function validOrderPayload({ packageId, productId, packagePieces, quantity = 1, notes = '' } = {}) {
  const pkg = packageId !== undefined
    ? PACKAGES.find((p) => p.id === packageId)
    : PACKAGES.find((p) => p.is_active !== false);
  const product = productId !== undefined
    ? PRODUCTS.find((p) => p.id === productId)
    : PRODUCTS.find((p) => p.is_available !== false);
  if (!pkg) throw new Error('No active package found in catalog');
  if (!product) throw new Error('No available product found in catalog');
  const pieces = packagePieces !== undefined ? packagePieces : pkg.pieces;
  return {
    items: [{
      package_id: pkg.id,
      quantity,
      varieties: [{ product_id: product.id, pieces }]
    }],
    pickup_date: tomorrowDate(),
    pickup_time: '10:00',
    payment_method: 'cash',
    notes
  };
}

test.describe('Security: Rate Limiting', () => {
  test.beforeEach(async () => {
    resetLimits();
  });

  test('signup: 429 on 6th signup from same IP', async () => {
    const context = await apiRequest.newContext();
    // Health check: API must be reachable
    const health = await context.get(`${API}/health`).catch(() => null);
    if (!health || health.status() !== 200) {
      throw new Error(`API not reachable at ${API} — is XAMPP running and is the URL/proxy correct?`);
    }
    const healthBody = await health.text();
    if (healthBody.trim().startsWith('<')) {
      throw new Error(`API not reachable at ${API} — is XAMPP running and is the URL/proxy correct?`);
    }
    let count429 = 0;
    const base = Date.now();
    for (let i = 1; i <= 6; i++) {
      const phone = '0917' + String(base + i).slice(-7);
      trackPhone(phone);
      const res = await context.post(`${API}/auth/signup`, {
        data: { name: `Test ${i}`, phone, password: SIGNUP_PW, confirm_password: SIGNUP_PW },
        headers: { 'Content-Type': 'application/json' }
      });
      const bodyText = await res.text();
      console.log(`signup ${i}: status=${res.status()} body=${bodyText.slice(0, 150)}`);
      if (res.status() === 429) count429++;
    }
    expect(count429).toBeGreaterThanOrEqual(1);
  });

  test('order create: 429 + Retry-After on order flood', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    const validOrder = validOrderPayload();

    let count429 = 0;
    let retryAfterHeader = null;

    // Try to create 11 orders (limit is 10/hour per user)
    for (let i = 0; i < 11; i++) {
      const res = await context.post(`${API}/orders`, {
        data: validOrder,
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.status() === 429) {
        count429++;
        retryAfterHeader = res.headers()['retry-after'];
      }
    }

    expect(count429).toBeGreaterThanOrEqual(1);
    if (retryAfterHeader) {
      expect(parseInt(retryAfterHeader, 10)).toBeGreaterThan(0);
    }
  });

  test('413 on oversized body', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    // Create a body larger than 64KB
    const largeNotes = 'x'.repeat(70000);
    const res = await context.post(`${API}/orders`, {
      data: {
        items: [validOrderPayload().items[0]],
        pickup_date: tomorrowDate(),
        pickup_time: '10:00',
        payment_method: 'cash',
        notes: largeNotes
      },
      headers: { 'Content-Type': 'application/json' }
    });

    expect(res.status()).toBe(413);
  });

  test('415 on non-JSON Content-Type', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    const res = await context.post(`${API}/orders`, {
      data: 'not json',
      headers: { 'Content-Type': 'text/plain' }
    });

    expect(res.status()).toBe(415);
  });
});

test.describe('Security: Audit Log', () => {
  test.beforeEach(async () => {
    resetLimits();
  });

  test('audit chain verify passes initially', async () => {
    // This test verifies the audit chain is intact
    // Run the verify-audit.php script
    const { execSync } = require('child_process');
    try {
      const output = execSync('php C:\\xampp\\htdocs\\kakanin-api\\bin\\verify-audit.php', {
        encoding: 'utf8',
        timeout: 10000
      });
      expect(output).toContain('OK');
    } catch (e) {
      // If the chain is broken, the test will fail
      throw new Error('Audit chain verification failed: ' + e.message);
    }
  });

  test('audit viewer rejects non-owners (403)', async () => {
    // Login as customer (not owner) via API
    const { cookies } = await loginViaApi(CUSTOMER.phone, CUSTOMER.password);

    const context = await apiRequest.newContext();
    await context.addCookies(cookies);

    const res = await context.get(`${API}/admin/audit-log`);
    expect(res.status()).toBe(403);
  });

  test('audit viewer works for owner', async ({ page }) => {
    // Login as owner via the API (owner login flow, as:'owner'). Cookies are
    // shared with the page context so the Activity Log page can be opened.
    await loginOwner(page, OWNER.phone, OWNER.password);

    const context = await apiRequest.newContext();
    const cookies = await page.context().cookies();
    await context.addCookies(cookies);

    const res = await context.get(`${API}/admin/audit-log`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('logs');
    expect(body).toHaveProperty('total');
    expect(Array.isArray(body.logs)).toBe(true);
  });
});

test.describe('Security: Login Hardening', () => {
  test.beforeEach(async () => {
    resetLimits();
  });

  test('lockout is per phone+IP, not per IP', async () => {
    const victim = createUser('customer');
    const other = createUser('customer');

    const context = await apiRequest.newContext();
    const wrongPw = victim.password + 'wrong';

    // 5 wrong-password logins for the victim from this IP
    for (let i = 0; i < 5; i++) {
      await context.post(`${API}/auth/login`, {
        data: { phone: victim.phone, password: wrongPw, as: 'customer' },
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 6th victim attempt is locked (per phone+IP pair reaches 5)
    const res6 = await context.post(`${API}/auth/login`, {
      data: { phone: victim.phone, password: wrongPw, as: 'customer' },
      headers: { 'Content-Type': 'application/json' }
    });
    expect(res6.status()).toBe(429);

    // CORRECT login for the OTHER user from the same IP is still OK
    // (still under the 30-per-IP cap)
    const resOther = await context.post(`${API}/auth/login`, {
      data: { phone: other.phone, password: other.password, as: 'customer' },
      headers: { 'Content-Type': 'application/json' }
    });
    expect(resOther.status()).toBe(200);
  });

  test('login limiter is per phone+IP (CLI)', () => {
    const { execSync } = require('child_process');
    const output = execSync('php C:\\xampp\\htdocs\\kakanin-api\\bin\\test-login-limiter.php', {
      encoding: 'utf8',
      timeout: 15000
    });
    expect(output).toContain('PASS');
  });
});

test.describe('Security: Abuse Caps', () => {
  test.beforeEach(async () => {
    resetLimits();
  });

  test('max 5 pending orders per customer', async () => {
    // Fresh customer: earlier tests (order flood etc.) leave pending orders on
    // the shared CUSTOMER, which would trip the MAX_PENDING_ORDERS cap early.
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    // Confirm the fresh customer starts with 0 pending orders.
    const mineRes = await context.get(`${API}/orders/mine`);
    const mineBody = await mineRes.json();
    const pendingBefore = Array.isArray(mineBody) ? mineBody.filter((o) => o.status === 'pending').length : 0;
    console.log(`pending orders before loop: ${pendingBefore}`);
    expect(pendingBefore).toBe(0);

    const payload = validOrderPayload();

    // Create 5 orders (should all succeed)
    for (let i = 0; i < 5; i++) {
      const res = await context.post(`${API}/orders`, {
        data: payload,
        headers: { 'Content-Type': 'application/json' }
      });
      const bodyText = await res.text();
      console.log(`order ${i + 1}: status=${res.status()} body=${bodyText}`);
      expect(res.status(), bodyText).toBe(201);
    }

    // 6th order should fail with 422 + MAX_PENDING_ORDERS code
    const res = await context.post(`${API}/orders`, {
      data: payload,
      headers: { 'Content-Type': 'application/json' }
    });
    const bodyText = await res.text();
    console.log(`order 6: status=${res.status()} body=${bodyText}`);
    const body = await res.json();
    expect(res.status()).toBe(422);
    expect(body.code).toBe('MAX_PENDING_ORDERS');
  });

  test('max items per order', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    const line = validOrderPayload().items[0];

    // Try to create order with 11 items (max is 10) — every line otherwise valid.
    const res = await context.post(`${API}/orders`, {
      data: {
        items: Array(11).fill(line),
        pickup_date: tomorrowDate(),
        pickup_time: '10:00',
        payment_method: 'cash',
        notes: ''
      },
      headers: { 'Content-Type': 'application/json' }
    });

    expect(res.status()).toBe(422);
    const body = await res.json();
    expect(body.code).toBe('MAX_ITEMS');
  });

  test('max trays per order', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    // Reachable under business rules: qty 21 is within 1-50, but 21 trays
    // exceeds the 20-tray order cap. Each tray's varieties sum to package.pieces.
    const res = await context.post(`${API}/orders`, {
      data: {
        items: [validOrderPayload({ quantity: 21 }).items[0]],
        pickup_date: tomorrowDate(),
        pickup_time: '10:00',
        payment_method: 'cash',
        notes: ''
      },
      headers: { 'Content-Type': 'application/json' }
    });

    expect(res.status()).toBe(422);
    const body = await res.json();
    expect(body.code).toBe('MAX_TRAYS');
  });

  test('max pieces per order', async () => {
    const user = createUser('customer');

    const context = await apiRequest.newContext();
    const { cookies } = await loginViaApi(user.phone, user.password);
    await context.addCookies(cookies);

    // Reachable under business rules: 6 Large Bilay (100 pcs each) = 600 pieces
    // with only 6 trays (<= 20 cap) and qty 6 (<= 50 cap), but 600 > 500 pieces cap.
    const largeBilao = PACKAGES.find((p) => p.name === 'Large Bilao');
    const product = PRODUCTS.find((p) => p.is_available !== false);
    if (!largeBilao || !product) {
      throw new Error('Large Bilao package or available product missing from catalog');
    }
    const res = await context.post(`${API}/orders`, {
      data: {
        items: [{
          package_id: largeBilao.id,
          quantity: 6,
          varieties: [{ product_id: product.id, pieces: largeBilao.pieces }]
        }],
        pickup_date: tomorrowDate(),
        pickup_time: '10:00',
        payment_method: 'cash',
        notes: ''
      },
      headers: { 'Content-Type': 'application/json' }
    });

    expect(res.status()).toBe(422);
    const body = await res.json();
    expect(body.code).toBe('MAX_PIECES');
  });
});

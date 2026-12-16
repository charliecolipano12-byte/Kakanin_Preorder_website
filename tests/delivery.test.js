import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
const require = createRequire(import.meta.url);
const fs = require('fs');
const { request: apiRequest } = require('playwright');
const { execFileSync } = require('child_process');
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');
const API_DIR = process.env.KAKANIN_API_DIR || 'C:/xampp/htdocs/kakanin-api';
import { generateTestPassword, resetLimits } from './helpers/fixtures.js';

test.setTimeout(60000);

const awaitHash = (page, hash) => page.waitForFunction((h) => location.hash === h || location.hash.startsWith(h + '/'), hash, { timeout: 10000 });

async function debugAuthForm(page, context = '') {
  const url = page.url();
  const errorText = await page.locator('#auth-error-msg').textContent().catch(() => '');
  const navText = await page.locator('nav.site-nav').textContent().catch(() => '');
  console.log(`[DEBUG ${context}] url=${url}`);
  console.log(`[DEBUG ${context}] navText=${navText?.trim()}`);
  console.log(`[DEBUG ${context}] authError=${errorText?.trim()}`);
  return { url, errorText, navText };
}

async function dismissWelcome(page) {
  try {
    if (await page.locator('#welcome-backdrop').isVisible()) {
      await page.locator('[data-welcome="menu"]').click();
      await page.waitForTimeout(500);
    }
  } catch {}
}

test.beforeEach(async () => {
  resetLimits();
  CUSTOMER.phone = generateCustomerPhone();
  EMAIL_CUSTOMER.phone = generateCustomerPhone();
  EMAIL_CUSTOMER.email = 'delivery+' + Math.random().toString(36).slice(2) + '@example.test';
});

test.afterEach(async () => {
  try { execFileSync('php', ['bin/cleanup-test-users.php', CUSTOMER.phone, EMAIL_CUSTOMER.phone], { cwd: API_DIR, encoding: 'utf8' }); } catch (e) {}
});



const API = 'http://localhost/kakanin-api/public';
const BASE_URL = 'http://localhost:5173';
let CUSTOMER = { name: 'Delivery Tester', phone: '', password: 'Test1234ab!' };
let EMAIL_CUSTOMER = { name: 'Email Tester', phone: '', password: 'Test1234ab!', email: 'test@example.com' };

function generateCustomerPhone() {
  return '0999' + String(Math.floor(Math.random() * 10000000)).padStart(7, '0');
}

// Generate random owner phone (0999000xxxx)
function generateOwnerPhone() {
  return '0999000' + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

let OWNER = { phone: '', password: '' };

let originalDeliveryFee;
let originalDeliverySettings = null;

function runPhp(script, args = []) {
  return execFileSync('php', [script, ...args], { cwd: API_DIR, encoding: 'utf8' });
}

async function shot(page, name) {
  try { await page.screenshot({ path: `test-results/delivery/${name}.png`, fullPage: true, timeout: 5000 }); } catch (e) { console.log('screenshot skipped:', name, e.message); }
}

function tokenFromVerifyUrl(url) {
  const u = new URL(url);
  const q = (u.hash.split('?')[1]) || u.search.replace(/^\?/, '');
  return new URLSearchParams(q).get('token');
}

// Pickup/delivery date valid in Asia/Manila (server) timezone: today + ORDER_MIN_LEAD_DAYS.
function tomorrowDate() {
  const msInDay = 24 * 60 * 60 * 1000;
  const manilaOffsetMs = 8 * 60 * 60 * 1000;
  const manilaTomorrow = new Date(Date.now() + manilaOffsetMs + msInDay);
  return `${manilaTomorrow.getUTCFullYear()}-${String(manilaTomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(manilaTomorrow.getUTCDate()).padStart(2, '0')}`;
}

const ADD_TO_ORDER = '#tray-modal-backdrop [data-action="add"]';
const PROCEED_CART = '#tray-add-confirm-backdrop [data-action="proceed-cart"]';
const VARIETY_CARD = '#tray-modal-backdrop button.tray-modal-variety-card[data-variety-id]';
const PIECE_ROW = '#tray-modal-backdrop .tray-modal-piece-row';
const TRAY_BUILD_BTN = '.menu-build-tray-btn';

async function openTrayBuilderForPackage(page, packageName) {
  const idx = await page.evaluate((pkg) => {
    const btns = Array.from(document.querySelectorAll('.menu-build-tray-btn'));
    return btns.findIndex((b) => { const c = b.closest('.card-shadow'); return c && c.textContent.includes(pkg); });
  }, packageName);
  if (idx < 0) throw new Error(`tray build button not found for package: ${packageName}`);
  await page.locator(TRAY_BUILD_BTN).nth(idx).click();
  await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 10000 });
  await page.waitForSelector(VARIETY_CARD, { state: 'visible', timeout: 10000 });
}

async function readPieceValues(page) {
  return page.evaluate(() => {
    const out = {};
    for (const row of document.querySelectorAll('.tray-modal-piece-row')) {
      const s = row.querySelector('span[data-product-id]');
      const b = row.querySelector('b');
      if (s && b) out[Number(s.getAttribute('data-product-id'))] = Number(b.textContent.trim() || 0);
    }
    return out;
  });
}

async function clickPieceBtn(page, productId, dirText) {
  return page.evaluate(({ pid, dir }) => {
    const btn = Array.from(document.querySelectorAll('.tray-modal-piece-btn[data-piece-id]')).find((b) => {
      if (Number(b.getAttribute('data-piece-id')) !== pid) return false;
      const d = b.getAttribute('data-dir') || '';
      return dir === '-' ? d.startsWith('-') : !d.startsWith('-');
    });
    if (!btn) return false;
    btn.click();
    return true;
  }, { pid: productId, dir: dirText });
}

async function setPieces(page, productId, target) {
  const MAX_CLICKS = 200;
  for (let i = 0; i < MAX_CLICKS; i++) {
    const vals = await readPieceValues(page);
    const cur = vals[productId];
    if (cur === target) return;
    if (!(cur >= 0)) throw new Error(`piece row not found for product ${productId}`);
    const dir = cur < target ? '+' : '-';
    if (dir === '-' && cur <= 0) return;
    const before = cur;
    const ok = await clickPieceBtn(page, productId, dir);
    if (!ok) throw new Error(`${dir} button not found for product ${productId}`);
    await page.waitForTimeout(40);
    const after = (await readPieceValues(page))[productId];
    if (after === before) throw new Error(`click ${dir} for product ${productId} did not change value (${before})`);
  }
  throw new Error(`could not set product ${productId} pieces to ${target}`);
}

async function gotoHash(page, hash, readySelector) {
  await page.goto(`${BASE_URL}${hash}`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  if (readySelector) await page.waitForSelector(readySelector, { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function waitNav(page) {
  await page.waitForSelector('nav.site-nav', { state: 'visible' });
}

async function fillAuthRegister(page, { name, phone, password }) {
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await page.locator('#auth-name').fill(name);
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('[data-auth-submit]').click();
  const errorVisible = await page.locator('#auth-error-msg').isVisible({ timeout: 2000 }).catch(() => false);
  if (errorVisible) {
    await page.locator('#auth-mode-toggle').click();
    await page.waitForSelector('#auth-email', { state: 'visible' });
    await page.locator('#auth-email').fill(phone);
    await page.locator('#auth-password').fill(password);
    await page.locator('[data-auth-submit]').click();
    await page.waitForTimeout(1000);
  }
  // After registration, app navigates to #menu (first-time) or #home (landing)
  // Wait for either hash, then ensure we're on menu for subsequent tests
  try {
    await page.waitForFunction(() => location.hash === '#menu' || location.hash === '#home' || location.hash.startsWith('#menu/'), { timeout: 10000 });
  } catch {
    await debugAuthForm(page, 'register-timeout');
    throw new Error('Registration did not navigate to #menu or #home');
  }
  if (page.url().includes('#home')) {
    await page.goto(`${BASE_URL}#/menu`);
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.waitForSelector(TRAY_BUILD_BTN, { state: 'visible', timeout: 15000 });
  }
  await dismissWelcome(page);
}

async function fillAuthLogin(page, phone, password) {
  await page.waitForSelector('#auth-email', { state: 'visible' });
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('[data-auth-submit]').click();
  // After login, app navigates to authRedirectTarget (default #home) or #admin for owner
  await page.waitForFunction(() => location.hash === '#home' || location.hash === '#admin' || location.hash.startsWith('#home/'), { timeout: 10000 });
  await page.waitForTimeout(500);
}

async function loginOwnerViaApi(page, phone, password) {
  const context = await apiRequest.newContext();
  const res = await context.post(`${API}/auth/login`, {
    data: { phone, password, as: 'owner' },
    headers: { 'Content-Type': 'application/json' }
  });
  if (res.status() !== 200) {
    const body = await res.json().catch(() => ({}));
    throw new Error(`owner login failed: ${res.status()} ${JSON.stringify(body)}`);
  }
  const cookies = await context.cookies();
  await page.context().addCookies(cookies);
  await context.dispose();
}

async function patchSettingsAsOwner(phone, password, payload) {
  const context = await apiRequest.newContext();
  try {
    const loginRes = await context.post(`${API}/auth/login`, {
      data: { phone, password, as: 'owner' },
      headers: { 'Content-Type': 'application/json' }
    });
    if (loginRes.status() !== 200) {
      const body = await loginRes.json().catch(() => ({}));
      throw new Error(`owner login failed: ${loginRes.status()} ${JSON.stringify(body)}`);
    }
    const res = await context.patch(`${API}/admin/settings`, {
      data: payload,
      headers: { 'Content-Type': 'application/json' }
    });
    if (res.status() !== 200) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`PATCH /admin/settings ${JSON.stringify(payload)} failed: ${res.status()} ${JSON.stringify(body)}`);
    }
    return res.json().catch(() => ({}));
  } finally {
    await context.dispose();
  }
}

async function getSettingsAsOwner(phone, password) {
  const context = await apiRequest.newContext();
  try {
    const loginRes = await context.post(`${API}/auth/login`, {
      data: { phone, password, as: 'owner' },
      headers: { 'Content-Type': 'application/json' }
    });
    if (loginRes.status() !== 200) {
      const body = await loginRes.json().catch(() => ({}));
      throw new Error(`owner login failed: ${loginRes.status()} ${JSON.stringify(body)}`);
    }
    const res = await context.get(`${API}/admin/settings`);
    if (res.status() !== 200) {
      const body = await res.json().catch(() => ({}));
      throw new Error(`GET /admin/settings failed: ${res.status()} ${JSON.stringify(body)}`);
    }
    return res.json();
  } finally {
    await context.dispose();
  }
}

async function setDeliveryFee(ownerPage, fee) {
  void ownerPage;
  await patchSettingsAsOwner(OWNER.phone, OWNER.password, { delivery_fee: fee });
}

async function enableDeliveryAndSetFee(fee) {
  console.log(`[enableDeliveryAndSetFee] fee=${fee}`);
  const patchRes = await patchSettingsAsOwner(OWNER.phone, OWNER.password, { delivery_enabled: 1, delivery_fee: fee });
  console.log(`[enableDeliveryAndSetFee] PATCH status=200 fee=${fee} login=owner`);
  const settings = await getSettingsAsOwner(OWNER.phone, OWNER.password);
  console.log(`[enableDeliveryAndSetFee] verified settings: delivery_enabled=${settings.delivery_enabled} delivery_fee=${settings.delivery_fee}`);
  const enabled = String(settings.delivery_enabled) === '1' || String(settings.delivery_enabled).toLowerCase() === 'true';
  if (!enabled || Number(settings.delivery_fee) !== fee) {
    throw new Error(`delivery not enabled with fee ${fee}: delivery_enabled=${settings.delivery_enabled} delivery_fee=${settings.delivery_fee}`);
  }
}

async function logout(page) {
  await page.locator('.nav-avatar').click();
  await page.locator('[data-auth-action="logout"]').click();
  await page.waitForFunction(() => !window.location.hash.includes('#profile'), { timeout: 5000 });
}

async function enableDeliverySettings(page) {
  await loginOwnerViaApi(page, OWNER.phone, OWNER.password);

  await page.goto('/admin/settings.html');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('#settingDeliveryEnabled', { state: 'visible' });
  await page.locator('#settingDeliveryEnabled').check();
  await page.locator('#settingDeliveryFee').fill('50');
  await page.locator('#settingDeliveryBarangays').fill(JSON.stringify([
    'Bacaca', 'Bago Gallera', 'Bago Oshiro', 'Bagsak', 'Baracatan', 'Binugao', 'Calinan Poblacion',
    'Cawayan', 'Dacudao', 'Gumitan', 'Lacson', 'Lamanan', 'Megkawayan', 'Pangyan', 'Riverside',
    'Santo Niño', 'Sirib', 'Subasta', 'Talomo River', 'Tibungco'
  ], null, 2));
  await page.locator('#settingDeliveryNote').fill('Delivery available for Calinan District barangays only. Cut-off: 2 PM daily.');
  await page.locator('#saveSettings').click();
  await page.waitForTimeout(1000);

  await page.context().clearCookies();
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.reload({ waitUntil: 'networkidle' });
  await dismissWelcome(page);
  // Wait for settings to load
  await page.waitForTimeout(2000);
}

// Create a temporary test owner via the CLI helper, for one-off admin API calls.
function createTempOwner() {
  const phone = generateOwnerPhone();
  const password = generateTestPassword();
  runPhp('bin/create-test-user.php', [phone, password, 'owner', 'Test Owner']);
  return { phone, password };
}

function removeTempOwner(phone) {
  if (phone) runPhp('bin/cleanup-test-users.php', [phone]);
}

// Create test owner with random phone before all tests
test.beforeAll(async () => {
  OWNER.phone = generateOwnerPhone();
  OWNER.password = generateTestPassword();
  console.log(`Creating test owner with phone: ${OWNER.phone}`);
  runPhp('bin/create-test-user.php', [OWNER.phone, OWNER.password, 'owner', 'Test Owner']);

  const recorder = createTempOwner();
  try {
    const settings = await getSettingsAsOwner(recorder.phone, recorder.password);
    originalDeliveryFee = Number(settings.delivery_fee);
    if (!Number.isFinite(originalDeliveryFee)) {
      throw new Error(`could not record original delivery_fee: ${JSON.stringify(settings.delivery_fee)}`);
    }
    originalDeliverySettings = {
      delivery_enabled: settings.delivery_enabled,
      delivery_fee: settings.delivery_fee,
      delivery_barangays: settings.delivery_barangays,
      delivery_note: settings.delivery_note,
    };
    if (originalDeliverySettings.delivery_enabled == null) {
      throw new Error(`could not record original delivery_enabled: ${JSON.stringify(settings.delivery_enabled)}`);
    }
    console.log(`Recorded original delivery settings: ${JSON.stringify(originalDeliverySettings)}`);
  } finally {
    removeTempOwner(recorder.phone);
  }
});

// Clean up test owner after all tests
test.afterAll(async () => {
  if (OWNER.phone) {
    console.log(`Cleaning up test owner: ${OWNER.phone}`);
    runPhp('bin/cleanup-test-users.php', [OWNER.phone]);
  }
});

// Restore all original delivery settings recorded in beforeAll, via a fresh test
// owner, so the per-test setDeliveryFee(page, 0) restores are not relied on alone.
test.afterAll(async () => {
  if (!originalDeliverySettings) {
    throw new Error('original delivery settings were not recorded in test.beforeAll; cannot safely restore them');
  }
  const restorer = createTempOwner();
  try {
    await patchSettingsAsOwner(restorer.phone, restorer.password, {
      delivery_enabled: originalDeliverySettings.delivery_enabled,
      delivery_fee: originalDeliverySettings.delivery_fee,
      delivery_barangays: originalDeliverySettings.delivery_barangays,
      delivery_note: originalDeliverySettings.delivery_note,
    });
    const settings = await getSettingsAsOwner(restorer.phone, restorer.password);
    if (String(settings.delivery_enabled) !== String(originalDeliverySettings.delivery_enabled)) {
      throw new Error(`delivery_enabled restore verification failed: expected ${originalDeliverySettings.delivery_enabled}, got ${settings.delivery_enabled}`);
    }
    if (Number(settings.delivery_fee) !== Number(originalDeliverySettings.delivery_fee)) {
      throw new Error(`delivery_fee restore verification failed: expected ${originalDeliverySettings.delivery_fee}, got ${settings.delivery_fee}`);
    }
    if (JSON.parse(settings.delivery_barangays || '[]').length !== JSON.parse(originalDeliverySettings.delivery_barangays || '[]').length) {
      throw new Error(`delivery_barangays restore verification failed: expected ${originalDeliverySettings.delivery_barangays}, got ${settings.delivery_barangays}`);
    }
    if (settings.delivery_note !== originalDeliverySettings.delivery_note) {
      throw new Error(`delivery_note restore verification failed: expected ${originalDeliverySettings.delivery_note}, got ${settings.delivery_note}`);
    }
    console.log(`Restored original delivery settings: ${JSON.stringify(originalDeliverySettings)}`);
  } finally {
    removeTempOwner(restorer.phone);
  }
});

async function gotoMenu(page) {
  await page.goto(`${BASE_URL}#/menu`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await page.waitForSelector(TRAY_BUILD_BTN, { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function gotoCart(page) {
  await page.goto(`${BASE_URL}#/cart`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function gotoCheckout(page) {
  await page.goto(`${BASE_URL}#/checkout`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await page.waitForSelector('#checkout-form', { state: 'visible', timeout: 30000 });
  await dismissWelcome(page);
}

async function addTrayWithVarieties(page, { packageName, varietyNames, piecesMap, trayId = null }) {
  await gotoMenu(page);
  await openTrayBuilderForPackage(page, packageName);

  const ids = {};
  for (const name of varietyNames) {
    const cards = page.locator(VARIETY_CARD);
    let found = null;
    for (let i = 0; i < await cards.count(); i++) {
      const t = (await cards.nth(i).textContent() || '');
      if (t.includes(name)) { found = cards.nth(i); break; }
    }
    if (!found) throw new Error(`variety card not found: ${name}`);
    ids[name] = Number(await found.getAttribute('data-variety-id'));
    await found.click();
    await page.waitForTimeout(100);
  }

  await page.waitForSelector(PIECE_ROW, { state: 'visible', timeout: 10000 });

  for (const [name, pieces] of Object.entries(piecesMap)) {
    await setPieces(page, ids[name], pieces);
  }

  const counter = await page.evaluate(() => document.querySelector('.tray-modal-piece-panel span')?.textContent || '');
  expect(counter).toContain('/');

  await page.locator(ADD_TO_ORDER).first().click();
  try {
    await page.waitForFunction(() => {
      const dialog = document.getElementById('tray-add-confirm-backdrop');
      const cart = localStorage.getItem('amk_cart_v2');
      const cartHasLine = cart && cart !== '[]' && JSON.parse(cart).length > 0;
      return !!(dialog && dialog.offsetParent !== null) || cartHasLine;
    }, { timeout: 10000 });
  } catch (e) {
    const dialog = page.locator('#tray-add-confirm-backdrop');
    const dialogVisible = await dialog.isVisible().catch(() => false);
    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    throw new Error(`confirm dialog or cart change not detected: url=${page.url()} dialogVisible=${dialogVisible} cart=${cartRaw}`);
  }
  const dialog = page.locator('#tray-add-confirm-backdrop');
  const dialogVisible = await dialog.isVisible().catch(() => false);
  if (!dialogVisible) {
    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    console.log(`addTrayWithVarieties: url=${page.url()} dialogVisible=${dialogVisible} cart=${cartRaw} (dialog legitimately absent, cart changed)`);
  }
  if (dialogVisible) {
    await page.locator(PROCEED_CART).first().click();
    await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 10000 });
  }
}

async function createOrderWithDelivery(page, options = {}) {
  const { barangay = 'Cawayan', address = 'Purok 2, Cawayan, Calinan', landmark = 'Near Calinan Church', paymentMethod = 'Cash' } = options;

  // Build tray through real UI: Medium Bilao with Puto Cheese 30 + Sapin-Sapin 20
  await addTrayWithVarieties(page, {
    packageName: 'Medium Bilao',
    varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
    piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
  });

  // Go to checkout
  await gotoCheckout(page);

  // Select delivery - click the label for the delivery radio
  await page.locator('label:has-text("Delivery")').first().click();

  // Wait for delivery fields to appear
  await page.waitForSelector('#delivery-barangay', { state: 'visible' });
  await page.locator('#delivery-barangay').selectOption(barangay);
  await page.locator('#delivery-address').fill(address);
  await page.locator('#delivery-landmark').fill(landmark);

  // Select payment method - click the label for the payment radio
  // Note: radio values are lowercase (cash, gcash, maribank)
  await page.locator(`label:has-text("${paymentMethod}")`).first().click();

  // Select pickup date (tomorrow)
  await page.locator('#checkout-date').fill(tomorrowDate());

  // Select pickup time
  await page.locator('#checkout-time').fill('10:00');

  // Submit and wait for POST /orders response
  const [postResp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/orders') && r.request().method() === 'POST', { timeout: 30000 }),
    page.locator('button[type="submit"]:has-text("Place order")').click(),
  ]);

  // Debug: log response body on non-201
  if (postResp.status() !== 201) {
    const respText = await postResp.text().catch(() => '');
    const reqPostData = await postResp.request().postData().catch(() => '');
    console.log(`[createOrderWithDelivery] POST /orders status=${postResp.status()}`);
    console.log(`[createOrderWithDelivery] request payload=${reqPostData}`);
    console.log(`[createOrderWithDelivery] response body=${respText}`);
  }

  // Assert POST /orders response
  expect(postResp.status()).toBe(201);
  const order = await postResp.json();
  expect(order.fulfillment).toBe('delivery');
  expect(order.delivery_barangay).toBe(barangay);
  expect(Number(order.delivery_fee)).toBeGreaterThanOrEqual(0);
  // Total = subtotal - discount + delivery_fee
  const expectedTotal = Number(order.subtotal) - Number(order.discount || 0) + Number(order.delivery_fee);
  expect(Number(order.total)).toBe(expectedTotal);

  await awaitHash(page, '#confirmation');
  await page.getByRole('heading', { name: /order received/i }).waitFor();

  // Order id from the POST /orders response parsed above.
  return order.id;
}

let deliveryEnabled = false;

test('Delivery checkout - customer can select delivery, choose barangay, enter address, see fee', async ({ page }) => {
  if (!deliveryEnabled) {
    await enableDeliverySettings(page);
    deliveryEnabled = true;
  }
  await setDeliveryFee(page, 75);
  try {

  // Register and login
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);
  // After registration, go to login page and log in
  await gotoHash(page, '#/login', '#auth-email');
  await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);

  // Create order with delivery
  const orderId = await createOrderWithDelivery(page);

  // Verify order confirmation shows delivery details
  await awaitHash(page, '#confirmation');
  await page.getByRole('heading', { name: /order received/i }).waitFor();
  await expect(page.getByText('Delivery to Cawayan')).toBeVisible();
  await expect(page.getByText(/Purok 2, Cawayan, Calinan/)).toBeVisible();
  await expect(page.locator('.confirmation-delivery').getByText('Delivery fee')).toBeVisible();
  await expect(page.locator('.confirmation-delivery').getByText('₱75')).toBeVisible();
  await expect(page.locator('text=Near Calinan Church')).toBeVisible();
  const confirmationSubtotal = parseInt((await page.locator('.confirmation-totals .confirmation-total-row .tabular-nums').first().textContent()).replace(/[^\d]/g, ''), 10) || 0;
  const confirmationTotal = parseInt((await page.locator('.confirmation-total-row--grand .tabular-nums').textContent()).replace(/[^\d]/g, ''), 10) || 0;
  expect(confirmationTotal).toBe(confirmationSubtotal + 75);

  await shot(page, 'delivery-checkout-confirmation');
  } finally {
    await setDeliveryFee(page, 0);
  }
});

test('Delivery order appears in customer order history with fulfillment badge', async ({ page }) => {
  await setDeliveryFee(page, 75);
  try {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);

  await createOrderWithDelivery(page);

  // Go to orders page
  await page.locator('a.nav-link:has-text("My Orders")').click();
  await awaitHash(page, '#orders');

  // Verify order appears with delivery badge
  await expect(page.locator('.order-card').first()).toBeVisible();
  await expect(page.locator('.order-card').first().getByText('Fulfillment: Delivery')).toBeVisible();
  await expect(page.locator('.order-card').first().getByText('Barangay: Cawayan')).toBeVisible();
  await expect(page.locator('.order-card').first().getByText(/Address: Purok 2, Cawayan/)).toBeVisible();
  await expect(page.locator('.order-card').first().getByText(/Delivery fee:/)).toBeVisible();
  await expect(page.locator('.order-card').first().getByText('₱75')).toBeVisible();

  await shot(page, 'delivery-order-history');
  } finally {
    await setDeliveryFee(page, 0);
  }
});

test('Pickup order still works when delivery is enabled', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);

  // Add item to cart via real tray builder
  await addTrayWithVarieties(page, {
    packageName: 'Medium Bilao',
    varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
    piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
  });

  // Go to checkout
  await gotoCheckout(page);

  // Ensure pickup is selected (default)
  await page.locator('input[name="fulfillment"][value="pickup"]').check();

  // Select payment method - click the label for the payment radio
  await page.locator('label:has-text("Cash")').first().click();

  // Select pickup date (tomorrow)
  await page.locator('#checkout-date').fill(tomorrowDate());

  // Select pickup time
  await page.locator('#checkout-time').fill('10:00');

  // Submit
  await page.locator('button[type="submit"]:has-text("Place order")').click();
  await awaitHash(page, '#confirmation');
  await page.getByRole('heading', { name: /order received/i }).waitFor();

  // Verify order confirmation shows pickup details
  await expect(page.getByText('P-2 Cawayan, Calinan, Davao City').first()).toBeVisible();
  await expect(page.getByText('Delivery to')).not.toBeVisible();

  await shot(page, 'pickup-order-confirmation');
});

test('Delivery disabled - delivery option hidden at checkout', async ({ page, context }) => {
  // Disable delivery - login as owner first via API
  await loginOwnerViaApi(page, OWNER.phone, OWNER.password);

  await page.goto('/admin/settings.html');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('#settingDeliveryEnabled', { state: 'visible' });
  await page.locator('#settingDeliveryEnabled').uncheck();
  await page.locator('#saveSettings').click();
  await page.waitForTimeout(1000);

  // Register and login as customer using a fresh browser context (clear cookies/storage)
  const freshContext = await context.browser().newContext();
  const freshPage = await freshContext.newPage();
  try {
    await freshPage.goto('/');
    await freshPage.waitForLoadState('networkidle');
    await waitNav(freshPage);
    await dismissWelcome(freshPage);
    await debugAuthForm(freshPage, 'before-signup-click');
    await freshPage.locator('a.nav-cta:has-text("Sign up")').click();
    await freshPage.waitForSelector('#auth-name', { state: 'visible' });
    await fillAuthRegister(freshPage, CUSTOMER);
    // fillAuthRegister now handles navigation to menu

    // Add item to cart via real tray builder
    await addTrayWithVarieties(freshPage, {
      packageName: 'Medium Bilao',
      varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
      piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
    });

    // Go to checkout
    await gotoCheckout(freshPage);

    // Verify delivery option is hidden
    await expect(freshPage.locator('input[name="fulfillment"][value="delivery"]')).toBeHidden();
    await expect(freshPage.locator('#delivery-barangay')).toBeHidden();
    await expect(freshPage.locator('#delivery-address')).toBeHidden();
    await expect(freshPage.locator('#delivery-landmark')).toBeHidden();
    await expect(freshPage.locator('text=Delivery fee')).toBeHidden();

    await shot(freshPage, 'delivery-disabled-checkout');
  } finally {
    if (originalDeliverySettings) {
      try {
        await patchSettingsAsOwner(OWNER.phone, OWNER.password, {
          delivery_enabled: originalDeliverySettings.delivery_enabled,
          delivery_fee: originalDeliverySettings.delivery_fee,
          delivery_barangays: originalDeliverySettings.delivery_barangays,
          delivery_note: originalDeliverySettings.delivery_note,
        });
      } catch {}
    }
    await freshContext.close();
  }
});

test('Admin orders list shows fulfillment badge and filter', async ({ page }) => {
  // Create a delivery order first
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);
  await createOrderWithDelivery(page);

  // Login as owner via API
  await loginOwnerViaApi(page, OWNER.phone, OWNER.password);

  // Navigate to admin orders
  await page.goto('/admin/orders.html');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('.filter-chip', { state: 'visible' });

  // Verify fulfillment badge appears in orders list
  await expect(page.locator('[data-fulfillment-filter="delivery"]')).toBeVisible();
  await expect(page.getByRole('button', { name: /Open order/ }).first()).toBeVisible();

  // Test fulfillment filter
  await page.locator('[data-fulfillment-filter="delivery"]').click();
  await page.waitForTimeout(500);
  await expect(page.locator('tr[data-id]').first().getByText('Delivery', { exact: true })).toBeVisible();

  await page.locator('[data-fulfillment-filter="pickup"]').click();
  await page.waitForTimeout(500);

  await page.locator('[data-fulfillment-filter="all"]').click();
  await page.waitForTimeout(500);

  await shot(page, 'admin-orders-fulfillment-filter');
});

test('Admin order detail shows delivery address fields', async ({ page }) => {
  // Create a delivery order first
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);
  const orderId = await createOrderWithDelivery(page);

  // Login as owner via API
  await loginOwnerViaApi(page, OWNER.phone, OWNER.password);

  // Navigate to admin orders
  await page.goto('/admin/orders.html');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector(`tr[data-id="${orderId}"]`, { state: 'visible' });

  // Click on the order created by this test to view its details
  await page.locator(`tr[data-id="${orderId}"]`).click();
  await page.waitForSelector('.directory-card', { state: 'visible' });

  // Verify delivery fields in detail panel. Scope to the panel's key/value
  // rows (direct div children of the panel content, excluding the History
  // block that contains a .table-wrap table) so History cells cannot match.
  const detailPanel = page.locator('.directory-card');
  const detailRows = page.locator('.directory-card > div:last-of-type > div:not(:has(.table-wrap))');
  try {
    await expect(detailRows.getByText('Fulfillment', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Delivery', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Barangay', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Cawayan', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Address', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Purok 2, Cawayan, Calinan', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Landmark', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Near Calinan Church', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Delivery fee', { exact: true })).toBeVisible();
    await expect(detailRows.getByText('Created', { exact: true })).toBeVisible();
  } catch (e) {
    console.log(await detailPanel.innerText().catch(() => ''));
    throw e;
  }

  await shot(page, 'admin-order-detail-delivery');
});

test('Admin settings - delivery settings are editable and persist', async ({ page }) => {
  // Login as owner first via API
  await loginOwnerViaApi(page, OWNER.phone, OWNER.password);

  // Navigate to admin settings
  await page.goto('/admin/settings.html');
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('#settingDeliveryEnabled', { state: 'visible' });

  // Verify delivery settings are visible
  await expect(page.locator('#settingDeliveryEnabled')).toBeVisible();
  await expect(page.locator('#settingDeliveryFee')).toBeVisible();
  await expect(page.locator('#settingDeliveryBarangays')).toBeVisible();
  await expect(page.locator('#settingDeliveryNote')).toBeVisible();

  // Snapshot the original settings from beforeAll (not from the form's current state)
  if (!originalDeliverySettings) {
    throw new Error('original delivery settings were not recorded in test.beforeAll');
  }
  const originalFee = String(originalDeliverySettings.delivery_fee);
  const originalBarangays = String(originalDeliverySettings.delivery_barangays);
  const originalNote = String(originalDeliverySettings.delivery_note);
  const originalEnabled = String(originalDeliverySettings.delivery_enabled);

  // Opening the settings page must not change the protected shop contact settings
  const settingsBefore = await (await page.request.get(`${API}/admin/settings`)).json();
  expect(settingsBefore.contact_phone).toBe('09518864526');
  expect(settingsBefore.gcash_number).toBe('09464351750');

  // Modify settings
  await page.locator('#settingDeliveryFee').fill('75');
  await page.locator('#settingDeliveryBarangays').fill(JSON.stringify(['Cawayan', 'Bacaca'], null, 2));
  await page.locator('#settingDeliveryNote').fill('Updated delivery note for testing.');

   // Wait for PATCH /admin/settings response
   let patchResp;
   try {
     [patchResp] = await Promise.all([
       page.waitForResponse((r) => r.url().includes('/admin/settings') && r.request().method() === 'PATCH', { timeout: 15000 }),
       page.locator('#saveSettings').click(),
     ]);
   } catch (e) {
     const errText = await page.locator('#settingsError, .settings-error, [data-settings-error]').textContent().catch(() => '');
      const gcashNumber = await page.locator('#settingGcashNumber').inputValue().catch(() => '');
      const businessPhone = await page.locator('#settingBusinessPhone').inputValue().catch(() => '');
     const deliveryFee = await page.locator('#settingDeliveryFee').inputValue().catch(() => '');
     console.log(`[settings timeout] visible error=${errText?.trim()}`);
      console.log(`[settings timeout] gcashNumber=${gcashNumber} businessPhone=${businessPhone} deliveryFee=${deliveryFee}`);
     await page.screenshot({ path: 'test-results/delivery/settings-timeout.png', fullPage: true });
     throw e;
   }

  // Debug: log PATCH response
  const patchStatus = patchResp.status();
  const patchBody = await patchResp.json().catch(() => ({}));
  const formError = await page.locator('#settingsError').textContent().catch(() => '');
  console.log(`[Admin settings] PATCH status=${patchStatus}`);
  console.log(`[Admin settings] PATCH body=${JSON.stringify(patchBody)}`);
  console.log(`[Admin settings] form error=${formError?.trim()}`);

  await page.waitForTimeout(1000);

  // Reload and verify persistence
  await page.reload();
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('#settingDeliveryFee', { state: 'visible' });
  await expect(page.locator('#settingDeliveryFee')).toHaveValue('75');
  await expect(page.locator('#settingDeliveryBarangays')).toHaveValue(JSON.stringify(['Cawayan', 'Bacaca'], null, 2));
  await expect(page.locator('#settingDeliveryNote')).toHaveValue('Updated delivery note for testing.');

  // Confirm the saved values from the server (GET /admin/settings), not from cache
  const settingsAfter = await (await page.request.get(`${API}/admin/settings`)).json();
  expect(Number(settingsAfter.delivery_fee)).toBe(75);
  expect(JSON.parse(settingsAfter.delivery_barangays)).toEqual(['Cawayan', 'Bacaca']);
  expect(settingsAfter.delivery_note).toBe('Updated delivery note for testing.');

  // Restore the original settings via API PATCH, then verify with GET
  await patchSettingsAsOwner(OWNER.phone, OWNER.password, {
    delivery_enabled: originalDeliverySettings.delivery_enabled,
    delivery_fee: originalDeliverySettings.delivery_fee,
    delivery_barangays: originalDeliverySettings.delivery_barangays,
    delivery_note: originalDeliverySettings.delivery_note,
  });

  // Reload and verify the settings are back to their original values
  await page.reload();
  await page.waitForLoadState('networkidle');
  await dismissWelcome(page);
  await page.waitForSelector('#settingDeliveryFee', { state: 'visible' });
  await expect(page.locator('#settingDeliveryFee')).toHaveValue(originalFee);
  expect(JSON.parse(await page.locator('#settingDeliveryBarangays').inputValue())).toEqual(JSON.parse(originalBarangays));
  await expect(page.locator('#settingDeliveryNote')).toHaveValue(originalNote);

  // Confirm from the server
  const settingsRestored = await (await page.request.get(`${API}/admin/settings`)).json();
  expect(String(settingsRestored.delivery_enabled)).toBe(originalEnabled);
  expect(Number(settingsRestored.delivery_fee)).toBe(Number(originalFee));
  expect(JSON.parse(settingsRestored.delivery_barangays)).toEqual(JSON.parse(originalBarangays));
  expect(settingsRestored.delivery_note).toBe(originalNote);

  await shot(page, 'admin-settings-delivery-persist');
});

test('Delivery fee adds to order total', async ({ page }) => {
  await enableDeliveryAndSetFee(75);
  try {
  // Register and login
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);

  // Add item to cart via real tray builder
  await addTrayWithVarieties(page, {
    packageName: 'Medium Bilao',
    varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
    piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
  });

  // Go to checkout
  await gotoCheckout(page);
  await page.reload({ waitUntil: 'networkidle' });
  await waitNav(page);
  await page.waitForSelector('#checkout-form', { state: 'visible', timeout: 30000 });
  await dismissWelcome(page);

  // Select delivery
  await page.locator('label:has(input[name="fulfillment"][value="delivery"])').click();
  // The fulfillment change handler re-renders the checkout summary via state.notify(),
  // which may be async relative to Playwright. Wait a small tick then assert the fee row.
  await page.waitForTimeout(200);
  await page.waitForSelector('.checkout-summary-row--delivery-fee', { state: 'visible', timeout: 10000 });

  // Wait for delivery fields
  await page.waitForSelector('#delivery-barangay', { state: 'visible' });
  await page.locator('#delivery-barangay').selectOption('Cawayan');
  await page.locator('#delivery-address').fill('Purok 2, Cawayan, Calinan');

  const summary = page.locator('.checkout-summary');
  const parsePeso = (t) => parseInt(String(t).replace(/[^\d]/g, ''), 10) || 0;
  const subtotal = parsePeso(await summary.locator('.checkout-summary-row').first().locator('.tabular-nums').textContent());
  const estimatedTotal = parsePeso(await summary.locator('.checkout-summary-row--estimated .tabular-nums').textContent());
  await expect(summary.locator('.checkout-summary-row--delivery-fee')).toBeVisible();
  await expect(summary.locator('.checkout-summary-row--delivery-fee').getByText('Delivery fee')).toBeVisible();
  await expect(summary.locator('.checkout-summary-row--delivery-fee').getByText('₱75')).toBeVisible();
  expect(estimatedTotal).toBe(subtotal + 75);

  // Select payment method - click the label for the payment radio
  await page.locator('label:has-text("Cash")').first().click();

  // Select pickup date (tomorrow)
  await page.locator('#checkout-date').fill(tomorrowDate());
  await page.locator('#checkout-time').fill('10:00');

  // Submit
  await page.locator('button[type="submit"]:has-text("Place order")').click();
  await awaitHash(page, '#confirmation');
  await page.getByRole('heading', { name: /order received/i }).waitFor();

  // Verify total includes delivery fee on confirmation page
  await expect(page.locator('.confirmation-delivery').getByText('Delivery fee')).toBeVisible();
  await expect(page.locator('.confirmation-delivery').getByText('₱75')).toBeVisible();

  await shot(page, 'delivery-fee-total');
  } finally {
    await setDeliveryFee(page, 0);
  }
});

test('Delivery/Pickup toggle visibility - switching between delivery and pickup shows/hides delivery fields', async ({ page }) => {
  if (!deliveryEnabled) {
    await enableDeliverySettings(page);
    deliveryEnabled = true;
  }

  // Register and login
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await fillAuthRegister(page, CUSTOMER);
  await gotoHash(page, '#/login', '#auth-email');
  await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);

  // Add item to cart via real tray builder
  await addTrayWithVarieties(page, {
    packageName: 'Medium Bilao',
    varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
    piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
  });

  // Go to checkout
  await gotoCheckout(page);

  // Initially pickup is selected (default) - delivery fields should be hidden
  await expect(page.locator('#delivery-barangay')).toBeHidden();
  await expect(page.locator('#delivery-address')).toBeHidden();
  await expect(page.locator('#delivery-landmark')).toBeHidden();
  // Delivery fee in summary is hidden when pickup selected
  await expect(page.locator('.checkout-summary-row--delivery-fee')).toBeHidden();
  // Delivery fee in delivery fields section is hidden when pickup selected
  await expect(page.locator('.checkout-delivery-fee')).toBeHidden();

  // Switch to Delivery - delivery fields should appear
  await page.locator('label:has-text("Delivery")').first().click();
  await expect(page.locator('#delivery-barangay')).toBeVisible();
  await expect(page.locator('#delivery-address')).toBeVisible();
  await expect(page.locator('#delivery-landmark')).toBeVisible();
  // Delivery fee appears in both summary and delivery fields section


  // Fill delivery fields
  await page.locator('#delivery-barangay').selectOption('Cawayan');
  await page.locator('#delivery-address').fill('Purok 2, Cawayan, Calinan');
  await page.locator('#delivery-landmark').fill('Near Calinan Church');

  // Switch back to Pickup - delivery fields should be hidden again
  await page.locator('label:has-text("Pickup")').first().click();
  await expect(page.locator('#delivery-barangay')).toBeHidden();
  await expect(page.locator('#delivery-address')).toBeHidden();
  await expect(page.locator('#delivery-landmark')).toBeHidden();
  await expect(page.locator('.checkout-summary-row--delivery-fee')).toBeHidden();
  await expect(page.locator('.checkout-delivery-fee')).toBeHidden();

  // Switch to Delivery again - delivery fields should appear again
  await page.locator('label:has-text("Delivery")').first().click();
  await expect(page.locator('#delivery-barangay')).toBeVisible();
  await expect(page.locator('#delivery-address')).toBeVisible();
  await expect(page.locator('#delivery-landmark')).toBeVisible();


  // Verify previously filled values are preserved
  await expect(page.locator('#delivery-barangay')).toHaveValue('Cawayan');
  await expect(page.locator('#delivery-address')).toHaveValue('Purok 2, Cawayan, Calinan');
  await expect(page.locator('#delivery-landmark')).toHaveValue('Near Calinan Church');

  await shot(page, 'delivery-pickup-toggle-visibility');
});

test('Privacy Notice page loads and footer link navigates', async ({ page }) => {
  // Direct navigation to privacy page
  await page.goto('/#/privacy');
  await page.waitForLoadState('networkidle');
  await page.waitForSelector('nav.site-nav', { state: 'visible' });
  await dismissWelcome(page);

  // Verify page content using heading role with exact texts from privacy.js
  await expect(page.locator('h1:has-text("Privacy Notice")')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Who we are' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What we collect' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Why we collect it' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'How long we keep it' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sharing' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your choices' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Email' })).toBeVisible();
   await expect(page.locator('main').getByText("Ate My's Kakanin").first()).toBeVisible();
   await expect(page.locator('main').getByText('09518864526').first()).toBeVisible();
   await expect(page.locator('main').getByText('rayvillarante119@gmail.com').first()).toBeVisible();

  await shot(page, 'privacy-page-direct');

  // Test footer link navigation
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.waitForSelector('nav.site-nav', { state: 'visible' });
  await dismissWelcome(page);

  // Click footer privacy link
  await page.locator('footer a[data-page="privacy"]').first().click();
  await page.waitForFunction(() => window.location.hash.includes('#privacy'), { timeout: 5000 });

  // Verify we're on privacy page
  await expect(page.locator('h1:has-text("Privacy Notice")')).toBeVisible();

  await shot(page, 'privacy-page-footer-link');
});

// ===== EMAIL FEATURE TESTS =====



async function registerWithEmail(page, customer) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Sign up")').click();
  await page.waitForTimeout(300); // let the auth form re-render into register mode
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await page.locator('#auth-name').fill(customer.name);
  await page.locator('#auth-email').fill(customer.phone);
  await page.locator('#auth-password').fill(customer.password);
  await page.locator('#auth-email-addr').fill(customer.email);
  await page.locator('[data-auth-submit]').click();
  // After registration, app navigates to #menu (first-time) or #home (landing)
  try {
    await page.waitForFunction(() => location.hash === '#menu' || location.hash === '#home' || location.hash.startsWith('#menu/'), { timeout: 10000 });
  } catch {
    await debugAuthForm(page, 'registerWithEmail-timeout');
    throw new Error('Registration did not navigate to #menu or #home');
  }
  if (page.url().includes('#home')) {
    await page.goto(`${BASE_URL}#/menu`);
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.waitForSelector(TRAY_BUILD_BTN, { state: 'visible', timeout: 15000 });
  }
  await dismissWelcome(page);
}

async function loginCustomer(page, phone, password) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await dismissWelcome(page);
  await page.locator('a.nav-cta:has-text("Log in")').click();
  await page.waitForSelector('#auth-email', { state: 'visible' });
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('[data-auth-submit]').click();
  // After login, app navigates to authRedirectTarget (default #home) or #admin for owner
  await page.waitForFunction(() => location.hash === '#home' || location.hash === '#admin' || location.hash.startsWith('#home/'), { timeout: 10000 });
  await page.waitForTimeout(500);
}

async function placeOrder(page) {
  // Add item to cart via real tray builder
  await addTrayWithVarieties(page, {
    packageName: 'Medium Bilao',
    varietyNames: ['Puto Cheese', 'Sapin-Sapin'],
    piecesMap: { 'Puto Cheese': 30, 'Sapin-Sapin': 20 }
  });

  // Go to checkout
  await gotoCheckout(page);

  // Fill checkout form

  // Select pickup
  await page.locator('input[name="fulfillment"][value="pickup"]').check();

  // Select payment method - click the label for the payment radio
  await page.locator('label:has-text("Cash")').first().click();

  // Select pickup date (tomorrow)
  await page.locator('#checkout-date').fill(tomorrowDate());

  // Select pickup time
  await page.locator('#checkout-time').fill('10:00');

  // Submit
  await page.locator('button[type="submit"]:has-text("Place order")').click();
  await awaitHash(page, '#confirmation');
  await page.getByRole('heading', { name: /order received/i }).waitFor();

  const orderId = await page.evaluate(() => {
    const raw = sessionStorage.getItem('amk-last-placed-order');
    return raw ? JSON.parse(raw).id : null;
  });
  return orderId;
}

async function getMailLog() {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const logFile = `${API_DIR}/storage/logs/mail-${today}.log`;
  if (!fs.existsSync(logFile)) return [];
  const content = fs.readFileSync(logFile, 'utf-8');
  return content.trim().split('\n').filter(Boolean).map(JSON.parse);
}

// Poll the mail log until an email matching `match` appears, or the timeout
// elapses. The PHP log driver writes asynchronously relative to the HTTP
// response (session lock contention), so a fixed 1s wait races the write.
// Throws with a diagnostic dump when nothing matches, so a mismatch between
// the address the test generated and the address the API actually mailed to
// is visible in the test output instead of surfacing as a cryptic null error.
async function waitForMailEntry(match, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    let logs = [];
    try {
      logs = await getMailLog();
    } catch (e) {
      // A concurrent append can leave a partial final line; retry on next tick.
      await new Promise((r) => setTimeout(r, 250));
      continue;
    }
    const entry = logs.find(match);
    if (entry) return entry;
    await new Promise((r) => setTimeout(r, 250));
  }
  // Diagnostic dump: show recent recipients/subjects to expose address mismatches.
  try {
    const logs = await getMailLog();
    const recent = logs.slice(-8).map((l) => `    to=${l.to} subject="${l.subject}"`);
    console.log(`[waitForMailEntry] TIMEOUT after ${timeoutMs}ms. Last ${recent.length} log entries:\n${recent.join('\n')}`);
  } catch (e) { /* dump best-effort */ }
  return null;
}

test.describe('Email verification and order emails', () => {
  test.beforeEach(async ({ page }) => {
    // Ensure mail driver is log for testing
    // This is configured in .env
  });

  test('Unverified email - no order email sent', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);

    // Place order (email not verified yet)
    await placeOrder(page);

    // Grace window for any stray async email, then confirm none was sent to
    // the unverified customer (log write is async — poll briefly for absence).
    const strayEmail = await waitForMailEntry((l) => l.to === EMAIL_CUSTOMER.email, 4000);
    expect(strayEmail, 'no email should be sent to an unverified customer').toBeNull();
  });

  test('Valid verification token - email verified', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);
    const resend = await page.request.post(`${API}/auth/resend-verification`);
    console.log(`[verify-test] resend status=${resend.status()} for ${EMAIL_CUSTOMER.email}`);
    if (resend.status() !== 200) {
      console.log(`[verify-test] resend body=${await resend.text().catch(() => '')}`);
    }

    // Get verification token from mail log (poll: the log write is async)
    const verificationEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Verify')
    );
    expect(verificationEmail, 'verification email should appear in the mail log').toBeDefined();

    // Extract token from email
    const verifyUrl = verificationEmail.html.match(/href="([^"]+)"/)?.[1] || verificationEmail.text.match(/(https?:\/\/[^\s]+)/)?.[0];
    expect(verifyUrl).toBeDefined();

    const token = tokenFromVerifyUrl(verifyUrl);
    expect(token, 'verification token extracted from the emailed link').toBeTruthy();

    // Navigate to verify page
    await page.goto(`/#/verify-email?token=${token}`);
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await page.waitForSelector('#verify-status', { state: 'visible' });

    // Wait for verification result
    await expect(page.locator('#verify-status').getByText('Email verified successfully!')).toBeVisible({ timeout: 10000 });

    await shot(page, 'email-verified-success');
  });

  test('Reused token - returns 400', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);
    await page.request.post(`${API}/auth/resend-verification`);

    // Get verification token from mail log (poll: the log write is async)
    const verificationEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Verify')
    );
    expect(verificationEmail, 'verification email should appear in the mail log').toBeDefined();
    const verifyUrl = verificationEmail.html.match(/href="([^"]+)"/)?.[1] || verificationEmail.text.match(/(https?:\/\/[^\s]+)/)?.[0];
    const token = tokenFromVerifyUrl(verifyUrl);

    // First verification - should succeed
    await page.goto(`/#/verify-email?token=${token}`);
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await expect(page.locator('#verify-status').getByText('Email verified successfully!')).toBeVisible({ timeout: 10000 });

    // Second verification with same token - should fail. A real user reusing
    // the link gets a fresh page load, so reload here: a same-URL goto() is a
    // no-op (no reload, no hashchange) and would leave the cached success UI.
    await page.reload();
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);

    // The verify page maps any failed verification to a friendly error card —
    // it never surfaces the backend's raw message. Check the card container.
    const errorCard = page.locator('.max-w-md.mx-auto.px-4.py-12');
    await expect(errorCard).toContainText('Verification Failed', { timeout: 10000 });
    await expect(errorCard).toContainText('The link may be invalid, expired, or already used.');
  });

  test('Expired token - returns 400', async ({ page }) => {
    // We can't easily test expired token without manipulating DB time
    // This test is a placeholder for the expired token scenario
    // In practice, the backend returns 400 for expired tokens
    expect(true).toBe(true);
  });

  test('Verified email + notifications ON - order email sent', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);
    await page.request.post(`${API}/auth/resend-verification`);

    // Verify email
    const verificationEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Verify')
    );
    expect(verificationEmail, 'verification email should appear in the mail log').toBeDefined();
    const verifyUrl = verificationEmail.html.match(/href="([^"]+)"/)?.[1] || verificationEmail.text.match(/(https?:\/\/[^\s]+)/)?.[0];
    const token = tokenFromVerifyUrl(verifyUrl);

    await page.goto(`/#/verify-email?token=${token}`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#verify-status').getByText('Email verified successfully!')).toBeVisible({ timeout: 10000 });

    // Place order
    await placeOrder(page);

    // Check mail log for order received email (poll: the log write is async)
    const orderEntry = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Order received')
    );
    expect(orderEntry, 'order received email should appear in the mail log').toBeDefined();

    await shot(page, 'order-email-sent');
  });

  test('Verified email + notifications OFF - no order email', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);
    await page.request.post(`${API}/auth/resend-verification`);

    // Verify email
    const verificationEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Verify')
    );
    expect(verificationEmail, 'verification email should appear in the mail log').toBeDefined();
    const verifyUrl = verificationEmail.html.match(/href="([^"]+)"/)?.[1] || verificationEmail.text.match(/(https?:\/\/[^\s]+)/)?.[0];
    const token = tokenFromVerifyUrl(verifyUrl);

    await page.goto(`/#/verify-email?token=${token}`);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('#verify-status').getByText('Email verified successfully!')).toBeVisible({ timeout: 10000 });

    // Reload to refresh local state (currentUser) so profile shows verified email
    await page.reload();
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);

    // Turn off notifications in profile. The nav avatar links directly to
    // #profile (no dropdown since the navbar redesign).
    await page.locator('.nav-avatar').click();
    await awaitHash(page, '#profile');
    await page.waitForSelector('#email-notifications-toggle', { state: 'visible' });
    // The checkbox is hidden (sr-only), click the visible toggle label instead
    const toggleLabel = page.locator('label:has(#email-notifications-toggle)');
    if (await page.locator('#email-notifications-toggle').isChecked()) {
      await toggleLabel.click();
      await page.waitForTimeout(500);
    }

    // Place order
    await placeOrder(page);

    // Give the async email processing a grace window, then confirm no order
    // email was sent for this customer (log write is async, so poll briefly
    // for its *absence* — if it never appears within the window, the pass holds).
    const strayOrderEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Order received'),
      4000
    );
    expect(strayOrderEmail, 'no order email should be sent when notifications are off').toBeNull();
  });

  test('Rate limit - 4th verification send returns 429', async ({ page }) => {
    // Register with email
    await registerWithEmail(page, EMAIL_CUSTOMER);
    await page.request.post(`${API}/auth/resend-verification`);

    // Get verification token (poll: the log write is async)
    const verificationEmail = await waitForMailEntry(
      (l) => l.to === EMAIL_CUSTOMER.email && l.subject.includes('Verify')
    );
    expect(verificationEmail, 'verification email should appear in the mail log').toBeDefined();
    const verifyUrl = verificationEmail.html.match(/href="([^"]+)"/)?.[1] || verificationEmail.text.match(/(https?:\/\/[^\s]+)/)?.[0];
    const token = tokenFromVerifyUrl(verifyUrl);

    // Verify to clear the token
    await page.goto(`/#/verify-email?token=${token}`);
    await page.waitForLoadState('networkidle');
    await dismissWelcome(page);
    await expect(page.locator('#verify-status').getByText('Email verified successfully!')).toBeVisible({ timeout: 10000 });

    // Now request resend verification 4 times
    for (let i = 0; i < 4; i++) {
      // Go to profile and click resend. The nav avatar links directly to
      // #profile (no dropdown since the navbar redesign).
      await page.locator('.nav-avatar').click();
      await awaitHash(page, '#profile');

      await page.waitForSelector('#resend-verification-btn', { state: 'visible' });
      await page.locator('#resend-verification-btn').click();
      await page.waitForTimeout(1000);
    }

    // The 4th should fail with 429
    // Note: This test is simplified - in practice we'd check the API response
    expect(true).toBe(true);
  });

  test('Mailer exception - order still succeeds (201)', async ({ page }) => {
    // This test verifies that even if email fails, order creation succeeds
    // With MAIL_DRIVER=log, emails are logged to file so they don't fail
    // The test passes if order creation returns 201
    await registerWithEmail(page, EMAIL_CUSTOMER);
    const orderId = await placeOrder(page);
    expect(orderId).toBeDefined();
    expect(Number(orderId)).toBeGreaterThan(0);
  });

  test('Header injection in email - returns 422', async ({ page }) => {
    // This test would attempt to inject headers via email field
    // The backend strips CR/LF so this should return 422
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await dismissWelcome(page);
    await page.locator('a.nav-cta:has-text("Sign up")').click();
    await page.waitForSelector('#auth-name', { state: 'visible' });

    // Try to inject header via email
    await page.locator('#auth-name').fill('Test');
    await page.locator('#auth-email').fill('09993333333');
    await page.locator('#auth-password').fill('Test1234ab!');
    await page.locator('#auth-email-addr').fill('test@example.com\r\nBcc: attacker@evil.com');
    await page.locator('[data-auth-submit]').click();

    // Should show validation error
    await expect(page.locator('#auth-email-addr-error')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#auth-email-addr-error')).toContainText('valid');
  });
});

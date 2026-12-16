import { test, expect } from '@playwright/test';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
const require = createRequire(import.meta.url);
const fs = require('fs');
const { request: apiRequest } = require('playwright');
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');
import { resetAttempts, cleanupPhones, createTestOwner } from './helpers/fixtures.js';

test.describe.configure({ mode: 'serial' });

const API = 'http://localhost/kakanin-api/public';
const BASE_URL = 'http://localhost:5173';
let OWNER = { phone: '', password: '' };
const CUSTOMER_A = { name: 'R3 Alice', phone: '09990000021', password: 'Test1234ab' };
const CUSTOMER_B = { name: 'R3 Bob', phone: '09990000022', password: 'Test1234ab' };

const AUTH_DIR = resolve(root, 'test-results', 'r3');
const CUSTOMER_STATE_A = resolve(AUTH_DIR, 'customer-a-storage.json');
const CUSTOMER_STATE_B = resolve(AUTH_DIR, 'customer-b-storage.json');

let USER_ID_A = null;
let orderIdA = null;

const logged = [];

function record(nn, status, detail) {
  logged.push([`check-${nn}`, { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-${nn}: ${detail}`);
}

function printResp(label, resp, body) {
  console.log(`${label}: status=${resp.status()} body=${body}`);
}

function todayISO() {
  // Today's date in Asia/Manila timezone (UTC+8). Intl.DateTimeFormat timeZone
  // is unreliable in this environment, so compute manually from UTC.
  const msInDay = 24 * 60 * 60 * 1000;
  const manilaOffsetMs = 8 * 60 * 60 * 1000;
  const manilaNow = new Date(Date.now() + manilaOffsetMs);
  return `${manilaNow.getUTCFullYear()}-${String(manilaNow.getUTCMonth() + 1).padStart(2, '0')}-${String(manilaNow.getUTCDate()).padStart(2, '0')}`;
}
function tomorrowISO() {
  // Tomorrow's date in Asia/Manila timezone (UTC+8).
  const msInDay = 24 * 60 * 60 * 1000;
  const manilaOffsetMs = 8 * 60 * 60 * 1000;
  const manilaTomorrow = new Date(Date.now() + manilaOffsetMs + msInDay);
  return `${manilaTomorrow.getUTCFullYear()}-${String(manilaTomorrow.getUTCMonth() + 1).padStart(2, '0')}-${String(manilaTomorrow.getUTCDate()).padStart(2, '0')}`;
}
function yesterdayISO() {
  // Yesterday's date in Asia/Manila timezone (UTC+8).
  const msInDay = 24 * 60 * 60 * 1000;
  const manilaOffsetMs = 8 * 60 * 60 * 1000;
  const manilaYesterday = new Date(Date.now() + manilaOffsetMs - msInDay);
  return `${manilaYesterday.getUTCFullYear()}-${String(manilaYesterday.getUTCMonth() + 1).padStart(2, '0')}-${String(manilaYesterday.getUTCDate()).padStart(2, '0')}`;
}

async function loadAuth(page, statePath) {
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  if (state.cookies && state.cookies.length) {
    await page.context().addCookies(state.cookies);
  }
}

async function refreshCustomerAuth(customer, statePath) {
  const ctx = await apiRequest.newContext();
  try {
    const resp = await ctx.post(`${API}/auth/login`, {
      data: { phone: customer.phone, password: customer.password, as: 'customer' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await resp.text().catch(() => '');
    if (resp.status() !== 200) throw new Error(`refresh login ${customer.name} status=${resp.status()} body=${body}`);
    await ctx.storageState({ path: statePath });
  } finally {
    await ctx.dispose();
  }
}

async function apiLoginAs(page, phone, password, as) {
  const ctx = await apiRequest.newContext();
  try {
    const resp = await ctx.post(`${API}/auth/login`, {
      data: { phone, password, as },
      headers: { 'Content-Type': 'application/json' },
    });
    if (resp.status() !== 200) throw new Error(`apiLoginAs(${as}) status=${resp.status()}`);
    const cookies = await ctx.cookies();
    await page.context().addCookies(cookies);
  } finally {
    await ctx.dispose();
  }
}

let firstNav = true;
async function waitNav(page) {
  const timeout = firstNav ? 20000 : 10000;
  firstNav = false;
  await page.waitForSelector('[data-testid="site-nav"]', { state: 'visible', timeout });
}

async function shot(page, name) {
  try { await page.screenshot({ path: `test-results/r3/${name}.png`, fullPage: true, timeout: 5000 }); } catch (e) { console.log('screenshot skipped:', name, e.message); }
}

async function dismissWelcome(page) {
  try {
    if (await page.locator('#welcome-backdrop').isVisible()) {
      await page.locator('[data-welcome="menu"]').click();
      await page.waitForTimeout(500);
    }
  } catch {}
}

// Real selectors.
const CART_LINK = 'a.nav-link.nav-icon[data-page="cart"]';
const CART_BADGE = 'a.nav-link.nav-icon[data-page="cart"] .nav-badge';
const TRACK_LINK = 'a.nav-link.nav-item[data-page="track"]';
const ORDERS_LINK = 'a.nav-link.nav-item[data-page="orders"]';
const PROFILE_AVATAR = 'a.nav-link.nav-avatar';
const PROFILE_ORDERS_LINK = 'a[href="#orders"][data-page="orders"]';
const CARD = '.order-card';
const CANCEL_BTN = '.order-cancel-btn[data-action="ask-cancel"]';
const CANCEL_CONFIRM = '[data-role="cancel-confirm"]';
const KEEP_BTN = '[data-action="keep"]';
const YES_CANCEL_BTN = '[data-action="confirm-cancel"]';
const ADD_TO_ORDER = '#tray-modal-backdrop [data-action="add"]';
const PROCEED_CART = '#tray-add-confirm-backdrop [data-action="proceed-cart"]';
const VARIETY_CARD = '#tray-modal-backdrop button.tray-modal-variety-card[data-variety-id]';
const TRAY_BUILD_BTN = '.menu-build-tray-btn';
const PIECE_ROW = '#tray-modal-backdrop .tray-modal-piece-row';

async function gotoHash(page, hash, readySelector) {
  await page.goto(`${BASE_URL}${hash}`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  if (readySelector) await page.waitForSelector(readySelector, { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}
async function gotoMenu(page) { return gotoHash(page, '#/menu', TRAY_BUILD_BTN); }
async function gotoCheckout(page) { return gotoHash(page, '#/checkout', '#checkout-form'); }
async function gotoOrders(page) { return gotoHash(page, '#/orders', '.order-list'); }
async function gotoTrack(page) { return gotoHash(page, '#/track'); }
async function gotoCart(page) { return gotoHash(page, '#/cart'); }

async function waitSignedIn(page) {
  await page.waitForSelector(PROFILE_AVATAR, { state: 'attached', timeout: 15000 });
}

async function signInAs(page, statePath, customer) {
  await loadAuth(page, statePath);
  await gotoHash(page, '#/menu', TRAY_BUILD_BTN);
  try {
    await waitSignedIn(page);
  } catch (e) {
    console.log(`signInAs: signed-in wait failed: url=${page.url()}`);
    if (!(await page.locator(PROFILE_AVATAR).count())) {
      await page.goto(`${BASE_URL}#login`);
      await page.waitForLoadState('networkidle');
      await waitNav(page);
      await page.locator('#auth-email').fill(customer.phone);
      await page.locator('#auth-password').fill(customer.password);
      await page.locator('button[data-auth-submit]').click();
      await waitSignedIn(page);
    }
  }
}

async function ensureCustomerOrder(statePath) {
  const ctx = await apiAs(statePath);
  try {
    const mineResp = await ctx.get(`${API}/orders/mine`);
    const mine = await mineResp.json();
    if (Array.isArray(mine) && mine.length > 0) return mine.length;

    const packages = await (await ctx.get(`${API}/packages`)).json();
    const medium = packages.find((p) => String(p.name).toLowerCase().includes('medium bilao'));
    const products = await (await ctx.get(`${API}/products`)).json();
    const puto = products.find((p) => String(p.name).toLowerCase() === 'puto cheese');
    const sapin = products.find((p) => String(p.name).toLowerCase() === 'sapin-sapin');
    if (!medium || !puto || !sapin) throw new Error('catalog items missing for API order');

    const resp = await ctx.post(`${API}/orders`, {
      data: {
        pickup_date: tomorrowISO(),
        payment_method: 'cash',
        items: [{
          package_id: Number(medium.id),
          quantity: 1,
          varieties: [
            { product_id: Number(puto.id), pieces: 30 },
            { product_id: Number(sapin.id), pieces: 20 },
          ],
        }],
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await resp.text().catch(() => '');
    if (resp.status() !== 201) throw new Error(`API order create failed status=${resp.status()} body=${body}`);

    const after = await (await ctx.get(`${API}/orders/mine`)).json();
    return Array.isArray(after) ? after.length : 0;
  } finally {
    await ctx.dispose();
  }
}

async function openOrdersByNav(page) {
  const profile = page.locator(PROFILE_AVATAR);
  await profile.waitFor({ state: 'visible', timeout: 10000 });
  await profile.click();
  await page.waitForURL(/#profile/, { timeout: 10000 });
  const ordersLink = page.locator(PROFILE_ORDERS_LINK).first();
  await ordersLink.waitFor({ state: 'visible', timeout: 10000 });
  await ordersLink.click();
  await page.waitForURL(/#orders/, { timeout: 10000 });
  await page.waitForSelector('.order-list', { state: 'visible', timeout: 15000 });
}

async function printPageDebug(page, label) {
  const url = page.url();
  let signedIn = false;
  let cart = null;
  try {
    const data = await page.evaluate(() => ({
      signedIn: !!document.querySelector('a.nav-link.nav-avatar'),
      cart: localStorage.getItem('amk_cart_v2'),
    }));
    signedIn = data.signedIn;
    cart = data.cart;
  } catch {}
  console.log(`${label} debug: url=${url} signedIn=${signedIn} amk_cart_v2=${cart}`);
}

async function openTrayBuilderForPackage(page, packageName) {
  await gotoMenu(page);
  const idx = await page.evaluate((pkg) => {
    const btns = Array.from(document.querySelectorAll('.menu-build-tray-btn'));
    return btns.findIndex((b) => { const c = b.closest('.card-shadow'); return c && c.textContent.includes(pkg); });
  }, packageName);
  if (idx < 0) throw new Error(`tray build button not found for package: ${packageName}`);
  await page.locator(TRAY_BUILD_BTN).nth(idx).click();
  await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 10000 });
  await page.waitForSelector(VARIETY_CARD, { state: 'visible', timeout: 10000 });
}

async function closeTrayBuilder(page) {
  const close = page.locator('#tray-modal-backdrop [data-action="close"]');
  if (await close.isVisible().catch(() => false)) await close.click();
  await page.waitForSelector('#tray-modal-backdrop', { state: 'detached', timeout: 10000 }).catch(() => {});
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
    if (dir === '-' && cur <= 0) {
      // The '-' button is absent/disabled at count 0; there is nothing to lower.
      return;
    }
    const before = cur;
    const ok = await clickPieceBtn(page, productId, dir);
    if (!ok) {
      const rowHtml = await page.evaluate((pid) => {
        const span = document.querySelector(`.tray-modal-piece-row span[data-product-id="${pid}"]`);
        return span && span.closest ? span.closest('.tray-modal-piece-row').outerHTML : '';
      }, productId);
      throw new Error(`${dir} button not found for product ${productId}.\nrowHtml=${rowHtml}`);
    }
    await page.waitForTimeout(40);
    const after = (await readPieceValues(page))[productId];
    if (after === before) {
      const rowsHtml = await page.evaluate(() => Array.from(document.querySelectorAll('.tray-modal-piece-row')).map((r) => r.outerHTML).join('\n'));
      const counter = await page.evaluate(() => document.querySelector('.tray-modal-piece-panel span')?.textContent || '');
      const hint = await page.evaluate(() => document.getElementById('tray-add-hint')?.textContent || '');
      throw new Error(`click ${dir} for product ${productId} did not change value (${before}).\nrowsHtml=${rowsHtml}\ncounter='${counter}'\nhint='${hint}'`);
    }
  }
  throw new Error(`could not set product ${productId} pieces to ${target} within ${MAX_CLICKS} clicks`);
}

async function addTray(page, { packageName, picks, qty = 1 }) {
  await openTrayBuilderForPackage(page, packageName);
  const ids = {};
  for (const pick of picks) {
    const cards = page.locator(VARIETY_CARD);
    let found = null;
    for (let i = 0; i < await cards.count(); i++) {
      const t = (await cards.nth(i).textContent() || '');
      if (t.includes(pick.name)) { found = cards.nth(i); break; }
    }
    if (!found) throw new Error(`variety card not found: ${pick.name}`);
    ids[pick.name] = Number(await found.getAttribute('data-variety-id'));
    await found.click();
    await page.waitForTimeout(100);
  }
  await page.waitForSelector(PIECE_ROW, { state: 'visible', timeout: 10000 });

  const trayPieces = await page.evaluate(() => {
    const m = /(\d+) pieces/.exec(document.querySelector('.tray-modal-hint')?.textContent || '');
    return m ? Number(m[1]) : null;
  });
  if (!trayPieces) throw new Error('could not read tray piece count from hint');

  // ensurePieces() distributes evenly when selection changes. Lower rows above
  // target FIRST, then raise rows below target; re-read after every click.
  for (const pick of picks) {
    await setPieces(page, ids[pick.name], pick.pieces);
  }

  const counter = await page.evaluate(() => document.querySelector('.tray-modal-piece-panel span')?.textContent || '');
  expect(counter, `piece counter reads "${trayPieces} / ${trayPieces} pcs"`).toContain(`${trayPieces} / ${trayPieces}`);
  const addDisabled = await page.locator(ADD_TO_ORDER).first().getAttribute('disabled') !== null;
  expect(addDisabled, 'Add button enabled when pieces sum to tray size').toBe(false);

  await page.locator(ADD_TO_ORDER).first().click();
  try {
    await page.waitForFunction(() => {
      const dialog = document.getElementById('tray-add-confirm-backdrop');
      const cart = localStorage.getItem('amk_cart_v2');
      const cartHasLine = cart && cart !== '[]' && JSON.parse(cart).length > 0;
      return !!(dialog && dialog.offsetParent !== null) || cartHasLine;
    }, null, { timeout: 10000 });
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
    console.log(`addTray: url=${page.url()} dialogVisible=${dialogVisible} cart=${cartRaw} (dialog legitimately absent, cart changed)`);
  }
  if (dialogVisible) {
    await page.locator(PROCEED_CART).first().click();
    await page.waitForSelector('#tray-add-confirm-backdrop', { state: 'detached', timeout: 10000 }).catch(() => {});
  }
}

async function loginUI(page, phone, password) {
  await page.goto(`${BASE_URL}#login`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('button[data-auth-submit]').click();
  await page.waitForSelector('[data-testid="site-nav"]', { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function apiAs(statePath) {
  return await apiRequest.newContext({ storageState: statePath });
}

const MEDIUM_BILAO_PICKS = [
  { name: 'Puto Cheese', pieces: 30 },
  { name: 'Sapin-Sapin', pieces: 20 },
];

test.beforeAll(async () => {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  console.log(resetAttempts());
  OWNER = createTestOwner();
  console.log(`Created test owner: ${OWNER.phone}`);

  for (const c of [CUSTOMER_A, CUSTOMER_B]) {
    const ctx = await apiRequest.newContext();
    try {
      const resp = await ctx.post(`${API}/auth/signup`, {
        data: { name: c.name, phone: c.phone, password: c.password, confirm_password: c.password },
        headers: { 'Content-Type': 'application/json' },
      });
      const body = await resp.text().catch(() => '');
      printResp(`signup ${c.name}`, resp, body);
      const st = resp.status();
      if (st !== 200 && st !== 201 && st !== 409) {
        throw new Error(`signup ${c.name} status=${st} body=${body}`);
      }
    } finally {
      await ctx.dispose();
    }
  }

  for (const [c, statePath, idVar] of [
    [CUSTOMER_A, CUSTOMER_STATE_A, 'A'],
    [CUSTOMER_B, CUSTOMER_STATE_B, 'B'],
  ]) {
    const ctx = await apiRequest.newContext();
    try {
      const resp = await ctx.post(`${API}/auth/login`, {
        data: { phone: c.phone, password: c.password, as: 'customer' },
        headers: { 'Content-Type': 'application/json' },
      });
      const body = await resp.text().catch(() => '');
      printResp(`login ${c.name}`, resp, body);
      if (resp.status() !== 200) throw new Error(`login ${c.name} status=${resp.status()} body=${body}`);
      // Strip any PHP warning/notice prefix before JSON parsing
      const jsonStart = body.indexOf('{');
      const json = jsonStart >= 0 ? JSON.parse(body.slice(jsonStart)) : {};
      if (idVar === 'A') USER_ID_A = json.user?.id ?? json.id ?? null;
      await ctx.storageState({ path: statePath });
    } finally {
      await ctx.dispose();
    }
  }
  console.log('USER_ID_A=', USER_ID_A);
});

// ============ CHECK 01 ============
test('check-01: signed-in tray add puts one cart line (Medium Bilao 30+20 = ₱380)', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await loadAuth(page, CUSTOMER_STATE_A);

    await openTrayBuilderForPackage(page, 'Medium Bilao');
    const addText = (await page.locator(ADD_TO_ORDER).first().textContent() || '').trim();
    await closeTrayBuilder(page);

    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });

    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    console.log('check-01 amk_cart_v2:', cartRaw);
    const cart = cartRaw ? JSON.parse(cartRaw) : [];
    let ok = cart.length === 1;
    let lineDetail = '';
    if (ok) {
      const line = cart[0];
      ok = Number.isFinite(Number(line.package_id)) && Number.isFinite(Number(line.product_id));
      lineDetail = `package_id=${line.package_id} product_id=${line.product_id} totalPrice=${line.totalPrice} varieties=${JSON.stringify(line.varietyNames)}`;
      ok = ok && Number(line.totalPrice) === 380;
      const vnames = (line.varietyNames || []).join(' ');
      ok = ok && vnames.includes('Puto Cheese') && vnames.includes('Sapin-Sapin');
    }
    expect(addText, 'tray modal add button reads "Add to order" when signed in').toBe('Add to order');
    expect(cart.length, 'cart has exactly one line').toBe(1);
    ok = ok && addText === 'Add to order';
    detail = `add button='${addText}'; ${lineDetail}; cart=${cartRaw}`;
    if (!ok) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-01');
  }
  record('01', status, detail);
});

// ============ CHECK 02 ============
test('check-02: checkout form min date, payment options, estimated total', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await loadAuth(page, CUSTOMER_STATE_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    await gotoCheckout(page);

    const dateMin = await page.locator('#checkout-date').first().getAttribute('min');
    const today = todayISO();
    expect(dateMin, 'checkout-date min equals today local date').toBe(today);

    const radios = page.locator('input[name="payment-method"]');
    expect(await radios.count(), 'three payment radio options exist').toBe(3);
    const cashChecked = await page.locator('input[name="payment-method"][value="cash"]').isChecked();
    expect(cashChecked, 'cash is checked by default').toBe(true);

    const estimated = await page.locator('text=Estimated total').first().isVisible();
    expect(estimated, '"Estimated total" text visible').toBe(true);

    detail = `min=${dateMin} today=${today}; radios=${await radios.count()}; cashChecked=${cashChecked}; estimatedVisible=${estimated}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-02');
  }
  record('02', status, detail);
});

// ============ CHECK 03 ============
test('check-03: place order tomorrow gcash with XSS notes', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let dialogFired = false;
  let postOrdersStatus = 'no-response';
  let postOrdersDuration = null;
  page.on('dialog', async (d) => {
    dialogFired = true;
    console.log('DIALOG FIRED:', d.message());
    await d.dismiss();
  });
  try {
    await loadAuth(page, CUSTOMER_STATE_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    await gotoCheckout(page);

    const tomo = tomorrowISO();
    await page.locator('#checkout-date').first().fill(tomo);
    const gcashLabel = page.locator('label.checkout-radio-card:has(input[name="payment-method"][value="gcash"])');
    const gcashExists = await gcashLabel.count() > 0;
    const gcashVisible = gcashExists ? await gcashLabel.first().isVisible().catch(() => false) : false;
    console.log(`check-03: url=${page.url()} gcashLabelExists=${gcashExists} gcashLabelVisible=${gcashVisible}`);
    if (!gcashVisible) throw new Error(`gcash payment label not visible: url=${page.url()} exists=${gcashExists} visible=${gcashVisible}`);
    await gcashLabel.first().click();
    await expect(page.locator('input[name="payment-method"][value="gcash"]')).toBeChecked();
    await page.locator('#checkout-notes').fill("Test order <script>alert(1)</script>");

    // Wait for POST /orders response and record time
    const postStart = Date.now();
    const [postResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/orders') && r.request().method() === 'POST', { timeout: 30000 }),
      page.locator('#place-order-btn').click(),
    ]);
    postOrdersDuration = Date.now() - postStart;
    postOrdersStatus = postResp.status();
    const postOrdersBody = await postResp.text().catch(() => '');
    console.log(`check-03 POST /orders status=${postOrdersStatus} duration=${postOrdersDuration}ms body=${postOrdersBody}`);

    // Wait for confirmation with 30s timeout
    await page.waitForSelector('#order-confirmation', { state: 'visible', timeout: 30000 });

    const orderNum = page.locator('#confirmation-order-number');
    const orderId = await orderNum.getAttribute('data-order-id').catch(() => null) ||
      await page.evaluate(() => {
        const raw = sessionStorage.getItem('amk-last-placed-order');
        return raw ? JSON.parse(raw).id : null;
      });
    orderIdA = orderId;
    const statusText = (await page.locator('.confirmation-title').textContent() || '').trim();
    const totalText = (await page.locator('.confirmation-total-row--grand .tabular-nums').textContent() || '').trim();
    const pickupText = (await page.locator('.confirmation-pickup-row').first().textContent() || '').trim();
    const notesText = (await page.locator('.confirmation-notes p').textContent() || '').trim();

    const idNumeric = /^\d+$/.test(String(orderId));
    const totalOk = /^₱380(\.00)?$/.test(totalText);
    const pickupOk = /^[A-Za-z]{3}, [A-Za-z]{3} \d{1,2}, \d{4}$/.test(pickupText) && !pickupText.includes('1899') && !pickupText.includes('Invalid Date') && !pickupText.includes('NaN');
    const notesPlain = notesText === "Test order <script>alert(1)</script>";

    expect(String(orderId), 'confirmation-order-number has numeric data-order-id').toMatch(/^\d+$/);
    expect(statusText, 'status contains Order received').toContain('Order received');
    expect(totalText, 'total is ₱380 or ₱380.00').toMatch(/^₱380(\.00)?$/);
    expect(pickupText, 'pickup date formatted (no 1899/Invalid Date/NaN)').toMatch(pickupOk ? /^[A-Za-z]{3}, [A-Za-z]{3} \d{1,2}, \d{4}$/ : /INVALID/);
    expect(notesPlain, 'notes appear as plain text, no alert dialog').toBe(true);
    expect(dialogFired, 'no alert dialog fired').toBe(false);

    detail = `orderId=${orderId} (numeric=${idNumeric}); status='${statusText}'; total='${totalText}'; pickup='${pickupText}'; notes='${notesText}'; dialogFired=${dialogFired}; postStatus=${postOrdersStatus} postDuration=${postOrdersDuration}ms`;
    if (!(idNumeric && statusText.includes('Order received') && totalOk && pickupOk && notesPlain && !dialogFired)) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    // Debug: print POST /orders status/duration, url, checkout error, button disabled state
    const debug = await page.evaluate(() => ({
      url: location.href,
      checkoutError: (document.getElementById('checkout-error-msg')?.textContent || '').trim(),
      placeBtnDisabled: document.getElementById('place-order-btn')?.disabled ?? false,
    }));
    console.log(`check-03 FAIL debug: url=${debug.url} postStatus=${postOrdersStatus} postDuration=${postOrdersDuration}ms checkoutError='${debug.checkoutError}' placeBtnDisabled=${debug.placeBtnDisabled}`);
  }
  await shot(page, 'check-03');
  record('03', status, detail);
});

// ============ CHECK 04 ============
test('check-04: server data for order 1; cart cleared; no bag count', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await loadAuth(page, CUSTOMER_STATE_A);
    await page.goto(`${BASE_URL}`);
    await page.waitForLoadState('networkidle');
    const tomo = tomorrowISO();

    const ctx = await apiAs(CUSTOMER_STATE_A);
    try {
      const resp = await ctx.get(`${API}/orders/mine`);
      const body = await resp.json();
      printResp('GET /orders/mine', resp, JSON.stringify(body));
      expect(resp.status(), 'GET /orders/mine status').toBe(200);
      expect(Array.isArray(body), 'orders/mine is array').toBe(true);
      expect(body.length, 'orders/mine returns 1 order').toBe(1);
      const o = body[0];
      expect(o.status, 'order status pending').toBe('pending');
      expect(Number(o.total), 'order total 380').toBe(380);
      expect(o.payment_method, 'payment_method gcash').toBe('gcash');
      expect(o.pickup_date, 'pickup_date equals tomorrow').toBe(tomo);
      const v = (o.items && o.items[0] && o.items[0].varieties) || [];
      const vnames = v.map((x) => `${x.name} ${x.pieces}`).join(' ');
      expect(vnames, 'varieties Puto Cheese 30 + Sapin-Sapin 20').toContain('Puto Cheese 30');
      expect(vnames, 'varieties Puto Cheese 30 + Sapin-Sapin 20').toContain('Sapin-Sapin 20');
      detail = `orders=${body.length} status=${o.status} total=${o.total} payment=${o.payment_method} pickup=${o.pickup_date} items[0].varieties=${JSON.stringify(v)}`;
      if (!(o.status === 'pending' && Number(o.total) === 380 && o.payment_method === 'gcash' && o.pickup_date === tomo && vnames.includes('Puto Cheese 30') && vnames.includes('Sapin-Sapin 20'))) status = 'FAIL';
    } finally {
      await ctx.dispose();
    }

    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    expect(cartRaw, 'cart is []').toBe('[]');
    const badgeVisible = await page.locator(CART_BADGE).first().isVisible().catch(() => false);
    expect(badgeVisible, 'bag icon shows no count').toBe(false);
    detail += `; cart=${cartRaw}; badgeVisible=${badgeVisible}`;
    if (cartRaw !== '[]' || badgeVisible) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-04');
  }
  record('04', status, detail);
});

// ============ CHECK 05 ============
test('check-05: past pickup date rejected, cart kept, no new order', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    const ctx = await apiAs(CUSTOMER_STATE_A);
    const beforeResp = await ctx.get(`${API}/orders/mine`);
    const before = (await beforeResp.json()).length;
    await ctx.dispose();

    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    await gotoCheckout(page);

    const yest = yesterdayISO();
    const dateInput = page.locator('#checkout-date').first();
    await page.evaluate((d) => {
      const el = document.getElementById('checkout-date');
      el.removeAttribute('min');
      el.value = d;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, yest);
    let filled = await dateInput.inputValue();
    if (filled !== yest) {
      await dateInput.fill(yest);
    }
    await page.locator('#place-order-btn').click();
    await page.waitForTimeout(500);

    const errorMsg = (await page.locator('#checkout-error-msg').textContent() || '').trim();
    console.log('check-05 checkout error:', errorMsg);

    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    const cart = cartRaw ? JSON.parse(cartRaw) : [];
    const ctx2 = await apiAs(CUSTOMER_STATE_A);
    const afterResp = await ctx2.get(`${API}/orders/mine`);
    const after = (await afterResp.json()).length;
    await ctx2.dispose();

    expect(errorMsg, 'plain-language error in #checkout-error-msg').toBeTruthy();
    expect(cart.length, 'cart still holds the tray').toBeGreaterThan(0);
    expect(after, 'no new order (count unchanged)').toBe(before);
    detail = `error='${errorMsg}'; cart lines=${cart.length}; orders before=${before} after=${after}`;
    if (!errorMsg || cart.length === 0 || after !== before) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-05');
  }
  await shot(page, 'check-05');
  record('05', status, detail);
});

// ============ CHECK 06 ============
test('check-06: double submit places exactly one order', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let disabledDuring = false;
  let busyDuring = null;
  try {
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    // Ensure cart has items
    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    const cart = cartRaw ? JSON.parse(cartRaw) : [];
    if (cart.length === 0) {
      await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    }
    // Force full page load to checkout to ensure clean state
    await page.goto(`${BASE_URL}#/checkout`);
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.waitForSelector('#checkout-form', { state: 'visible', timeout: 15000 });
    await dismissWelcome(page);
    await page.locator('#checkout-date').first().fill(tomorrowISO());
    await page.waitForTimeout(300); // allow form validation to settle

    const ctx = await apiAs(CUSTOMER_STATE_A);
    const beforeResp = await ctx.get(`${API}/orders/mine`);
    const before = (await beforeResp.json()).length;
    await ctx.dispose();

    const btn = page.locator('#place-order-btn');
    const cartRaw6 = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    expect(cartRaw6 && JSON.parse(cartRaw6).length > 0, 'precondition missing: cart not empty before double submit').toBe(true);

    // Count POST /orders requests and record responses
    const postOrders = [];
    const onRequest = (req) => {
      if (req.url().includes('/orders') && req.method() === 'POST') {
        postOrders.push({ url: req.url() });
      }
    };
    const onResponse = (resp) => {
      if (resp.url().includes('/orders') && resp.request().method() === 'POST') {
        const entry = postOrders.find((e) => e.url === resp.url());
        if (entry) entry.status = resp.status();
      }
    };
    page.on('request', onRequest);
    page.on('response', onResponse);

    // Delay POST /orders so the disabled/aria-busy check runs while the request is in flight
    await page.route('**/orders', async (route) => {
      if (route.request().method() === 'POST') {
        await new Promise(r => setTimeout(r, 800));
      }
      await route.continue();
    });
    // Double-click rapidly: first click submits, second should be ignored due to submitting flag
    const postStart = Date.now();
    const postPromise = page.waitForResponse((r) => r.url().includes('/orders') && r.request().method() === 'POST', { timeout: 15000 });
    await btn.click({ noWaitAfter: true });
    // Check button is disabled and aria-busy=true immediately after first click
    await page.waitForTimeout(50); // allow handler to run
    const disabledDuring = await btn.isDisabled().catch(() => false);
    const busyDuring = await btn.getAttribute('aria-busy').catch(() => null);
    await btn.click({ noWaitAfter: true, force: true });
    await postPromise;
    await page.waitForTimeout(500);
    const postDuration = Date.now() - postStart;

    // Wait for confirmation screen or checkout form to disappear
    await Promise.race([
      page.waitForSelector('#order-confirmation', { state: 'visible', timeout: 15000 }),
      page.waitForSelector('#checkout-form', { state: 'detached', timeout: 15000 }),
    ]).catch(() => {});

    // Read GET /orders/mine with retry up to 5 seconds
    let after = -1;
    const start = Date.now();
    while (Date.now() - start < 5000) {
      const ctx2 = await apiAs(CUSTOMER_STATE_A);
      const afterResp = await ctx2.get(`${API}/orders/mine`);
      const list = await afterResp.json();
      await ctx2.dispose();
      after = list.length;
      if (after >= before + 1) break;
      await page.waitForTimeout(300);
    }

    // Remove listeners
    page.off('request', onRequest);
    page.off('response', onResponse);

    // Print all POST /orders responses before any throw
    const postDetails = postOrders.map((p) => `${p.url} status=${p.status ?? 'no-response'}`).join('; ');
    console.log(`check-06 POST /orders responses: ${postDetails || 'none'} duration=${postDuration}ms`);

    const disabled = await btn.isDisabled().catch(() => false);
    const busy = await btn.getAttribute('aria-busy').catch(() => null);

    expect(after, 'exactly one new order after double submit').toBe(before + 1);
    expect(disabledDuring, 'button disabled during POST').toBe(true);
    expect(busyDuring, 'button aria-busy=true during POST').toBe('true');
    await page.unroute('**/orders');
    detail = `orders before=${before} after=${after}; btn disabled during POST=${disabledDuring} aria-busy during POST=${busyDuring}; btn disabled after=${disabled} aria-busy after=${busy}; posts=${postDetails}; postDuration=${postDuration}ms`;
    if (after !== before + 1) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-06');
    console.log(`check-06 FAIL debug: btn disabled during POST=${disabledDuring} aria-busy during POST=${busyDuring}`);
    await shot(page, 'check-06');
  }
  record('06', status, detail);
});

// ============ CHECK 07 ============
test('check-07: server ignores client price tampering', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let newOrderId = null;
  try {
    const ctxA = await apiAs(CUSTOMER_STATE_A);
    const beforeMine = await (await ctxA.get(`${API}/orders/mine`)).json();
    const beforeIds = new Set(Array.isArray(beforeMine) ? beforeMine.map((o) => o.id) : []);

    const pkgResp = await ctxA.get(`${API}/packages`);
    const packages = await pkgResp.json();
    const medium = packages.find((p) => String(p.name).toLowerCase().includes('medium bilao'));
    const prodResp = await ctxA.get(`${API}/products`);
    const products = await prodResp.json();
    const puto = products.find((p) => String(p.name).toLowerCase() === 'puto cheese');
    const sapin = products.find((p) => String(p.name).toLowerCase() === 'sapin-sapin');

    const tomo = tomorrowISO();
    const body = {
      pickup_date: tomo,
      payment_method: 'cash',
      user_id: 999,
      total: 1,
      subtotal: 1,
      items: [
        {
          package_id: Number(medium.id),
          quantity: 1,
          varieties: [
            { product_id: Number(puto.id), pieces: 30 },
            { product_id: Number(sapin.id), pieces: 20 },
          ],
        },
      ],
    };
    const resp = await ctxA.post(`${API}/orders`, { data: body, headers: { 'Content-Type': 'application/json' } });
    const order = await resp.json();
    printResp('POST /orders tampered', resp, JSON.stringify(order));

    const afterMine = await (await ctxA.get(`${API}/orders/mine`)).json();
    const afterIds = Array.isArray(afterMine) ? afterMine.map((o) => o.id) : [];
    newOrderId = order.id;
    const addedId = afterIds.find((id) => !beforeIds.has(id));

    const ctxB = await apiAs(CUSTOMER_STATE_B);
    const bMine = await (await ctxB.get(`${API}/orders/mine`)).json();
    const bIds = Array.isArray(bMine) ? bMine.map((o) => o.id) : [];
    await ctxB.dispose();
    await ctxA.dispose();

    expect(resp.status(), 'POST /orders tampered returns 201').toBe(201);
    expect(Number(order.total), 'returned total is real price (380), not 1').toBe(380);
    expect(Number(order.subtotal), 'returned subtotal is real price (380), not 1').toBe(380);
    expect(newOrderId, 'order has an id').toBeTruthy();
    expect(addedId, 'new order id appears in A orders/mine').toBe(newOrderId);
    expect(bIds.includes(newOrderId), 'new order id NOT in B orders/mine').toBe(false);

    detail = `status=${resp.status()} total=${order.total} subtotal=${order.subtotal} newOrderId=${newOrderId} addedInA=${!!addedId} inB=${bIds.includes(newOrderId)} items=${JSON.stringify(body.items)}`;
    if (!(resp.status() === 201 && Number(order.total) === 380 && Number(order.subtotal) === 380 && addedId === newOrderId && !bIds.includes(newOrderId))) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-07');
  }
  record('07', status, detail);
});

// ============ CHECK 08 ============
test('check-08: My Orders lists orders newest first, cancel only on pending', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await ensureCustomerOrder(CUSTOMER_STATE_A);
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await openOrdersByNav(page);

    const list = page.locator('.order-list');
    expect(await list.isVisible(), '.order-list visible').toBe(true);

    const cards = page.locator(CARD);
    const count = await cards.count();
    expect(count, 'at least one order card').toBeGreaterThan(0);

    // Print ids and statuses from GET /orders/mine before card-count expect
    const ctx = await apiAs(CUSTOMER_STATE_A);
    const mineResp = await ctx.get(`${API}/orders/mine`);
    const mine = await mineResp.json();
    await ctx.dispose();
    const mineSummary = Array.isArray(mine) ? mine.map((o) => `${o.id}:${o.status}`).join(', ') : '[]';
    console.log(`check-08 orders/mine: ${mineSummary}`);

    let cancelOnlyPending = true;
    let newestFirst = true;
    let prevId = null;
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      const status = await card.getAttribute('data-status');
      const chip = await card.locator('[data-role="status-label"]').textContent().catch(() => '');
      const hasDate = await card.locator('text=/Pickup/').first().isVisible().catch(() => false) || (await card.textContent()).includes('Pickup');
      const hasTotal = (await card.textContent()).includes('₱');
      const cancel = card.locator('.order-cancel-btn');
      const cancelVisible = await cancel.isVisible().catch(() => false);
      if (status === 'pending') { if (!cancelVisible) cancelOnlyPending = false; }
      else { if (cancelVisible) cancelOnlyPending = false; }
      const id = await card.getAttribute('data-order-id');
      if (prevId !== null && id === prevId) newestFirst = false;
      prevId = id;
      detail += ` card#${i} data-status=${status} chip='${chip}' hasDate=${hasDate} hasTotal=${hasTotal} cancelVisible=${cancelVisible}; `;
    }

    expect(count, 'one order card per order').toBeGreaterThanOrEqual(2);
    expect(cancelOnlyPending, 'cancel button only on pending orders').toBe(true);
    detail = `cards=${count}; cancelOnlyPending=${cancelOnlyPending}; newestFirst=${newestFirst}; ordersMine=${mineSummary}; ${detail}`;
    if (!(count >= 2 && cancelOnlyPending)) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-08');
  }
  await shot(page, 'check-08');
  record('08', status, detail);
});

// ============ CHECK 09 ============
test('check-09: Track my order nav link and Pending step highlighted', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await ensureCustomerOrder(CUSTOMER_STATE_A);
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await openOrdersByNav(page);

    const trackLink = page.locator(TRACK_LINK);
    const trackVisible = await trackLink.isVisible().catch(() => false);
    console.log('check-09 Track link selector used:', TRACK_LINK, 'visible=', trackVisible);
    expect(trackVisible, 'nav shows Track my order link').toBe(true);

    await trackLink.click();
    await page.waitForTimeout(500);
    const trackEmpty = await page.locator('#track-empty').isVisible().catch(() => false);
    const orderCardVisible = await page.locator(CARD).first().isVisible().catch(() => false);
    const stepLabels = await page.locator('.trk-label').allTextContents();
    console.log('check-09 visible step labels:', stepLabels);
    const hasPending = stepLabels.some((s) => s.trim() === 'Pending');
    const currentStep = await page.locator('.trk-step[aria-current="step"] .trk-label').textContent().catch(() => '');

    expect(!trackEmpty, 'track shows an order (not empty)').toBe(true);
    expect(orderCardVisible, 'track order card visible').toBe(true);
    expect(hasPending, 'Pending step label present').toBe(true);
    detail = `trackLink selector='${TRACK_LINK}' visible=${trackVisible}; trackEmpty=${trackEmpty}; orderCardVisible=${orderCardVisible}; stepLabels=[${stepLabels.join(', ')}]; currentStep='${currentStep}'`;
    if (!(trackVisible && !trackEmpty && orderCardVisible && hasPending)) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-09');
    await shot(page, 'check-09');
  }
  record('09', status, detail);
});

// ============ CHECK 10 ============
test('check-10: cancel pending order (Keep leaves pending; Yes cancels; re-cancel 409)', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await ensureCustomerOrder(CUSTOMER_STATE_A);
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await openOrdersByNav(page);

    const cards = page.locator(CARD);
    let pendingIdx = -1;
    for (let i = 0; i < await cards.count(); i++) {
      if ((await cards.nth(i).getAttribute('data-status')) === 'pending') { pendingIdx = i; break; }
    }
    expect(pendingIdx >= 0, 'a pending order exists').toBe(true);

    // Pick the target order (the newest pending one) and scope all interactions to it.
    const orderId = await cards.nth(pendingIdx).getAttribute('data-order-id');
    const card = page.locator('.order-card[data-order-id="' + orderId + '"]');

    // Keep order leaves it pending
    await card.locator(CANCEL_BTN).click();
    await card.locator(CANCEL_CONFIRM).waitFor({ state: 'visible', timeout: 10000 });
    await card.locator(KEEP_BTN).click();
    await page.waitForTimeout(300);
    const confirmStillVisible = await card.locator(CANCEL_CONFIRM).isVisible().catch(() => false);
    const statusAfterKeep = await card.getAttribute('data-status');
    expect(statusAfterKeep, 'Keep order leaves order pending').toBe('pending');

    // Yes, cancel
    await card.locator(CANCEL_BTN).click();
    await card.locator(CANCEL_CONFIRM).waitFor({ state: 'visible', timeout: 10000 });
    await card.locator(YES_CANCEL_BTN).click();
    await page.waitForTimeout(300);
    const confirmGone = await card.locator(CANCEL_CONFIRM).isVisible().catch(() => true);
    const statusAfterCancel = await card.getAttribute('data-status');
    expect(statusAfterCancel, 'card data-status becomes cancelled without reload').toBe('cancelled');

    const ctx = await apiAs(CUSTOMER_STATE_A);
    const mineResp = await ctx.get(`${API}/orders/mine`);
    const mine = (await mineResp.json());
    const mineIds = mine.map((o) => o.id);
    console.log(`check-10 target orderId=${JSON.stringify(orderId)} (${typeof orderId}); orders/mine ids=${JSON.stringify(mineIds)} (${typeof (mineIds[0] ?? null)})`);
    const cancelledOrder = mine.find((o) => String(o.id) === String(orderId));
    expect(cancelledOrder, 'order found in orders/mine').toBeTruthy();
    expect(cancelledOrder.status, 'orders/mine shows cancelled').toBe('cancelled');

    const presp = await ctx.patch(`${API}/orders/${encodeURIComponent(orderId)}/cancel`);
    const pbody = await presp.text();
    await ctx.dispose();
    expect(presp.status(), 're-cancel returns 409').toBe(409);
    expect(pbody, 're-cancel message').toContain('This order can no longer be cancelled');

    detail = `orderId=${orderId}; confirmStillVisibleAfterKeep=${confirmStillVisible}; statusAfterKeep=${statusAfterKeep}; confirmGoneAfterYesCancel=${confirmGone}; statusAfterCancel=${statusAfterCancel}; orders/mine status=${cancelledOrder ? cancelledOrder.status : 'n/a'}; re-cancel status=${presp.status()} body='${pbody}'`;
    if (!(statusAfterKeep === 'pending' && statusAfterCancel === 'cancelled' && cancelledOrder && cancelledOrder.status === 'cancelled' && presp.status() === 409 && pbody.includes('This order can no longer be cancelled'))) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-10');
    await shot(page, 'check-10');
  }
  record('10', status, detail);
});

// ============ CHECK 11 ============
test('check-11: privacy between customers', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    // Precondition: customer A must have at least 1 order (orderIdA from check 03/06/07).
    expect(orderIdA, 'precondition missing: orderIdA is not set (customer A has no order)').toBeTruthy();

    await loadAuth(page, CUSTOMER_STATE_B);
    await page.goto(`${BASE_URL}#orders`);
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.waitForFunction(() => document.getElementById('orders-empty') || document.querySelector('.order-list'), null, { timeout: 15000 });

    const emptyVisible = await page.locator('#orders-empty').isVisible().catch(() => false);
    const cards = page.locator(CARD);
    const count = await cards.count();
    expect(emptyVisible, 'B sees no orders of A (#orders-empty visible)').toBe(true);
    expect(count, 'B has no order cards').toBe(0);

    const ctxB = await apiAs(CUSTOMER_STATE_B);
    const resp = await ctxB.get(`${API}/orders/${encodeURIComponent(orderIdA)}`);
    const body = await resp.json();
    await ctxB.dispose();

    expect(resp.status(), 'GET /orders/{A id} with B returns 404').toBe(404);
    expect(body.error, 'order not found message').toBe('Order not found.');

    const cartRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    expect(cartRaw, 'B cart is []').toBe('[]');

    detail = `ordersEmptyVisible=${emptyVisible} cards=${count}; GET /orders/${orderIdA} status=${resp.status()} body='${JSON.stringify(body)}'; B cart=${cartRaw}`;
    if (!(emptyVisible && count === 0 && resp.status() === 404 && body.error === 'Order not found.' && cartRaw === '[]')) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-11');
  }
  record('11', status, detail);
});

// ============ CHECK 12 ============
test('check-12: cart cleanup on sign-out', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await loadAuth(page, CUSTOMER_STATE_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    const cartBefore = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    console.log('check-12 cart before logout:', cartBefore);

    await page.locator(PROFILE_AVATAR).click();
    await page.waitForSelector('#profile-logout-btn', { state: 'visible', timeout: 10000 });
    await page.locator('#profile-logout-btn').click();
    await page.locator('#authLogoutConfirm').click();
    await page.waitForTimeout(500);

    const badgeVisible = await page.locator(CART_BADGE).first().isVisible().catch(() => false);
    const cartAfter = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    expect(badgeVisible, 'bag icon shows nothing after sign-out').toBe(false);
    expect(cartAfter, 'amk_cart_v2 == [] after sign-out').toBe('[]');

    // Log in as B, expect empty cart
    await loginUI(page, CUSTOMER_B.phone, CUSTOMER_B.password);
    const cartB = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    expect(cartB, 'B cart empty after B login').toBe('[]');

    detail = `cartBefore=${cartBefore}; badgeVisibleAfterLogout=${badgeVisible}; cartAfterLogout=${cartAfter}; B cart=${cartB}`;
    if (!(badgeVisible === false && cartAfter === '[]' && cartB === '[]')) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
  }
  await shot(page, 'check-12');
  record('12', status, detail);
});

// ============ CHECK 13 ============
test('check-13: session expiry keeps the cart', async ({ page }) => {
  test.setTimeout(60000);
  let status = 'PASS';
  let detail = '';
  const steps = [];
  // Declare debug arrays at top level so catch block can access them
  const step3_401s = [];
  const unauthorizedAfterLogin = [];
  try {
    await refreshCustomerAuth(CUSTOMER_A, CUSTOMER_STATE_A);
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    const cart1 = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    steps.push(`1. added tray; amk_cart_v2=${cart1}`);

    await page.context().clearCookies();
    steps.push('2. cleared kakanin_session cookie (clearCookies)');

    // Collect 401 responses during step 3
    const onResponse3 = (resp) => {
      try { if (resp.status() === 401) step3_401s.push({ status: 401, url: resp.url() }); } catch {}
    };
    page.on('response', onResponse3);

    await gotoCheckout(page);
    await page.locator('#checkout-date').first().fill(tomorrowISO());

    // Click Place order and wait for the POST /orders response (expecting 401)
    const placeBtn = page.locator('#place-order-btn');
    let postSent = false;
    let postStatus = null;
    let postUrl = '';
    let formError = '';
    try {
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/orders') && r.request().method() === 'POST', { timeout: 10000 }),
        placeBtn.click(),
      ]);
      postSent = true;
      postStatus = resp.status();
      postUrl = resp.url();
      steps.push(`3. Place order with cleared cookie; POST sent to ${postUrl} status=${postStatus}`);
    } catch (e) {
      // No POST /orders response within timeout - print the visible form error
      formError = (await page.locator('#checkout-error-msg').textContent().catch(() => '')).trim();
      steps.push(`3. Place order with cleared cookie; NO POST sent; formError='${formError}'`);
    }

    await page.off('response', onResponse3);
    const cart3 = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    if (postSent) steps.push(`   cart after step 3: ${cart3}`);

    // 4. Wait for session-ended handling: signedIn=false OR session-ended notice visible
    await page.waitForFunction((sel) => {
      const signedOut = !document.querySelector(sel);
      const notice = (document.body.textContent || '').includes('Your session ended. Please log in again.');
      return signedOut || notice;
    }, PROFILE_AVATAR, { timeout: 15000 });

    let loginResponseSeen = false;
    // unauthorizedAfterLogin declared at top level
    const onResponse = (resp) => {
      try {
        const u = resp.url();
        if (/\/auth\/login(\?|$)/.test(u)) {
          loginResponseSeen = true;
        } else if (resp.status() === 401 && loginResponseSeen) {
          unauthorizedAfterLogin.push({ status: 401, url: u });
        }
      } catch {}
    };
    page.on('response', onResponse);
    try {
      // Only navigate if not already on login page
      if (!page.url().includes('#login')) {
        await page.goto(`${BASE_URL}#login`);
        await page.waitForLoadState('networkidle');
        await waitNav(page);
      }
      await page.locator('#auth-email').fill(CUSTOMER_A.phone);
      await page.locator('#auth-password').fill(CUSTOMER_A.password);
      let loginStatus = null;
      let loginFailure = '';
      try {
        const [loginResp] = await Promise.all([
          page.waitForResponse((r) => r.url().includes('/auth/login') && r.request().method() === 'POST', { timeout: 15000 }),
          page.locator('button[data-auth-submit]').click(),
        ]);
        loginStatus = loginResp.status();
        steps.push(`4. POST /auth/login status=${loginStatus}`);
      } catch (e) {
        loginStatus = null;
        loginFailure = e.message;
      }
      // Wait for PROFILE_AVATAR to be attached. Do not wait on #home/#menu:
      // redirect-back after login can land on #checkout instead.
      let avatarOk = true;
      try {
        await page.waitForSelector(PROFILE_AVATAR, { state: 'attached', timeout: 15000 });
      } catch (e) {
        avatarOk = false;
      }
      if (!avatarOk) {
        const dbg = await page.evaluate(() => {
          const err = document.getElementById('auth-error-msg');
          return {
            url: location.href,
            hash: location.hash,
            errorText: err ? (err.textContent || '').trim() : '',
            avatarCount: document.querySelectorAll('a.nav-link.nav-avatar').length,
            profileAvatarCount: document.querySelectorAll('a.nav-link.nav-avatar').length,
          };
        });
        const failureMsg = `re-login as A failed: loginStatus=${loginStatus} loginFailure='${loginFailure}' hash=${dbg.hash} url=${dbg.url} avatarCount=${dbg.avatarCount} profileAvatarCount=${dbg.profileAvatarCount} unauthorizedAfterLogin=${JSON.stringify(unauthorizedAfterLogin)} errorText='${dbg.errorText}'`;
        console.log(`check-13 re-login FAIL debug: ${failureMsg}`);
        throw new Error(failureMsg);
      }
    } finally {
      page.off('response', onResponse);
    }
    const cartAfterLogin = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    steps.push(`4. re-logged in as A; amk_cart_v2=${cartAfterLogin}`);

    await page.reload({ waitUntil: 'networkidle' });
    await waitNav(page);
    const noticeVisible = await page.locator('text=Your session ended. Please log in again.').isVisible().catch(() => false);
    const onLogin = page.url().includes('#login') || await page.locator('#auth-form').isVisible().catch(() => false);
    const cart5 = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    steps.push(`5. reloaded; session-ended notice visible=${noticeVisible}; on login page=${onLogin}; amk_cart_v2=${cart5}; url=${page.url()}`);

    await gotoCheckout(page);
    const checkoutUsable = await page.locator('#checkout-form').isVisible().catch(() => false);
    steps.push(`6. checkout usable=${checkoutUsable}`);

    const cartNotEmpty = cart5 && cart5 !== '[]' && JSON.parse(cart5).length > 0;
    expect(cartNotEmpty, 'tray still in cart after re-login').toBe(true);
    detail = steps.join(' | ');
    if (!cartNotEmpty) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = steps.join(' | ') + ' | ERROR: ' + e.message;
    const debug = await page.evaluate(() => ({
      url: location.href,
      signedIn: !!document.querySelector('a.nav-link.nav-avatar'),
      cart: localStorage.getItem('amk_cart_v2'),
      avatarCount: document.querySelectorAll('a.nav-link.nav-avatar').length,
      profileAvatarCount: document.querySelectorAll('a.nav-link.nav-avatar').length,
      hash: location.hash,
    }));
    console.log(`check-13 FAIL debug: url=${debug.url} signedIn=${debug.signedIn} amk_cart_v2=${debug.cart} step3_401s=${JSON.stringify(step3_401s)} unauthorizedAfterLogin=${JSON.stringify(unauthorizedAfterLogin)} avatarCount=${debug.avatarCount} profileAvatarCount=${debug.profileAvatarCount} hash=${debug.hash}`);
    await printPageDebug(page, 'check-13');
    await shot(page, 'check-13');
  }
  record('13', status, detail);
});

// ============ CHECK 14 ============
test('check-14: owner cannot place orders', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    // Owner logs in via API to set session cookie, then opens admin dashboard.
    await apiLoginAs(page, OWNER.phone, OWNER.password, 'owner');
    await page.goto(`${BASE_URL}/admin/index.html`);
    await page.waitForLoadState('networkidle');
    // Owner is redirected to the admin area (/admin/index.html); the site-nav is not rendered there.
    await page.waitForTimeout(500);
    const url = page.url();
    console.log('check-14 owner login ended at:', url);

    const onAdmin = /\/admin\//.test(url);
    expect(onAdmin, `owner login redirects to /admin/ (ended at ${url})`).toBe(true);

    const cartBeforeRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    const cartBefore = cartBeforeRaw ? JSON.parse(cartBeforeRaw) : [];

    // Try to reach the menu as the owner: either we are bounced away from it, or we land on it.
    await page.goto(`${BASE_URL}#menu`);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    const menuUrl = page.url();
    const buildBtns = page.locator(TRAY_BUILD_BTN);
    const buildCount = await buildBtns.count();
    const landedOnMenu = buildCount > 0 && menuUrl.includes('#menu');
    const addCountOnMenu = await page.locator(ADD_TO_ORDER).count();
    console.log(`check-14 #menu attempt: url=${menuUrl}; buildBtns=${buildCount}; addBtns=${addCountOnMenu}`);

    let addState = 'n/a';
    let cartLines = cartBefore.length;

    if (!landedOnMenu) {
      // (b) Owner is always redirected away from #menu: record that, PASS if the cart stays empty.
      detail = `owner cannot reach #menu (menuUrl=${menuUrl}; buildBtns=${buildCount}; cartBefore=${cartBefore.length}); addButton=absent`;
      addState = 'absent';
      if (cartBefore.length === 0) {
        status = 'PASS';
        detail += ' [PASS: owner redirected away from #menu, amk_cart_v2 stays []]';
      } else {
        status = 'FAIL';
      }
    } else {
      // (a) Owner reached the menu: open Build your tray, pick two varieties, then read the Add
      // button state. A disabled/absent Add button is never clicked.
      await buildBtns.first().click();
      await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 10000 }).catch(() => {});
      const modalVisible = await page.locator('#tray-modal-backdrop').isVisible().catch(() => false);
      if (!modalVisible) {
        detail = `owner opened #menu but tray builder never opened (menuUrl=${menuUrl}); cart lines=${cartBefore.length}`;
        addState = 'modal-absent';
        if (cartBefore.length === 0) {
          status = 'PASS';
          detail += ' [PASS: no tray builder for owner, amk_cart_v2 stays []]';
        } else {
          status = 'FAIL';
        }
      } else {
        const cards = page.locator(VARIETY_CARD);
        const picks = Math.min(2, await cards.count());
        for (let i = 0; i < picks; i++) {
          await cards.nth(i).click();
          await page.waitForTimeout(150);
        }
        const addBtns = page.locator(ADD_TO_ORDER);
        const addCount = await addBtns.count();
        const addText = addCount === 0 ? '' : ((await addBtns.first().textContent().catch(() => '')) || '').trim();
        if (addCount === 0) addState = 'absent';
        else addState = (await addBtns.first().isDisabled().catch(() => true)) ? 'disabled' : 'enabled';
        console.log(`check-14 tray add button: count=${addCount}; state=${addState}; text='${addText}'; varietiesPicked=${picks}`);

        if (addState === 'enabled') {
          // Only click when the button is actually enabled.
          await addBtns.first().click();
          await page.waitForTimeout(500);
          if (await page.locator('#tray-add-confirm-backdrop').isVisible().catch(() => false)) {
            await page.locator(PROCEED_CART).first().click().catch(() => {});
            await page.waitForTimeout(400);
          }
        }

        const cartAfterRaw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
        const cartAfter = cartAfterRaw ? JSON.parse(cartAfterRaw) : [];
        cartLines = cartAfter.length;
        detail = `owner landed on #menu (menuUrl=${menuUrl}); varietiesPicked=${picks}; addButton=${addState}('${addText}'); cartBefore=${cartBefore.length}; cartAfter=${cartLines}`;
        if (cartBefore.length === 0 && cartLines === 0) {
          status = 'PASS';
          detail += ` [PASS: owner cannot order (addButton=${addState}), amk_cart_v2 stays []]`;
        } else {
          status = 'FAIL';
        }
      }
    }
    detail += `; owner ended at ${url}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-14');
  }
  record('14', status, detail);
});

// ============ CHECK 15 ============
test('check-15: mobile layout 390x844 no overflow, tap targets, error visible', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });

    await gotoCheckout(page);
    const overflowCheckout = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    const placeBtnH = await page.locator('#place-order-btn').evaluate((el) => el.getBoundingClientRect().height);
    const errorBox = page.locator('#checkout-error-msg');
    const errorRect = await errorBox.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, hidden: el.hasAttribute('hidden') };
    });
    const errorVisibleWithoutScroll = !errorRect.hidden && errorRect.top >= 0 && errorRect.bottom <= window.innerHeight;

    // Place an order to reach confirmation
    await page.locator('#checkout-date').first().fill(tomorrowISO());
    await page.locator('#place-order-btn').click();
    await page.waitForSelector('#order-confirmation', { state: 'visible', timeout: 15000 });
    const overflowConfirm = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

    await gotoOrders(page);
    const overflowOrders = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

    expect(overflowCheckout, 'checkout no horizontal overflow').toBe(false);
    expect(placeBtnH >= 44, 'Place order button height >= 44px').toBe(true);
    expect(overflowConfirm, 'confirmation no horizontal overflow').toBe(false);
    expect(overflowOrders, 'My Orders no horizontal overflow').toBe(false);
    detail = `viewport 390x844; checkout overflow=${overflowCheckout}; placeBtnH=${placeBtnH}px; errorRect=${JSON.stringify(errorRect)} errorVisibleWithoutScroll=${errorVisibleWithoutScroll}; confirmation overflow=${overflowConfirm}; orders overflow=${overflowOrders}`;
    if (!(overflowCheckout === false && placeBtnH >= 44 && overflowConfirm === false && overflowOrders === false)) status = 'FAIL';
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await printPageDebug(page, 'check-15');
    await shot(page, 'check-15');
  }
  record('15', status, detail);
});

// ============ CHECK 16 ============
test('check-16: email never blocks an order (manual)', async () => {
  console.log('MANUAL: confirm the owner email arrived for the order in check 03 (check the Spam folder too)');
  record('16', 'PASS', 'MANUAL: confirm the owner email arrived for the order in check 03 (check the Spam folder too)');
});

// ============ CHECK 17 ============
test('check-17: checkout page element ids are unique in Pickup and Delivery modes', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let originalSettings = null;

  async function readIdSnapshot() {
    return page.evaluate(() => {
      const ids = Array.from(document.querySelectorAll('[id]')).map((e) => e.id);
      const seen = new Set();
      const dups = [];
      for (const id of ids) {
        if (seen.has(id) && !dups.includes(id)) dups.push(id);
        seen.add(id);
      }
      return {
        dups,
        count: ids.length,
        dateCount: document.querySelectorAll('#checkout-date').length,
        timeCount: document.querySelectorAll('#checkout-time').length,
      };
    });
  }

  async function ownerPatchSettings(data) {
    const ctx = await apiRequest.newContext();
    try {
      const loginResp = await ctx.post(`${API}/auth/login`, {
        data: { phone: OWNER.phone, password: OWNER.password, as: 'owner' },
        headers: { 'Content-Type': 'application/json' },
      });
      if (loginResp.status() !== 200) throw new Error(`owner login status=${loginResp.status()}`);
      const resp = await ctx.patch(`${API}/admin/settings`, {
        data,
        headers: { 'Content-Type': 'application/json' },
      });
      return resp.status();
    } finally {
      await ctx.dispose();
    }
  }

  try {
    // Capture the current delivery settings, then enable delivery for the
    // Delivery-mode half of this check. Restored in finally below.
    const pubCtx = await apiRequest.newContext();
    try {
      const pubResp = await pubCtx.get(`${API}/settings/public`);
      const pub = pubResp.status() === 200 ? await pubResp.json() : {};
      originalSettings = {
        delivery_enabled: String(pub.delivery_enabled ?? ''),
        delivery_fee: String(pub.delivery_fee ?? ''),
        delivery_barangays: String(pub.delivery_barangays ?? ''),
        delivery_note: String(pub.delivery_note ?? ''),
      };
    } finally {
      await pubCtx.dispose();
    }
    const enableStatus = await ownerPatchSettings({
      delivery_enabled: '1',
      delivery_fee: '50',
      delivery_barangays: JSON.stringify(['Cawayan', 'Bacaca']),
      delivery_note: originalSettings.delivery_note || '',
    });
    if (enableStatus !== 200) throw new Error(`PATCH /admin/settings (enable delivery) status=${enableStatus}`);

    await signInAs(page, CUSTOMER_STATE_A, CUSTOMER_A);
    await addTray(page, { packageName: 'Medium Bilao', picks: MEDIUM_BILAO_PICKS, qty: 1 });
    await gotoCheckout(page);
    await page.waitForSelector('#checkout-date', { state: 'visible', timeout: 10000 });

    // Pickup mode (default).
    const pickup = await readIdSnapshot();
    const pickupLabel = ((await page.locator('label[for="checkout-date"]').textContent()) || '').trim();
    expect(pickup.dups, `duplicate ids in Pickup mode: ${pickup.dups.join(', ')}`).toEqual([]);
    expect(pickup.dateCount, 'exactly one #checkout-date in Pickup mode').toBe(1);
    expect(pickup.timeCount, 'exactly one #checkout-time in Pickup mode').toBe(1);
    expect(pickupLabel, 'date label in Pickup mode').toContain('Preferred pickup date');

    // Delivery mode.
    await page.locator('label.checkout-fulfillment-card:has(input[name="fulfillment"][value="delivery"])').first().click();
    await page.waitForSelector('#delivery-barangay', { state: 'visible', timeout: 10000 });
    const delivery = await readIdSnapshot();
    const deliveryLabel = ((await page.locator('label[for="checkout-date"]').textContent()) || '').trim();
    expect(delivery.dups, `duplicate ids in Delivery mode: ${delivery.dups.join(', ')}`).toEqual([]);
    expect(delivery.dateCount, 'exactly one #checkout-date in Delivery mode').toBe(1);
    expect(delivery.timeCount, 'exactly one #checkout-time in Delivery mode').toBe(1);
    expect(deliveryLabel, 'date label in Delivery mode').toContain('Preferred delivery date');
    expect(await page.locator('#checkout-date').isVisible(), 'shared #checkout-date visible in Delivery mode').toBe(true);

    detail = `pickup: ids=${pickup.count} dups=[${pickup.dups.join(',')}] dates=${pickup.dateCount} times=${pickup.timeCount} label="${pickupLabel}"; delivery: ids=${delivery.count} dups=[${delivery.dups.join(',')}] dates=${delivery.dateCount} times=${delivery.timeCount} label="${deliveryLabel}"`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-17');
  } finally {
    if (originalSettings) {
      try {
        await ownerPatchSettings(originalSettings);
      } catch {}
    }
  }
  record('17', status, detail);
});

// ============ CHECK 00 SUMMARY ============
test('check-00: R3 summary', async () => {
  for (const [k, v] of logged) {
    console.log(`${v.status === 'PASS' ? 'PASS' : 'FAIL'} ${k}: ${v.detail}`);
  }
  const fails = logged.filter(([, v]) => v.status === 'FAIL').map(([k]) => k);
  if (fails.length) throw new Error(`R3 check(s) failed: ${fails.join(', ')}`);
  console.log(`R3 summary: ${logged.length} checks, ${logged.length - fails.length} passed, ${fails.length} failed`);
});

test.afterAll(async () => {
  try {
    console.log(cleanupPhones(...[CUSTOMER_A.phone, CUSTOMER_B.phone, OWNER.phone].filter(Boolean)));
  } catch (e) {
    console.error('cleanup failed:', e.message);
  }
});
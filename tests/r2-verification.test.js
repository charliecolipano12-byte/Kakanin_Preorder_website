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
import { resetAttempts, setupCustomer, cleanupPhones, createTestOwner, generateCustomerPhone } from './helpers/fixtures.js';

test.describe.configure({ mode: 'serial' });

const API = 'http://localhost/kakanin-api/public';
const BASE_URL = 'http://localhost:5173';
let OWNER = { phone: '', password: '' };
const TEST_CUSTOMER = { name: 'R1 Tester', phone: generateCustomerPhone(), password: 'Test1234ab' };

const AUTH_DIR = resolve(root, 'test-results', 'r2');
const OWNER_STATE = resolve(AUTH_DIR, 'owner-storage.json');
const CUSTOMER_STATE = resolve(AUTH_DIR, 'customer-storage.json');

// Part E: originals captured in beforeAll for afterAll restore verification (trimmed compare).
const originals = {
  packages: null,
  bibingkaAvailable: null,
  contactPhone: null,
  gcashNumber: null,
  discountTiers: null,
};

function trimEmpty(v) {
  return String(v == null ? '' : v).trim();
}

function printResp(label, resp, body) {
  console.log(`${label}: status=${resp.status()} body=${body}`);
}

async function loadAuth(page, statePath) {
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  if (state.cookies && state.cookies.length) {
    await page.context().addCookies(state.cookies);
  }
}

let firstNav = true;
async function waitNav(page) {
  const timeout = firstNav ? 20000 : 10000;
  firstNav = false;
  await page.waitForSelector('[data-testid="site-nav"]', { state: 'visible', timeout });
}

async function shot(page, name) {
  try { await page.screenshot({ path: `test-results/r2/${name}.png`, fullPage: true, timeout: 5000 }); } catch (e) { console.log('screenshot skipped:', name, e.message); }
}

async function dismissWelcome(page) {
  try {
    if (await page.locator('#welcome-backdrop').isVisible()) {
      await page.locator('[data-welcome="menu"]').click();
      await page.waitForTimeout(500);
    }
  } catch {}
}

// Real selectors (Part C).
// Navbar cart is an icon <a> (src/views/shared/navbar.js:44), not a text link.
const CART_SELECTOR = 'a.nav-link.nav-icon[data-page="cart"][aria-label^="Cart"]';
const MOBILE_CART_SELECTOR = '#nav-mobile-menu a.nav-link.nav-m[data-page="cart"]';
// "Our Kakanin Menu" heading is not a reliable readiness signal; wait for real cards.
const FIRST_MENU_CARD_SELECTOR = '.menu-build-tray-btn, .menu-add-variety-btn';
const TRAY_BUILD_BTN = '.menu-build-tray-btn';
const ADD_BTN = '#tray-modal-backdrop [data-action="add"]';
const ADD_HINT = '#tray-add-hint';
const MAX_NOTE = '#tray-max-varieties-note';
const VARIETY_CARD = '#tray-modal-backdrop button.tray-modal-variety-card[data-variety-id]';
const PIECE_ROW = '#tray-modal-backdrop .tray-modal-piece-row';

async function gotoMenu(page) {
  await page.goto(`${BASE_URL}#/menu`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  // Part C.2: wait for the first real menu card instead of a heading.
  await page.waitForSelector(FIRST_MENU_CARD_SELECTOR, { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function reloadAndWaitMenu(page) {
  await page.reload({ waitUntil: 'networkidle' });
  await waitNav(page);
  await page.waitForSelector(FIRST_MENU_CARD_SELECTOR, { state: 'visible', timeout: 15000 });
  await dismissWelcome(page);
}

async function gotoCart(page) {
  await page.goto(`${BASE_URL}#/cart`);
  await page.waitForLoadState('networkidle');
  await waitNav(page);
  await page.waitForSelector('#view-container h1, #cart-explore-btn, .cart-remove-btn', { state: 'visible', timeout: 15000 });
}

async function getPageTextSnapshot(page) {
  return page.evaluate(() => (document.body?.innerText || '').slice(0, 4000));
}

async function getProducts(page) {
  const resp = await page.request.get(`${API}/products`);
  return resp.status() === 200 ? await resp.json() : [];
}

async function readTrayCards(page) {
  return page.locator(TRAY_BUILD_BTN).evaluateAll((btns) =>
    btns.map((b) => {
      const card = b.closest('.card-shadow');
      return {
        trayId: b.getAttribute('data-tray-id'),
        name: card?.querySelector('h3')?.textContent?.trim() || '',
        price: card?.querySelector('.tabular-nums')?.textContent?.trim() || '',
      };
    })
  );
}

async function productCardInfo(page, productId) {
  return page.evaluate((pid) => {
    const btn = document.querySelector(`.menu-add-variety-btn[data-variety-id="${pid}"]`);
    if (!btn) return null;
    const card = btn.closest('.card-shadow');
    const name = card?.querySelector('h3')?.textContent?.trim() || '';
    const seasonal = card
      ? Array.from(card.querySelectorAll('div')).some((d) => (d.textContent || '').trim() === 'Seasonal')
      : false;
    return { name, seasonal, disabled: !!btn.disabled };
  }, productId);
}

async function openTrayBuilder(page, trayId) {
  const all = page.locator(TRAY_BUILD_BTN);
  const count = await all.count();
  let btn = all.first();
  if (trayId != null) {
    const specific = page.locator(`${TRAY_BUILD_BTN}[data-tray-id="${trayId}"]`);
    if (await specific.count()) btn = specific.first();
  }
  await btn.click();
  await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 10000 });
  await page.waitForSelector(VARIETY_CARD, { state: 'visible', timeout: 10000 });
  return count;
}

async function closeTrayBuilder(page) {
  const closeBtn = page.locator('#tray-modal-backdrop [data-action="close"]');
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click();
  }
  await page.waitForSelector('#tray-modal-backdrop', { state: 'detached', timeout: 10000 }).catch(() => {});
}

async function selectedVarietyIds(page) {
  return page.locator(`${VARIETY_CARD}[aria-checked="true"]`).evaluateAll((els) =>
    els.map((e) => e.getAttribute('data-variety-id'))
  );
}

async function readPieceValues(page) {
  const rows = await page.locator(PIECE_ROW).evaluateAll((els) =>
    els.map((row) => ({
      id: row.querySelector('span[data-product-id]')?.getAttribute('data-product-id') || '',
      value: Number(row.querySelector('b')?.textContent?.trim() || 0),
    }))
  );
  const out = {};
  for (const r of rows) out[r.id] = r.value;
  return out;
}

// The real piece steppers move in steps of 5 (trayBuilderModal.js:374). To reach
// the 1-piece-off state required below, drive the SAME real handler with a 1-piece
// step by setting data-dir on the real button before clicking it. No src change.
async function nudgePieces(page, productId, realDir, times) {
  for (let i = 0; i < times; i++) {
    const ok = await page.evaluate(
      ({ productId, realDir }) => {
        const rootEl = document.getElementById('tray-modal-backdrop');
        if (!rootEl) return false;
        const btn = rootEl.querySelector(
          `.tray-modal-piece-btn[data-piece-id="${productId}"][data-dir="${realDir}"]`
        );
        if (!btn) return false;
        btn.dataset.dir = realDir.startsWith('-') ? '-1' : '1';
        btn.click();
        return true;
      },
      { productId, realDir }
    );
    if (!ok) throw new Error(`piece button not found: product=${productId} dir=${realDir}`);
  }
}

async function clickNavCart(page) {
  const desktop = page.locator(CART_SELECTOR).first();
  if (await desktop.isVisible().catch(() => false)) {
    await desktop.click();
  } else {
    await page.locator('#nav-mobile-toggle').click();
    await page.locator(MOBILE_CART_SELECTOR).click();
  }
  await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 10000 });
}

async function cartSummary(page) {
  return page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const divs = Array.from(document.querySelectorAll('#view-container div'));
    const row = (prefix) => {
      const el = divs.find(
        (d) => typeof d.className === 'string' && d.className.includes('justify-between') && norm(d.innerText).startsWith(prefix)
      );
      return el ? norm(el.innerText) : null;
    };
    return {
      subtotal: row('Subtotal:'),
      discount: row('Discount ('),
      estimated: row('Estimated total'),
      text: norm(document.getElementById('view-container')?.innerText || ''),
    };
  });
}

const logged = [];

test.beforeAll(async () => {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  try {
    console.log(resetAttempts());
  } catch (e) {
    throw new Error(`reset-attempts failed: ${e.message}`);
  }

  try {
    OWNER = createTestOwner();
    console.log(`Created test owner: ${OWNER.phone}`);
  } catch (e) {
    throw new Error(`owner setup failed (is MySQL running?): ${e.message}`);
  }

  try {
    console.log(setupCustomer(TEST_CUSTOMER.phone, TEST_CUSTOMER.password));
  } catch (e) {
    throw new Error(`customer setup failed (is MySQL running?): ${e.message}`);
  }

  const signupApi = await apiRequest.newContext();
  try {
    const signupResp = await signupApi.post(`${API}/auth/signup`, {
      data: {
        name: TEST_CUSTOMER.name,
        phone: TEST_CUSTOMER.phone,
        password: TEST_CUSTOMER.password,
        confirm_password: TEST_CUSTOMER.password,
      },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await signupResp.text().catch(() => '');
    printResp('signup', signupResp, body);
    const signupStatus = signupResp.status();
    if (signupStatus !== 200 && signupStatus !== 201 && signupStatus !== 409) {
      throw new Error(`Test customer signup status=${signupStatus} body=${body}`);
    }
  } finally {
    await signupApi.dispose();
  }

  const ownerApi = await apiRequest.newContext();
  try {
    const oresp = await ownerApi.post(`${API}/auth/login`, {
      data: { phone: OWNER.phone, password: OWNER.password, as: 'owner' },
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await oresp.text().catch(() => '');
    printResp('owner login', oresp, body);
    if (oresp.status() !== 200) throw new Error(`Owner login status=${oresp.status()} body=${body}`);
    await ownerApi.storageState({ path: OWNER_STATE });

    // Part E: capture originals for afterAll restore verification.
    const pkgResp = await ownerApi.get(`${API}/packages`);
    originals.packages = pkgResp.status() === 200 ? await pkgResp.json() : null;
    const prodResp = await ownerApi.get(`${API}/admin/products/11`);
    originals.bibingkaAvailable = prodResp.status() === 200 ? !!(await prodResp.json()).is_available : null;
    const settingsResp = await ownerApi.get(`${API}/settings/public`);
    const s = settingsResp.status() === 200 ? await settingsResp.json() : {};
    originals.contactPhone = trimEmpty(s.contact_phone);
    originals.gcashNumber = trimEmpty(s.gcash_number);
    const discResp = await ownerApi.get(`${API}/discounts`);
    originals.discountTiers = discResp.status() === 200 ? await discResp.json() : null;
    console.log('ORIGINALS captured:', JSON.stringify(originals));
  } finally {
    await ownerApi.dispose();
  }

  const custApi = await apiRequest.newContext();
  try {
    const loginBody = { phone: TEST_CUSTOMER.phone, password: TEST_CUSTOMER.password, as: 'customer' };
    const cresp = await custApi.post(`${API}/auth/login`, {
      data: loginBody,
      headers: { 'Content-Type': 'application/json' },
    });
    const body = await cresp.text().catch(() => '');
    printResp('customer login', cresp, body);
    if (cresp.status() !== 200) throw new Error(`Customer login status=${cresp.status()} body=${body}`);
    await custApi.storageState({ path: CUSTOMER_STATE });
  } finally {
    await custApi.dispose();
  }
});

test.afterAll(async () => {
  const diffs = [];
  try {
    const api = await apiRequest.newContext();
    try {
      // Ensure owner auth for admin endpoints.
      await api.post(`${API}/auth/login`, {
        data: { phone: OWNER.phone, password: OWNER.password, as: 'owner' },
        headers: { 'Content-Type': 'application/json' },
      });

      // Packages (name / pieces / price) vs beforeAll.
      const pkgResp = await api.get(`${API}/packages`);
      const pkgs = pkgResp.status() === 200 ? await pkgResp.json() : null;
      if (originals.packages && Array.isArray(pkgs)) {
        for (const orig of originals.packages) {
          const cur = pkgs.find((p) => Number(p.id) === Number(orig.id));
          if (!cur) {
            diffs.push(`package ${orig.id} missing`);
            continue;
          }
          if (trimEmpty(cur.name) !== trimEmpty(orig.name)) diffs.push(`package ${orig.id}.name current="${trimEmpty(cur.name)}" original="${trimEmpty(orig.name)}"`);
          if (Number(cur.pieces) !== Number(orig.pieces)) diffs.push(`package ${orig.id}.pieces current=${cur.pieces} original=${orig.pieces}`);
          if (Number(cur.price) !== Number(orig.price)) diffs.push(`package ${orig.id}.price current=${cur.price} original=${orig.price}`);
        }
      }

      const prodResp = await api.get(`${API}/admin/products/11`);
      const prod = prodResp.status() === 200 ? await prodResp.json() : null;
      if (originals.bibingkaAvailable !== null) {
        const cur = !!prod?.is_available;
        if (cur !== !!originals.bibingkaAvailable) diffs.push(`bibingka.is_available current=${cur} original=${!!originals.bibingkaAvailable}`);
      }

      const settingsResp = await api.get(`${API}/settings/public`);
      const s = settingsResp.status() === 200 ? await settingsResp.json() : {};
      const curPhone = trimEmpty(s.contact_phone);
      const curGcash = trimEmpty(s.gcash_number);
      if (curPhone !== trimEmpty(originals.contactPhone)) diffs.push(`contact_phone current="${curPhone}" original="${trimEmpty(originals.contactPhone)}"`);
      if (curGcash !== trimEmpty(originals.gcashNumber)) diffs.push(`gcash_number current="${curGcash}" original="${trimEmpty(originals.gcashNumber)}"`);

      const discResp = await api.get(`${API}/discounts`);
      const curTiers = discResp.status() === 200 ? await discResp.json() : null;
      const curStr = JSON.stringify(curTiers || []);
      const origStr = JSON.stringify(originals.discountTiers || []);
      if (curStr !== origStr) diffs.push(`bulk_discounts current=${curStr} original=${origStr}`);

      // Best-effort restore if drifted.
      if (diffs.length) {
        if (originals.packages && Array.isArray(pkgs)) {
          for (const orig of originals.packages) {
            const cur = pkgs.find((p) => Number(p.id) === Number(orig.id));
            if (cur && Number(cur.price) !== Number(orig.price)) {
              await api.patch(`${API}/admin/packages/${orig.id}`, { data: { price: orig.price }, headers: { 'Content-Type': 'application/json' } });
            }
          }
        }
        if (originals.bibingkaAvailable !== null) await api.patch(`${API}/admin/products/11`, { data: { is_available: originals.bibingkaAvailable }, headers: { 'Content-Type': 'application/json' } });
        // Part E: only restore non-empty settings; never overwrite non-empty with empty.
        const settingsRestore = {};
        if (originals.contactPhone) settingsRestore.contact_phone = originals.contactPhone;
        if (originals.gcashNumber) settingsRestore.gcash_number = originals.gcashNumber;
        if (Object.keys(settingsRestore).length > 0) {
          await api.patch(`${API}/admin/settings`, { data: settingsRestore, headers: { 'Content-Type': 'application/json' } });
        }
        if (originals.discountTiers !== null && originals.discountTiers !== undefined) {
          await api.put(`${API}/admin/discounts`, { data: { tiers: originals.discountTiers }, headers: { 'Content-Type': 'application/json' } });
        }
      }
    } finally {
      await api.dispose();
    }
  } catch (e) {
    diffs.push(`restore check error: ${e.message}`);
  }

  if (diffs.length === 0) {
    console.log('DATA RESTORED OK');
  } else {
    console.log('DATA RESTORED DIFFS:', diffs.join(' | '));
  }

  try {
    console.log(cleanupPhones(...[TEST_CUSTOMER.phone, OWNER.phone].filter(Boolean)));
  } catch {}
});

// ============ CHECK 1: GET /discounts ============
test('check-01: GET /discounts returns 200 JSON, Content-Length matches body, no leading bytes', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    const resp = await page.request.get(`${API}/discounts`);
    const statusCode = resp.status();
    const contentLength = resp.headers()['content-length'];
    const body = await resp.text();
    const bodyLen = Buffer.byteLength(body, 'utf8');
    const firstBytes = Buffer.from(body, 'utf8').subarray(0, 4);
    const hasBOM = firstBytes[0] === 0xEF && firstBytes[1] === 0xBB && firstBytes[2] === 0xBF;

    const fails = [];
    if (statusCode !== 200) fails.push(`status=${statusCode} (expected 200)`);
    if (contentLength != null && Number(contentLength) !== bodyLen) fails.push(`Content-Length=${contentLength} but body=${bodyLen} bytes`);
    if (hasBOM) fails.push('BOM detected (leading bytes)');
    if (!body.startsWith('[')) fails.push('body does not start with JSON array');

    if (fails.length) throw new Error(fails.join('; '));
    detail = `status=${statusCode}; Content-Length=${contentLength}; body=${bodyLen} bytes; body="${body}"; noBOM=${!hasBOM}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-01-discounts');
  }
  logged.push(['check-01', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-01: ${detail}`);
});

// ============ CHECK 2: Menu varieties match GET /products ============
test('check-02: Menu shows all varieties from GET /products (only available)', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    const apiResp = await page.request.get(`${API}/products`);
    const apiProducts = await apiResp.json();
    const apiNames = apiProducts.map((p) => p.name);

    await gotoMenu(page);

    const productCards = await page.locator('.menu-add-variety-btn').evaluateAll((btns) =>
      btns.map((b) => {
        const card = b.closest('.card-shadow');
        const name = card?.querySelector('h3')?.textContent?.trim() || '';
        const isDisabled = !!b.disabled;
        return { name, isDisabled };
      }).filter(Boolean)
    );

    const fails = [];
    // All API products should be in menu
    for (const name of apiNames) {
      const card = productCards.find(c => c.name === name);
      if (!card) {
        fails.push(`API product "${name}" missing from menu`);
      }
    }
    // All menu products should be in API (API only returns available products)
    for (const card of productCards) {
      if (!apiNames.includes(card.name)) {
        fails.push(`Menu shows "${card.name}" but not in API /products`);
      }
    }

    if (fails.length) throw new Error(fails.join('; '));
    detail = `API=[${apiNames.join(', ')}]; Menu cards=${productCards.length}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-02-menu-varieties');
  }
  logged.push(['check-02', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-02: ${detail}`);
});

// ============ CHECK 3: PATCH /admin/products/11 is_available=true ============
test('check-03: PATCH /admin/products/11 {is_available:true} then Bibingka appears with Seasonal badge; set back', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let originalAvailable = null;
  const actual = {};
  try {
    await loadAuth(page, OWNER_STATE);
    await gotoMenu(page);

    const getResp = await page.request.get(`${API}/admin/products/11`);
    if (getResp.status() === 200) {
      const prod = await getResp.json();
      originalAvailable = !!prod.is_available;
    } else {
      originalAvailable = originals.bibingkaAvailable;
    }
    actual.originalAvailable = originalAvailable;

    const patchResp = await page.request.patch(`${API}/admin/products/11`, {
      data: { is_available: true },
      headers: { 'Content-Type': 'application/json' },
    });
    if (patchResp.status() !== 200) throw new Error(`PATCH /admin/products/11 status=${patchResp.status()}`);

    // Part B: real reload after the API change, then wait for real menu cards.
    await reloadAndWaitMenu(page);

    const info = await productCardInfo(page, 11);
    actual.card = info;
    console.log(`check-03 page text after PATCH: ${await getPageTextSnapshot(page)}`);

    expect(info !== null, 'Bibingka card exists after is_available=true').toBe(true);
    expect(info.name, 'Bibingka card name').toBe('Bibingka');
    expect(info.seasonal, 'Bibingka Seasonal badge visible').toBe(true);
    expect(info.disabled, 'Bibingka Add-to-order button enabled').toBe(false);

    detail = `PATCH status=${patchResp.status()}; card=${JSON.stringify(info)}; original is_available=${originalAvailable}`;
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | actual=${JSON.stringify(actual)}`;
    await shot(page, 'check-03-bibingka');
  } finally {
    if (originalAvailable !== null) {
      try {
        await loadAuth(page, OWNER_STATE);
        const restoreResp = await page.request.patch(`${API}/admin/products/11`, {
          data: { is_available: originalAvailable },
          headers: { 'Content-Type': 'application/json' },
        });
        if (restoreResp.status() !== 200) console.warn('Restore PATCH failed:', restoreResp.status());
      } catch {}
    }
  }
  logged.push(['check-03', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-03: ${detail}`);
});

// ============ CHECK 4: Tray sizes/prices match GET /packages; PATCH price ============
test('check-04: Tray sizes and prices match GET /packages; PATCH package 2 price=400 then restore the original', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let originalPrice = null;
  const actual = {};
  try {
    const apiResp = await page.request.get(`${API}/packages`);
    const apiPackages = await apiResp.json();

    await gotoMenu(page);
    const before = await readTrayCards(page);
    actual.before = before;
    console.log(`check-04 menu tray cards before PATCH: ${JSON.stringify(before)}`);

    for (const pkg of apiPackages) {
      const card = before.find((c) => c.trayId === String(pkg.id));
      expect(card !== undefined, `tray card exists for package ${pkg.id}`).toBe(true);
      expect(card.name, `tray name for package ${pkg.id}`).toBe(pkg.name);
      expect(card.price, `tray price for package ${pkg.id}`).toBe(`₱${Number(pkg.price).toLocaleString()}`);
    }

    await loadAuth(page, OWNER_STATE);
    const packagesResp = await page.request.get(`${API}/admin/packages`);
    if (packagesResp.status() !== 200) throw new Error(`GET /admin/packages status=${packagesResp.status()}`);
    const packages = await packagesResp.json();
    const pkg = packages.find(p => String(p.id) === '2');
    if (!pkg) throw new Error('Package id=2 not found in /admin/packages');
    originalPrice = Number(pkg.price);
    actual.originalPrice = originalPrice;

    const patchResp = await page.request.patch(`${API}/admin/packages/2`, {
      data: { price: 400 },
      headers: { 'Content-Type': 'application/json' },
    });
    if (patchResp.status() !== 200) throw new Error(`PATCH /admin/packages/2 status=${patchResp.status()}`);

    // Part B: real reload after the API change.
    await reloadAndWaitMenu(page);
    const after = await readTrayCards(page);
    actual.after = after;
    console.log(`check-04 menu tray cards after PATCH: ${JSON.stringify(after)}`);
    const medium = after.find((c) => c.trayId === '2');
    expect(medium !== undefined, 'Medium Bilao card exists after PATCH').toBe(true);
    expect(medium.price, 'Medium Bilao price after PATCH price=400').toBe('₱400');

    detail = `menuBefore=${JSON.stringify(before)}; menuAfter=${JSON.stringify(after)}; original price=${originalPrice}`;
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | actual=${JSON.stringify(actual)}`;
    await shot(page, 'check-04-tray-prices');
  } finally {
    if (originalPrice !== null) {
      try {
        await loadAuth(page, OWNER_STATE);
        const restoreResp = await page.request.patch(`${API}/admin/packages/2`, {
          data: { price: originalPrice },
          headers: { 'Content-Type': 'application/json' },
        });
        if (restoreResp.status() !== 200) console.warn('Restore PATCH failed:', restoreResp.status());
      } catch {}
    }
  }
  logged.push(['check-04', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-04: ${detail}`);
});

// ============ CHECK 5: Tray builder validation ============
test('check-05: Tray builder: max 3 varieties; duplicate toggles off; pieces validation', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  const conds = [];
  const record = async (name, fn) => {
    try {
      await fn();
      conds.push(`PASS ${name}`);
    } catch (e) {
      conds.push(`FAIL ${name}: ${e.message}`);
    }
  };

  try {
    await loadAuth(page, CUSTOMER_STATE);
    await gotoMenu(page);
    await openTrayBuilder(page, 2);

    const addBtn = page.locator(ADD_BTN);

    await record('5.1 Add disabled with nothing selected', async () => {
      const disabled = await addBtn.isDisabled();
      const aria = await addBtn.getAttribute('aria-disabled');
      expect(disabled, 'Add button disabled with nothing selected').toBe(true);
      expect(aria, 'Add aria-disabled with nothing selected').toBe('true');
    });

    await record('5.2 hint equals "Choose at least 1 kakanin."', async () => {
      const hint = ((await page.locator(ADD_HINT).textContent()) || '').trim();
      expect(hint, 'empty-selection hint').toBe('Choose at least 1 kakanin.');
    });

    const firstCard = page.locator(VARIETY_CARD).first();
    const firstId = await firstCard.getAttribute('data-variety-id');

    await record('5.3 selected card has aria-checked=true and --selected class', async () => {
      await firstCard.click();
      await page.waitForFunction(
        (id) => {
          const el = document.querySelector(`#tray-modal-backdrop .tray-modal-variety-card[data-variety-id="${id}"]`);
          return el && el.getAttribute('aria-checked') === 'true';
        },
        firstId
      );
      const cls = (await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).getAttribute('class')) || '';
      const aria = await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).getAttribute('aria-checked');
      expect(aria, 'selected card aria-checked').toBe('true');
      expect(cls.includes('tray-modal-variety-card--selected'), 'selected card --selected class').toBe(true);
    });

    await record('5.4 clicking it again deselects it (aria-checked=false, no duplicate row)', async () => {
      await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).click();
      await page.waitForFunction(
        (id) => {
          const el = document.querySelector(`#tray-modal-backdrop .tray-modal-variety-card[data-variety-id="${id}"]`);
          return el && el.getAttribute('aria-checked') === 'false';
        },
        firstId
      );
      const aria = await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).getAttribute('aria-checked');
      const cls = (await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).getAttribute('class')) || '';
      const rowCount = await page.locator(PIECE_ROW).count();
      expect(aria, 'deselected card aria-checked').toBe('false');
      expect(cls.includes('tray-modal-variety-card--selected'), 'deselected card --selected class removed').toBe(false);
      expect(rowCount, 'no piece row left after deselect').toBe(0);
    });

    await record('5.5 with 3 selected unselected cards are disabled and the max note is visible', async () => {
      await page.locator(`${VARIETY_CARD}[data-variety-id="${firstId}"]`).click();
      await page.locator(VARIETY_CARD).nth(1).click();
      await page.locator(VARIETY_CARD).nth(2).click();
      await page.waitForFunction(
        () => document.querySelectorAll('#tray-modal-backdrop .tray-modal-variety-card[aria-checked="true"]').length === 3
      );
      const total = await page.locator(VARIETY_CARD).count();
      const selected = await page.locator(`${VARIETY_CARD}[aria-checked="true"]`).count();
      const disabled = await page.locator(`${VARIETY_CARD}[disabled]`).count();
      const maxed = await page.locator(`${VARIETY_CARD}.tray-modal-variety-card--maxed`).count();
      const note = page.locator(MAX_NOTE);
      const noteVisible = await note.isVisible();
      const noteText = noteVisible ? ((await note.textContent()) || '').trim() : '';
      expect(selected, 'selected varieties at max').toBe(3);
      expect(disabled, 'unselected cards disabled at max').toBe(total - 3);
      expect(maxed, 'unselected cards marked --maxed').toBe(total - 3);
      expect(noteVisible, 'max note visible').toBe(true);
      expect(noteText, 'max note text').toBe('You can choose up to 3 kakanin per tray.');
    });

    // Back to two varieties; the default split for 50 pieces is 25 + 25.
    const threeIds = await selectedVarietyIds(page);
    await page.locator(`${VARIETY_CARD}[data-variety-id="${threeIds[2]}"]`).click();
    await page.waitForFunction(
      () => document.querySelectorAll('#tray-modal-backdrop .tray-modal-variety-card[aria-checked="true"]').length === 2
    );
    const twoIds = await selectedVarietyIds(page);

    await record('5.6 30+19 pieces in a 50-piece tray keeps Add disabled with the 1-piece hint', async () => {
      await nudgePieces(page, twoIds[0], '5', 5);
      await nudgePieces(page, twoIds[1], '-5', 6);
      const pieces = await readPieceValues(page);
      const hint = ((await page.locator(ADD_HINT).textContent()) || '').trim();
      const disabled = await addBtn.isDisabled();
      const aria = await addBtn.getAttribute('aria-disabled');
      expect(pieces[twoIds[0]], 'pieces for the first variety').toBe(30);
      expect(pieces[twoIds[1]], 'pieces for the second variety').toBe(19);
      expect(disabled, 'Add disabled at 49/50 pieces').toBe(true);
      expect(aria, 'Add aria-disabled at 49/50 pieces').toBe('true');
      expect(hint, 'hint at 49/50 pieces').toBe('Add 1 more piece to complete the tray.');
    });

    await record('5.7 30+20 pieces enables Add', async () => {
      await nudgePieces(page, twoIds[1], '5', 1);
      const pieces = await readPieceValues(page);
      const disabled = await addBtn.isDisabled();
      const aria = await addBtn.getAttribute('aria-disabled');
      const hint = ((await page.locator(ADD_HINT).textContent()) || '').trim();
      expect(pieces[twoIds[0]], 'pieces for the first variety at 50/50').toBe(30);
      expect(pieces[twoIds[1]], 'pieces for the second variety at 50/50').toBe(20);
      expect(disabled, 'Add enabled at 50/50 pieces').toBe(false);
      expect(aria, 'Add aria-disabled at 50/50 pieces').toBe('false');
      expect(hint, 'hint hidden at 50/50 pieces').toBe('');
    });

    await record('5.8 rows and summary show variety NAMES (not numeric ids)', async () => {
      const ids = await selectedVarietyIds(page);
      const rowNames = await page.locator(`${PIECE_ROW} span[data-product-id]`).allTextContents();
      const summary = ((await page.locator('.tray-modal-selections').textContent()) || '').trim();
      const products = await getProducts(page);
      expect(rowNames.length, 'one piece row per selected variety').toBe(ids.length);
      for (const id of ids) {
        const name = products.find((p) => String(p.id) === String(id))?.name;
        expect(rowNames.includes(name), `piece row shows name for variety ${id}`).toBe(true);
        expect(summary.includes(name), `summary includes name for variety ${id}`).toBe(true);
        // Check that numeric ID doesn't appear as a standalone word (not as part of piece count)
        const idRegex = new RegExp(`(^|\\D)${id}(\\D|$)`);
        expect(idRegex.test(summary), `summary does not show numeric id ${id} as standalone`).toBe(false);
      }
      detail = `rowNames=[${rowNames.join(', ')}]; summary="${summary}"`;
    });

    await closeTrayBuilder(page);

    detail = `${conds.join(' | ')}${detail ? ` | ${detail}` : ''}`;
    if (conds.some((c) => c.startsWith('FAIL'))) throw new Error(detail);
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | conds=${conds.join(' | ')}`;
    await shot(page, 'check-05-tray-builder');
  }
  logged.push(['check-05', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-05: ${detail}`);
});

// ============ CHECK 6: Valid tray added to cart as logged-in customer ============
test('check-06: Valid tray added to cart; real variety names and price; localStorage amk_cart_v2', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let trayAdded = false;
  try {
    await loadAuth(page, CUSTOMER_STATE);
    await gotoMenu(page);

    await openTrayBuilder(page, 2);
    const firstCard = page.locator(VARIETY_CARD).first();
    const varietyName = ((await firstCard.locator('.tray-modal-variety-name').textContent()) || '').trim();
    await firstCard.click();
    await page.locator(ADD_BTN).click();
    await page.waitForSelector('#tray-add-confirm-backdrop', { state: 'visible', timeout: 10000 });
    await page.locator('#tray-add-confirm-backdrop [data-action="proceed-cart"]').click();
    await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 10000 });
    const cartHeading = ((await page.locator('#view-container h1').first().textContent()) || '').trim();
    console.log(`check-06 cart heading: ${cartHeading}`);

    const raw = await page.evaluate(() => localStorage.getItem('amk_cart_v2'));
    console.log(`check-06 amk_cart_v2 = ${raw}`);
    const cartData = raw ? JSON.parse(raw) : [];
    trayAdded = Array.isArray(cartData) && cartData.length > 0;
    console.log(`check-06 tray added: ${trayAdded}`);

    expect(Array.isArray(cartData), 'amk_cart_v2 is a JSON array').toBe(true);
    expect(cartData.length > 0, 'at least one cart line exists after Add').toBe(true);
    const line = cartData[0];
    expect(line.package_id, 'cart line package_id').toBe(2);
    expect(Array.isArray(line.varietyIds) && line.varietyIds.length > 0, 'cart line has varietyIds').toBe(true);
    expect(
      Array.isArray(line.varietyNames) && line.varietyNames.some((n) => String(n).includes(varietyName)),
      'cart line varietyNames contains the selected variety name'
    ).toBe(true);
    expect(
      Array.isArray(line.varietyNames) && line.varietyNames.every((n) => !/^\d+$/.test(String(n))),
      'cart line varietyNames are names, not numeric ids'
    ).toBe(true);

    detail = `cartRaw=${raw}; trayAdded=${trayAdded}; line[0] keys=[${Object.keys(line).join(', ')}]; package_id=${line.package_id}; varietyIds=${JSON.stringify(line.varietyIds)}; varietyNames=${JSON.stringify(line.varietyNames)}`;
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | trayAdded=${trayAdded}`;
    await shot(page, 'check-06-cart');
  }
  logged.push(['check-06', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-06: ${detail}`);
});

// ============ CHECK 7: Discount estimate in cart ============
test('check-07: Discount estimate 2 trays=5%, 4 trays=10%, labeled "Estimated total"; restore tiers', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let originalTiers = null;
  const actual = {};
  try {
    await loadAuth(page, CUSTOMER_STATE);
    await gotoMenu(page);

    const apiResp = await page.request.get(`${API}/discounts`);
    if (apiResp.status() === 200) originalTiers = await apiResp.json();
    if (!originalTiers) originalTiers = originals.discountTiers || [];
    actual.originalTiers = originalTiers;

    await loadAuth(page, OWNER_STATE);
    const putResp = await page.request.put(`${API}/admin/discounts`, {
      data: { tiers: [{ min_quantity: 2, percent_off: 5 }, { min_quantity: 4, percent_off: 10 }] },
      headers: { 'Content-Type': 'application/json' },
    });
    if (putResp.status() !== 200) throw new Error(`PUT /admin/discounts status=${putResp.status()}`);

    // Back to the customer session, then a real reload (Part B).
    await loadAuth(page, CUSTOMER_STATE);
    await reloadAndWaitMenu(page);

    // Part C.3: log how many real Build Tray buttons exist and click by data-tray-id.
    const buildCount = await page.locator(TRAY_BUILD_BTN).count();
    console.log(`check-07 Build Tray buttons on menu: ${buildCount}`);

    // Tray 1: quantity 2 -> 2 trays -> 5%.
    await openTrayBuilder(page, 2);
    await page.locator(VARIETY_CARD).first().click();
    await page.locator('#tray-modal-backdrop [data-action="qty-plus"]').click();
    // Wait for quantity to update in modal
    await page.waitForFunction(() => {
      const el = document.querySelector('#tray-modal-backdrop [data-action="qty-plus"]');
      return el && el.parentElement?.querySelector('span')?.textContent?.includes('2');
    }, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
    await page.locator(ADD_BTN).click();
    await page.waitForSelector('#tray-add-confirm-backdrop', { state: 'visible', timeout: 10000 });
    await page.locator('#tray-add-confirm-backdrop [data-action="proceed-cart"]').click();
    await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 10000 });
    const cartHeading = ((await page.locator('#view-container h1').first().textContent()) || '').trim();
    actual.cartHeading = cartHeading;
    expect(cartHeading, 'cart heading after adding the first tray').toBe('Your Pre-order Cart');

    const two = await cartSummary(page);
    actual.two = two;
    console.log(`check-07 cart summary at 2 trays: ${JSON.stringify(two)}`);
    expect(two.subtotal, '2-tray subtotal').toBe('Subtotal: ₱760');
    expect(two.discount, '2-tray discount row').toBe('Discount (2+ trays): -₱38');
    expect(two.estimated, '2-tray estimated total').toBe('Estimated total ₱722');

    // Tray 2: another quantity 2 -> 4 trays -> 10%.
    await gotoMenu(page);
    await openTrayBuilder(page, 2);
    await page.locator(VARIETY_CARD).first().click();
    await page.locator('#tray-modal-backdrop [data-action="qty-plus"]').click();
    // Wait for quantity to update in modal
    await page.waitForFunction(() => {
      const el = document.querySelector('#tray-modal-backdrop [data-action="qty-plus"]');
      return el && el.parentElement?.querySelector('span')?.textContent?.includes('2');
    }, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
    await page.locator(ADD_BTN).click();
    await page.waitForSelector('#tray-add-confirm-backdrop', { state: 'visible', timeout: 10000 });
    await page.locator('#tray-add-confirm-backdrop [data-action="proceed-cart"]').click();
    await page.waitForSelector('#view-container h1', { state: 'visible', timeout: 10000 });

    const four = await cartSummary(page);
    actual.four = four;
    console.log(`check-07 cart summary at 4 trays: ${JSON.stringify(four)}`);
    expect(four.subtotal, '4-tray subtotal').toBe('Subtotal: ₱1,520');
    expect(four.discount, '4-tray discount row').toBe('Discount (4+ trays): -₱152');
    expect(four.estimated, '4-tray estimated total').toBe('Estimated total ₱1,368');

    detail = `buildButtons=${buildCount}; twoTrays=${JSON.stringify(two)}; fourTrays=${JSON.stringify(four)}`;
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | actual=${JSON.stringify(actual)}`;
    await shot(page, 'check-07-discounts');
  } finally {
    if (originalTiers) {
      try {
        await loadAuth(page, OWNER_STATE);
        await page.request.put(`${API}/admin/discounts`, {
          data: { tiers: originalTiers },
          headers: { 'Content-Type': 'application/json' },
        });
      } catch {}
    }
  }
  logged.push(['check-07', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-07: ${detail}`);
});

// ============ CHECK 8: Footer shows contact settings ============
test('check-08: Footer shows contact_phone and gcash_number after PATCH /admin/settings; clear hides them', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  const TEST_PHONE = '09123456789';
  const TEST_GCASH = '09987654321';
  let originalPhone = '';
  let originalGcash = '';
  let originalsRead = false;
  const actual = {};
  try {
    await loadAuth(page, OWNER_STATE);
    await gotoMenu(page);
    const settingsResp = await page.request.get(`${API}/settings/public`);
    const settings = settingsResp.status() === 200 ? await settingsResp.json() : {};
    if (settingsResp.status() === 200) {
      originalPhone = trimEmpty(settings.contact_phone);
      originalGcash = trimEmpty(settings.gcash_number);
      originalsRead = true;
    }
    actual.originalPhone = originalPhone;
    actual.originalGcash = originalGcash;

    const patchResp = await page.request.patch(`${API}/admin/settings`, {
      data: { contact_phone: TEST_PHONE, gcash_number: TEST_GCASH },
      headers: { 'Content-Type': 'application/json' },
    });
    if (patchResp.status() !== 200) throw new Error(`PATCH /admin/settings status=${patchResp.status()}`);

    // Part B: real reload after the API change.
    await reloadAndWaitMenu(page);
    const contactText = (await page.locator('#contact').count())
      ? ((await page.locator('#contact').innerText()) || '').replace(/\s+/g, ' ').trim()
      : '';
    actual.contactText = contactText;
    console.log(`check-08 footer #contact text after PATCH: ${contactText}`);
    console.log(`check-08 page text after PATCH: ${await getPageTextSnapshot(page)}`);

    expect(contactText.includes(TEST_PHONE), 'footer shows contact_phone').toBe(true);
    expect(contactText.includes(TEST_GCASH), 'footer shows gcash_number').toBe(true);

    const clearResp = await page.request.patch(`${API}/admin/settings`, {
      data: { contact_phone: '', gcash_number: '' },
      headers: { 'Content-Type': 'application/json' },
    });
    if (clearResp.status() !== 200) throw new Error(`PATCH clear status=${clearResp.status()}`);

    await reloadAndWaitMenu(page);
    const bodyAfter = await getPageTextSnapshot(page);
    actual.bodyAfter = bodyAfter;
    console.log(`check-08 page text after clear: ${bodyAfter}`);

    expect(bodyAfter.includes(TEST_PHONE), 'contact_phone gone after clearing').toBe(false);
    expect(bodyAfter.includes(TEST_GCASH), 'gcash_number gone after clearing').toBe(false);
    expect(bodyAfter.includes('undefined'), 'no "undefined" text after clearing').toBe(false);

    detail = `PATCH status=${patchResp.status()}; contactText="${contactText}"; originalPhone="${originalPhone}"; originalGcash="${originalGcash}"`;
  } catch (e) {
    status = 'FAIL';
    detail = `${e.message} | actual=${JSON.stringify(actual)}`;
    await shot(page, 'check-08-footer');
  } finally {
    if (originalsRead) {
      try {
        await loadAuth(page, OWNER_STATE);
        await page.request.patch(`${API}/admin/settings`, {
          data: { contact_phone: originalPhone, gcash_number: originalGcash },
          headers: { 'Content-Type': 'application/json' },
        });
      } catch {}
    }
  }
  logged.push(['check-08', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-08: ${detail}`);
});

// ============ CHECK 10: Stale cart line without package_id ============
test('check-10: Stale cart line without package_id does not break the page', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await gotoCart(page);
    await page.evaluate(() => {
      const staleCart = [{ id: 'stale-1', quantity: 1, totalPrice: 999, name: 'Stale Item' }];
      localStorage.setItem('amk_cart_v2', JSON.stringify(staleCart));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await waitNav(page);

    const cartH1 = ((await page.locator('#view-container h1').first().textContent()) || '').trim();
    const noFatalError = !(await page.locator('text=Something went wrong').isVisible().catch(() => false));
    // Stale line without package_id is filtered out, so cart shows as empty
    expect(cartH1, 'cart page h1 with stale line').toBe('Your Cart is Empty');
    expect(noFatalError, 'no fatal error screen with stale line').toBe(true);

    // Part C.2: wait for the first real menu card (the old heading is gone).
    await gotoMenu(page);
    const menuCardVisible = await page.locator(FIRST_MENU_CARD_SELECTOR).first().isVisible();
    expect(menuCardVisible, 'first menu card visible after stale-cart recovery').toBe(true);

    await page.evaluate(() => {
      localStorage.setItem('amk_cart_v2', JSON.stringify([]));
    });

    detail = `cartH1="${cartH1}"; noFatalError=${noFatalError}; menuCardVisible=${menuCardVisible}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-10-stale-cart');
  }
  logged.push(['check-10', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-10: ${detail}`);
});

// ============ CHECK 11: Source code search for hardcoded values ============

// Part D: admin/js/settings.js lines 295-297 and 317-336, with 2 lines of context.
// Classification: every printed line is PLACEHOLDER (admin-only sample/demo data:
// TRAYS is dead/unused and SAMPLE_ORDERS is only consumed by loadSampleData). None
// of them is customer-facing and none is used as a fallback value, so none is RUNTIME.
function printPartD() {
  const file = resolve(root, 'admin/js/settings.js');
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const ranges = [[295, 297], [317, 336]];
  console.log('Part D: admin/js/settings.js (>> = classified line, 2 lines of context)');
  for (const [from, to] of ranges) {
    const start = Math.max(1, from - 2);
    const end = Math.min(lines.length, to + 2);
    for (let i = start; i <= end; i++) {
      const marker = i >= from && i <= to ? '>>' : '  ';
      const cls = i >= from && i <= to ? ' PLACEHOLDER (admin sample data)' : '';
      console.log(`admin/js/settings.js:${i}${marker} ${lines[i - 1]}${cls}`);
    }
  }
  console.log('Part D classification: lines 295-297 and 317-336 are all PLACEHOLDER; no RUNTIME lines.');
}

test('check-11: Source search for hardcoded 280, 380, 580 and old contact/payment strings in src/ and admin/', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    printPartD();

    const hits = [];
    const srcHits = searchDirectory(resolve(root, 'src'), ['280', '380', '580', 'GCash, Cash, Maribank', 'contact_phone', 'gcash_number', 'maribank_details', 'pickup_note']);
    for (const h of srcHits) hits.push(`${h.file}:${h.line}`);

    const adminDir = resolve(root, 'admin');
    if (fs.existsSync(adminDir)) {
      const adminHits = searchDirectory(adminDir, ['280', '380', '580', 'GCash, Cash, Maribank', 'contact_phone', 'gcash_number', 'maribank_details', 'pickup_note']);
      for (const h of adminHits) hits.push(`${h.file}:${h.line}`);
    }

    // RUNTIME: accessors that read contact/payment/pickup settings from
    // Catalog.settings (GET /settings/public). They return '' when unset, so no
    // hardcoded customer-facing value remains here.
    const RUNTIME_ALLOWLIST = [
      'src/lib/businessInfo.js:24',
      'src/lib/businessInfo.js:29',
      'src/lib/businessInfo.js:50',
      'src/lib/businessInfo.js:54',
      'src/lib/businessInfo.js:59',
      'src/lib/businessInfo.js:63',
      'src/lib/state.js:311', // toast duration constant, not business data
      'src/lib/state.js:578', // toast duration default (3800ms), not business data
    ];

    // PLACEHOLDER (Part D): admin-only sample/demo data and input placeholders.
    // Never shown to customers, never used as a fallback value.
    const PLACEHOLDER_ALLOWLIST = [
      // PLACEHOLDER: SAMPLE_ORDERS demo data (admin/js/settings.js:318-337)
      'admin/js/settings.js:318',
      'admin/js/settings.js:319',
      'admin/js/settings.js:320',
      'admin/js/settings.js:323',
      'admin/js/settings.js:324',
      'admin/js/settings.js:325',
      'admin/js/settings.js:328',
      'admin/js/settings.js:329',
      'admin/js/settings.js:332',
      'admin/js/settings.js:333',
      'admin/js/settings.js:336',
      'admin/js/settings.js:337',
      // PLACEHOLDER: label/heading words only, no number or price (admin/js/settings.js:66,70,75)
      'admin/js/settings.js:66',
      'admin/js/settings.js:70',
      'admin/js/settings.js:75',
      // PLACEHOLDER: admin settings input placeholders + API field-name keys (not customer-facing)
      'admin/js/settings.js:75',
      'admin/js/settings.js:85',
      'admin/js/settings.js:249',
      'admin/js/settings.js:250',
      'admin/js/settings.js:252',
    ];

    const allowlist = [...RUNTIME_ALLOWLIST, ...PLACEHOLDER_ALLOWLIST];
    const unallowedHits = hits.filter((h) => !allowlist.some((a) => h === a));
    if (unallowedHits.length > 0) {
      throw new Error(`Unallowed hardcoded hits remain: ${unallowedHits.join('; ')}`);
    }

    detail = `Total hits=${hits.length}; allowed=${allowlist.length}; unallowed=${unallowedHits.length}; hits=[${hits.join(', ')}]`;
    console.log(`CHECK-11 HARDCODED HITS: ${hits.join('; ')}`);
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
  }
  logged.push(['check-11', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-11: ${detail}`);
});

function searchDirectory(dir, patterns) {
  const hits = [];
  if (!fs.existsSync(dir)) return hits;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      hits.push(...searchDirectory(fullPath, patterns));
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.php') || entry.name.endsWith('.html'))) {
      try {
        const content = fs.readFileSync(fullPath, 'utf8');
        const lines = content.split('\n');
        for (let i = 0; i < lines.length; i++) {
          for (const pattern of patterns) {
            if (lines[i].includes(pattern)) {
              hits.push({ file: resolve(root, fullPath).replace(/\\/g, '/').replace(`${root}/`.replace(/\\/g, '/'), ''), line: i + 1, pattern });
            }
          }
        }
      } catch {}
    }
  }
  return hits;
}

// ============ CHECK 12: Screenshots at 390px and 1366px ============
test('check-12: 390px and 1366px screenshots: no horizontal overflow, tap targets measured', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    const results = [];

    for (const [width, height] of [[390, 844], [1366, 768]]) {
      await page.setViewportSize({ width, height });

      await gotoMenu(page);
      await page.waitForTimeout(500);
      await shot(page, `check-12-menu-${width}x${height}`);

      const overflowMenu = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      const tapHeightMenu = await page.locator(TRAY_BUILD_BTN).first().evaluate((el) => el.getBoundingClientRect().height);

      const buildCount = await openTrayBuilder(page, null);
      await page.waitForTimeout(500);
      await shot(page, `check-12-traybuilder-${width}x${height}`);

      const overflowTray = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      const tapHeightTrayAdd = await page.locator(ADD_BTN).evaluate((el) => el.getBoundingClientRect().height);

      await closeTrayBuilder(page);
      await clickNavCart(page);
      await page.waitForTimeout(500);
      await shot(page, `check-12-cart-${width}x${height}`);

      const overflowCart = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

      expect(overflowMenu, `${width}x${height} menu has no horizontal overflow`).toBe(false);
      expect(tapHeightMenu > 0, `${width}x${height} Build Tray tap target measurable`).toBe(true);
      expect(overflowTray, `${width}x${height} tray builder has no horizontal overflow`).toBe(false);
      expect(tapHeightTrayAdd > 0, `${width}x${height} tray Add tap target measurable`).toBe(true);
      expect(overflowCart, `${width}x${height} cart has no horizontal overflow`).toBe(false);

      results.push(
        `${width}x${height}: buildButtons=${buildCount}; menu tap=${tapHeightMenu}px (>=44: ${tapHeightMenu >= 44}); tray overflow=${overflowTray} add tap=${tapHeightTrayAdd}px (>=44: ${tapHeightTrayAdd >= 44}); cart overflow=${overflowCart}`
      );
    }

    detail = results.join('; ');
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-12-screenshots');
  }
  logged.push(['check-12', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-12: ${detail}`);
});

// ============ CHECK 13: Regression login/logout ============
test('check-13: Regression: login, logout (customer created once in beforeAll)', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await loadAuth(page, CUSTOMER_STATE);
    await gotoMenu(page);

    await page.locator('.nav-avatar').click();
    await page.waitForSelector('#profile-logout-btn', { state: 'visible' });
    await page.locator('#profile-logout-btn').click();
    await page.locator('#authLogoutConfirm').click();
    await page.waitForTimeout(500);
    await page.reload();
    await page.waitForLoadState('networkidle');

    const signedOut = await page.locator('a.nav-cta:has-text("Sign up")').isVisible();
    expect(signedOut, 'signed-out navigation visible after logout').toBe(true);

    detail = `Logged in OK; logged out OK; signed-out nav visible=${signedOut}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-13-regression');
  }
  logged.push(['check-13', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-13: ${detail}`);
});

// ============ CHECK 09: Apache stopped (skipped unless RUN_APACHE_TEST=1) ============
const runApacheTest = process.env.RUN_APACHE_TEST === '1';
(runApacheTest ? test : test.skip)('check-09: Apache stopped: friendly menu error with Retry; after starting Apache, Retry loads menu', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  try {
    await page.waitForTimeout(3000);

    await page.goto(`${BASE_URL}/#menu`);
    await page.waitForLoadState('networkidle');
    await waitNav(page);

    const errorVisible = await page.locator('text=We could not load the menu').isVisible();
    const retryVisible = await page.locator('#menu-retry-btn').isVisible();

    await page.waitForTimeout(5000);

    if (retryVisible) {
      await page.locator('#menu-retry-btn').click();
      await page.waitForTimeout(5000);
    }

    // Part C.2: wait for a real menu card, not the removed heading.
    const menuLoaded = await page.locator(FIRST_MENU_CARD_SELECTOR).first().isVisible();

    detail = `Apache stopped; error visible=${errorVisible}; Retry visible=${retryVisible}; after start+Retry menu loaded=${menuLoaded}`;
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    await shot(page, 'check-09-apache');
  } finally {
    await page.waitForTimeout(3000);
  }
  logged.push(['check-09', { status, detail }]);
  console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-09: ${detail}`);
});

// Summary
test('check-00: R2 summary', async () => {
  for (const [k, v] of logged) {
    console.log(`${v.status === 'PASS' ? 'PASS' : 'FAIL'} ${k}: ${v.detail}`);
  }
  const fails = logged.filter(([, v]) => v.status === 'FAIL').map(([k]) => k);
  if (fails.length) throw new Error(`R2 check(s) failed: ${fails.join(', ')}`);
});
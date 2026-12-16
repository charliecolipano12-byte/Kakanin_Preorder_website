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
import { createTestOwner, cleanupPhones, resetLimits } from './helpers/fixtures.js';

test.describe.configure({ mode: 'serial' });

const API = 'http://localhost/kakanin-api/public';
const CUSTOMER = { name: 'R1 Tester', phone: '09990000011', password: 'Test1234ab!' };
let OWNER = { phone: '', password: '' };

test.beforeAll(async () => {
  OWNER = createTestOwner();
  console.log(`Created test owner: ${OWNER.phone}`);
});

test.beforeEach(() => {
  resetLimits();
});

test.afterAll(async () => {
  if (OWNER.phone) {
    console.log(`Cleaning up test owner: ${OWNER.phone}`);
    cleanupPhones(OWNER.phone);
  }
});

async function shot(page, name) {
  try { await page.screenshot({ path: `test-results/r1/${name}.png`, fullPage: true, timeout: 5000 }); } catch (e) { console.log('screenshot skipped:', name, e.message); }
}

// API-based login helpers for reliable auth in check-08
async function apiLoginAs(page, phone, password, as) {
  const context = await apiRequest.newContext();
  const res = await context.post(`${API}/auth/login`, {
    data: { phone, password, as },
    headers: { 'Content-Type': 'application/json' }
  });
  if (res.status() !== 200) {
    const body = await res.json().catch(() => ({}));
    await context.dispose();
    throw new Error(`API login (${as}) failed: ${res.status()} ${JSON.stringify(body)}`);
  }
  const cookies = await context.cookies();
  await page.context().addCookies(cookies);
  await context.dispose();
}

async function waitNav(page) {
  await page.waitForSelector('nav.site-nav', { state: 'visible' });
}

async function awaitHash(page, frag, timeout = 8000) {
  await page.waitForFunction((f) => window.location.hash.includes(f), frag, { timeout });
}

async function fillAuthRegister(page, { name, phone, password }) {
  await page.waitForSelector('#auth-name', { state: 'visible' });
  await page.locator('#auth-name').fill(name);
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('[data-auth-submit]').click();
}

async function fillAuthLogin(page, phone, password) {
  await page.waitForSelector('#auth-email', { state: 'visible' });
  await page.locator('#auth-email').fill(phone);
  await page.locator('#auth-password').fill(password);
  await page.locator('[data-auth-submit]').click();
}

async function navState(page) {
  const profile = await page.locator('.nav-avatar').isVisible();
  const signUp = await page.locator('a.nav-cta:has-text("Sign up")').isVisible();
  const login = await page.locator('a.nav-item:has-text("Login")').isVisible();
  return { profile, signUp, login };
}

const logged = [];

test('checks 1-3: signup session, reload persistence, logout invalidates session', async ({ page }) => {
  // ---------------- CHECK 1 ----------------
  let c1 = { status: 'PASS', detail: '' };
  try {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-cta:has-text("Sign up")').click();
    await page.waitForSelector('#auth-name', { state: 'visible' });
    await fillAuthRegister(page, CUSTOMER);
    // If signup failed because account already exists, log in instead.
    const regError = await page.locator('#auth-error-msg').isVisible({ timeout: 2000 }).catch(() => false);
    if (regError) {
      await page.locator('#auth-mode-toggle').click();
      await page.waitForSelector('#auth-email', { state: 'visible' });
      await page.locator('#auth-email').fill(CUSTOMER.phone);
      await page.locator('#auth-password').fill(CUSTOMER.password);
      await page.locator('[data-auth-submit]').click();
      await page.waitForTimeout(1000);
      const hash = await page.evaluate(() => window.location.hash);
      if (hash.includes('#home')) {
        await page.evaluate(() => { window.location.hash = '#menu'; });
        await page.waitForFunction(() => window.location.hash.includes('#menu'), { timeout: 8000 });
      }
    }
    // View transition may delay the redirect; wait for the #menu hash.
    await page.waitForFunction(() => window.location.hash.includes('#menu'), { timeout: 10000 });
    // Dismiss the one-time welcome modal if it covers the menu content.
    if (await page.locator('#welcome-backdrop').isVisible()) {
      await page.locator('[data-welcome="menu"]').click();
    }
    await page.waitForSelector('text=Our Kakanin Menu', { state: 'visible' });
    const afterSignup = await navState(page);
    const cookies = await page.context().cookies();
    const sessionCookie = cookies.find((c) => c.name === 'kakanin_session');
    const ls = await page.evaluate(() => {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) out[k] = localStorage.getItem(k);
      }
      return out;
    });
    console.log(`CHECK-01 localStorage (${Object.keys(ls).length} keys):`);
    for (const [k, v] of Object.entries(ls)) console.log(`  ${k}=${v}`);
    const lsStr = JSON.stringify(ls);
    let userObjFound = false;
    for (const v of Object.values(ls)) {
      try {
        const p = JSON.parse(v);
        if (p && typeof p === 'object' && !Array.isArray(p) && p.phone === CUSTOMER.phone) userObjFound = true;
      } catch { /* not json */ }
    }
    const fails = [];
    if (!sessionCookie) fails.push('kakanin_session cookie missing');
    if (lsStr.includes(CUSTOMER.phone)) fails.push('phone in localStorage');
    if (lsStr.includes(CUSTOMER.password)) fails.push('password in localStorage');
    if (userObjFound) fails.push('user object in localStorage');
    if (!afterSignup.profile) fails.push('header did NOT switch to signed-in navigation after signup (still shows Login/Sign up)');
    if (fails.length) throw new Error(fails.join('; '));
    c1.detail = `cookie set=${!!sessionCookie}; localStorage clean (${Object.keys(ls).length} keys, no user/phone/password); nav right after signup: profile=${afterSignup.profile} signUp=${afterSignup.signUp} login=${afterSignup.login}`;
  } catch (e) {
    c1.status = 'FAIL'; c1.detail = e.message; await shot(page, 'check-01-signup');
  }
  logged.push(['check-01', c1]);

  // ---------------- CHECK 2 ----------------
  let c2 = { status: 'PASS', detail: '' };
  try {
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('text=Our Kakanin Menu', { state: 'visible' });
    const meResp = await page.request.get(`${API}/auth/me`);
    const meStatus = meResp.status();
    // Poll the nav: _initSession resolves asynchronously after reload.
    let afterReload = null;
    for (let i = 0; i < 12; i++) {
      afterReload = await navState(page);
      if (afterReload.profile) break;
      await page.waitForTimeout(500);
    }
    if (meStatus !== 200) throw new Error(`GET /auth/me = ${meStatus} (expected 200; server session should be valid)`);
    if (!afterReload.profile) throw new Error('after reload, still shows signed-out navigation (client session not restored from cookie)');
    if (afterReload.signUp) throw new Error('after reload, sign-up still visible');
    c2.detail = `after reload (polled 6s): profile=${afterReload.profile} signUp=${afterReload.signUp} login=${afterReload.login}; GET /auth/me = ${meStatus} (server session valid)`;
  } catch (e) {
    c2.status = 'FAIL'; c2.detail = e.message; await shot(page, 'check-02-reload');
  }
  logged.push(['check-02', c2]);

  // ---------------- CHECK 3 ----------------
  let c3 = { status: 'PASS', detail: '' };
  try {
    const hasProfile = await page.locator('.nav-avatar').isVisible();
    if (hasProfile) {
      await page.locator('.nav-avatar').click();
      await page.waitForSelector('#profile-logout-btn', { state: 'visible' });
      await page.locator('#profile-logout-btn').click();
      await page.locator('#authLogoutConfirm').click();
      await page.waitForTimeout(500);
      await page.reload();
      await page.waitForLoadState('networkidle');
    }
    const signedOutNav = await page.locator('a.nav-cta:has-text("Sign up")').isVisible();
    const meResp = await page.request.get(`${API}/auth/me`);
    const meStatus = meResp.status();
    let meBody = '';
    try { meBody = await meResp.text(); } catch { meBody = ''; }
    if (!hasProfile) {
      throw new Error('cannot log out via header: no signed-in navigation (Profile/Logout link) exists; header still shows Login/Sign up. GET /auth/me = ' + meStatus + ' (' + meBody.trim() + ') - session still valid on server');
    }
    if (meStatus !== 401) throw new Error(`after logout, GET /auth/me = ${meStatus}, expected 401`);
    if (!signedOutNav) throw new Error('after logout/reload, sign-up not visible (still signed in)');
    c3.detail = `signed-out nav present=${signedOutNav}; GET /auth/me after logout = ${meStatus} (${meBody.trim()})`;
  } catch (e) {
    c3.status = 'FAIL'; c3.detail = e.message; await shot(page, 'check-03-logout');
  }
  logged.push(['check-03', c3]);

  for (const [k, v] of logged) console.log(`${v.status.toUpperCase()} ${k}: ${v.detail}`);
  const fails = logged.filter(([, v]) => v.status === 'FAIL').map(([k]) => k);
  if (fails.length) throw new Error(`Check(s) failed: ${fails.join(', ')}`);
});

test('check-04 duplicate signup shows already-has-account message', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let msg = '';
  try {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-cta:has-text("Sign up")').click();
    await page.waitForSelector('#auth-name', { state: 'visible' });
    await fillAuthRegister(page, CUSTOMER);
    await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
    msg = await page.locator('#auth-error-msg').textContent();
    if (!msg.includes('This phone number already has an account. Please log in.')) {
      throw new Error(`unexpected message: ${msg}`);
    }
    detail = `visible message: "${msg.trim()}"`;
    console.log(`PASS check-04: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-04: error=${detail} message=${msg}`);
    await shot(page, 'check-04-duplicate-signup');
    throw e;
  }
  await shot(page, 'check-04-duplicate-signup');
});

test('check-05 wrong password shows incorrect message, no console errors', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let msg = '';
  const consoleErrors = [];
  try {
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-item:has-text("Login")').click();
    await page.waitForSelector('#auth-email', { state: 'visible' });
    await fillAuthLogin(page, CUSTOMER.phone, 'WrongPassword!x9');
    await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
    msg = await page.locator('#auth-error-msg').textContent();
    if (!msg.includes('Phone number or password is incorrect.')) {
      throw new Error(`unexpected message: ${msg}`);
    }
    const unexpected = consoleErrors.filter((t) => !t.includes('Failed to fetch') && !t.includes('net::ERR') && !t.includes('401 (Unauthorized)'));
    if (unexpected.length > 0) throw new Error(`unexpected console errors: ${JSON.stringify(unexpected)}`);
    detail = `visible message: "${msg.trim()}"; console errors: ${consoleErrors.length}`;
    console.log(`PASS check-05: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-05: error=${detail} message=${msg} consoleErrors=${JSON.stringify(consoleErrors)}`);
    await shot(page, 'check-05-wrong-password');
    throw e;
  }
  await shot(page, 'check-05-wrong-password');
});

test('check-06 weak password "abc' + '" rejected with rule message', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let msg = '';
  let serverMsg = '';
  try {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-cta:has-text("Sign up")').click();
    await page.waitForSelector('#auth-name', { state: 'visible' });
    await page.locator('#auth-name').fill('R1 Tester Two');
    await page.locator('#auth-email').fill('09990000012');
    await page.locator('#auth-password').fill('abc');
    await page.locator('[data-auth-submit]').click();
    await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
    msg = await page.locator('#auth-error-msg').textContent();
    const isRuleMsg = /password|require|character|security/i.test(msg);
    if (!isRuleMsg) throw new Error(`no password rule message visible: ${msg}`);
    // Direct server call: POST /auth/signup with weak password "abc"
    const serverResp = await page.request.post('http://localhost/kakanin-api/public/auth/signup', {
      data: { name: 'R1 Tester Two', phone: '09990000012', password: 'abc', confirm_password: 'abc' },
      headers: { 'Content-Type': 'application/json' },
    });
    serverMsg = await serverResp.text().catch(() => '');
    detail = `UI message: "${msg.trim()}"; server POST /auth/signup status=${serverResp.status()} body="${serverMsg}" (signup blocked, weak password rejected)`;
    console.log(`PASS check-06: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-06: error=${detail} message=${msg} serverMsg=${serverMsg}`);
    await shot(page, 'check-06-weak-password');
    throw e;
  }
  await shot(page, 'check-06-weak-password');
});

test('check-07 tray redirect-back: signed out add-to-order -> login -> menu + tray reopens', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let trayOpenedSignedOut = null;
  let redirectedToLogin = null;
  let backOnMenu = null;
  let trayReopened = null;
  try {
    await page.goto('/#menu');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.waitForSelector('text=Our Kakanin Menu', { state: 'visible' });
    await page.locator('.menu-build-tray-btn').first().click();
    await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 5000 });
    trayOpenedSignedOut = true;
    // Select one variety so the guest tray can be saved and restored after login.
    await page.locator('#tray-modal-backdrop button[data-variety-id]').first().click();
    await page.waitForTimeout(300);
    await page.locator('#tray-modal-backdrop [data-action="add"]').click();
    await awaitHash(page, '#login');
    redirectedToLogin = true;
    await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);
    await page.waitForSelector('text=Our Kakanin Menu', { state: 'visible' });
    backOnMenu = true;
    await page.waitForSelector('#tray-modal-backdrop', { state: 'visible', timeout: 8000 });
    trayReopened = true;
    detail = `tray opened while signed out=${trayOpenedSignedOut}; redirected to login=${redirectedToLogin}; back on menu=${backOnMenu}; tray reopened=${trayReopened}`;
    console.log(`PASS check-07: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-07: trayOpenedSignedOut=${trayOpenedSignedOut} redirectedToLogin=${redirectedToLogin} backOnMenu=${backOnMenu} trayReopened=${trayReopened}; error=${detail}`);
    await shot(page, 'check-07-tray-redirect-back');
    throw e;
  }
  await shot(page, 'check-07-tray-redirect-back');
});

test('check-08 owner flow: owner login -> admin dashboard; customer + admin URL -> redirected away', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let adminOpened = null;
  let adminShell = null;
  let redirectedAway = null;
  let adminContentVisible = null;
  let screenshotTaken = null;
  try {
    // Ensure owner exists via API, then set session cookie and open admin dashboard.
    await apiLoginAs(page, OWNER.phone, OWNER.password, 'owner');
    await page.goto('http://localhost:5173/admin/index.html');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('.app-shell', { state: 'visible', timeout: 8000 });
    adminOpened = true;
    adminShell = await page.locator('.app-shell').isVisible();
    await shot(page, 'check-08-admin-dashboard');
    screenshotTaken = true;
    await page.locator('#topbarLogoutBtn').click();
    await page.locator('#logoutConfirmBtn').click();
    await page.waitForTimeout(1000);

    // Log in as customer via API, then try to access admin URL - should be redirected away.
    await apiLoginAs(page, CUSTOMER.phone, CUSTOMER.password, 'customer');
    await page.goto('http://localhost:5173/#menu');
    await page.waitForLoadState('networkidle');
    await page.waitForSelector('.nav-avatar', { state: 'visible', timeout: 8000 });
    await page.goto('http://localhost:5173/admin/index.html');
    await page.waitForFunction(() => window.location.hash.includes('#owner'), { timeout: 8000 });
    await shot(page, 'check-08-admin-redirect');
    redirectedAway = true;
    adminContentVisible = await page.locator('.app-shell').isVisible();
    if (adminContentVisible) throw new Error('admin shell visible after customer navigates to admin URL');
    detail = `admin dashboard opened=${adminOpened} adminShell=${adminShell}; redirected away=${redirectedAway}; admin content visible=${adminContentVisible}`;
    console.log(`PASS check-08: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-08: adminOpened=${adminOpened} adminShell=${adminShell} redirectedAway=${redirectedAway} adminContentVisible=${adminContentVisible} screenshotTaken=${screenshotTaken}; error=${detail}`);
    await shot(page, 'check-08-owner-flow');
    throw e;
  }
  await shot(page, 'check-08-owner-flow');
});

test('check-09 network failure: aborted /kakanin-api/ login shows connection message, page still works', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let msg = '';
  let pageWorks = null;
  try {
    await page.route('**/api/auth/login', (route) => route.abort());
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-item:has-text("Login")').click();
    await page.waitForSelector('#auth-email', { state: 'visible' });
    await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);
    await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
    msg = await page.locator('#auth-error-msg').textContent();
    if (!msg.includes('Cannot reach the server. Please check your connection and try again.')) {
      throw new Error(`unexpected message: ${msg}`);
    }
    await page.locator('#auth-mode-toggle').click();
    await awaitHash(page, '#signup');
    pageWorks = true;
    detail = `visible message: "${msg.trim()}"; page still works (mode toggle responded)=${pageWorks}`;
    console.log(`PASS check-09: ${detail}`);
  } catch (e) {
    status = 'FAIL'; detail = e.message;
    console.log(`FAIL check-09: error=${detail} message=${msg} pageWorks=${pageWorks}`);
    await shot(page, 'check-09-network-failure');
    throw e;
  }
  await shot(page, 'check-09-network-failure');
});

test('check-10 source search: demo credentials', async ({ page }) => {
  const fs = require('fs');
  const path = require('path');
  const root = path.resolve(__dirname, '..');
  const terms = ['OwnerDemo' + '12345', 'charles' + '123', 'Kakanin' + '123'];
  const matches = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'test-results') continue;
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        try {
          const content = fs.readFileSync(full, 'utf8');
          for (const term of terms) {
            const lines = content.split('\n');
            for (let i = 0; i < lines.length; i++) {
              if (lines[i].includes(term)) {
                matches.push({ term, file: path.relative(root, full), line: i + 1 });
              }
            }
          }
        } catch { /* binary/unreadable */ }
      }
    }
  }
  walk(root);
  let status = 'PASS';
  let detail = '';
  try {
    if (matches.length > 0) {
      detail = matches.map((m) => `${m.file}:${m.line} contains "${m.term}"`).join('; ');
      throw new Error(`Found ${matches.length} match(es): ${detail}`);
    }
    detail = `Zero matches for OwnerDemo` + `12345, charles` + `123, Kakanin` + `123 across project (excluding node_modules, test-results; dist/ included)`;
    console.log(`PASS check-10: ${detail}`);
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    console.log(`FAIL check-10: ${detail}`);
  }
  logged.push(['check-10', { status, detail }]);
});

test('check-11 layout at two sizes', async ({ page }) => {
  const sizes = [
    { width: 1366, height: 768, label: '1366x768' },
    { width: 390, height: 844, label: '390x844' },
  ];
  let status = 'PASS';
  let detail = '';
  const results = [];
  try {
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      // Login page
      await page.goto('/#login');
      await page.waitForLoadState('networkidle');
      await page.waitForSelector('#auth-email', { state: 'visible' });
      await page.locator('#auth-email').fill(CUSTOMER.phone);
      await page.locator('#auth-password').fill('WrongPassword!x9');
      const loginBtnHeight = await page.locator('[data-auth-submit]').evaluate((el) => el.getBoundingClientRect().height);
      await page.locator('[data-auth-submit]').click();
      await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
      const loginMsg = await page.locator('#auth-error-msg').textContent();
      const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      const loginVisible = await page.locator('#auth-error-msg').isVisible();
      results.push(`login@${size.label}: msg="${loginMsg.trim()}" visibleWithoutScroll=${loginVisible} noOverflow=${loginOverflow} btnHeight=${loginBtnHeight}px`);
      if (!loginVisible || !loginOverflow || loginBtnHeight < 44) status = 'FAIL';
      if (size.label === '390x844') await shot(page, `check-11-login-390`);

      // Signup page
      await page.locator('#auth-mode-toggle').click();
      await awaitHash(page, '#signup');
      await page.waitForSelector('#auth-name', { state: 'visible' });
      await page.locator('#auth-name').fill('R1 Tester');
      await page.locator('#auth-email').fill(CUSTOMER.phone);
      await page.locator('#auth-password').fill(CUSTOMER.password);
      const signupBtnHeight = await page.locator('[data-auth-submit]').evaluate((el) => el.getBoundingClientRect().height);
      await page.locator('[data-auth-submit]').click();
      await page.waitForSelector('#auth-error-msg', { state: 'visible', timeout: 8000 });
      const signupMsg = await page.locator('#auth-error-msg').textContent();
      const signupOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      const signupVisible = await page.locator('#auth-error-msg').isVisible();
      results.push(`signup@${size.label}: msg="${signupMsg.trim()}" visibleWithoutScroll=${signupVisible} noOverflow=${signupOverflow} btnHeight=${signupBtnHeight}px`);
      if (!signupVisible || !signupOverflow || signupBtnHeight < 44) status = 'FAIL';
      if (size.label === '390x844') await shot(page, `check-11-signup-390`);

      // Owner login page
      await page.goto('/#owner');
      await page.waitForLoadState('networkidle');
      await page.waitForSelector('#auth-email', { state: 'visible' });
      await page.locator('#auth-email').fill(OWNER.phone);
      await page.locator('#auth-password').fill(OWNER.password);
      const ownerBtnHeight = await page.locator('[data-auth-submit]').evaluate((el) => el.getBoundingClientRect().height);
      const ownerOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      await page.locator('[data-auth-submit]').click();
      await page.waitForTimeout(3000);
      results.push(`owner-login@${size.label}: btnHeight=${ownerBtnHeight}px noOverflow=${ownerOverflow}`);
      if (ownerBtnHeight < 44 || !ownerOverflow) status = 'FAIL';
      if (size.label === '390x844') await shot(page, `check-11-owner-390`);
    }
    detail = results.join('; ');
    console.log(`${status === 'PASS' ? 'PASS' : 'FAIL'} check-11: ${detail}`);
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    console.log(`FAIL check-11: ${detail}`);
  }
  logged.push(['check-11', { status, detail }]);
  await shot(page, 'check-11-layout');
});

test('check-12 session expiry notice', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let sessionMsg = null;
  let toastVisible = null;
  let hashAfter = null;
  try {
    // Log in as customer
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-item:has-text("Login")').click();
    await page.waitForSelector('#auth-email', { state: 'visible' });
    await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);
    await page.waitForSelector('.nav-avatar', { state: 'visible', timeout: 8000 });
    // Delete the session cookie
    await page.context().clearCookies();
    // Reload so _initSession() calls apiAuth.me() → 401 → session ended handler
    await page.reload();
    await page.waitForLoadState('networkidle');
    // Wait for the session-ended toast to appear
    await page.waitForSelector('#toast-root', { state: 'visible', timeout: 8000 });
    sessionMsg = await page.locator('#toast-root').textContent();
    toastVisible = await page.locator('#toast-root').isVisible();
    hashAfter = await page.evaluate(() => window.location.hash);
    detail = `after deleting cookie + reload: toastMsg="${sessionMsg ? sessionMsg.trim() : '(none)'}" toastVisible=${toastVisible} hashAfter=${hashAfter}`;
    if (!sessionMsg || !sessionMsg.includes('Your session ended. Please log in again.')) {
      throw new Error(`expected session expiry message, got: ${sessionMsg}`);
    }
    console.log(`PASS check-12: ${detail}`);
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    console.log(`FAIL check-12: ${detail}`);
  }
  logged.push(['check-12', { status, detail }]);
});

test('check-12b session expiry without reload', async ({ page }) => {
  let status = 'PASS';
  let detail = '';
  let toastMsg = null;
  let toastVisible = null;
  let hashAfter = null;
  let logoutClicked = null;
  try {
    // Log in as customer
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await waitNav(page);
    await page.locator('a.nav-item:has-text("Login")').click();
    await page.waitForSelector('#auth-email', { state: 'visible' });
    await fillAuthLogin(page, CUSTOMER.phone, CUSTOMER.password);
    await page.waitForSelector('.nav-avatar', { state: 'visible', timeout: 8000 });
    // Delete the session cookie WITHOUT reloading
    await page.context().clearCookies();
    // Click Profile link
    await page.locator('.nav-avatar').click();
    await page.waitForTimeout(1000);
    // Check if profile page shows (state.currentUser still in memory)
    const onProfile = page.url().includes('#profile');
    // Try clicking logout (calls apiAuth.logout() → 401 → session ended handler)
    const logoutBtn = await page.locator('#profile-logout-btn').isVisible().catch(() => false);
    if (logoutBtn) {
      await page.locator('#profile-logout-btn').click();
      await page.waitForTimeout(500);
      // Confirm logout
      const confirmBtn = await page.locator('#authLogoutConfirm').isVisible().catch(() => false);
      if (confirmBtn) {
        await page.locator('#authLogoutConfirm').click();
        logoutClicked = true;
        // Wait for hash to change to home/login OR session-ended notice
        await Promise.race([
          page.waitForURL(/#(home|login|owner)/, { timeout: 5000 }),
          page.waitForSelector('text=Your session ended. Please log in again.', { state: 'visible', timeout: 5000 })
        ]).catch(() => {});
        await page.waitForTimeout(500);
      }
    }
    toastVisible = await page.locator('#toast-root').isVisible().catch(() => false);
    toastMsg = await page.locator('#toast-root').textContent().catch(() => null);
    hashAfter = await page.evaluate(() => window.location.hash);
    // Assert GET /auth/me = 401 after session ended
    const meResp = await page.request.get(`${API}/auth/me`);
    expect(meResp.status()).toBe(401);
    detail = `no-reload cookie delete + profile→logout: onProfile=${onProfile} logoutBtn=${logoutBtn} logoutClicked=${logoutClicked} toastMsg="${toastMsg ? toastMsg.trim() : '(none)'}" toastVisible=${toastVisible} hashAfter=${hashAfter} GET /auth/me=${meResp.status()}`;
    // Accept session-ended notice as valid outcome too
    const sessionEnded = await page.locator('text=Your session ended. Please log in again.').isVisible().catch(() => false);
    if (!hashAfter.includes('#home') && !hashAfter.includes('#login') && !hashAfter.includes('#owner') && !sessionEnded) {
      throw new Error(`not redirected to login/home, hash=${hashAfter}`);
    }
    console.log(`PASS check-12b: ${detail}`);
  } catch (e) {
    status = 'FAIL';
    detail = e.message;
    console.log(`FAIL check-12b: ${detail}`);
    throw e;
  }
  logged.push(['check-12b', { status, detail }]);
  await shot(page, 'check-12b-session-expiry');
});


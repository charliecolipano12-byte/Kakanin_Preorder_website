import { execFileSync } from 'child_process';

const API_DIR = process.env.KAKANIN_API_DIR || 'C:/xampp/htdocs/kakanin-api';

const tracked = [];

export function runPhp(script, args = []) {
  return execFileSync('php', [script, ...args], { cwd: API_DIR, encoding: 'utf8' });
}

export function resetLimits() {
  runPhp('bin/reset-limits.php', []);
}

// Alias for reset-attempts used by r2/r3 verification tests.
export function resetAttempts() {
  resetLimits();
}

// Ensure the owner account exists via CLI (idempotent: upserts password).
// Phone and password are required: no hardcoded owner credentials.
export function setupOwner(phone, password, name = 'Owner') {
  if (!phone || !password) throw new Error('setupOwner requires an explicit phone and password');
  try {
    runPhp('C:/Users/charl/AppData/Local/Temp/kilo/setup_owner.php', [phone, password, name]);
  } catch (e) {
    // Ignore errors; owner may already be correctly configured
  }
}

export function generateTestPassword() {
  const pick = (chars) => chars[Math.floor(Math.random() * chars.length)];
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*';
  const all = upper + lower + digits + special;
  let pw = pick(upper) + pick(lower) + pick(digits) + pick(special);
  for (let i = 0; i < 12; i++) pw += pick(all);
  return pw;
}

export function generateOwnerPhone() {
  return '0999000' + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

export function generateCustomerPhone() {
  return '0999' + String(Math.floor(Math.random() * 10000000)).padStart(7, '0');
}

// Create a fresh owner account with a random 0999000xxxx phone and random
// password via bin/create-test-user.php. Retries on phone collision. The
// caller must delete the account in afterAll (cleanupPhones(OWNER.phone)).
export function createTestOwner() {
  let lastErr = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const phone = generateOwnerPhone();
    const password = generateTestPassword();
    try {
      runPhp('bin/create-test-user.php', [phone, password, 'owner', 'Test Owner']);
      tracked.push(phone);
      return { phone, password };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error(`createTestOwner failed: ${lastErr ? lastErr.message : 'unknown error'}`);
}

// Ensure a customer account exists with the correct password (idempotent upsert).
export function setupCustomer(phone = null, password = 'Test1234ab', name = 'Test Customer') {
  if (!phone) phone = generateCustomerPhone();
  try {
    return runPhp('C:/Users/charl/AppData/Local/Temp/kilo/setup_owner.php', [phone, password, name, 'customer']);
  } catch (e) {
    return `setupCustomer error: ${e.message}`;
  }
}

// Clean up specific test users by phone (used by r2/r3 which use hardcoded phones).
export function cleanupPhones(...phones) {
  if (phones.length === 0) return;
  try { runPhp('bin/cleanup-test-users.php', phones); } catch (e) { /* ignore */ }
}

export function createUser(role = 'customer') {
  const phone = '0999' + String(Math.floor(Math.random() * 10000000)).padStart(7, '0');
  const pw = generateTestPassword();
  runPhp('bin/create-test-user.php', [phone, pw, role, 'Test User']);
  const u = { phone, password: pw, role };
  tracked.push(phone);
  return u;
}

export function trackPhone(phone) {
  tracked.push(phone);
}

export function cleanupUsers() {
  if (tracked.length === 0) return;
  try { runPhp('bin/cleanup-test-users.php', tracked); } catch (e) { /* ignore */ }
}

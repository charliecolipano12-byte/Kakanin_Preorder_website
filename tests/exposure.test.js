import { test, expect } from '@playwright/test';

// Hits Apache directly (http://localhost), NOT the Vite dev server proxy.
const ROOT = 'http://localhost';

// Paths that must never be readable over HTTP after the .htaccess lockdown.
const EXPOSED_URLS = [
  '/kakanin-api/.env',
  '/kakanin-api/.env.example',
  '/kakanin-api/.git/config',
  '/kakanin-api/src/Auth.php',
  '/kakanin-api/bin/reset-limits.php',
  '/kakanin-api/database/schema.sql',
  '/kakanin-api/storage/logs/',
  '/kakanin-api/composer.json',
];

test('no sensitive files are exposed over plain HTTP', async ({ request }) => {
  for (const path of EXPOSED_URLS) {
    const res = await request.get(`${ROOT}${path}`);
    expect([403, 404], `${path} returned ${res.status()}`).toContain(res.status());
    const body = await res.text();
    expect(body).not.toContain('SMTP_', `${path} body leaks SMTP_`);
    expect(body).not.toContain('DB_PASS', `${path} body leaks DB_PASS`);
  }
});

test('public API health still returns 200 over plain HTTP', async ({ request }) => {
  const res = await request.get(`${ROOT}/kakanin-api/public/health`);
  expect(res.status()).toBe(200);
});

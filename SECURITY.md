# Security Documentation - Ate My's Kakanin Pre-Order System

This document outlines the STRIDE threat model coverage, implemented security controls, and known limitations.

## STRIDE Threat Coverage

### S - Spoofing
| Threat | Mitigation | Status |
|--------|------------|--------|
| Impersonate customer | Phone + password auth with bcrypt, secure session cookies (HttpOnly, SameSite=Lax, Secure) | ✅ Implemented |
| Impersonate owner | Separate role check (`requireRole('owner')`) on all admin routes | ✅ Implemented |
| Session hijacking | Session regeneration on login, 7-day expiry, secure flags | ✅ Implemented |
| API key theft | No API keys; cookie-based sessions only | ✅ Implemented |

### T - Tampering
| Threat | Mitigation | Status |
|--------|------------|--------|
| Modify order data | Server-side price computation, unit_price copied at checkout | ✅ Implemented |
| Modify audit log | Tamper-evident hash chain (SHA-256) on audit_log table | ✅ Implemented |
| SQL injection | PDO prepared statements everywhere | ✅ Implemented |
| XSS in admin UI | `esc()` used for all dynamic content in innerHTML | ✅ Implemented |
| Mass assignment | Explicit allow-lists in controllers | ✅ Implemented |

### R - Repudiation
| Threat | Mitigation | Status |
|--------|------------|--------|
| Deny placing order | `order_create` audit with IP + UA hash, confirmation email receipt | ✅ Implemented |
| Deny admin action | Full audit trail: signup, login, logout, product/package/discount/settings changes, order status | ✅ Implemented |
| Delete audit trail | Audit log: INSERT/SELECT only for app user; hash chain detects deletion | ✅ Implemented |
| Verify integrity | `bin/verify-audit.php` CLI walks hash chain | ✅ Implemented |

### I - Information Disclosure
| Threat | Mitigation | Status |
|--------|------------|--------|
| PII in logs | AuditLog sanitizes: no passwords, hashes, session IDs, full emails (only last 4 digits) | ✅ Implemented |
| Error stack traces | Generic error messages; details only in server error_log | ✅ Implemented |
| Customer data exposure | Role-based access: customers see only own orders; owners see all | ✅ Implemented |
| Password exposure | bcrypt with cost 10; never logged | ✅ Implemented |
| Web root exposure | `.env` was readable over HTTP in the XAMPP layout; fixed with `.htaccess` deny rules and an automated exposure test. Exposed SMTP app password was revoked and replaced. | ✅ Implemented |

### D - Denial of Service
| Threat | Mitigation | Status |
|--------|------------|--------|
| Brute force login | Per (phone+IP) 5/15min lock; per IP 30/15min; per-phone 20/hr soft limit (+500ms delay) | ✅ Implemented |
| Signup flood | 5/hr per IP | ✅ Implemented |
| Order flood | 10/hr per user + 20/hr per IP | ✅ Implemented |
| Global API abuse | 120/min per IP (300/min for owners) | ✅ Implemented |
| Large payloads | 64 KB body limit (413) | ✅ Implemented |
| Non-JSON content | 415 on write routes | ✅ Implemented |
| Abuse caps | Max 5 pending orders, 10 items, 20 trays, 500 pieces, 500-char notes | ✅ Implemented |
| Email flood | 30/hr global, 3/hr per recipient (throttle, not block) | ✅ Implemented |
| Cleanup | `bin/cleanup.php` removes old rate_limits/login_attempts daily | ✅ Implemented |
| Fail-open/closed | Global limiter fail-open; auth/signup fail-closed | ✅ Implemented |

### E - Elevation of Privilege
| Threat | Mitigation | Status |
|--------|------------|--------|
| Customer → Owner | `requireRole('owner')` on all admin routes; server-enforced | ✅ Implemented |
| Horizontal access | Order ownership check in `OrderController::show/cancel` | ✅ Implemented |
| IDOR | All IDs validated with `ctype_digit`; parameterized queries | ✅ Implemented |

## Security Headers
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Cache-Control: no-store`
- `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`
- `Strict-Transport-Security: max-age=31536000` (when HTTPS)
- `Access-Control-Allow-Origin`: configured origin only
- `Access-Control-Allow-Credentials: true`

## Session Security
- Cookie: `HttpOnly`, `SameSite=Lax`, `Secure` (auto on HTTPS or `SESSION_SECURE=true`)
- Name: configurable via `SESSION_NAME`
- Lifetime: 7 days
- Regeneration: on login/logout

## Database Permissions (Recommended)
```sql
-- App user (kakanin_app)
GRANT SELECT, INSERT, UPDATE, DELETE ON kakanin.* TO 'kakanin_app'@'localhost';
-- Audit log: INSERT and SELECT ONLY
GRANT INSERT, SELECT ON kakanin.audit_log TO 'kakanin_app'@'localhost';
-- No UPDATE/DELETE on audit_log
-- No DROP, ALTER, CREATE for app user
```

## Audit Log Actions Logged
| Action | Entity | Description |
|--------|--------|-------------|
| `signup` | user | Customer registration |
| `login_ok` | user | Successful login |
| `login_failed` | user | Failed login |
| `login_locked` | user | Hard lockout (pair/IP) |
| `login_suspicious` | user | Soft limit (20/hr per phone) |
| `logout` | user | Explicit logout |
| `order_create` | order | New order (with IP + UA hash) |
| `order_cancel` | order | Customer cancellation |
| `order_status` | order | Owner status change |
| `product_create` | product | New kakanin |
| `product_update` | product | Kakanin changes (field diffs) |
| `product_delete` | product | Kakanin deletion |
| `package_create` | package | New tray size |
| `package_update` | package | Tray changes (field diffs) |
| `discounts_replace` | discounts | Bulk discount tiers replaced |
| `settings_update` | settings | Settings changes (field diffs) |
| `email_throttled` | order | Email skipped due to rate limit |

## Rate Limit Configuration
All limits in `RateLimiter::$config`:
| Bucket | Max | Window | Scope |
|--------|-----|--------|-------|
| `global` | 120 | 60s | Per IP (all API) |
| `global_owner` | 300 | 60s | Per IP (owner) |
| `signup` | 5 | 1hr | Per IP |
| `order_create` | 10 | 1hr | Per user |
| `order_create_ip` | 20 | 1hr | Per IP |
| `order_cancel` | 20 | 1hr | Per user |
| `profile_update` | 20 | 1hr | Per user |
| `email_global` | 30 | 1hr | Global |
| `email_recipient` | 3 | 1hr | Per recipient |
| `login_suspicious` | 20 | 1hr | Per phone (soft) |

## Abuse Caps (OrderService)
| Limit | Value | Error |
|-------|-------|-------|
| Max pending orders | 5 | 422 |
| Max items/order | 10 | 422 |
| Max trays/order | 20 | 422 |
| Max pieces/order | 500 | 422 |
| Max notes length | 500 | 422 |

## Known Limitations & Future Improvements

### High Priority
1. **No OTP/2FA on checkout** - Customers can place orders without additional verification. Attackers with stolen credentials can place fraudulent orders.
   - *Mitigation*: Order confirmation email provides receipt; audit log tracks IP/UA.
   - *Future*: Add SMS/email OTP for order confirmation.

2. **No WAF/CDN** - No protection against sophisticated Layer 7 attacks (slowloris, complex payloads).
   - *Future*: Deploy behind Cloudflare or similar WAF.

3. **Distributed brute force** - Per-IP limits can be bypassed with botnets.
   - *Mitigation*: Per-phone soft limit adds delay; CAPTCHA could be added.
   - *Future*: Integrate reCAPTCHA/hCaptcha on login/signup.

4. **No rate limit on password reset** - If password reset is added, needs similar limits.

### Medium Priority
5. **Audit log pagination** - Large audit logs may cause memory issues; consider cursor-based pagination.
6. **IPv6 support** - `VARCHAR(45)` handles IPv6; `TRUSTED_PROXIES` should include IPv6 proxies.
7. **Email queue** - Current email sending is synchronous; should use a queue for reliability.
8. **Security.txt** - Add `/.well-known/security.txt` for vulnerability reporting.
12. **DocumentRoot should be public/** - Best practice is pointing Apache's DocumentRoot at public/ only; .htaccess is used because of the XAMPP htdocs setup.

### Low Priority
9. **Content Security Policy** - Current CSP is restrictive but may need adjustment for inline scripts.
10. **Subresource Integrity** - Add SRI hashes for external resources (Lucide icons, fonts).
11. **Automated security scanning** - Integrate SAST/DAST in CI/CD.

## Deployment Checklist
- [ ] Run migrations: `migration_003_audit_hash_chain.sql`, `migration_004_rate_limits.sql`
- [ ] Set `TRUSTED_PROXIES` in `.env` if behind reverse proxy (e.g., `127.0.0.1,::1`)
- [ ] Configure database user with minimal permissions (see above)
- [ ] Enable HTTPS and set `SESSION_SECURE=true`
- [ ] Set up cron for `bin/cleanup.php` daily
- [ ] Run `bin/verify-audit.php` periodically to verify chain integrity
- [ ] Configure SMTP for order emails
- [ ] Test all rate limit endpoints
- [ ] Verify audit log viewer works for owner only

## Testing Security Features
Run the security test suite:
```bash
cd ate-mys-kakanin
npx playwright test tests/security-verification.test.js
```

Key test scenarios:
1. 429 on 6th signup from one IP
2. 429 + Retry-After on order flood
3. 413 on oversized body (>64 KB)
4. 415 on non-JSON Content-Type
5. Audit chain verify passes
6. Audit viewer rejects non-owners (403)
7. Per-IP login lockout doesn't affect victim from different IP
8. Max 5 pending orders enforced
9. Max items/trays/pieces per order enforced
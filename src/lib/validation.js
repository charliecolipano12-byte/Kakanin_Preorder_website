/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Shared form and phone validation helpers.
 */

/**
 * Normalize common Philippine mobile formats to the local 09XXXXXXXXX form.
 * Accepts 09XXXXXXXXX, +639XXXXXXXXX, 639XXXXXXXXX, and 9XXXXXXXXX.
 * Returns null when the value is not a valid Philippine mobile number.
 */
export function normalizePhilippinePhone(value) {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('63')) digits = '0' + digits.slice(2);
  if (digits.length === 10 && digits[0] === '9') digits = '0' + digits;
  return /^09\d{9}$/.test(digits) ? digits : null;
}

export function isValidPhilippinePhone(value) {
  return normalizePhilippinePhone(value) !== null;
}
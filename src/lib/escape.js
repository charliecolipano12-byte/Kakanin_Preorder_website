/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

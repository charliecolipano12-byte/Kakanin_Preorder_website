/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Shared formatting for API orders. All pickup dates/times are formatted from
// the API's "YYYY-MM-DD" and "HH:MM" strings only — never by building a JS Date
// from a time value (which would yield Invalid Date / 1899 dates).

export function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function peso(n) {
  return '₱' + Number(n || 0).toLocaleString();
}

export function formatPickupDate(dateStr) {
  const s = String(dateStr || '').trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return s;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatPickupTime(timeStr) {
  const s = String(timeStr || '').trim();
  if (!s) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return s;
  let hour = Number(m[1]);
  const minute = m[2];
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${minute} ${suffix}`;
}

export function paymentLabel(method) {
  const m = String(method || '').toLowerCase();
  if (m === 'gcash') return 'GCash';
  if (m === 'maribank') return 'Maribank';
  if (m === 'cash') return 'Cash';
  return method ? String(method) : '';
}

export const ORDER_STATUS = {
  pending: { label: 'Pending', chip: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  confirmed: { label: 'Confirmed', chip: 'bg-blue-50 text-blue-800 border-blue-200', dot: 'bg-blue-500' },
  ready: { label: 'Ready for pickup', chip: 'bg-emerald-50 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  completed: { label: 'Completed', chip: 'bg-stone-50 text-stone-800 border-stone-200', dot: 'bg-stone-500' },
  cancelled: { label: 'Cancelled', chip: 'bg-rose-50 text-rose-800 border-rose-200', dot: 'bg-rose-500' },
};

export function statusInfo(status) {
  return ORDER_STATUS[status] || ORDER_STATUS.pending;
}
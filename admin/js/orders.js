import Data from './data.js';
import { state } from '../../src/lib/state.js';
import { initIcons, emptyState, EMPTY_ICON, loadBadgeCounts, updateBadges } from './shell.js';
import { peso } from './format.js';

const STATUS_LABELS = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  ready: 'Ready for pickup',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
const FILTERS = ['all', 'pending', 'confirmed', 'ready', 'completed', 'cancelled'];

export function initOrders(container, params) {
  const STATE = {
    orders: Data.getOrders(),
    filter: (params && params.filter) || 'all',
    search: String((params && params.q) || '').toLowerCase().trim(),
    sort: 'date',
    selectedId: null,
  };

  window.__amkGlobalSearchHandled = true;
  window.addEventListener('amk-global-search', (e) => {
    STATE.search = String((e && e.detail && e.detail.q) || '').toLowerCase().trim();
    STATE.selectedId = null;
    render();
  });

  function filtered() {
    let arr = STATE.orders;
    if (STATE.filter !== 'all') arr = arr.filter((o) => o.status === STATE.filter);
    const q = STATE.search.toLowerCase().trim();
    if (q) {
      const digits = q.replace(/\D/g, '');
      arr = arr.filter((o) =>
        o.id.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').includes(digits) ||
        (o.customerPhone || '').toLowerCase().includes(q)
      );
    }
    if (STATE.sort === 'date') arr = [...arr].sort((a, b) => String(b.preferredPickupDate || b.createdAt || '').localeCompare(String(a.preferredPickupDate || a.createdAt || '')));
    if (STATE.sort === 'num') arr = [...arr].sort((a, b) => a.id.localeCompare(b.id));
    return arr;
  }

  function render() {
    STATE.orders = Data.getOrders();
    const list = filtered();
    const selected = STATE.selectedId ? Data.getOrderById(STATE.selectedId) : null;

    container.innerHTML = `
      <section class="page-heading">
        <div>
          <div class="eyebrow"><span></span> ORDERS</div>
          <h1>Order Management</h1>
          <p>Update order status when confirmed on Facebook Messenger.</p>
        </div>
      </section>


      <div class="filter-row" style="margin-bottom:14px;">
        ${FILTERS.map((f) => {
          const label = f === 'all' ? 'All' : STATUS_LABELS[f];
          return `<button class="filter-chip ${STATE.filter === f ? 'selected' : ''}" data-filter="${f}">${label}</button>`;
        }).join('')}
      </div>

      <div class="table-wrap" id="ordersWrap">
        ${list.length ? ordersTable(list) : emptyState(EMPTY_ICON, 'No orders match your filters.')}
      </div>

      ${selected ? detailPanel(selected) : ''}
    `;
    initIcons();
    container.querySelectorAll('.table-wrap').forEach((el) => el.classList.add('list-refresh'));
    container.querySelectorAll('.empty-state').forEach((el) => el.classList.add('empty-fade'));
    if (selected) {
      const panel = container.querySelector('.directory-card');
      if (panel) panel.classList.add('detail-panel-fade');
    }
    bindEvents(list);
  }

  function ordersTable(list) {
    const rows = list.map((o) => rowHtml(o, o.id === STATE.selectedId)).join('');
    return `
      <table>
        <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Pickup</th><th>Total</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function rowHtml(o, selected) {
    const initials = (o.customerName || '?').split(' ').map((w) => w[0]).filter(Boolean).join('').toUpperCase().slice(0, 2) || '?';
    const itemsHtml = (o.items || []).map((it) => {
      const pcs = (it.trayPieces || 0) * (it.quantity || 1);
      return `<div style="font-size:11px;color:var(--ink);"><strong>${it.quantity || 1}\u00D7 ${escapeHtml(it.trayPackageName || 'Tray')}</strong> <span style="color:var(--muted);">\u00B7 ${(it.varietyNames || []).join(', ')}</span> <span style="color:var(--muted);font-size:10px;">(${pcs} pcs)</span></div>`;
    }).join('') || '<div style="font-size:11px;color:#74685e;">\u2014</div>';
    return `
      <tr data-id="${o.id}" class="${selected ? 'selected-row' : ''}" style="${selected ? 'background:#f9eedf;' : ''}" role="button" tabindex="0" aria-label="Open order ${o.id}">
        <td><strong style="font-size:11px;">${o.id}</strong></td>
        <td>
          <div class="customer-cell" style="gap:6px;">
            <span class="initials">${initials}</span>
            <div>
              <strong>${escapeHtml(o.customerName || '\u2014')}</strong>
              <small><a href="tel:${o.customerPhone}" style="color:#754426;text-decoration:none;font-weight:700;">${o.customerPhone || '\u2014'}</a></small>
            </div>
          </div>
        </td>
        <td style="max-width:260px;">${itemsHtml}</td>
        <td>
          <div style="font-size:11px;">${formatDate(o.preferredPickupDate)}</div>
          <div style="font-size:10px;color:#74685e;">${formatPickupTime(o.preferredPickupTime)}</div>
        </td>
        <td style="font-size:11px;font-weight:700;">${peso(o.totalPrice || 0)}</td>
        <td>
          <select data-id="${o.id}" class="status-select" style="font-size:10px;padding:2px 6px;border:1px solid var(--line-soft);border-radius:6px;background:var(--paper);color:var(--ink);">
            ${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}" ${o.status === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </td>
      </tr>
    `;
  }

  function detailPanel(o) {
    const itemsHtml = (o.items || []).map((it) => {
      const pcs = (it.trayPieces || 0) * (it.quantity || 1);
      return `
        <div style="padding:8px 4px;border-bottom:1px solid #f9eedf;display:flex;justify-content:space-between;align-items:center;font-size:11px;">
          <div>
            <div style="font-weight:700;color:var(--ink);">${escapeHtml(it.trayPackageName || 'Tray')}</div>
            <div style="color:#74685e;">${it.quantity || 1}\u00D7 tray \u00B7 ${(it.varietyNames || []).join(', ')}</div>
            <div style="color:#74685e;font-size:10px;">${pcs} pcs total</div>
          </div>
          <div style="font-weight:700;color:#754426;">${peso(it.totalPrice || 0)}</div>
        </div>
      `;
    }).join('');
    const note = o.allergiesOrNotes || '\\u2014';
    const payLabel = { 'Cash on pickup': 'Cash on Pickup', GCash: 'GCash', Maribank: 'Maribank' }[o.paymentMethod] || o.paymentMethod;
    return `
      <section class="directory-card" style="margin-top:14px;">
        <div style="padding:0 15px 12px;display:flex;justify-content:space-between;align-items:center;">
          <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Order  \\u2014 Details</h2>
          <button type="button" id="closeDetail" style="border:1px solid #f9eedf;background:#faf5ee;border-radius:8px;padding:6px 10px;color:#754426;font-weight:700;cursor:pointer;">Close</button>
        </div>
        <div style="padding:0 15px 15px;">
          <div style="margin-bottom:12px;">
            ${itemsHtml}
          </div>
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;color:#74685e;">Payment on pickup</div>
            <div style="font-weight:700;color:var(--ink);">${escapeHtml(payLabel)}</div>
            ${o.paymentMethod === 'GCash' ? '<div style="color:#74685e;font-size:10px;">Send proof via Facebook Messenger; owner confirms receipt.</div>' : ''}
          </div>
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;color:#74685e;">Note / Remarks</div>
            <div style="color:var(--ink);white-space:pre-wrap;">${escapeHtml(note)}</div>
          </div>
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;color:#74685e;">Created</div>
            <div style="font-weight:700;color:var(--ink);">${formatDateLong(o.createdAt)}</div>
          </div>
          <button type="button" id="cancelOrder" data-id="${o.id}" class="button button-primary" style="min-height:auto;padding:8px 14px;font-size:11px;">Cancel Order</button>
        </div>
      </section>
    `;
  }

  function bindEvents(list) {
    document.querySelectorAll('.filter-chip').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.filter-chip').forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        STATE.filter = b.dataset.filter;
        STATE.selectedId = null;
        render();
      });
    });
    document.querySelectorAll('.status-select').forEach((sel) => {
      sel.addEventListener('change', async (e) => {
        const id = sel.dataset.id;
        const prev = (Data.getOrderById(id) || {}).status || sel.dataset.prev || '';
        const res = await Data.updateOrderStatus(id, e.target.value);
        if (res && res.ok) {
          state.showToast(`Order ${id} status updated to ${STATUS_LABELS[e.target.value] || e.target.value}.`);
          STATE.selectedId = null;
          updateBadges(await loadBadgeCounts());
          render();
        } else {
          const msg = res && res.error && res.error.message ? res.error.message : 'Could not update order status.';
          state.showToast(msg);
          e.target.value = prev || (Data.getOrderById(id) || {}).status || e.target.value;
          render();
        }
      });
    });
    document.querySelectorAll('tr[data-id]').forEach((tr) => {
      tr.addEventListener('click', (e) => {
        if (e.target.closest('select,button,a')) return;
        STATE.selectedId = STATE.selectedId === tr.dataset.id ? null : tr.dataset.id;
        render();
      });
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { STATE.selectedId = STATE.selectedId === tr.dataset.id ? null : tr.dataset.id; render(); }
      });
    });
    document.getElementById('closeDetail')?.addEventListener('click', () => { STATE.selectedId = null; render(); });
    document.getElementById('cancelOrder')?.addEventListener('click', async () => {
      const id = document.getElementById('cancelOrder').dataset.id;
      if (!confirm(`Cancel order ${id}?`)) return;
      const res = await Data.updateOrderStatus(id, 'cancelled');
      if (res && res.ok) {
        state.showToast(`Order ${id} cancelled.`);
        STATE.selectedId = null;
        updateBadges(await loadBadgeCounts());
      } else {
        const msg = res && res.error && res.error.message ? res.error.message : 'Could not cancel order.';
        state.showToast(msg);
      }
      render();
    });
  }

  render();
}

function formatDate(iso) {
  if (!iso) return '\\u2014';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!m) return '\\u2014';
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
function formatPickupTime(time) {
  if (!time) return 'No set time';
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time));
  if (!m) return 'No set time';
  let h = Number(m[1]); const min = m[2]; const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${min} ${ap}`;
}
function formatDateLong(iso) {
  if (!iso) return '\\u2014';
  const str = String(iso);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(str);
  if (isNaN(d)) return '\\u2014';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function escapeHtml(t) {
  const d = document.createElement('div');
  d.textContent = t;
  return d.innerHTML;
}

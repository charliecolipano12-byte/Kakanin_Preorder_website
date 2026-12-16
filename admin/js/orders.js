import Data from './data.js';
import { auth as apiAuth, admin as apiAdmin, api, ApiError, catalog, orders, setUnauthorizedHandler } from '../../src/lib/api.js';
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
const FULFILLMENT_LABELS = {
  pickup: 'Pickup',
  delivery: 'Delivery',
};
const FILTERS = ['all', 'pending', 'confirmed', 'ready', 'completed', 'cancelled'];
const FULFILLMENT_FILTERS = ['all', 'pickup', 'delivery'];

const ACTION_LABELS = {
  order_create: 'Order created',
  order_cancel: 'Order cancelled',
  order_status: 'Order status changed',
};

export function initOrders(container, params) {
  const STATE = {
    orders: Data.getOrders(),
    filter: (params && params.filter) || 'all',
    fulfillment: (params && params.fulfillment) || 'all',
    search: String((params && params.q) || '').toLowerCase().trim(),
    sort: 'date',
    selectedId: null,
    selectedOrder: null,
  };

  window.__amkGlobalSearchHandled = true;
  window.addEventListener('amk-global-search', (e) => {
    STATE.search = String((e && e.detail && e.detail.q) || '').toLowerCase().trim();
    STATE.selectedId = null;
    render();
  });

  async function loadOrderDetail(id) {
    try {
      const data = await apiAdmin.order(id);
      STATE.selectedOrder = Data.mapOrder(data);
      if (STATE.selectedOrder && Array.isArray(data.history)) STATE.selectedOrder.history = data.history;
      render();
    } catch (err) {
      console.error('Failed to load order detail:', err);
    }
  }

  function filtered() {
    let arr = STATE.orders;
    if (STATE.filter !== 'all') arr = arr.filter((o) => o.status === STATE.filter);
    if (STATE.fulfillment !== 'all') arr = arr.filter((o) => (o.fulfillment || 'pickup') === STATE.fulfillment);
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
    const selected = STATE.selectedId ? (STATE.selectedOrder || Data.getOrderById(STATE.selectedId)) : null;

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

      <div class="filter-row" style="margin-bottom:14px;">
        ${FULFILLMENT_FILTERS.map((f) => {
          const label = f === 'all' ? 'All' : FULFILLMENT_LABELS[f];
          return `<button class="filter-chip ${STATE.fulfillment === f ? 'selected' : ''}" data-fulfillment-filter="${f}">${label}</button>`;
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
    const fulfillment = o.fulfillment || 'pickup';
    const fulfillmentBadge = fulfillment === 'delivery'
      ? '<span style="display:inline-block;padding:2px 6px;border-radius:4px;font-size:9px;font-weight:700;background:#dbeafe;color:#1e40af;">Delivery</span>'
      : '<span style="display:inline-block;padding:2px 6px;border-radius:4px;font-size:9px;font-weight:700;background:#fef3c7;color:#92400e;">Pickup</span>';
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
          <div style="display:flex;flex-direction:column;gap:4px;">
            <select data-id="${o.id}" class="status-select" style="font-size:10px;padding:2px 6px;border:1px solid var(--line-soft);border-radius:6px;background:var(--paper);color:var(--ink);">
               ${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}" ${o.status === v ? 'selected' : ''}>${v === 'ready' ? ((o.fulfillment||'pickup') === 'delivery' ? 'Out for delivery' : 'Ready for pickup') : l}</option>`).join('')}
            </select>
            ${fulfillmentBadge}
          </div>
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
    const note = o.allergiesOrNotes || '\u2014';
    const payLabel = { 'Cash on pickup': 'Cash on Pickup', GCash: 'GCash', Maribank: 'Maribank' }[o.paymentMethod] || o.paymentMethod;
    const fulfillment = o.fulfillment || 'pickup';
    const fulfillmentLabel = FULFILLMENT_LABELS[fulfillment] || fulfillment;

    // Email status display (masked)
    let emailHtml = '';
    if (o.customerEmail) {
      const maskEmail = (email) => {
        if (!email || !email.includes('@')) return email;
        const [local, domain] = email.split('@');
        if (local.length <= 1) return '*' + '@' + domain;
        return local[0] + '*'.repeat(local.length - 1) + '@' + domain;
      };
      const masked = maskEmail(o.customerEmail);
      const verified = o.customerEmailVerifiedAt ? 'Verified' : 'Not verified';
      const verifiedClass = o.customerEmailVerifiedAt ? 'color:#059669;' : 'color:#dc2626;';
      emailHtml = `
        <div style="margin-bottom:10px;">
          <div style="font-size:11px;color:#74685e;">Customer Email</div>
          <div style="font-weight:700;color:var(--ink);">${masked}</div>
          <div style="font-size:11px;${verifiedClass}margin-top:2px;">${verified}</div>
          ${o.customerEmailVerifiedAt ? `<div style="font-size:10px;color:#74685e;margin-top:2px;">Verified on ${new Date(o.customerEmailVerifiedAt).toLocaleDateString()}</div>` : ''}
        </div>
      `;
    }

    let fulfillmentHtml = '';
    if (fulfillment === 'delivery') {
      const barangay = escapeHtml(o.deliveryBarangay || '');
      const address = escapeHtml(o.deliveryAddress || '');
      const landmark = escapeHtml(o.deliveryLandmark || '');
      const fee = o.deliveryFee ? peso(o.deliveryFee) : '₱0.00';
      fulfillmentHtml = `
        <div style="margin-bottom:10px;">
          <div style="font-size:11px;color:#74685e;">Fulfillment</div>
          <div style="font-weight:700;color:var(--ink);">${fulfillmentLabel}</div>
          <div style="font-size:11px;color:#74685e;margin-top:4px;">Barangay</div>
          <div style="font-weight:700;color:var(--ink);">${barangay}</div>
          <div style="font-size:11px;color:#74685e;margin-top:4px;">Address</div>
          <div style="color:var(--ink);white-space:pre-wrap;">${address}</div>
          ${landmark ? `<div style="font-size:11px;color:#74685e;margin-top:4px;">Landmark</div><div style="color:var(--ink);white-space:pre-wrap;">${landmark}</div>` : ''}
          <div style="font-size:11px;color:#74685e;margin-top:4px;">Delivery fee</div>
          <div style="font-weight:700;color:#754426;">${fee}</div>
        </div>
      `;
    } else {
      fulfillmentHtml = `
        <div style="margin-bottom:10px;">
          <div style="font-size:11px;color:#74685e;">Fulfillment</div>
          <div style="font-weight:700;color:var(--ink);">${fulfillmentLabel}</div>
          <div style="font-size:11px;color:#74685e;margin-top:4px;">Pickup location</div>
          <div style="color:var(--ink);">P 2 Cawayan, Calinan, Davao City</div>
        </div>
      `;
    }

    // History panel
    let historyHtml = '';
    if (o.history && o.history.length > 0) {
      const historyRows = o.history.map(h => {
        const actionLabel = ACTION_LABELS[h.action] || h.action;
        const actor = h.actor_name ? `${escapeHtml(h.actor_name)} (${h.actor_phone_last4 ? '****' + h.actor_phone_last4 : '—'})` : (h.actor_id ? `User #${h.actor_id}` : 'System');
        const detail = h.detail ? escapeHtml(JSON.stringify(h.detail, null, 2)) : '—';
        return `
          <tr style="font-size:11px;">
            <td style="padding:6px 8px;border-bottom:1px solid #f9eedf;white-space:nowrap;">${formatDateTime(h.created_at)}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #f9eedf;"><span class="badge" style="background:var(--accent-soft);color:var(--accent);padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;">${escapeHtml(actionLabel)}</span></td>
            <td style="padding:6px 8px;border-bottom:1px solid #f9eedf;">${actor}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #f9eedf;font-family:monospace;font-size:10px;">${escapeHtml(h.ip || '—')}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #f9eedf;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:monospace;font-size:10px;" title="${detail}">${detail}</td>
          </tr>
        `;
      }).join('');
      historyHtml = `
        <div style="margin-bottom:10px;">
          <div style="font-size:11px;color:#74685e;margin-bottom:6px;">History</div>
          <div class="table-wrap" style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
              <thead>
                <tr style="background:var(--bg);border-bottom:1px solid var(--line);">
                  <th style="text-align:left;padding:8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Time</th>
                  <th style="text-align:left;padding:8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Action</th>
                  <th style="text-align:left;padding:8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Actor</th>
                  <th style="text-align:left;padding:8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">IP</th>
                  <th style="text-align:left;padding:8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Detail</th>
                </tr>
              </thead>
              <tbody>
                ${historyRows}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    return `
      <section class="directory-card" style="margin-top:14px;">
        <div style="padding:0 15px 12px;display:flex;justify-content:space-between;align-items:center;">
          <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Order  \u2014 Details</h2>
          <button type="button" id="closeDetail" style="border:1px solid #f9eedf;background:#faf5ee;border-radius:8px;padding:6px 10px;color:#754426;font-weight:700;cursor:pointer;">Close</button>
        </div>
        <div style="padding:0 15px 15px;">
          <div style="margin-bottom:12px;">
            ${itemsHtml}
          </div>
          ${fulfillmentHtml}
          ${emailHtml}
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;color:#74685e;">Pay on pickup / on delivery</div>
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
          ${historyHtml}
          <button type="button" id="cancelOrder" data-id="${o.id}" class="button button-primary" style="min-height:auto;padding:8px 14px;font-size:11px;">Cancel Order</button>
        </div>
      </section>
    `;
  }

  function bindEvents(list) {
    document.querySelectorAll('[data-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-filter]').forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        STATE.filter = b.dataset.filter;
        STATE.selectedId = null;
        STATE.selectedOrder = null;
        render();
      });
    });
    document.querySelectorAll('[data-fulfillment-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('[data-fulfillment-filter]').forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        STATE.fulfillment = b.dataset.fulfillmentFilter;
        STATE.selectedId = null;
        STATE.selectedOrder = null;
        render();
      });
    });
    document.querySelectorAll('.status-select').forEach((sel) => {
      sel.addEventListener('change', async (e) => {
        const id = sel.dataset.id;
        const prev = (Data.getOrderById(id) || {}).status || sel.dataset.prev || '';
        const res = await Data.updateOrderStatus(id, e.target.value);
        if (res && res.ok) {
          state.showToast(`Order ${id} status updated to ${(newStatus === 'ready' && (STATE.selectedOrder?.fulfillment || 'pickup') === 'delivery') ? 'Out for delivery' : (STATUS_LABELS[e.target.value] || e.target.value)}.`);
          STATE.selectedId = null;
          STATE.selectedOrder = null;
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
        if (STATE.selectedId) {
          loadOrderDetail(STATE.selectedId);
        } else {
          STATE.selectedOrder = null;
          render();
        }
      });
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { STATE.selectedId = STATE.selectedId === tr.dataset.id ? null : tr.dataset.id; if (STATE.selectedId) { loadOrderDetail(STATE.selectedId); } else { STATE.selectedOrder = null; render(); } }
      });
    });
    document.getElementById('closeDetail')?.addEventListener('click', () => { STATE.selectedId = null; STATE.selectedOrder = null; render(); });
    document.getElementById('cancelOrder')?.addEventListener('click', async () => {
      const id = document.getElementById('cancelOrder').dataset.id;
      if (!confirm(`Cancel order ${id}?`)) return;
      const res = await Data.updateOrderStatus(id, 'cancelled');
      if (res && res.ok) {
        state.showToast(`Order ${id} cancelled.`);
        STATE.selectedId = null;
        STATE.selectedOrder = null;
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
  if (!iso) return '\u2014';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
  if (!m) return '\u2014';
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
  if (!iso) return '\u2014';
  const str = String(iso);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(str);
  if (isNaN(d)) return '\u2014';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
function formatDateTime(iso) {
  if (!iso) return '\u2014';
  const d = new Date(iso);
  if (isNaN(d)) return '\u2014';
  return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
}
function escapeHtml(t) {
  const d = document.createElement('div');
  d.textContent = t;
  return d.innerHTML;
}
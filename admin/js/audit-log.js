import { auth as apiAuth, admin as apiAdmin, api, ApiError, catalog, orders, setUnauthorizedHandler } from '../../src/lib/api.js';
import { renderShell, ownerGuard, bindShell, initIcons, emptyState, EMPTY_ICON } from './shell.js';

const ACTION_LABELS = {
  signup: 'Sign up',
  login_ok: 'Login (success)',
  login_failed: 'Login (failed)',
  login_locked: 'Login (locked)',
  login_suspicious: 'Login (suspicious)',
  logout: 'Logout',
  order_create: 'Order created',
  order_cancel: 'Order cancelled',
  order_status: 'Order status changed',
  product_create: 'Product created',
  product_update: 'Product updated',
  product_delete: 'Product deleted',
  package_create: 'Package created',
  package_update: 'Package updated',
  discounts_replace: 'Discounts replaced',
  settings_update: 'Settings updated',
};

const ENTITY_LABELS = {
  user: 'User',
  order: 'Order',
  product: 'Product',
  package: 'Package',
  discounts: 'Discounts',
  settings: 'Settings',
};

let cachedUser = null;

export async function initAuditLog(container, params) {
  const STATE = {
    logs: [],
    filter: {
      action: params.action || '',
      entity: params.entity || '',
      entity_id: params.entity_id || '',
      actor_id: params.actor_id || '',
      date_from: params.date_from || '',
      date_to: params.date_to || '',
    },
    page: params.page ? parseInt(params.page, 10) : 1,
    perPage: 25,
    total: 0,
    loading: false,
    error: null,
  };

  window.__amkGlobalSearchHandled = true;

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
  }

  function formatDetail(detail) {
    if (!detail) return '—';
    try {
      return JSON.stringify(detail, null, 2);
    } catch {
      return String(detail);
    }
  }

  async function load() {
    STATE.loading = true;
    STATE.error = null;
    render();
    try {
      const queryParams = {
        page: String(STATE.page),
        per_page: String(STATE.perPage),
      };
      for (const [key, value] of Object.entries(STATE.filter)) {
        if (value) queryParams[key] = value;
      }
      const data = await apiAdmin.auditLog(queryParams);
      STATE.logs = data.logs || [];
      STATE.total = data.total || 0;
      STATE.page = data.page || 1;
      STATE.perPage = data.per_page || 25;
    } catch (err) {
      STATE.error = err instanceof Error ? err.message : 'Failed to load audit log';
      console.error('Failed to load audit log:', err);
    } finally {
      STATE.loading = false;
      render();
    }
  }

  function renderFilters() {
    const actions = ['', 'signup', 'login_ok', 'login_failed', 'login_locked', 'login_suspicious', 'logout', 'order_create', 'order_cancel', 'order_status', 'product_create', 'product_update', 'product_delete', 'package_create', 'package_update', 'discounts_replace', 'settings_update'];
    const entities = ['', 'user', 'order', 'product', 'package', 'discounts', 'settings'];

    return `
      <form id="auditFilters" class="filter-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:16px;padding:16px;background:var(--paper);border:1px solid var(--line);border-radius:8px;">
        <div>
          <label for="fAction" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Action</label>
          <select id="fAction" name="action" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
            <option value="">All actions</option>
            ${actions.map(a => `<option value="${a}" ${STATE.filter.action === a ? 'selected' : ''}>${a ? ACTION_LABELS[a] || a : 'All actions'}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="fEntity" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Entity</label>
          <select id="fEntity" name="entity" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
            <option value="">All entities</option>
            ${entities.map(e => `<option value="${e}" ${STATE.filter.entity === e ? 'selected' : ''}>${e ? ENTITY_LABELS[e] || e : 'All entities'}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="fEntityId" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Entity ID</label>
          <input type="text" id="fEntityId" name="entity_id" value="${escapeHtml(STATE.filter.entity_id)}" placeholder="e.g. 123" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
        </div>
        <div>
          <label for="fActorId" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Actor ID</label>
          <input type="text" id="fActorId" name="actor_id" value="${escapeHtml(STATE.filter.actor_id)}" placeholder="e.g. 1" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
        </div>
        <div>
          <label for="fDateFrom" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Date from</label>
          <input type="date" id="fDateFrom" name="date_from" value="${escapeHtml(STATE.filter.date_from)}" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
        </div>
        <div>
          <label for="fDateTo" style="display:block;font-size:11px;color:var(--muted);margin-bottom:4px;">Date to</label>
          <input type="date" id="fDateTo" name="date_to" value="${escapeHtml(STATE.filter.date_to)}" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink);font-size:13px;">
        </div>
        <div style="display:flex;gap:8px;align-items:end;">
          <button type="submit" class="button button-primary" style="min-height:auto;padding:8px 16px;">Apply</button>
          <button type="button" id="clearFilters" class="button" style="min-height:auto;padding:8px 16px;">Clear</button>
        </div>
      </form>
    `;
  }

  function renderTable() {
    if (STATE.logs.length === 0) {
      return emptyState(EMPTY_ICON, 'No activity log entries match your filters.');
    }
    const rows = STATE.logs.map(log => {
      const actor = log.actor_name ? `${escapeHtml(log.actor_name)} (${log.actor_phone_last4 ? '****' + log.actor_phone_last4 : '—'})` : (log.actor_id ? `User #${log.actor_id}` : 'System');
      const actionLabel = ACTION_LABELS[log.action] || log.action;
      const entityLabel = ENTITY_LABELS[log.entity] || log.entity;
      const entityId = log.entity_id !== null ? `#${log.entity_id}` : '—';
      const detail = escapeHtml(formatDetail(log.detail));
      return `
        <tr>
          <td style="font-size:11px;white-space:nowrap;">${formatDate(log.created_at)}</td>
          <td><span class="badge" style="background:var(--accent-soft);color:var(--accent);padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;">${escapeHtml(actionLabel)}</span></td>
          <td style="font-size:11px;">${escapeHtml(entityLabel)} ${entityId}</td>
          <td style="font-size:11px;">${actor}</td>
          <td style="font-size:10px;color:var(--muted);font-family:monospace;">${escapeHtml(log.ip || '—')}</td>
          <td style="font-size:10px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:monospace;" title="${detail}">${detail}</td>
        </tr>
      `;
    }).join('');
    return `
      <div class="table-wrap" style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:var(--bg);border-bottom:1px solid var(--line);">
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Time</th>
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Action</th>
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Entity</th>
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Actor</th>
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">IP</th>
              <th style="text-align:left;padding:10px 8px;font-weight:600;color:var(--muted);font-size:10px;text-transform:uppercase;">Detail</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderPagination() {
    const totalPages = Math.ceil(STATE.total / STATE.perPage);
    if (totalPages <= 1) return '';
    let pagesHtml = '';
    const start = Math.max(1, STATE.page - 2);
    const end = Math.min(totalPages, STATE.page + 2);
    if (start > 1) pagesHtml += `<button type="button" data-page="1" class="page-btn">1</button>`;
    if (start > 2) pagesHtml += `<span class="page-ellipsis">…</span>`;
    for (let p = start; p <= end; p++) {
      pagesHtml += `<button type="button" data-page="${p}" class="page-btn ${p === STATE.page ? 'active' : ''}">${p}</button>`;
    }
    if (end < totalPages - 1) pagesHtml += `<span class="page-ellipsis">…</span>`;
    if (end < totalPages) pagesHtml += `<button type="button" data-page="${totalPages}" class="page-btn">${totalPages}</button>`;
    return `
      <div class="pagination" style="display:flex;justify-content:center;align-items:center;gap:8px;margin-top:16px;">
        <button type="button" id="prevPage" ${STATE.page === 1 ? 'disabled' : ''} class="button" style="min-height:auto;padding:6px 12px;">Previous</button>
        <div class="page-numbers" style="display:flex;gap:4px;">${pagesHtml}</div>
        <button type="button" id="nextPage" ${STATE.page === totalPages ? 'disabled' : ''} class="button" style="min-height:auto;padding:6px 12px;">Next</button>
        <span style="font-size:12px;color:var(--muted);">Page ${STATE.page} of ${totalPages} (${STATE.total} total)</span>
      </div>
    `;
  }

  async function render() {
    const bodyHtml = `
      <section class="page-heading">
        <div>
          <div class="eyebrow"><span></span> ACTIVITY LOG</div>
          <h1>Audit Trail</h1>
          <p>Tamper-evident log of all administrative and security-relevant actions.</p>
        </div>
      </section>
      ${renderFilters()}
      ${STATE.loading ? '<div style="text-align:center;padding:40px;color:var(--muted);">Loading…</div>' : STATE.error ? `<div class="empty-state" style="padding:24px;"><div class="empty-msg">${escapeHtml(STATE.error)}</div></div>` : renderTable()}
      ${renderPagination()}
    `;

    if (!cachedUser) {
      cachedUser = await apiAuth.me();
    }
    container.innerHTML = renderShell('audit-log', bodyHtml, cachedUser);
    initIcons();
    bindEvents();
  }

  function bindEvents() {
    const form = document.getElementById('auditFilters');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        STATE.filter = {
          action: fd.get('action') || '',
          entity: fd.get('entity') || '',
          entity_id: fd.get('entity_id') || '',
          actor_id: fd.get('actor_id') || '',
          date_from: fd.get('date_from') || '',
          date_to: fd.get('date_to') || '',
        };
        STATE.page = 1;
        load();
      });
    }
    document.getElementById('clearFilters')?.addEventListener('click', () => {
      STATE.filter = { action: '', entity: '', entity_id: '', actor_id: '', date_from: '', date_to: '' };
      STATE.page = 1;
      render();
      load();
    });
    document.querySelectorAll('.page-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.page = parseInt(btn.dataset.page, 10);
        load();
      });
    });
    document.getElementById('prevPage')?.addEventListener('click', () => {
      if (STATE.page > 1) { STATE.page--; load(); }
    });
    document.getElementById('nextPage')?.addEventListener('click', () => {
      const totalPages = Math.ceil(STATE.total / STATE.perPage);
      if (STATE.page < totalPages) { STATE.page++; load(); }
    });
  }

  await load();
}
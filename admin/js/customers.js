import Data from './data.js';
import { peso } from './format.js';
import { initIcons, emptyState, EMPTY_ICON, countUp, openModal, closeModal } from './shell.js';

const STATE = {
  customers: [],
  search: '',
  filter: 'all',
  sort: 'spend',
  page: 1,
  pageSize: 10,
  selectedId: null,
  loading: false,
  error: null,
};

const els = {};

export function initCustomers(container) {
  els.container = container;
  window.__amkGlobalSearchHandled = true;
  window.addEventListener('amk-global-search', (e) => {
    STATE.search = String((e && e.detail && e.detail.q) || '').toLowerCase().trim();
    STATE.page = 1;
    render();
  });
  if (Data.isLoaded && Data.isLoaded()) {
    STATE.customers = Data.buildCustomerRows();
    STATE.loading = false;
    STATE.error = null;
    render();
  } else {
    load();
  }
}

function render() {
  if (STATE.loading) {
    els.container.innerHTML = loadingState();
    initIcons();
    return;
  }
  if (STATE.error) {
    els.container.innerHTML = errorState();
    initIcons();
    return;
  }

  const filtered = filterCustomers();
  const sorted = sortCustomers(filtered);
  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / STATE.pageSize));
  if (STATE.page > pageCount) STATE.page = pageCount;
  const paged = paginate(sorted);

  const stats = Data.computeStats();
  const mostOrdered = Data.computeMostOrdered();

  selectDefault();

  els.container.innerHTML = pageHtml(stats, mostOrdered, total, paged, pageCount);
  initIcons();
  els.container.querySelectorAll('[data-count]').forEach((el) => {
    const value = Number(el.dataset.count);
    const fmt = el.dataset.fmt;
    const formatter = fmt === 'peso' ? (n) => peso(n) : (fmt === 'pct' ? (n) => n + '%' : (n) => String(Math.round(n)));
    countUp(el, value, formatter);
  });
  els.container.querySelectorAll('.table-wrap').forEach((el) => el.classList.add('list-refresh'));
  els.container.querySelectorAll('.empty-state').forEach((el) => el.classList.add('empty-fade'));
  const profileCard = els.container.querySelector('.profile-card');
  if (profileCard) profileCard.classList.add('detail-panel-fade');
  bindEvents();
  initProfileHandlers();
}

function loadingState() {
  return `
    <section class="page-heading"><div>
      <div class="eyebrow"><span></span> CUSTOMER MANAGEMENT</div>
      <h1>Customer Directory</h1>
      <p>Loading customer accounts\u2026</p>
    </div></section>
    <div class="empty-state">${EMPTY_ICON}<div class="empty-msg">Loading\u2026</div></div>
  `;
}

function errorState() {
  return `
    <section class="page-heading"><div>
      <div class="eyebrow"><span></span> CUSTOMER MANAGEMENT</div>
      <h1>Customer Directory</h1>
      <p>Unable to load customers.</p>
    </div></section>
    <div class="empty-state">${EMPTY_ICON}<div class="empty-msg">${escapeHtml(STATE.error)}. <button type="button" id="retryBtn">Retry</button></div></div>
  `;
}

function pageHtml(stats, mostOrdered, total, paged, pageCount) {
  return `
    <section class="page-heading">
      <div>
        <div class="eyebrow"><span></span> CUSTOMER MANAGEMENT</div>
        <h1>Customer Directory</h1>
        <p>Manage customer accounts and their order history.</p>
      </div>
      <div class="heading-actions">
        <button type="button" class="button button-light" id="exportBtn"><i data-lucide="download"></i> Export Customer List</button>
      </div>
    </section>

    <section class="stats-grid">
      <article class="stat-card">
        <div><p>TOTAL CUSTOMERS</p><strong data-count="${stats.totalCustomers}" data-fmt="plain">${stats.totalCustomers}</strong></div>
        <span class="stat-icon"><i data-lucide="users"></i></span>
      </article>
      <article class="stat-card">
        <div><p>RETURNING CUSTOMERS</p><strong data-count="${stats.returning}" data-fmt="plain">${stats.returning}</strong><small>Repeat rate <b class="rate">${stats.repeatRate}%</b></small></div>
        <span class="stat-icon"><i data-lucide="refresh-cw"></i></span>
      </article>
      <article class="stat-card">
        <div><p>AVERAGE ORDER VALUE</p><strong data-count="${Math.round(stats.avgOrderValue)}" data-fmt="peso">${peso(Math.round(stats.avgOrderValue))}</strong><small class="muted">Excluding cancelled</small></div>
        <span class="stat-icon"><i data-lucide="wallet"></i></span>
      </article>
      <article class="stat-card">
        <div><p>ORDERS AWAITING ACTION</p><strong data-count="${stats.pendingCount}" data-fmt="plain">${stats.pendingCount}</strong><small class="positive">Pending confirmation</small></div>
        <span class="stat-icon"><i data-lucide="clock-3"></i></span>
      </article>
    </section>

    <section class="content-grid">
      <div class="directory-column">
        <section class="directory-card">
          <div class="toolbar">
            <label class="table-search"><i data-lucide="search"></i><input id="customerSearch" type="search" placeholder="Search name or phone"></label>
            <select id="sortSelect" aria-label="Sort customers">
              <option value="spend" ${STATE.sort === 'spend' ? 'selected' : ''}>Sort: Highest Lifetime Spend</option>
              <option value="name" ${STATE.sort === 'name' ? 'selected' : ''}>Sort: Name A\u2013Z</option>
              <option value="orders" ${STATE.sort === 'orders' ? 'selected' : ''}>Sort: Most Orders</option>
              <option value="latest" ${STATE.sort === 'latest' ? 'selected' : ''}>Sort: Latest Order</option>
            </select>
          </div>
          <div class="filter-row">
            <button class="filter-chip ${STATE.filter === 'all' ? 'selected' : ''}" data-filter="all">All (${stats.totalCustomers})</button>
            <button class="filter-chip ${STATE.filter === 'frequent' ? 'selected' : ''}" data-filter="frequent"><i data-lucide="refresh-cw"></i> Frequent</button>
            <button class="filter-chip ${STATE.filter === 'new' ? 'selected' : ''}" data-filter="new"><i data-lucide="user"></i> New</button>
            <button class="filter-chip ${STATE.filter === 'recent' ? 'selected' : ''}" data-filter="recent"><i data-lucide="clock-3"></i> Recent (30 days)</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Customer Details</th><th>Order History</th><th>Favorite Kakanin</th><th>Customer Type</th><th>Quick Actions</th></tr></thead>
              <tbody id="customerRows">${paged.map((c) => rowHtml(c, c.id === STATE.selectedId)).join('')}</tbody>
            </table>
            ${total === 0 ? `<div id="emptyState" class="empty-state">${EMPTY_ICON}<div class="empty-msg">No customers match your search.</div></div>` : ''}
          </div>
          <div class="table-footer">
            <span>Showing <b>${paged.length ? ((STATE.page - 1) * STATE.pageSize + 1) + '-' + ((STATE.page - 1) * STATE.pageSize + paged.length) : '0'}\u2013${paged.length ? Math.min(STATE.page * STATE.pageSize, total) : 0}</b> of ${total} customers</span>
            <div class="pagination">
              <button ${STATE.page === 1 ? 'disabled' : ''} aria-label="Previous page"><i data-lucide="chevron-left"></i></button>
              ${renderPageButtons(pageCount)}
              <button ${STATE.page === pageCount ? 'disabled' : ''} aria-label="Next page"><i data-lucide="chevron-right"></i></button>
            </div>
          </div>
        </section>

        <section class="preferences-card">
          <div class="preferences-heading"><span class="flower-icon"><i data-lucide="flower-2"></i></span><div><small>Most Ordered Kakanin</small><h3>Top varieties by order items</h3></div></div>
          ${mostOrdered.map((m) => `
            <div class="preference-row">
              <span>${escapeHtml(m.name)}</span>
              <div class="mini-progress"><span style="width:${m.pct}%"></span></div>
              <b>${m.pct}%</b>
            </div>
          `).join('') || '<div class="empty-state">' + EMPTY_ICON + '<div class="empty-msg">No order items yet.</div></div>'}
        </section>
      </div>

      <aside class="profile-card" id="profileCard">
        <div id="profileContent">${renderProfile(STATE.selectedId)}</div>
      </aside>
    </section>
  `;
}

function renderPageButtons(pageCount) {
  const out = [];
  const show = [];
  if (pageCount <= 7) {
    for (let i = 1; i <= pageCount; i++) show.push(i);
  } else {
    const p = STATE.page;
    show.push(1);
    if (p > 3) show.push('...');
    for (let i = Math.max(2, p - 1); i <= Math.min(pageCount - 1, p + 1); i++) show.push(i);
    if (p < pageCount - 2) show.push('...');
    show.push(pageCount);
  }
  show.forEach((v) => {
    if (v === '...') out.push('<span style="padding:0 5px;color:var(--muted);font-size:11px;">\u2026</span>');
    else out.push(`<button class="page-btn ${v === STATE.page ? 'page-current' : ''}" data-page="${v}">${v}</button>`);
  });
  return out.join('');
}

function rowHtml(c, selected) {
  const initials = initialsOf(c.name);
  const typeClass = c.type.toLowerCase();
  const last = c.lastOrder ? new Date(c.lastOrder.createdAt).toLocaleDateString() : '\u2014';
  const spend = c.lifetimeSpend.toLocaleString();
  return `
    <tr data-id="${c.id}" class="${selected ? 'selected-row' : ''}" style="${selected ? 'background:#f9eedf;' : ''}">
      <td data-label="Customer Details">
        <div class="customer-cell">
          <span class="initials">${initials}</span>
          <div>
            <strong>${escapeHtml(c.name)}</strong>
            <small>+63 ${c.phone.replace(/^0/, '')} \u00B7 ${c.orderCount} order${c.orderCount !== 1 ? 's' : ''}</small>
          </div>
        </div>
      </td>
      <td data-label="Order History">
        <strong>${c.orderCount} Order${c.orderCount !== 1 ? 's' : ''}</strong>
        <small class="amount">${peso(c.lifetimeSpend)}</small>
        <small style="color:#332b25;">Last: ${last}</small>
      </td>
      <td data-label="Favorite Kakanin">
        <strong>${escapeHtml(c.favoriteName)}</strong>
        <small>${escapeHtml(c.favoriteDetail)}</small>
      </td>
      <td data-label="Customer Type"><span class="type-pill ${typeClass}">${c.type}</span></td>
      <td data-label="Quick Actions">
        <div class="row-actions">
          <button type="button" class="view-btn" data-id="${c.id}" aria-label="View ${escapeHtml(c.name)}"><i data-lucide="file-text"></i></button>
          <button type="button" class="call-btn" data-id="${c.id}" aria-label="Call ${escapeHtml(c.name)}"><i data-lucide="phone"></i></button>
        </div>
      </td>
    </tr>
  `;
}

function initialsOf(name) {
  return (name || '').split(' ').map((w) => w[0]).filter(Boolean).join('').toUpperCase().slice(0, 2) || '?';
}

function escapeHtml(t) {
  const d = document.createElement('div');
  d.textContent = t;
  return d.innerHTML;
}

function filterCustomers() {
  const q = STATE.search;
  return STATE.customers.filter((c) => {
    const matchText = !q || c.name.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, '')) || c.phone.toLowerCase().includes(q);
    let matchFilter = true;
    if (STATE.filter === 'frequent') matchFilter = c.type === 'Frequent';
    else if (STATE.filter === 'new') matchFilter = c.type === 'New';
    else if (STATE.filter === 'recent') matchFilter = c.recent;
    return matchText && matchFilter;
  });
}

function sortCustomers(arr) {
  const s = [...arr];
  if (STATE.sort === 'name') return s.sort((a, b) => a.name.localeCompare(b.name));
  if (STATE.sort === 'orders') return s.sort((b, a) => a.orderCount - b.orderCount || b.lifetimeSpend - a.lifetimeSpend);
  if (STATE.sort === 'latest') return s.sort((b, a) => (a.lastOrder ? new Date(a.lastOrder.createdAt).getTime() : 0) - (b.lastOrder ? new Date(b.lastOrder.createdAt).getTime() : 0));
  return s.sort((b, a) => a.lifetimeSpend - b.lifetimeSpend);
}

function paginate(arr) {
  const start = (STATE.page - 1) * STATE.pageSize;
  return arr.slice(start, start + STATE.pageSize);
}

function bindEvents() {
  document.getElementById('customerSearch')?.addEventListener('input', (e) => {
    STATE.search = e.target.value.toLowerCase().trim();
    STATE.page = 1;
    render();
  });
  document.getElementById('sortSelect')?.addEventListener('change', (e) => {
    STATE.sort = e.target.value;
    STATE.page = 1;
    render();
  });
  document.querySelectorAll('.filter-chip').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.filter-chip').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      STATE.filter = b.dataset.filter;
      STATE.page = 1;
      render();
    });
  });
  document.querySelectorAll('.view-btn').forEach((b) => b.addEventListener('click', () => { STATE.selectedId = b.dataset.id; render(); }));
  document.querySelectorAll('.call-btn').forEach((b) => b.addEventListener('click', () => {
    const c = STATE.customers.find((x) => x.id === b.dataset.id);
    if (c) location.href = `tel:${c.phone}`;
  }));
  document.querySelectorAll('.page-btn').forEach((b) => b.addEventListener('click', () => {
    STATE.page = Number(b.dataset.page);
    render();
  }));
  document.querySelectorAll('button[aria-label="Previous page"]').forEach((b) => b.addEventListener('click', () => { if (STATE.page > 1) { STATE.page--; render(); } }));
  document.querySelectorAll('button[aria-label="Next page"]').forEach((b) => b.addEventListener('click', () => { STATE.page++; render(); }));
  document.getElementById('exportBtn')?.addEventListener('click', exportCsv);
  document.getElementById('retryBtn')?.addEventListener('click', () => { STATE.error = null; load(); });
}

function selectDefault() {
  if (!STATE.selectedId && STATE.customers.length) STATE.selectedId = STATE.customers[0].id;
}

async function load() {
  STATE.loading = true;
  render();
  try {
    await Data.load();
    STATE.customers = Data.buildCustomerRows();
    STATE.loading = false;
    STATE.error = null;
    render();
  } catch (err) {
    STATE.loading = false;
    STATE.error = err && err.message ? err.message : 'Failed to load customers.';
    render();
  }
}

function renderProfile(customerId) {
  const c = STATE.customers.find((x) => x.id === customerId);
  if (!c) return `    <div class="empty-state">${EMPTY_ICON}<div class="empty-msg">Select a customer.</div></div>`;
  const orders = Data.getCustomerOrders(c.id);
  const notes = Data.getOwnerNotes(c.id);
  const initials = initialsOf(c.name);
  const recent = orders.slice(0, 5);

  return `
    <div class="profile-top">
      <div class="profile-avatar">${initials}</div>
      <div class="profile-name">
        <h2>${escapeHtml(c.name)}</h2>
        <span>${c.type} customer</span>
      </div>
    </div>
    <div class="contact-list">
      <p><i data-lucide="phone"></i> <a href="tel:${c.phone}">${c.phone}</a></p>
      <p><i data-lucide="calendar"></i> Customer since <b>${new Date(c.createdAt).toLocaleDateString()}</b></p>
    </div>
    <div class="note-box">
      <div><i data-lucide="notebook-pen"></i><strong>Owner Notes</strong></div>
      <textarea id="ownerNotes" rows="3" style="width:100%;border:1px solid #f3dfc5;border-radius:6px;background:#fff;padding:8px;font:inherit;resize:vertical;margin-top:6px;" aria-label="Owner notes for ${escapeHtml(c.name)}">${escapeHtml(notes)}</textarea>
      <button type="button" id="saveNotesBtn" style="margin-top:8px;padding:6px 12px;border:1px solid #754426;background:#fff;border-radius:6px;color:#754426;font-weight:700;cursor:pointer;">Save Notes</button>
    </div>
    <div class="profile-metrics">
      <div><small>Total Orders</small><strong>${c.orderCount} Orders</strong></div>
      <div><small>Lifetime Spend</small><strong>${peso(c.lifetimeSpend)}</strong></div>
    </div>
    <div class="recent-orders-heading"><h3>Recent Orders</h3></div>
    ${recent.length ? recent.map((o) => {
      const itemsSummary = (o.items || []).map((i) => `${i.quantity}\u00D7 ${i.trayPackageName}`).join(', ');
      return `
        <div class="recent-order">
          <div>
            <strong>${o.id}</strong>
            <small>${escapeHtml(itemsSummary)}</small>
          </div>
          <span>${new Date(o.createdAt).toLocaleDateString()}</span>
        </div>
      `;
    }).join('') : `    <div class="empty-state">${EMPTY_ICON}<div class="empty-msg">No orders yet.</div></div>`}
    <div class="profile-actions">
      <button type="button" class="button button-light call-profile-btn" data-phone="${c.phone}"><i data-lucide="phone"></i> Call</button>
      <!-- TODO: Re-enable when backend provides reset password endpoint -->
      <button type="button" class="button button-primary reset-pw-btn" data-id="${c.id}" style="display:none;"><i data-lucide="rotate-ccw"></i> Reset password</button>
    </div>
  `;
}

function exportCsv() {
  const rows = STATE.customers.map((c) => [c.name, c.phone, c.orderCount, c.lifetimeSpend, c.lastOrder ? new Date(c.lastOrder.createdAt).toISOString().slice(0, 10) : '']);
  const lines = ['name,phone,orders,lifetime_spend,last_order'];
  rows.forEach((r) => lines.push(r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kakanin-customers.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function showTemporaryPasswordModal(customerName, tempPassword) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'resetPasswordTitle');
  overlay.innerHTML = `
    <div class="modal-dialog" id="resetPasswordModal">
      <h2 id="resetPasswordTitle">Temporary password for ${escapeHtml(customerName)}</h2>
      <p>Share this temporary password with the customer. They can change it after logging in.</p>
      <p style="font-family:monospace;font-size:16px;font-weight:700;color:var(--ink);background:var(--cream);border:1px solid var(--line-soft);border-radius:8px;padding:10px;text-align:center;user-select:all;">${escapeHtml(tempPassword)}</p>
      <div class="modal-actions">
        <button type="button" class="btn-confirm" id="resetPasswordDone">Done</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.setAttribute('open', 'true');
  const dialog = overlay.querySelector('.modal-dialog');
  openModal(dialog);
  const close = () => {
    overlay.removeAttribute('open');
    closeModal(dialog, () => overlay.remove());
  };
  document.getElementById('resetPasswordDone')?.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.getElementById('resetPasswordDone')?.focus();
}

function initProfileHandlers() {
  document.getElementById('saveNotesBtn')?.addEventListener('click', () => {
    const c = STATE.customers.find((x) => x.id === STATE.selectedId);
    if (!c) return;
    const ta = document.getElementById('ownerNotes');
    Data.saveOwnerNotes(c.id, ta.value);
    const btn = document.getElementById('saveNotesBtn');
    const old = btn.textContent;
    btn.textContent = 'Saved';
    setTimeout(() => { btn.textContent = old; }, 1200);
  });
  // TODO: Re-enable when backend provides reset password endpoint
  // document.querySelectorAll('.reset-pw-btn').forEach((b) => b.addEventListener('click', () => {
  //   const c = STATE.customers.find((x) => x.id === b.dataset.id);
  //   if (!c) return;
  //   const tmp = Data.resetCustomerPassword(c.id);
  //   showTemporaryPasswordModal(c.name, tmp);
  // }));
  document.querySelectorAll('.call-profile-btn').forEach((b) => {
    b.addEventListener('click', () => { location.href = `tel:${b.dataset.phone}`; });
  });
}
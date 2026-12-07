import Data from './data.js';
import { initIcons, emptyState, EMPTY_ICON, countUp, loadBadgeCounts, updateBadges } from './shell.js';
import { state } from '../../src/lib/state.js';
import { peso } from './format.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const RANGES = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [0, 'All time']];
const STATUS = { pending: ['Pending', '#e0a21b'], confirmed: ['Confirmed', '#4a7fd1'], ready: ['Ready', '#3f9b5c'], completed: ['Completed', '#6b5a4c'], cancelled: ['Cancelled', '#c75b52'] };
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
let range = 30;
const kpiState = new Map();

export function initOverview(container) {
  render(container);
  window.__amkGlobalSearchHandled = true;
  window.addEventListener('amk-global-search', (e) => {
    const q = String((e && e.detail && e.detail.q) || '').toLowerCase().trim();
    if (!q) return;
    window.location.href = `orders.html?q=${encodeURIComponent(q)}`;
  });
}


const kpi = (label, value, note, icon, countCfg) => {
  const countHtml = countCfg ? ` data-count="${countCfg.value}" data-fmt="${countCfg.fmt}"` : '';
  return `<article class="stat-card"><div><p>${label}</p><strong${countHtml}>${value}</strong><small class="muted">${note}</small></div><span class="stat-icon"><i data-lucide="${icon}"></i></span></article>`;
};

function bars(rows, fmt, crown) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return rows.map((r, i) => `<div class="bar-row"><span class="bar-label">${esc(r.label)}${crown && i === 0 ? '<em class="crown">Best seller</em>' : ''}</span><div class="bar-track"><span class="bar-fill" style="width:${Math.max(3, Math.round((r.value / max) * 100))}%"></span></div><b>${fmt(r)}</b></div>`).join('');
}

function trendChart(t, total, rngLabel) {
  const W = 640, H = 190, pad = 26, maxW = 24, gap = 6;
  const base = H - pad;
  const max = Math.max(1, ...t.map((b) => b.value));
  const peak = t.reduce((a, b) => (b.value > a.value ? b : a), { label: '', value: 0 });
  const slot = W / Math.max(t.length, 1);
  const barW = Math.min(maxW, Math.max(1, slot - gap));
  const rects = t.map((b, i) => {
    const x = Math.round(i * slot + slot / 2 - barW / 2);
    if (b.value <= 0) return `<rect class="trend-bar" x="${x}" y="${base - 2}" width="${Math.round(barW)}" height="2" rx="1"><title>${esc(b.label)}: ${peso(b.value)}</title></rect>`;
    const h = Math.round((b.value / max) * (H - pad * 2));
    return `<rect class="trend-bar" x="${x}" y="${base - h}" width="${Math.round(barW)}" height="${h}" rx="2"><title>${esc(b.label)}: ${peso(b.value)}</title></rect>`;
  }).join('');
  const last = t.length - 1;
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  const target = narrow ? 3 : 6;
  const step = Math.max(1, Math.floor(last / Math.max(target - 1, 1)));
  const show = new Set([0, last]);
  for (let i = 0; i <= last; i += step) show.add(i);
  const cells = t.map((b, i) => show.has(i)
    ? `<span class="trend-label${i === 0 ? ' trend-first' : ''}${i === last ? ' trend-last' : ''}">${esc(b.label)}</span>`
    : `<span class="trend-label trend-hidden"></span>`).join('');
  const svg = `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sales trend, ${esc(rngLabel)} - ${peso(total || 0)} total revenue"><line x1="0" y1="${base}" x2="${W}" y2="${base}" stroke="#d8cbb8" stroke-width="1"/>${rects}</svg>`;
  if (t.length === 0 || peak.value <= 0) return svg + `<div class="trend-none">No sales in this period</div>`;
  return `<p class="trend-peak">Peak ${peso(peak.value)} \u00B7 ${esc(peak.label)}</p>${svg}<div class="trend-labels">${cells}</div>`;
}

function insights(a) {
  const out = [];
  if (a.best[0]) out.push(`<b>${esc(a.best[0].name)}</b> is the best seller: ${a.best[0].pct}% of all pieces ordered, in ${a.best[0].orders} order${a.best[0].orders === 1 ? '' : 's'}.`);
  if (a.best.length > 1) out.push(`Slowest mover: <b>${esc(a.best[a.best.length - 1].name)}</b> (${a.best[a.best.length - 1].pct}% of pieces). Consider promoting it in a mixed bilao.`);
  const d = a.wd.indexOf(Math.max(...a.wd));
  if (a.wd[d] > 0) out.push(`Busiest pickup day: <b>${DAYS[d]}</b> (${a.wd[d]} order${a.wd[d] === 1 ? '' : 's'}). Plan production the day before.`);
  const tray = Object.entries(a.trays).sort((x, y) => y[1] - x[1])[0];
  if (tray) out.push(`Most popular size: <b>${esc(tray[0])}</b> (${tray[1]} ordered).`);
  if (a.orders) out.push(`${a.cancelRate}% of orders in this period were cancelled; ${a.repeatPct}% of buyers ordered more than once.`);
  return out.length ? `<ul class="insight-list">${out.map((x) => `<li>${x}</li>`).join('')}</ul>` : emptyState(EMPTY_ICON, 'Insights appear once orders come in.');
}

function formatPickupDate(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  if (!m) return String(ymd || '');
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' });
}
function formatPickupTime(time) {
  if (!time) return 'No set time';
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time));
  if (!m) return 'No set time';
  let h = Number(m[1]); const min = m[2]; const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${min} ${ap}`;
}

function needsAction(list) {
  return `<table><thead><tr><th>Order</th><th>Customer</th><th>Pickup</th><th>Total</th><th>Action</th></tr></thead><tbody>${list.map((o) => `<tr><td><strong>${esc(o.id)}</strong></td><td>${esc(o.customerName)}<small><a href="tel:${esc(o.customerPhone)}">${esc(o.customerPhone)}</a></small></td><td>${esc(formatPickupDate(o.preferredPickupDate))}<small>${esc(formatPickupTime(o.preferredPickupTime))}</small></td><td><strong>${peso(o.totalPrice)}</strong></td><td><button class="button button-primary" style="min-height:34px;padding:0 12px" data-action="confirm" data-id="${esc(o.id)}">Confirm</button> <button class="button button-light" style="min-height:34px;padding:0 12px" data-action="cancel" data-id="${esc(o.id)}">Cancel</button></td></tr>`).join('')}</tbody></table>`;
}

function upcoming(grouped) {
  const days = Object.entries(grouped).filter(([, l]) => l.length);
  if (!days.length) return emptyState(EMPTY_ICON, 'No pickups scheduled in the next 7 days.');
  return days.map(([date, l]) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const label = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('en-PH', { weekday: 'long', month: 'short', day: 'numeric' }) : date;
    return `<div style="padding:8px 18px;border-top:1px solid var(--line-soft)"><b>${esc(label)}</b><small style="display:block;color:var(--muted)">${l.map((o) => `${esc(o.id)} \u00B7 ${esc(o.customerName)} \u00B7 ${esc(formatPickupTime(o.preferredPickupTime))}`).join('<br>')}</small></div>`;
  }).join('');
}

function exportCsv(a) {
  const cell = (v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const rows = [['Kakanin', 'Pieces ordered', 'Orders', 'Share of pieces (%)'], ...a.best.map((b) => [b.name, b.pieces, b.orders, b.pct]), [], ['Period', 'Revenue (PHP)', 'Orders'], ...a.trend.map((t) => [t.label, t.value, t.orders])];
  const blob = new Blob([rows.map((r) => r.map(cell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `kakanin-analytics-${range || 'all'}.csv` });
  link.click(); URL.revokeObjectURL(link.href);
}

function render(container) {
  const a = Data.getAnalytics(range);
  const pending = Data.getOrdersByStatus('pending');
  const ready = Data.getOrdersByStatus('confirmed').concat(Data.getOrdersByStatus('ready'));
  const stackTotal = Object.values(a.status).reduce((x, y) => x + y, 0);
  const rangeLabel = (RANGES.find((r) => r[0] === range) || RANGES[1])[1].toLowerCase();
  const ov = Data.getOverview() || {};

  container.innerHTML = `
    <section class="page-heading">
      <div><div class="eyebrow"><span></span> OVERVIEW &amp; ANALYTICS</div><h1>Store Overview</h1><p>Orders, pickups and what sells best.</p></div>
      <div class="heading-actions"><button class="button button-light" id="exportBtn"><i data-lucide="download"></i> Export report (CSV)</button></div>
    </section>

    <section class="stats-grid">
      ${kpi('PENDING ORDERS', Number(ov.pending_count) || pending.length, 'Awaiting your action', 'clock-3', { value: Number(ov.pending_count) || pending.length, fmt: 'plain' })}
      ${kpi('CONFIRMED / READY', (Number(ov.confirmed_count)||0) + (Number(ov.ready_count)||0) || ready.length, 'Preparing for pickup', 'package-check', { value: (Number(ov.confirmed_count)||0) + (Number(ov.ready_count)||0) || ready.length, fmt: 'plain' })}
      ${kpi("TODAY'S PICKUPS", Number(ov.today_pickups) || Data.getTodayPickups().length, 'Scheduled for today', 'truck', { value: Number(ov.today_pickups) || Data.getTodayPickups().length, fmt: 'plain' })}
      ${kpi('COMPLETED REVENUE (MONTH)', peso(ov.completed_sales_total != null ? ov.completed_sales_total : Data.getCompletedRevenueThisMonth()), 'Completed orders only', 'wallet', { value: Number(ov.completed_sales_total != null ? ov.completed_sales_total : Data.getCompletedRevenueThisMonth()) || 0, fmt: 'peso' })}
    </section>

    <div class="row-between" style="margin-top:26px"><h2 class="section-title">Sales analytics</h2><div class="range-chips" role="group" aria-label="Date range">${RANGES.map(([d, l]) => `<button class="range-chip${d === range ? ' selected' : ''}" data-range="${d}" aria-pressed="${d === range}">${l}</button>`).join('')}</div></div>
    <section class="stats-grid" style="margin-top:12px">
      ${kpi('REVENUE', peso(a.revenue), `${a.valid} order${a.valid === 1 ? '' : 's'}, cancelled excluded`, 'banknote', { value: a.revenue, fmt: 'peso' })}
      ${kpi('ORDERS', a.orders, `${a.cancelled} cancelled`, 'clipboard-list', { value: a.orders, fmt: 'plain' })}
      ${kpi('AVERAGE ORDER', peso(a.aov), 'Per non-cancelled order', 'receipt', { value: a.aov, fmt: 'peso' })}
      ${kpi('REPEAT BUYERS', a.repeatPct + '%', `${a.buyers} buyer${a.buyers === 1 ? '' : 's'}`, 'refresh-cw', { value: a.repeatPct, fmt: 'pct' })}
    </section>

    <section class="an-grid">
      <article class="an-card"><h2>Best-selling kakanin</h2><p class="sub">Ranked by pieces ordered, ${rangeLabel}. Cancelled orders excluded.</p>      ${a.best.length ? bars(a.best.slice(0, 6).map((b) => ({ label: b.name, value: b.pieces, pieces: b.pieces, orders: b.orders, pct: b.pct })), (r) => `${r.pieces} pcs \u00B7 ${r.pct}%`, true) : emptyState(EMPTY_ICON, 'No orders in this period yet.')}</article>
      <article class="an-card"><h2>Insights</h2><p class="sub">Generated from your orders</p>${insights(a)}</article>
    </section>

    <section class="an-card" style="margin-top:14px"><h2>Sales trend</h2><p class="sub">Revenue per ${a.weekly ? 'week' : 'day'}, ${rangeLabel}</p><div class="trend-wrap">${trendChart(a.trend, a.revenue, rangeLabel)}</div></section>

    <section class="an-grid three">
      <article class="an-card"><h2>Order status</h2><p class="sub">${stackTotal} order${stackTotal === 1 ? '' : 's'}</p>${stackTotal ? `<div class="stack">${Object.entries(a.status).map(([k, n]) => `<span style="width:${(n / stackTotal) * 100}%;background:${(STATUS[k] || ['', '#999'])[1]}" title="${(STATUS[k] || [k])[0]}: ${n}"></span>`).join('')}</div><div class="legend">${Object.entries(a.status).map(([k, n]) => `<span><i style="background:${(STATUS[k] || ['', '#999'])[1]}"></i>${esc((STATUS[k] || [k])[0])} ${n}</span>`).join('')}</div>` : emptyState(EMPTY_ICON, 'No orders yet.')}</article>
      <article class="an-card"><h2>Tray sizes</h2><p class="sub">Bilao and trays ordered</p>${Object.keys(a.trays).length ? bars(Object.entries(a.trays).sort((x, y) => y[1] - x[1]).map(([k, n]) => ({ label: k, value: n })), (r) => r.value) : emptyState(EMPTY_ICON, 'No data yet.')}</article>
      <article class="an-card"><h2>Pickup days</h2><p class="sub">Orders by pickup weekday</p>${a.wd.some(Boolean) ? bars(DAYS.map((d, i) => ({ label: d, value: a.wd[i] })), (r) => r.value) : emptyState(EMPTY_ICON, 'No data yet.')}</article>
    </section>

    <section class="directory-column" style="margin-top:22px">
      <section class="directory-card"><div class="row-between" style="padding:0 18px 12px"><h2 class="section-title">Needs action</h2><small style="color:var(--muted)">${pending.length} pending</small></div><div class="table-wrap">${pending.length ? needsAction(pending) : emptyState(EMPTY_ICON, 'No orders need action right now.')}</div></section>
      <section class="directory-card" style="margin-top:14px"><div class="row-between" style="padding:0 18px 12px"><h2 class="section-title">Upcoming pickups</h2><small style="color:var(--muted)">Next 7 days</small></div>${upcoming(Data.getUpcomingPickups(7))}</section>
    </section>`;

  initIcons();
  container.querySelectorAll('[data-count]').forEach((el) => {
    const value = Number(el.dataset.count);
    const fmt = el.dataset.fmt;
    const label = el.closest('.stat-card')?.querySelector('p')?.textContent?.trim() || '';
    const key = `${label}|${fmt}`;
    const formatter = fmt === 'peso' ? (n) => peso(n) : (fmt === 'pct' ? (n) => n + '%' : (n) => String(Math.round(n)));
    const prev = kpiState.get(key);
    if (prev !== value) {
      kpiState.set(key, value);
      countUp(el, value, formatter);
    } else {
      el.textContent = formatter(value);
    }
  });
  container.querySelectorAll('.table-wrap').forEach((el) => el.classList.add('list-refresh'));
  container.querySelectorAll('.empty-state').forEach((el) => el.classList.add('empty-fade'));
  container.querySelectorAll('.range-chip').forEach((b) => b.addEventListener('click', () => { range = Number(b.dataset.range); render(container); }));
  container.querySelector('#exportBtn')?.addEventListener('click', () => exportCsv(a));
  container.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.id;
    const status = b.dataset.action === 'confirm' ? 'confirmed' : 'cancelled';
    const res = await Data.updateOrderStatus(id, status);
    if (res && res.ok) {
      state.showToast(`Order ${id} updated to ${status}.`);
      updateBadges(await loadBadgeCounts());
    } else {
      const msg = res && res.error && res.error.message ? res.error.message : 'Could not update order status.';
      state.showToast(msg);
    }
    render(container);
  }));
}

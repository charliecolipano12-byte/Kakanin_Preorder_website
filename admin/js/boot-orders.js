import { renderShell, ownerGuard, bindShell, initIcons, getBadgeCounts, loadBadgeCounts, updateBadges } from './shell.js';
import { initOrders } from './orders.js';
import Data from './data.js';

async function boot() {
  const user = await ownerGuard();
  if (!user) return;

  const shell = document.getElementById('shell');
  const app = document.getElementById('app');
  const params = new URLSearchParams(location.search);
  const body = `<section id="ordersContent"></section>`;

  shell.innerHTML = renderShell('orders', body, user, getBadgeCounts());
  app.innerHTML = '';
  if (window.lucide) window.lucide.createIcons();
  bindShell();
  initIcons();
  updateBadges(await loadBadgeCounts());

  const content = document.getElementById('ordersContent');
  try {
    await Data.load();
  } catch (err) {
    content.innerHTML = `<div class="empty-state" style="padding:24px;"><div class="empty-msg">${(err && err.message) ? String(err.message).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';') : 'Failed to load orders.'}</div></div>`;
    initIcons();
    return;
  }
  updateBadges(await loadBadgeCounts());
  initOrders(document.getElementById('ordersContent'), { filter: params.get('filter') || 'all', q: params.get('q') || '' });
}

boot();
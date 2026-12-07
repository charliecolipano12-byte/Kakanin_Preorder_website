import { renderShell, ownerGuard, bindShell, initIcons, getBadgeCounts, loadBadgeCounts, updateBadges } from './shell.js';
import { initProducts } from './products.js';
import Data from './data.js';

async function boot() {
  const user = await ownerGuard();
  if (!user) return;

  const shell = document.getElementById('shell');
  const app = document.getElementById('app');

  const body = `<section id="productsContainer"></section>`;

  shell.innerHTML = renderShell('products', body, user, getBadgeCounts());
  app.innerHTML = '';
  if (window.lucide) window.lucide.createIcons();
  bindShell();
  initIcons();
  updateBadges(await loadBadgeCounts());

  const content = document.getElementById('productsContainer');
  try {
    await Data.load();
  } catch (err) {
    content.innerHTML = `<div class="empty-state" style="padding:24px;"><div class="empty-msg">${(err && err.message) ? String(err.message).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';') : 'Failed to load data.'}</div></div>`;
    initIcons();
    return;
  }
  updateBadges(await loadBadgeCounts());
  initProducts(content);
}

boot();
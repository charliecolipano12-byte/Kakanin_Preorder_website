import { renderShell, ownerGuard, bindShell, initIcons, getBadgeCounts, loadBadgeCounts, updateBadges } from './shell.js';
import { initOverview } from './overview.js';
import Data from './data.js';

async function boot() {
  const user = await ownerGuard();
  if (!user) return;

  const shell = document.getElementById('shell');
  const app = document.getElementById('app');

  const body = `<section id="overviewContent"></section>`;

  shell.innerHTML = renderShell('overview', body, user, getBadgeCounts());
  app.innerHTML = '';
  if (window.lucide) window.lucide.createIcons();
  bindShell();
  initIcons();
  updateBadges(await loadBadgeCounts());

  const content = document.getElementById('overviewContent');
  try {
    await Data.load();
  } catch (err) {
    content.innerHTML = `<div class="empty-state" style="padding:24px;"><div class="empty-msg">${(err && err.message) ? String(err.message).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';') : 'Failed to load data.'}</div></div>`;
    initIcons();
    return;
  }
  updateBadges(await loadBadgeCounts());
  initOverview(document.getElementById('overviewContent'));
}

boot();
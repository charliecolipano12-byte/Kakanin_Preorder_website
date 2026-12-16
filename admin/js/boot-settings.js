import { renderShell, ownerGuard, bindShell, initIcons, getBadgeCounts, loadBadgeCounts, updateBadges } from './shell.js';
import { initSettings } from './settings.js';
import Data from './data.js';

async function boot() {
  const user = await ownerGuard();
  if (!user) return;

  const shell = document.getElementById('shell');
  const app = document.getElementById('app');

  const body = `<section id="settingsContainer"></section>`;

  shell.innerHTML = renderShell('settings', body, user, getBadgeCounts());
  app.innerHTML = '';
  if (window.lucide) window.lucide.createIcons();
  bindShell();
  initIcons();
  updateBadges(await loadBadgeCounts());

  const content = document.getElementById('settingsContainer');
  await Data.load();
  initSettings(content);
}

boot();
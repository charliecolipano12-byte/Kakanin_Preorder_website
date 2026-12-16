import { renderShell, ownerGuard, bindShell, initIcons, getBadgeCounts, loadBadgeCounts, updateBadges } from './shell.js';
import { initAuditLog } from './audit-log.js';

async function boot() {
  const user = await ownerGuard();
  if (!user) return;

  const shell = document.getElementById('shell');
  const app = document.getElementById('app');

  const body = `<section id="auditLogContent"></section>`;

  shell.innerHTML = renderShell('audit-log', body, user, getBadgeCounts());
  app.innerHTML = '';
  if (window.lucide) window.lucide.createIcons();
  bindShell();
  initIcons();
  updateBadges(await loadBadgeCounts());

  const content = document.getElementById('auditLogContent');
  try {
    const params = Object.fromEntries(new URLSearchParams(location.search));
    await initAuditLog(content, params);
  } catch (err) {
    content.innerHTML = `<div class="empty-state" style="padding:24px;"><div class="empty-msg">${(err && err.message) ? String(err.message).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';') : 'Failed to load audit log.'}</div></div>`;
    initIcons();
  }
}

boot();
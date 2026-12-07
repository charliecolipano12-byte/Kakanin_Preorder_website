import { state } from '../../lib/state.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

let onKey = null;
let previousBodyOverflow = null;

/**
 * Restore the page scroll lock and remove the modal key handler.
 * Safe to call multiple times and from any close path.
 */
function releaseWelcomeModal() {
  if (onKey) {
    document.removeEventListener('keydown', onKey);
    onKey = null;
  }
  if (previousBodyOverflow !== null) {
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = null;
  }
}

export function renderWelcomeModal() {
  if (!state.welcome.open) {
    // The modal can also be closed by navigation (state.closeWelcome), so the
    // scroll lock must be released here rather than only in the button handler.
    releaseWelcomeModal();
    return '';
  }
  const first = esc((state.welcome.name || '').trim().split(/\s+/)[0] || 'friend');
  return `
    <div id="welcome-backdrop" class="welcome-backdrop" role="presentation">
      <div class="welcome-card" role="dialog" aria-modal="true" aria-labelledby="welcome-title" aria-describedby="welcome-text">
        <button type="button" class="welcome-x" data-welcome="close" aria-label="Close">×</button>
        <div class="welcome-band"><span class="welcome-mark">${esc(first)}</span></div>
        <div class="welcome-body">
          <h2 id="welcome-title">Welcome, ${first}!</h2>
          <p id="welcome-text">Ready to order your first kakanin?</p>
          <button type="button" class="nav-cta" data-welcome="how">How it works</button>
          <button type="button" class="welcome-skip" data-welcome="menu">Skip, take me to the menu</button>
        </div>
      </div>
    </div>`;
}

export function bindWelcomeEvents() {
  const root = document.getElementById('welcome-backdrop');
  if (!root) {
    releaseWelcomeModal();
    return;
  }

  // Guard against a stale lock from a previous open/close cycle.
  releaseWelcomeModal();

  const btns = [...root.querySelectorAll('button')];
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  const leave = (go) => {
    releaseWelcomeModal();
    state.closeWelcome();
    if (go === 'how') window.location.hash = '#how-it-works';
  };

  onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); leave('menu'); return; }
    if (e.key !== 'Tab') return;
    const first = btns[0], last = btns[btns.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  btns.forEach((b) => b.addEventListener('click', () => leave(b.dataset.welcome)));
  root.addEventListener('click', (e) => { if (e.target === root) leave('menu'); });
  root.querySelector('[data-welcome="how"]')?.focus();
}
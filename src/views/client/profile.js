import { state } from '../../lib/state.js';
import { StorageService } from '../../lib/storage.js';
import { auth as apiAuth } from '../../lib/api.js';
import { formatPickupDate } from '../../lib/orderFormat.js';
import { getBusinessPhone, getBusinessPhoneHref, getFacebookInfo } from '../../lib/businessInfo.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const peso = (n) => '₱' + Number(n || 0).toLocaleString();
const CHIP = {
  pending: ['Pending', 'bg-amber-50 text-amber-800 border-amber-200'],
  confirmed: ['Confirmed', 'bg-blue-50 text-blue-800 border-blue-200'],
  steaming: ['Steaming', 'bg-orange-50 text-orange-800 border-orange-200'],
  ready: ['Ready for pickup', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
  completed: ['Completed', 'bg-stone-50 text-stone-800 border-stone-200'],
  cancelled: ['Cancelled', 'bg-rose-50 text-rose-800 border-rose-200'],
};
const FIELD = 'w-full mt-1 px-3 py-2.5 text-sm rounded-[10px] border border-[#e7ddd1] bg-white focus:outline-none focus:ring-2 focus:ring-[#754426]/35 focus:border-[#754426]';
const BTN = 'px-5 py-2.5 text-sm font-semibold rounded-full cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#754426]/40';

export function renderProfile() {
  const u = state.currentUser;
  if (!u) return `<div class="max-w-md mx-auto px-4 py-16 text-center text-sm text-[#74685e]">Please <a href="#login" class="font-semibold text-[#754426] underline">log in</a> to view your profile.</div>`;
  const orders = u.role === 'customer' ? (state.myOrders || []) : [];
  const active = orders.filter((o) => ['pending', 'confirmed', 'ready'].includes(o.status)).length;
  const spent = orders.filter((o) => o.status !== 'cancelled').reduce((a, o) => a + (Number(o.total) || 0), 0);
  const since = u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' }) : '';
  const businessPhone = getBusinessPhone();
  const businessPhoneHref = getBusinessPhoneHref();
  const facebook = getFacebookInfo();
  const facebookLabel = facebook.isPlaceholder ? `${facebook.name} (placeholder)` : facebook.name;
  const stat = (v, l) => `<div class="rounded-[14px] border border-[#e7ddd1] bg-white p-4 text-center"><div class="font-serif text-2xl font-bold text-[#754426]">${v}</div><div class="text-xs uppercase tracking-wider text-[#74685e] mt-0.5">${l}</div></div>`;
  const recent = orders.slice(0, 3).map((o) => {
    const [label, cls] = CHIP[o.status] || CHIP.pending;
    const it = (o.items || [])[0];
    const what = it ? `${esc(it.package_name || 'Tray')}${(o.items || []).length > 1 ? ` +${o.items.length - 1} more` : ''}` : '';
    return `<a href="#orders" class="nav-link flex items-center justify-between gap-3 p-3 rounded-[12px] border border-[#e7ddd1] bg-white hover:border-[#d8994a] transition-colors" data-page="orders"><span class="min-w-0"><span class="block font-mono text-sm font-bold text-[#754426]">#${esc(o.id)}</span><span class="block text-xs text-[#74685e] truncate">${what}${what ? ' · ' : ''}Pickup ${esc(formatPickupDate(o.pickup_date))}</span></span><span class="text-right shrink-0"><span class="block text-sm font-semibold">${peso(o.total)}</span><span class="inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded-full border ${cls}">${label}</span></span></a>`;
  }).join('');

  return `
  <div class="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
    <section class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] overflow-hidden card-shadow">
      <div class="h-24 bg-gradient-to-r from-[#f4ede3] via-[#ecd9bd] to-[#e2c29a]"></div>
      <div class="px-6 pb-6 -mt-10 flex flex-col sm:flex-row sm:items-end gap-4">
        <div class="w-20 h-20 rounded-full flex items-center justify-center font-serif text-3xl font-bold text-[#332b25] bg-gradient-to-br from-[#eab36f] to-[#d8994a] ring-4 ring-[#fffdf9] shadow-md">${esc((u.name || '?').trim().charAt(0).toUpperCase())}</div>
        <div class="flex-1 min-w-0">
          <h1 class="font-serif text-2xl font-bold text-[#332b25] truncate">${esc(u.name)}</h1>
          <p class="text-sm text-[#74685e]">${esc(u.phone || u.username || '')}${since ? ` · Customer since ${since}` : ''}</p>
        </div>
        ${u.role === 'customer' ? `<a href="#menu" class="nav-link nav-cta self-start sm:self-auto" data-page="menu">Order kakanin</a>` : ''}
      </div>
    </section>

    ${u.role === 'customer' ? `
    <section class="grid grid-cols-3 gap-3">${stat(orders.length, 'Orders placed')}${stat(active, 'In progress')}${stat(peso(spent), 'Total spent')}</section>

    <section class="space-y-3">
      <div class="flex items-center justify-between"><h2 class="font-serif text-lg font-bold text-[#754426]">Recent orders</h2>${orders.length ? '<a href="#orders" class="nav-link text-xs font-semibold text-[#754426] hover:underline" data-page="orders">Track all orders →</a>' : ''}</div>
      ${recent || `<div class="rounded-[14px] border border-dashed border-[#d8c3a5] bg-white p-6 text-center text-sm text-[#74685e]">No orders yet. <a href="#menu" class="nav-link font-semibold text-[#754426] underline" data-page="menu">Build your first bilao</a></div>`}
    </section>` : ''}

    <section class="rounded-[18px] border border-[#e7ddd1] bg-[#fffdf9] p-6 space-y-5">
      <h2 class="font-serif text-lg font-bold text-[#754426]">Account settings</h2>
      <form id="profile-name-form" class="space-y-1" novalidate>
        <label class="text-xs font-semibold text-[#332b25]" for="profile-name">Full name</label>
        <div class="flex gap-2"><input id="profile-name" class="${FIELD} !mt-0" value="${esc(u.name)}" maxlength="60" autocomplete="name"><button class="${BTN} bg-[#754426] text-white hover:bg-[#60351d]">Save</button></div>
        <p id="profile-name-msg" class="text-xs min-h-[1rem]" role="alert"></p>
      </form>
      <div><div class="text-xs font-semibold text-[#332b25]">Phone number</div><div class="text-sm text-[#332b25] mt-1">${esc(u.phone || u.username || '')}</div><p class="text-xs text-[#74685e] mt-0.5">To change your number, message us and we will update it for you.</p></div>
      <details class="group rounded-[12px] border border-[#e7ddd1] bg-white">
        <summary class="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-[#332b25] flex items-center justify-between">Change password<span class="text-[#a8794a] transition-transform group-open:rotate-180">⌄</span></summary>
        <form id="profile-pw-form" class="px-4 pb-4 space-y-3" novalidate>
          <div><label class="text-xs font-semibold" for="pw-current">Current password</label><input id="pw-current" type="password" class="${FIELD}" autocomplete="current-password"></div>
          <div><label class="text-xs font-semibold" for="pw-new">New password</label><input id="pw-new" type="password" class="${FIELD}" autocomplete="new-password"><p class="text-xs text-[#74685e] mt-1">At least 8 characters with an uppercase letter, a lowercase letter, a number and a symbol.</p></div>
          <div><label class="text-xs font-semibold" for="pw-confirm">Confirm new password</label><input id="pw-confirm" type="password" class="${FIELD}" autocomplete="new-password"></div>
          <label class="flex items-center gap-2 text-xs text-[#74685e] cursor-pointer"><input type="checkbox" id="pw-show"> Show passwords</label>
          <p id="profile-pw-msg" class="text-xs min-h-[1rem]" role="alert"></p>
          <button class="${BTN} bg-[#754426] text-white hover:bg-[#60351d]">Update password</button>
        </form>
      </details>
    </section>

    <section class="rounded-[18px] border border-[#e7ddd1] bg-[#f4ede3]/60 p-5 flex flex-wrap items-center justify-between gap-3">
      <div><div class="text-sm font-semibold text-[#332b25]">Need help with an order?</div><div class="text-xs text-[#74685e]">Message us on Facebook (${esc(facebookLabel)}) or call ${esc(businessPhone)}.</div></div>
      ${businessPhoneHref ? `<a href="${businessPhoneHref}" class="${BTN} border border-[#754426] text-[#754426] hover:bg-white">Call us</a>` : ''}
    </section>

    <div class="text-center"><button type="button" id="profile-logout-btn" class="${BTN} border border-[#d8c3a5] text-[#332b25] hover:bg-[#f4ede3]">Log out</button></div>
  </div>`;
}

export function bindProfileEvents() {
  const u = state.currentUser;
  const say = (id, msg, ok) => {
    const el = document.getElementById(id);
    if (el) { el.textContent = msg; el.className = 'text-xs min-h-[1rem] ' + (ok ? 'text-emerald-700' : 'text-[#b3261e]'); }
  };

  // Reusable confirmation modal for logout.
  function showLogoutConfirm(onConfirm) {
    const overlay = document.createElement('div');
    overlay.className = 'auth-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'authLogoutTitle');
    overlay.innerHTML = `
      <div class="auth-modal-dialog" id="authLogoutModal">
        <h2 id="authLogoutTitle">Log out?</h2>
        <p>Are you sure you want to log out? Your cart and session will be cleared.</p>
        <div class="auth-modal-actions">
          <button type="button" class="auth-modal-btn auth-modal-cancel" id="authLogoutCancel">Cancel</button>
          <button type="button" class="auth-modal-btn auth-modal-confirm" id="authLogoutConfirm">Confirm Logout</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.setAttribute('open', 'true');

    const confirmBtn = document.getElementById('authLogoutConfirm');
    const cancelBtn = document.getElementById('authLogoutCancel');

    const close = () => {
      overlay.removeAttribute('open');
      setTimeout(() => overlay.remove(), 200);
      const btn = document.getElementById('profile-logout-btn');
      if (btn && typeof btn.focus === 'function') btn.focus({ preventScroll: true });
    };

    confirmBtn.addEventListener('click', () => { close(); onConfirm(); });
    cancelBtn.addEventListener('click', () => { close(); });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    cancelBtn.focus({ preventScroll: true });
  }

  document.getElementById('profile-logout-btn')?.addEventListener('click', () => {
    showLogoutConfirm(async () => {
      try {
        await apiAuth.logout();
      } catch (err) {
        console.warn('Logout API call failed:', err);
      }
      state.clearUser();
      state.showToast('You have been logged out.');
      state.setPage('landing');
    });
  });
  document.getElementById('profile-name-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('profile-name');
    const name = input.value.trim();
    if (name.length < 2) { say('profile-name-msg', 'Please enter your name (at least 2 characters).', false); input.focus(); return; }
    StorageService.updateCustomerName(u.id, name);
    if (state.currentUser) state.currentUser = { ...state.currentUser, name };
    state.showToast('Name updated.');
    state.notify();
  });
  const pwForm = document.getElementById('profile-pw-form');
  document.getElementById('pw-show')?.addEventListener('change', (e) => {
    pwForm.querySelectorAll('input[type=password],input[data-pw]').forEach((i) => { i.type = e.target.checked ? 'text' : 'password'; i.dataset.pw = '1'; });
  });
  pwForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const cur = document.getElementById('pw-current'), nw = document.getElementById('pw-new'), cf = document.getElementById('pw-confirm');
    const strong = nw.value.length >= 8 && /[A-Z]/.test(nw.value) && /[a-z]/.test(nw.value) && /[0-9]/.test(nw.value) && /[^A-Za-z0-9]/.test(nw.value);
    if (!cur.value) { say('profile-pw-msg', 'Enter your current password.', false); cur.focus(); return; }
    if (!strong) { say('profile-pw-msg', 'New password does not meet the requirements below.', false); nw.focus(); return; }
    if (nw.value !== cf.value) { say('profile-pw-msg', 'The two new passwords do not match.', false); cf.focus(); return; }
    if (!StorageService.changePassword(u.id, cur.value, nw.value)) { say('profile-pw-msg', 'Current password is incorrect.', false); cur.focus(); return; }
    pwForm.reset();
    say('profile-pw-msg', 'Password updated.', true);
    state.showToast('Password updated.');
  });
}
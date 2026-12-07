import Data from './data.js';
import { initIcons } from './shell.js';

let containerEl = null;
let editingId = null;

export function initProducts(container) {
  containerEl = container;
  editingId = null;
  render();
}

function render() {
  const products = Data.getProducts();
  containerEl.innerHTML = `
    <section class="page-heading">
      <div>
        <div class="eyebrow"><span></span> KAKANIN PRODUCTS</div>
        <h1>Kakanin Varieties</h1>
        <p>Toggle availability and seasonal flags for your varieties.</p>
      </div>
    </section>

    <div class="table-wrap">
      <table>
        <thead><tr><th>Photo</th><th>Variety</th><th>Description</th><th>Allergens</th><th>Available</th><th>Seasonal</th><th>Actions</th></tr></thead>
        <tbody>
          ${products.map((p) => productRow(p)).join('')}
        </tbody>
      </table>
      ${products.length === 0 ? `<div class="empty-state" style="padding:30px 15px;">No varieties yet.</div>` : ''}
    </div>

    <div id="addProductBtnWrap" style="margin-top:14px;display:flex;gap:8px;">
      <button type="button" id="addProductBtn" class="button button-primary" style="padding:10px 18px;font-size:13px;">Add kakanin</button>
    </div>

    <div id="editDialog" style="display:none;"></div>
    <div id="addDialog" style="display:none;"></div>
    <div id="deleteDialog" style="display:none;"></div>
  `;
  initIcons();
  bindTableEvents();
}

function productRow(p) {
  const letter = `<div class="product-photo product-placeholder">${escapeHtml((p.name || '?').charAt(0))}</div>`;
  const photo = p.photoUrl
    ? `<img src="${escapeHtml(p.photoUrl)}" alt="${escapeHtml(p.name)}" class="product-photo" width="56" height="56" loading="lazy" decoding="async" onerror="this.onerror=null;this.replaceWith(Object.assign(document.createElement('div'),{className:'product-photo product-placeholder',textContent:${JSON.stringify((p.name || '?').charAt(0))}}))" />`
    : letter;
  return `
    <tr data-id="${escapeHtml(String(p.id))}">
      <td data-label="Photo">${photo}</td>
      <td data-label="Variety"><strong>${escapeHtml(p.name)}</strong>${p.isSeasonal ? ' <span class="type-pill frequent" style="font-size:9px;padding:2px 6px;">Seasonal</span>' : ''}</td>
      <td data-label="Description" style="font-size:11px;color:var(--muted);max-width:260px;white-space:pre-wrap;">${escapeHtml(p.description || '\u2014')}</td>
      <td data-label="Allergens" style="font-size:11px;color:var(--muted);max-width:200px;white-space:pre-wrap;">${escapeHtml(p.allergenNote || '\u2014')}</td>
      <td data-label="Available">
        <label style="display:flex;align-items:center;gap:6px;">
          <input type="checkbox" data-id="${escapeHtml(String(p.id))}" data-field="isAvailable" ${p.isAvailable ? 'checked' : ''} class="field-toggle" />
          <span style="font-size:11px;font-weight:700;color:var(--ink);">${p.isAvailable ? 'Available' : 'Unavailable'}</span>
        </label>
      </td>
      <td data-label="Seasonal">
        <label style="display:flex;align-items:center;gap:6px;">
          <input type="checkbox" data-id="${escapeHtml(String(p.id))}" data-field="isSeasonal" ${p.isSeasonal ? 'checked' : ''} class="field-toggle" />
          <span style="font-size:11px;font-weight:700;color:var(--ink);">${p.isSeasonal ? 'Seasonal' : 'Regular'}</span>
        </label>
      </td>
      <td data-label="Actions">
        <button type="button" class="edit-btn" data-id="${escapeHtml(String(p.id))}" style="padding:4px 8px;border:1px solid var(--line-soft);border-radius:6px;background:var(--paper);color:var(--ink);font-weight:700;cursor:pointer;font-size:11px;">Edit</button>
        <button type="button" class="delete-btn" data-id="${escapeHtml(String(p.id))}" data-name="${escapeHtml(p.name)}" style="padding:4px 8px;border:1px solid #f5c6c3;border-radius:6px;background:#fdf3f2;color:#b3261e;font-weight:700;cursor:pointer;font-size:11px;">Delete</button>
      </td>
    </tr>
  `;
}

function bindTableEvents() {
  document.querySelectorAll('.field-toggle').forEach((cb) => {
    cb.addEventListener('change', async (e) => {
      const id = e.target.dataset.id;
      const field = e.target.dataset.field;
      const p = Data.getProducts().find((x) => String(x.id) === String(id));
      if (!p) return;
      const prev = p[field];
      p[field] = e.target.checked;
      const res = await Data.saveProduct(p);
      if (!res || !res.ok) {
        p[field] = prev;
        render();
        showToast((res && res.error && res.error.message) ? res.error.message : 'Failed to save changes.');
        return;
      }
      render();
    });
  });
  document.querySelectorAll('.edit-btn').forEach((b) => {
    b.addEventListener('click', () => openEdit(b.dataset.id));
  });
  document.querySelectorAll('.delete-btn').forEach((b) => {
    b.addEventListener('click', () => openDeleteDialog(b.dataset.id, b.dataset.name));
  });
  document.getElementById('addProductBtn')?.addEventListener('click', openCreateModal);
  bindDialogEvents();
}

function bindDialogEvents() {
  document.getElementById('cancelEdit')?.addEventListener('click', closeEdit);
  document.getElementById('cancelEdit2')?.addEventListener('click', closeEdit);
  document.getElementById('saveEdit')?.addEventListener('click', saveEdit);
}

function openEdit(id) {
  const p = Data.getProducts().find((x) => String(x.id) === String(id));
  if (!p) return;
  editingId = String(id);
  const dlg = document.getElementById('editDialog');
  dlg.style.display = 'block';
  dlg.innerHTML = `
    <div class="dialog-overlay" style="position:fixed;inset:0;z-index:80;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;padding:16px;">
      <div class="dialog-panel" style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;max-width:460px;width:100%;max-height:90vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Edit Variety</h2>
          <button type="button" id="cancelEdit" style="border:1px solid var(--line-soft);background:var(--cream);border-radius:8px;padding:6px 10px;color:var(--orange);font-weight:700;cursor:pointer;">Close</button>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Variety name</label>
          <input id="editName" type="text" value="${escapeHtml(p.name)}" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Description</label>
          <textarea id="editDesc" rows="3" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;">${escapeHtml(p.description || '')}</textarea>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Allergens</label>
          <textarea id="editAllergen" rows="2" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;">${escapeHtml(p.allergenNote || '')}</textarea>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Photo path</label>
          <input id="editPhoto" type="text" value="${escapeHtml(p.photoUrl || '')}" placeholder="Example: /images/puto.jpg" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          <small style="display:block;margin-top:4px;font-size:10px;color:var(--muted);">Example: /images/puto.jpg</small>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="saveEdit" class="button button-primary" style="flex:1;padding:8px 14px;font-size:12px;">Save</button>
          <button type="button" id="cancelEdit2" style="padding:8px 14px;font-size:12px;">Cancel</button>
        </div>
        <div id="editError" style="margin-top:8px;color:#b3261e;font-size:11px;display:none;"></div>
      </div>
    </div>
  `;
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) panel.classList.add('modal-enter');
  initIcons();
  bindDialogEvents();
}

function closeEdit() {
  editingId = null;
  const dlg = document.getElementById('editDialog');
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    panel.classList.add('modal-exit');
    setTimeout(() => {
      dlg.style.display = 'none';
      dlg.innerHTML = '';
      panel.classList.remove('modal-exit');
    }, 150);
  } else {
    dlg.style.display = 'none';
    dlg.innerHTML = '';
  }
}

async function saveEdit() {
  const name = document.getElementById('editName')?.value.trim();
  const desc = document.getElementById('editDesc')?.value.trim();
  const allergen = document.getElementById('editAllergen')?.value.trim();
  const photo = document.getElementById('editPhoto')?.value.trim();
  const errEl = document.getElementById('editError');

  if (!name) { errEl.textContent = 'Variety name is required.'; errEl.style.display = 'block'; return; }
  errEl.style.display = 'none';

  const p = Data.getProducts().find((x) => String(x.id) === String(editingId));
  if (!p) { closeEdit(); return; }
  const prev = { ...p };
  p.name = name;
  p.description = desc;
  p.allergenNote = allergen;
  p.photoUrl = photo || '';
  const res = await Data.saveProduct(p);
  if (!res || !res.ok) {
    Object.assign(p, prev);
    errEl.textContent = (res && res.error && res.error.message) ? res.error.message : 'Failed to save.';
    errEl.style.display = 'block';
    return;
  }
  closeEdit();
  render();
  showToast(`Saved: ${p.name}`);
}

/* ---------- Create modal ---------- */

let createTriggerEl = null;

function openCreateModal() {
  const trigger = document.getElementById('addProductBtn');
  createTriggerEl = trigger;
  const dlg = document.getElementById('addDialog');
  dlg.style.display = 'block';
  dlg.innerHTML = `
    <div class="dialog-overlay" style="position:fixed;inset:0;z-index:80;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;padding:16px;" role="dialog" aria-modal="true" aria-labelledby="addDialogTitle">
      <div class="dialog-panel" style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;max-width:460px;width:100%;max-height:90vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 id="addDialogTitle" style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Add Kakanin Variety</h2>
          <button type="button" id="cancelAdd" style="border:1px solid var(--line-soft);background:var(--cream);border-radius:8px;padding:6px 10px;color:var(--orange);font-weight:700;cursor:pointer;">Close</button>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Variety name <span style="color:#b3261e;">*</span></label>
          <input id="addName" type="text" value="" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Description</label>
          <textarea id="addDesc" rows="3" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;"></textarea>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Allergens (comma-separated)</label>
          <textarea id="addAllergen" rows="2" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;"></textarea>
        </div>
        <div class="field" style="margin-bottom:10px;">
          <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Photo path</label>
          <input id="addPhotoUrl" type="text" value="" placeholder="Example: /images/puto.jpg" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          <small style="display:block;margin-top:4px;font-size:10px;color:var(--muted);">Example: /images/puto.jpg</small>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
          <input type="checkbox" id="addAvailable" checked class="field-toggle" style="width:44px;height:24px;" />
          <label for="addAvailable" style="font-size:11px;font-weight:700;color:var(--ink);margin:0;cursor:pointer;">Available</label>
        </div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
          <input type="checkbox" id="addSeasonal" class="field-toggle" style="width:44px;height:24px;" />
          <label for="addSeasonal" style="font-size:11px;font-weight:700;color:var(--ink);margin:0;cursor:pointer;">Seasonal</label>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="saveAdd" class="button button-primary" style="flex:1;min-height:44px;padding:0 14px;font-size:13px;">Save</button>
          <button type="button" id="cancelAdd2" style="min-height:44px;padding:0 14px;font-size:13px;">Cancel</button>
        </div>
        <div id="addError" style="margin-top:8px;color:#b3261e;font-size:11px;display:none;"></div>
      </div>
    </div>
  `;
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) panel.classList.add('modal-enter');
  initIcons();
  bindAddDialogEvents();
  const firstInput = dlg.querySelector('#addName');
  if (firstInput) firstInput.focus({ preventScroll: true });
  dlg.addEventListener('keydown', onAddDialogKeydown, { once: false });
}

function onAddDialogKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeCreate();
  }
}

function bindAddDialogEvents() {
  document.getElementById('cancelAdd')?.addEventListener('click', closeCreate);
  document.getElementById('cancelAdd2')?.addEventListener('click', closeCreate);
  document.getElementById('saveAdd')?.addEventListener('click', saveCreate);
  const overlay = document.querySelector('#addDialog .dialog-overlay');
  overlay?.addEventListener('click', (e) => {
    if (e.target === overlay) closeCreate();
  });
}

function closeCreate() {
  createTriggerEl = null;
  const dlg = document.getElementById('addDialog');
  dlg.removeEventListener('keydown', onAddDialogKeydown);
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    panel.classList.add('modal-exit');
    setTimeout(() => {
      dlg.style.display = 'none';
      dlg.innerHTML = '';
      panel.classList.remove('modal-exit');
    }, 150);
  } else {
    dlg.style.display = 'none';
    dlg.innerHTML = '';
  }
  if (createTriggerEl && typeof createTriggerEl.focus === 'function') {
    createTriggerEl.focus({ preventScroll: true });
  }
}

async function saveCreate() {
  const name = document.getElementById('addName')?.value.trim();
  const desc = document.getElementById('addDesc')?.value.trim();
  const allergen = document.getElementById('addAllergen')?.value.trim();
  const photo = document.getElementById('addPhotoUrl')?.value.trim() || '';
  const errEl = document.getElementById('addError');

  if (!name) { errEl.textContent = 'Variety name is required.'; errEl.style.display = 'block'; return; }
  errEl.style.display = 'none';

  const newProduct = {
    name,
    description: desc || '',
    allergenNote: allergen || '',
    photoUrl: photo,
    isAvailable: document.getElementById('addAvailable').checked,
    isSeasonal: document.getElementById('addSeasonal').checked,
    displayOrder: Data.getProducts().length + 1,
  };
  const res = await Data.saveProduct(newProduct);
  if (!res || !res.ok) {
    errEl.textContent = (res && res.error && res.error.message) ? res.error.message : 'Failed to save.';
    errEl.style.display = 'block';
    return;
  }
  closeCreate();
  render();
  showToast(`Added: ${res.product?.name || name}`);
}

/* ---------- Delete dialog ---------- */

let deleteTriggerEl = null;
let deleteTargetId = null;

function openDeleteDialog(id, name) {
  deleteTriggerEl = document.querySelector(`.delete-btn[data-id="${id}"]`);
  deleteTargetId = id;
  const dlg = document.getElementById('deleteDialog');
  dlg.style.display = 'block';
  dlg.innerHTML = `
    <div class="dialog-overlay" style="position:fixed;inset:0;z-index:80;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;padding:16px;" role="dialog" aria-modal="true" aria-labelledby="deleteDialogTitle">
      <div class="dialog-panel" style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;max-width:420px;width:100%;max-height:90vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 id="deleteDialogTitle" style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Delete ${escapeHtml(name)}?</h2>
          <button type="button" id="cancelDelete" style="border:1px solid var(--line-soft);background:var(--cream);border-radius:8px;padding:6px 10px;color:var(--orange);font-weight:700;cursor:pointer;">Close</button>
        </div>
        <p style="font-size:12px;color:var(--ink);margin-bottom:18px;">This removes it from the menu. Past orders keep their saved details.</p>
        <div style="display:flex;gap:8px;">
          <button type="button" id="confirmDelete" class="button button-primary" style="flex:1;min-height:44px;padding:0 14px;font-size:13px;">Delete</button>
          <button type="button" id="cancelDelete2" style="min-height:44px;padding:0 14px;font-size:13px;">Cancel</button>
        </div>
      </div>
    </div>
  `;
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) panel.classList.add('modal-enter');
  initIcons();
  bindDeleteDialogEvents();
  // Focus Cancel button and bind Escape close
  const cancelBtn = dlg.querySelector('#cancelDelete');
  if (cancelBtn) cancelBtn.focus({ preventScroll: true });
  dlg.addEventListener('keydown', onDeleteDialogKeydown, { once: false });
}

function onDeleteDialogKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeDelete();
  }
}

function bindDeleteDialogEvents() {
  document.getElementById('cancelDelete')?.addEventListener('click', closeDelete);
  document.getElementById('cancelDelete2')?.addEventListener('click', closeDelete);
  document.getElementById('confirmDelete')?.addEventListener('click', confirmDelete);
  const overlay = document.querySelector('#deleteDialog .dialog-overlay');
  overlay?.addEventListener('click', (e) => {
    if (e.target === overlay) closeDelete();
  });
}

function closeDelete() {
  deleteTargetId = null;
  const dlg = document.getElementById('deleteDialog');
  dlg.removeEventListener('keydown', onDeleteDialogKeydown);
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    panel.classList.add('modal-exit');
    setTimeout(() => {
      dlg.style.display = 'none';
      dlg.innerHTML = '';
      panel.classList.remove('modal-exit');
    }, 150);
  } else {
    dlg.style.display = 'none';
    dlg.innerHTML = '';
  }
  if (deleteTriggerEl && typeof deleteTriggerEl.focus === 'function') {
    deleteTriggerEl.focus({ preventScroll: true });
  }
}

async function confirmDelete() {
  if (!deleteTargetId) return;
  const id = deleteTargetId;
  const target = Data.getProducts().find((p) => String(p.id) === String(id));
  const name = target ? target.name : 'item';
  const res = await Data.deleteProduct(id);
  if (!res || !res.ok) {
    showToast((res && res.error && res.error.message) ? res.error.message : 'Failed to delete.');
    return;
  }
  closeDelete();
  render();
  showToast(`Deleted: ${name}`);
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'admin-toast toast-enter js-motion';
  toast.textContent = message;
  toast.style.position = 'fixed';
  toast.style.top = '10px';
  toast.style.left = '50%';
  toast.style.transform = 'translateX(-50%)';
  toast.style.background = 'var(--ink)';
  toast.style.color = 'var(--paper)';
  toast.style.padding = '8px 14px';
  toast.style.borderRadius = '8px';
  toast.style.fontSize = '12px';
  toast.style.zIndex = '100';
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.classList.remove('toast-enter');
    toast.classList.add('toast-exit');
    setTimeout(() => toast.remove(), 150);
  }, 2200);
}

function escapeHtml(t) {
  const d = document.createElement('div');
  d.textContent = t;
  return d.innerHTML;
}

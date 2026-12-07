import Data from './data.js';
import { initIcons, renderShell, getBadgeCounts } from './shell.js';
import { normalizePhilippinePhone } from '../../src/lib/validation.js';
import { esc } from '../../src/lib/escape.js';

export function initSettings(container) {
  render(container);
}

function render(container) {
  const settings = Data.getSettings();
  const trays = Data.getTrayPackages();
  container.innerHTML = `
    <section class="page-heading">
      <div>
        <div class="eyebrow"><span></span> STORE SETTINGS</div>
        <h1>Store Settings</h1>
        <p>Tray sizes & prices, GCash details, and pickup information.</p>
      </div>
    </section>

    <div id="settingsError" style="margin:0 15px 10px;padding:8px 12px;border:1px solid #f5c6c3;background:#fdf3f2;color:#b3261e;font-size:11px;border-radius:8px;display:none;"></div>

    <section class="directory-card" style="margin-top:14px;">
      <div style="padding:0 15px 12px;">
        <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);margin-bottom:10px;">Tray Sizes &amp; Prices</h2>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr>
              <th style="text-align:left;padding:8px 4px;border-bottom:1px solid var(--line-soft);">Tray</th>
              <th style="text-align:left;padding:8px 4px;border-bottom:1px solid var(--line-soft);">Pieces</th>
              <th style="text-align:right;padding:8px 4px;border-bottom:1px solid var(--line-soft);">Price (&#8369;)</th>
            </tr>
          </thead>
          <tbody>
            ${trays.map((t) => `
              <tr>
                <td style="padding:8px 4px;border-bottom:1px solid var(--line-soft);"><strong>${esc(t.name)}</strong></td>
                <td style="padding:8px 4px;border-bottom:1px solid var(--line-soft);color:var(--muted);">${t.pieces} pcs</td>
                <td style="padding:8px 4px;border-bottom:1px solid var(--line-soft);text-align:right;">
                  <input type="number" data-tray-id="${t.id}" value="${t.price}" min="0" step="1" style="width:90px;padding:6px;border:1px solid var(--line-soft);border-radius:6px;background:var(--paper);font:inherit;" />
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="directory-card" style="margin-top:14px;">
      <div style="padding:0 15px 15px;">
        <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);margin-bottom:12px;">GCash &amp; Pickup</h2>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="field">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">GCash Account Name <span style="color:#b3261e;">*</span></label>
            <input id="settingGcashName" type="text" value="${esc(settings.gcashName || '')}" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>
          <div class="field">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">GCash Account Number <span style="color:#b3261e;">*</span></label>
            <input id="settingGcashNumber" type="text" value="${esc(settings.gcashNumber || '')}" placeholder="0946 435 1750" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <div id="settingGcashNumber-error" style="color:#b3261e;font-size:11px;margin-top:4px;display:none;"></div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Business Phone Number</label>
            <input id="settingBusinessPhone" type="text" value="${esc(settings.businessPhone || '')}" placeholder="09XX XXX XXXX" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Shown to customers on the website. Leave blank to hide the call link until the official number is confirmed.</p>
            <div id="settingBusinessPhone-error" style="color:#b3261e;font-size:11px;margin-top:4px;display:none;"></div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Facebook Page Name</label>
            <input id="settingFacebookName" type="text" value="${esc(settings.facebookName || '')}" placeholder="Mylen Villarante" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Label shown to customers for your Facebook page. Leave blank to show a placeholder.</p>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Facebook Page URL</label>
            <input id="settingFacebookUrl" type="url" value="${esc(settings.facebookUrl || '')}" placeholder="https://www.facebook.com/your-page" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Official business page URL. Leave blank to keep the storefront link clearly marked as a placeholder.</p>
            <div id="settingFacebookUrl-error" style="color:#b3261e;font-size:11px;margin-top:4px;display:none;"></div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Pickup Location Address <span style="color:#b3261e;">*</span></label>
            <input id="settingPickupLocation" type="text" value="${esc(settings.pickupLocation || '')}" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Pickup Hours Note</label>
            <input id="settingPickupHours" type="text" value="${esc(settings.pickupHoursNote || '')}" placeholder="Daily, flexible hours arranged with customer" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>
        </div>
        <div style="margin-top:14px;">
          <button type="button" id="saveSettings" class="button button-primary" style="padding:10px 18px;font-size:13px;">Save Settings</button>
        </div>
      </div>
    </section>

    <section class="directory-card" style="margin-top:14px;">
      <div style="padding:0 15px 15px;">
        <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);margin-bottom:12px;">Sample Data</h2>
        <p style="font-size:12px;color:var(--muted);margin-bottom:12px;">Load or remove sample orders and customers for testing. Real records are never touched.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" id="btnLoadSample" class="button button-primary" style="padding:10px 16px;font-size:13px;">Load sample data</button>
          <button type="button" id="btnClearSample" class="button" style="padding:10px 16px;font-size:13px;border:1px solid var(--line-soft);background:var(--paper);color:var(--ink);">Clear sample data</button>
        </div>
        <div id="sampleStatus" style="margin-top:10px;font-size:12px;color:var(--muted);min-height:16px;"></div>
      </div>
    </section>
  `;
  initIcons();
  bindEvents();
}

function setFieldError(input, errorId, message) {
  if (!input) return;
  const errorEl = document.getElementById(errorId);
  input.setAttribute('aria-invalid', 'true');
  if (errorEl) {
    input.setAttribute('aria-describedby', errorId);
    errorEl.textContent = message;
    errorEl.style.display = 'block';
  }
}

function clearFieldError(input, errorId) {
  if (!input) return;
  input.removeAttribute('aria-invalid');
  input.removeAttribute('aria-describedby');
  const errorEl = document.getElementById(errorId);
  if (errorEl) {
    errorEl.textContent = '';
    errorEl.style.display = 'none';
  }
}

function bindEvents() {
  document.getElementById('saveSettings')?.addEventListener('click', saveSettings);
  document.getElementById('btnLoadSample')?.addEventListener('click', loadSampleData);
  document.getElementById('btnClearSample')?.addEventListener('click', openClearConfirm);

  const gcashInput = document.getElementById('settingGcashNumber');
  const businessInput = document.getElementById('settingBusinessPhone');
  const facebookUrlInput = document.getElementById('settingFacebookUrl');

  const validateGcash = () => {
    if (!gcashInput) return '';
    const value = gcashInput.value.trim();
    if (!value) return 'GCash account number is required.';
    if (!normalizePhilippinePhone(value)) return 'Enter a valid GCash mobile number (e.g. 0946 435 1750).';
    return '';
  };

  const validateBusiness = () => {
    if (!businessInput) return '';
    const value = businessInput.value.trim();
    if (!value) return '';
    if (!normalizePhilippinePhone(value)) return 'Enter a valid business phone number (e.g. 0951 886 4526), or leave it blank.';
    return '';
  };

  const validateFacebookUrl = () => {
    if (!facebookUrlInput) return '';
    const value = facebookUrlInput.value.trim();
    if (!value) return '';
    if (!/^https?:\/\//i.test(value)) return 'Enter a valid Facebook page URL starting with http:// or https://, or leave it blank.';
    return '';
  };

  const bindField = (input, errorId, validate) => {
    if (!input) return;
    input.addEventListener('blur', () => {
      const message = validate();
      if (message) setFieldError(input, errorId, message);
      else clearFieldError(input, errorId);
    });
    input.addEventListener('input', () => clearFieldError(input, errorId));
  };

  bindField(gcashInput, 'settingGcashNumber-error', validateGcash);
  bindField(businessInput, 'settingBusinessPhone-error', validateBusiness);
  bindField(facebookUrlInput, 'settingFacebookUrl-error', validateFacebookUrl);
}

function saveSettings() {
  const errEl = document.getElementById('settingsError');
  const gcashNameInput = document.getElementById('settingGcashName');
  const gcashNumberInput = document.getElementById('settingGcashNumber');
  const businessPhoneInput = document.getElementById('settingBusinessPhone');
  const facebookNameInput = document.getElementById('settingFacebookName');
  const facebookUrlInput = document.getElementById('settingFacebookUrl');
  const pickupLocationInput = document.getElementById('settingPickupLocation');
  const pickupHours = document.getElementById('settingPickupHours')?.value.trim();

  const gcashName = gcashNameInput?.value.trim() || '';
  const gcashNumberRaw = gcashNumberInput?.value.trim() || '';
  const gcashNumber = normalizePhilippinePhone(gcashNumberRaw);
  const businessPhoneRaw = businessPhoneInput?.value.trim() || '';
  const businessPhone = businessPhoneRaw ? normalizePhilippinePhone(businessPhoneRaw) : null;
  const facebookName = facebookNameInput?.value.trim() || '';
  const facebookUrl = facebookUrlInput?.value.trim() || '';
  const pickupLocation = pickupLocationInput?.value.trim() || '';

  clearFieldError(gcashNumberInput, 'settingGcashNumber-error');
  clearFieldError(businessPhoneInput, 'settingBusinessPhone-error');
  clearFieldError(facebookUrlInput, 'settingFacebookUrl-error');

  if (!gcashName) { showErr(errEl, 'GCash account name is required.'); gcashNameInput?.focus(); return; }
  if (!gcashNumber) {
    const message = gcashNumberRaw ? 'Enter a valid GCash mobile number (e.g. 0946 435 1750).' : 'GCash account number is required.';
    showErr(errEl, message);
    setFieldError(gcashNumberInput, 'settingGcashNumber-error', message);
    gcashNumberInput?.focus();
    return;
  }
  if (businessPhoneRaw && !businessPhone) {
    const message = 'Enter a valid business phone number (e.g. 0951 886 4526), or leave it blank.';
    showErr(errEl, message);
    setFieldError(businessPhoneInput, 'settingBusinessPhone-error', message);
    businessPhoneInput?.focus();
    return;
  }
  if (facebookUrl && !/^https?:\/\//i.test(facebookUrl)) {
    const message = 'Enter a valid Facebook page URL starting with http:// or https://, or leave it blank.';
    showErr(errEl, message);
    setFieldError(facebookUrlInput, 'settingFacebookUrl-error', message);
    facebookUrlInput?.focus();
    return;
  }
  if (!pickupLocation) { showErr(errEl, 'Pickup location address is required.'); pickupLocationInput?.focus(); return; }

  const settings = Data.getSettings();
  const updated = Data.updateSettings({
    gcashName,
    gcashNumber,
    businessPhone: businessPhone || '',
    facebookName,
    facebookUrl,
    pickupLocation,
    pickupHoursNote: pickupHours || settings.pickupHoursNote,
  });

  // Save tray prices
  const trays = Data.getTrayPackages();
  let trayOk = true;
  document.querySelectorAll('input[data-tray-id]').forEach((inp) => {
    const id = inp.dataset.trayId;
    const val = Number(inp.value);
    if (!Number.isFinite(val) || val < 0) { trayOk = false; return; }
    const t = trays.find((x) => x.id === id);
    if (t) t.price = val;
  });
  if (!trayOk) { showErr(errEl, 'All tray prices must be valid numbers.'); return; }
  trays.forEach((t) => Data.saveTrayPackage(t));

  errEl.style.display = 'none';
  showSampleToast('Settings saved.');
}

function showErr(errEl, msg) {
  errEl.textContent = msg;
  errEl.style.display = 'block';
}

/* ---------- Sample data ---------- */

const SAMPLE_CUSTOMERS = [
  { id: 'sample-user-maria', name: 'Maria Santos', phone: '09171234567' },
  { id: 'sample-user-jose', name: 'Jose Reyes', phone: '09182345678' },
  { id: 'sample-user-ana', name: 'Ana Dela Cruz', phone: '09193456789' },
  { id: 'sample-user-carlos', name: 'Carlos Mendoza', phone: '09204567890' },
  { id: 'sample-user-luz', name: 'Luzviminda Garcia', phone: '09215678901' },
];

const TRAYS = [
  { id: 'aluminum-tray', name: 'Aluminum Tray', pieces: 30, price: 280 },
  { id: 'medium-bilao', name: 'Medium Bilao', pieces: 50, price: 380 },
  { id: 'large-bilao', name: 'Large Bilao', pieces: 100, price: 580 },
];

function sampleItem(trayId, trayName, pieces, price) {
  return {
    trayPackageId: trayId,
    trayPackageName: trayName,
    trayPieces: pieces,
    pieces: pieces,
    unitPrice: price,
    quantity: 1,
    totalPrice: price,
    varietyIds: [],
    varietyNames: [],
    varietyPieces: null,
  };
}

const SAMPLE_ORDERS = [
  // Maria Santos - 3 orders (returning)
  { id: 'AMK-20261113-001', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'pending', preferredPickupDate: '2026-11-13', preferredPickupTime: '10:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30, 280)], totalPrice: 280 },
  { id: 'AMK-20261115-005', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'completed', preferredPickupDate: '2026-11-15', preferredPickupTime: '1:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50, 380)], totalPrice: 380 },
  { id: 'AMK-20261118-009', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'ready', preferredPickupDate: '2026-11-18', preferredPickupTime: '3:30 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30, 280)], totalPrice: 280 },

  // Jose Reyes - 3 orders (returning)
  { id: 'AMK-20261113-002', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'confirmed', preferredPickupDate: '2026-11-13', preferredPickupTime: '2:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50, 380)], totalPrice: 380 },
  { id: 'AMK-20261116-006', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'cancelled', preferredPickupDate: '2026-11-16', preferredPickupTime: '4:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100, 580)], totalPrice: 580 },
  { id: 'AMK-20261119-010', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'completed', preferredPickupDate: '2026-11-19', preferredPickupTime: '11:30 AM', paymentMethod: 'Maribank', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100, 580)], totalPrice: 580 },

  // Ana Dela Cruz - 2 orders
  { id: 'AMK-20261114-003', customerId: 'sample-user-ana', customerName: 'Ana Dela Cruz', customerPhone: '09193456789', status: 'ready', preferredPickupDate: '2026-11-14', preferredPickupTime: '11:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100, 580)], totalPrice: 580 },
  { id: 'AMK-20261116-007', customerId: 'sample-user-ana', customerName: 'Ana Dela Cruz', customerPhone: '09193456789', status: 'pending', preferredPickupDate: '2026-11-16', preferredPickupTime: '9:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30, 280)], totalPrice: 280 },

  // Carlos Mendoza - 2 orders (returning)
  { id: 'AMK-20261114-004', customerId: 'sample-user-carlos', customerName: 'Carlos Mendoza', customerPhone: '09204567890', status: 'completed', preferredPickupDate: '2026-11-14', preferredPickupTime: '3:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30, 280)], totalPrice: 280 },
  { id: 'AMK-20261117-008', customerId: 'sample-user-carlos', customerName: 'Carlos Mendoza', customerPhone: '09204567890', status: 'confirmed', preferredPickupDate: '2026-11-17', preferredPickupTime: '12:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50, 380)], totalPrice: 380 },

  // Luzviminda Garcia - 2 orders
  { id: 'AMK-20261119-011', customerId: 'sample-user-luz', customerName: 'Luzviminda Garcia', customerPhone: '09215678901', status: 'cancelled', preferredPickupDate: '2026-11-19', preferredPickupTime: '2:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30, 280)], totalPrice: 280 },
  { id: 'AMK-20261119-012', customerId: 'sample-user-luz', customerName: 'Luzviminda Garcia', customerPhone: '09215678901', status: 'pending', preferredPickupDate: '2026-11-19', preferredPickupTime: '10:30 AM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50, 380)], totalPrice: 380 },
];

function loadSampleData() {
  const orders = Data.getOrders();
  if (orders.some((o) => o.sampleData === true)) {
    document.getElementById('btnLoadSample').disabled = true;
    document.getElementById('btnLoadSample').textContent = 'Sample data already loaded';
    document.getElementById('sampleStatus').textContent = 'Sample data is already loaded.';
    return;
  }

  const users = Data.getUsers();
  const baseTime = new Date('2026-11-12T08:00:00.000Z').getTime();

  // Add sample customers (no usable password -> cannot log in)
  SAMPLE_CUSTOMERS.forEach((c, i) => {
    users.push({
      id: c.id,
      name: c.name,
      phone: c.phone,
      passwordHash: null,
      role: 'customer',
      createdAt: new Date(baseTime + i * 3600000).toISOString(),
      sampleData: true,
    });
  });

  // Add sample orders with createdAt timestamps
  SAMPLE_ORDERS.forEach((o, i) => {
    o.sampleData = true;
    o.createdAt = new Date(baseTime + (i + 5) * 3600000).toISOString();
  });

  // Persist via raw localStorage (StorageService has no generic save for users/orders)
  localStorage.setItem('amk_users_v2', JSON.stringify(users));
  localStorage.setItem('amk_orders_v2', JSON.stringify([...orders, ...SAMPLE_ORDERS]));
  window.dispatchEvent(new CustomEvent('amk-data-updated', { detail: { key: 'amk_users_v2' } }));
  window.dispatchEvent(new CustomEvent('amk-data-updated', { detail: { key: 'amk_orders_v2' } }));

  document.getElementById('btnLoadSample').disabled = true;
  document.getElementById('btnLoadSample').textContent = 'Sample data already loaded';
  document.getElementById('sampleStatus').textContent = 'Loaded 12 sample orders and 5 customers.';
  showSampleToast('Loaded 12 sample orders and 5 customers');
  refreshPage();
}

function openClearConfirm() {
  const orders = Data.getOrders();
  if (!orders.some((o) => o.sampleData === true)) {
    document.getElementById('sampleStatus').textContent = 'No sample data to clear.';
    return;
  }
  const dlg = document.createElement('div');
  dlg.innerHTML = `
    <div class="dialog-overlay" style="position:fixed;inset:0;z-index:90;background:rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;padding:16px;" role="dialog" aria-modal="true" aria-labelledby="clearSampleTitle">
      <div class="dialog-panel" style="background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:20px;max-width:420px;width:100%;max-height:90vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 id="clearSampleTitle" style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);">Remove sample data?</h2>
          <button type="button" id="cancelClear" style="border:1px solid var(--line-soft);background:var(--cream);border-radius:8px;padding:6px 10px;color:var(--orange);font-weight:700;cursor:pointer;">Close</button>
        </div>
        <p style="font-size:12px;color:var(--ink);margin-bottom:18px;">This removes only sample orders and customers. Your real orders and customers are not touched.</p>
        <div style="display:flex;gap:8px;">
          <button type="button" id="confirmClear" class="button button-primary" style="flex:1;min-height:44px;padding:0 14px;font-size:13px;">Delete</button>
          <button type="button" id="cancelClear2" style="min-height:44px;padding:0 14px;font-size:13px;">Cancel</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(dlg);
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) panel.classList.add('modal-enter');
  initIcons();
  document.getElementById('cancelClear')?.addEventListener('click', closeClear);
  document.getElementById('cancelClear2')?.addEventListener('click', closeClear);
  document.getElementById('confirmClear')?.addEventListener('click', confirmClear);
  dlg.querySelector('.dialog-overlay')?.addEventListener('click', (e) => { if (e.target === dlg.querySelector('.dialog-overlay')) closeClear(); });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeClear(); } });
  const cancelBtn = dlg.querySelector('#cancelClear');
  if (cancelBtn) cancelBtn.focus({ preventScroll: true });
  window.__clearSampleDialog = dlg;
}

function closeClear() {
  const dlg = window.__clearSampleDialog;
  if (!dlg) return;
  const panel = dlg.querySelector('.dialog-panel');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    panel.classList.add('modal-exit');
    setTimeout(() => { dlg.remove(); window.__clearSampleDialog = null; }, 150);
  } else {
    dlg.remove();
    window.__clearSampleDialog = null;
  }
}

function confirmClear() {
  const users = Data.getUsers().filter((u) => u.sampleData !== true);
  const orders = Data.getOrders().filter((o) => o.sampleData !== true);
  localStorage.setItem('amk_users_v2', JSON.stringify(users));
  localStorage.setItem('amk_orders_v2', JSON.stringify(orders));
  window.dispatchEvent(new CustomEvent('amk-data-updated', { detail: { key: 'amk_users_v2' } }));
  window.dispatchEvent(new CustomEvent('amk-data-updated', { detail: { key: 'amk_orders_v2' } }));
  closeClear();
  document.getElementById('btnLoadSample').disabled = false;
  document.getElementById('btnLoadSample').textContent = 'Load sample data';
  document.getElementById('sampleStatus').textContent = 'Sample data cleared.';
  showSampleToast('Sample data cleared');
  refreshPage();
}

function showSampleToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'admin-toast toast-enter js-motion';
  toast.textContent = msg;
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

function refreshPage() {
  const shell = document.getElementById('shell');
  shell.innerHTML = renderShell('settings', `<section id="settingsContainer"></section>`, null, getBadgeCounts());
  const content = document.getElementById('settingsContainer');
  render(content);
}

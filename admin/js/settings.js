import Data from './data.js';
import { initIcons, renderShell, getBadgeCounts } from './shell.js';
import { normalizePhilippinePhone } from '../../src/lib/validation.js';
import { esc } from '../../src/lib/escape.js';
import { catalog } from '../../src/lib/api.js';

let settingsContainer = null;

export function initSettings(container) {
  settingsContainer = container;
  render(container);
}

function render(container) { settingsContainer = container;
  const settings = Data.getSettings();
  const trays = Data.getTrayPackages();
  let deliveryBarangays = [];
  try {
    const rawBarangays = settings.delivery_barangays;
    if (rawBarangays) {
      const parsed = JSON.parse(rawBarangays);
      if (Array.isArray(parsed)) deliveryBarangays = parsed;
    }
  } catch {
    deliveryBarangays = [];
  }
  container.innerHTML = `
    <section class="page-heading">
      <div>
        <div class="eyebrow"><span></span> STORE SETTINGS</div>
        <h1>Store Settings</h1>
        <p>Tray sizes & prices, GCash details, and pickup information.</p>
      </div>
    </section>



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
        <h2 style="font:700 18px 'Playfair Display',Georgia,serif;color:var(--ink);margin-bottom:12px;">GCash, Pickup &amp; Delivery</h2>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="field">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">GCash Account Number <span style="color:#b3261e;">*</span></label>
            <input id="settingGcashNumber" type="text" value="${esc(settings.gcash_number || '')}" placeholder="09XXXXXXXXX" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <div id="settingGcashNumber-error" style="color:#b3261e;font-size:11px;margin-top:4px;display:none;"></div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Business Phone Number</label>
            <input id="settingBusinessPhone" type="text" value="${esc(settings.contact_phone || '')}" placeholder="09XX XXX XXXX" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Shown to customers on the website. Leave blank to hide the call link until the official number is confirmed.</p>
            <div id="settingBusinessPhone-error" style="color:#b3261e;font-size:11px;margin-top:4px;display:none;"></div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Pickup Location Address <span style="color:#b3261e;">*</span></label>
            <input id="settingPickupLocation" type="text" value="${esc(settings.contact_address || '')}" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Pickup Hours Note</label>
            <input id="settingPickupHours" type="text" value="${esc(settings.pickup_note || '')}" placeholder="Daily, flexible hours arranged with customer" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>

          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Delivery Enabled</label>
            <div style="display:flex;align-items:center;gap:10px;">
              <input id="settingDeliveryEnabled" type="checkbox" ${String(settings.delivery_enabled) === '1' ? 'checked' : ''} style="width:18px;height:18px;accent-color:#754426;" />
              <span style="font-size:13px;color:var(--ink);">Allow customers to choose delivery for Calinan District barangays</span>
            </div>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Delivery Fee (PHP) <span style="color:#b3261e;">*</span></label>
            <input id="settingDeliveryFee" type="number" value="${Number(settings.delivery_fee || 0)}" min="0" step="1" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;" />
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Delivery Barangays (JSON array)</label>
            <textarea id="settingDeliveryBarangays" rows="6" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;resize:vertical;" placeholder='["Barangay 1", "Barangay 2", "Barangay 3"]'>${esc(JSON.stringify(deliveryBarangays, null, 2))}</textarea>
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Enter a valid JSON array of barangay names for Calinan District. Leave empty to disable delivery selection.</p>
          </div>
          <div class="field" style="grid-column:span 2;">
            <label style="display:block;font-size:11px;font-weight:700;color:var(--ink);margin-bottom:4px;">Delivery Note</label>
            <textarea id="settingDeliveryNote" rows="3" style="width:100%;padding:8px;border:1px solid var(--line-soft);border-radius:8px;background:var(--paper);font:inherit;resize:vertical;">${esc(settings.delivery_note || '')}</textarea>
            <p style="font-size:10px;color:var(--muted);margin-top:4px;">Shown to customers at checkout when delivery is selected (e.g. cut-off times, coverage notes).</p>
          </div>
        </div>
        <div style="margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <div id="settingsError" role="alert" style="display:none;flex-basis:100%;padding:8px 12px;border:1px solid #f5c6c3;background:#fdf3f2;color:#b3261e;font-size:12px;border-radius:8px;"></div><div id="settingsSuccess" role="status" style="display:none;color:#1e7b34;font-size:12px;font-weight:700;"></div><button type="button" id="saveSettings" class="button button-primary" style="padding:10px 18px;font-size:13px;">Save Settings</button>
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
  bindEvents(container);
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

function bindEvents(container) {
  container?.querySelector('#saveSettings')?.addEventListener('click', saveSettings);
  container?.querySelector('#btnLoadSample')?.addEventListener('click', loadSampleData);
  container?.querySelector('#btnClearSample')?.addEventListener('click', openClearConfirm);

  const gcashInput = container?.querySelector('#settingGcashNumber');
  const businessInput = container?.querySelector('#settingBusinessPhone');

  const validateGcash = () => {
    if (!gcashInput) return '';
    const value = gcashInput.value.trim();
    if (!value) return 'GCash account number is required.';
    if (!normalizePhilippinePhone(value)) return 'Enter an 11-digit mobile number starting with 09, like 09XXXXXXXXX.';
    return '';
  };

  const validateBusiness = () => {
    if (!businessInput) return '';
    const value = businessInput.value.trim();
    if (!value) return '';
    if (!normalizePhilippinePhone(value)) return 'Enter an 11-digit mobile number starting with 09, like 09XXXXXXXXX, or leave it blank.';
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
}

async function saveSettings() {
  clearSaveMessages();
  const gcashNumberInput = document.getElementById('settingGcashNumber');
  const businessPhoneInput = document.getElementById('settingBusinessPhone');
  const pickupLocationInput = document.getElementById('settingPickupLocation');
  const pickupHoursInput = document.getElementById('settingPickupHours');
  const deliveryEnabledInput = document.getElementById('settingDeliveryEnabled');
  const deliveryFeeInput = document.getElementById('settingDeliveryFee');
  const deliveryBarangaysInput = document.getElementById('settingDeliveryBarangays');
  const deliveryNoteInput = document.getElementById('settingDeliveryNote');

  const gcashNumberRaw = gcashNumberInput?.value.trim() || '';
  const gcashNumber = normalizePhilippinePhone(gcashNumberRaw);
  const businessPhoneRaw = businessPhoneInput?.value.trim() || '';
  const businessPhone = businessPhoneRaw ? normalizePhilippinePhone(businessPhoneRaw) : null;
  const pickupLocation = pickupLocationInput?.value.trim() || '';
  const pickupHours = pickupHoursInput?.value.trim() || '';
  const deliveryEnabled = deliveryEnabledInput?.checked ? 1 : 0;
  const deliveryFee = Number(deliveryFeeInput?.value) || 0;
  let deliveryBarangays = [];
  try {
    const barangaysText = deliveryBarangaysInput?.value.trim() || '[]';
    const parsedBarangays = JSON.parse(barangaysText);
    if (!Array.isArray(parsedBarangays) || parsedBarangays.some((b) => typeof b !== 'string' || b.trim() === '')) {
      throw new Error('Invalid');
    }
    deliveryBarangays = parsedBarangays;
  } catch (e) {
    showSaveError('Delivery barangays must be a valid JSON array of non-empty strings.');
    deliveryBarangaysInput?.focus({ preventScroll: true });
    return;
  }
  const deliveryNote = deliveryNoteInput?.value.trim() || '';

  clearFieldError(gcashNumberInput, 'settingGcashNumber-error');
  clearFieldError(businessPhoneInput, 'settingBusinessPhone-error');

  if (!gcashNumber) {
    const message = gcashNumberRaw ? 'Enter an 11-digit mobile number starting with 09, like 09XXXXXXXXX.' : 'GCash account number is required.';
    showSaveError(message);
    setFieldError(gcashNumberInput, 'settingGcashNumber-error', message);
    gcashNumberInput?.focus({ preventScroll: true });
    return;
  }
  if (businessPhoneRaw && !businessPhone) {
    const message = 'Enter an 11-digit mobile number starting with 09, like 09XXXXXXXXX, or leave it blank.';
    showSaveError(message);
    setFieldError(businessPhoneInput, 'settingBusinessPhone-error', message);
    businessPhoneInput?.focus({ preventScroll: true });
    return;
  }
  if (!pickupLocation) { showSaveError('Pickup location address is required.'); pickupLocationInput?.focus({ preventScroll: true }); return; }
  if (deliveryEnabled && deliveryFee < 0) { showSaveError('Delivery fee must be a positive number.'); deliveryFeeInput?.focus({ preventScroll: true }); return; }
  if (deliveryEnabled && deliveryBarangays.length === 0) { showSaveError('At least one delivery barangay is required when delivery is enabled.'); deliveryBarangaysInput?.focus({ preventScroll: true }); return; }

  const settings = Data.getSettings();
  const settingsResult = await Data.updateSettings({
    gcash_number: gcashNumber,
    contact_phone: businessPhone || '',
    contact_address: pickupLocation,
    pickup_note: pickupHours || settings.pickup_note || '',
    delivery_enabled: deliveryEnabled,
    delivery_fee: deliveryFee,
    delivery_barangays: JSON.stringify(deliveryBarangays),
    delivery_note: deliveryNote,
  }).catch((err) => ({ ok: false, error: err }));

  if (settingsResult && settingsResult.ok === false) {
    showSaveError(serverErrorMessage(settingsResult.error));
    return;
  }

  // Save tray prices
  const trays = Data.getTrayPackages();
  let trayOk = true;
  let firstInvalidTray = null;
  document.querySelectorAll('input[data-tray-id]').forEach((inp) => {
    const id = inp.dataset.trayId;
    const val = Number(inp.value);
    if (!Number.isFinite(val) || val < 0) { trayOk = false; if (!firstInvalidTray) firstInvalidTray = inp; return; }
    const t = trays.find((x) => Number(x.id) === Number(id));
    if (t) t.price = val;
  });
  if (!trayOk) { showSaveError('All tray prices must be valid numbers.'); firstInvalidTray?.focus({ preventScroll: true }); return; }
  const trayResults = await Promise.all(trays.map((t) => Data.saveTrayPackage(t)));
  const trayFailure = trayResults.find((r) => r && r.ok === false);
  if (trayFailure) { showSaveError(serverErrorMessage(trayFailure.error)); return; }

  try {
    await Data.load();
  } catch (err) {
    showSaveError(serverErrorMessage(err));
    return;
  }
  const liveContainer = document.getElementById('settingsContainer') || settingsContainer;
  if (liveContainer) render(liveContainer);
  clearSaveMessages();
  showSaveSuccess();
  showSampleToast('Settings saved.');
}

function clearSaveMessages() {
  const errEl = document.getElementById('settingsError');
  if (errEl) {
    errEl.textContent = '';
    errEl.style.display = 'none';
  }
  const okEl = document.getElementById('settingsSuccess');
  if (okEl) {
    okEl.textContent = '';
    okEl.style.display = 'none';
  }
}

function showSaveError(msg) {
  clearSaveMessages();
  const errEl = document.getElementById('settingsError');
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.style.display = 'block';
  errEl.scrollIntoView({ block: 'center' });
}

function showSaveSuccess() {
  clearSaveMessages();
  const okEl = document.getElementById('settingsSuccess');
  if (!okEl) return;
  okEl.textContent = 'Settings saved';
  okEl.style.display = 'block';
  okEl.scrollIntoView({ block: 'center' });
}

function serverErrorMessage(err) {
  const message = err && typeof err.message === 'string' ? err.message.trim() : '';
  return message || 'Something went wrong. Please try again.';
}

/* ---------- Sample data ---------- */

const SAMPLE_CUSTOMERS = [
  { id: 'sample-user-maria', name: 'Maria Santos', phone: '09171234567' },
  { id: 'sample-user-jose', name: 'Jose Reyes', phone: '09182345678' },
  { id: 'sample-user-ana', name: 'Ana Dela Cruz', phone: '09193456789' },
  { id: 'sample-user-carlos', name: 'Carlos Mendoza', phone: '09204567890' },
  { id: 'sample-user-luz', name: 'Luzviminda Garcia', phone: '09215678901' },
];

function sampleItem(trayId, trayName, pieces) {
  return {
    trayPackageId: trayId,
    trayPackageName: trayName,
    trayPieces: pieces,
    pieces: pieces,
    unitPrice: 0,
    quantity: 1,
    totalPrice: 0,
    varietyIds: [],
    varietyNames: [],
    varietyPieces: null,
  };
}

const SAMPLE_ORDERS = [
  // Maria Santos - 3 orders (returning)
  { id: 'AMK-20261113-001', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'pending', preferredPickupDate: '2026-11-13', preferredPickupTime: '10:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30)] },
  { id: 'AMK-20261115-005', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'completed', preferredPickupDate: '2026-11-15', preferredPickupTime: '1:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50)] },
  { id: 'AMK-20261118-009', customerId: 'sample-user-maria', customerName: 'Maria Santos', customerPhone: '09171234567', status: 'ready', preferredPickupDate: '2026-11-18', preferredPickupTime: '3:30 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30)] },

  // Jose Reyes - 3 orders (returning)
  { id: 'AMK-20261113-002', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'confirmed', preferredPickupDate: '2026-11-13', preferredPickupTime: '2:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50)] },
  { id: 'AMK-20261116-006', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'cancelled', preferredPickupDate: '2026-11-16', preferredPickupTime: '4:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100)] },
  { id: 'AMK-20261119-010', customerId: 'sample-user-jose', customerName: 'Jose Reyes', customerPhone: '09182345678', status: 'completed', preferredPickupDate: '2026-11-19', preferredPickupTime: '11:30 AM', paymentMethod: 'Maribank', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100)] },

  // Ana Dela Cruz - 2 orders
  { id: 'AMK-20261114-003', customerId: 'sample-user-ana', customerName: 'Ana Dela Cruz', customerPhone: '09193456789', status: 'ready', preferredPickupDate: '2026-11-14', preferredPickupTime: '11:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('large-bilao', 'Large Bilao', 100)] },
  { id: 'AMK-20261116-007', customerId: 'sample-user-ana', customerName: 'Ana Dela Cruz', customerPhone: '09193456789', status: 'pending', preferredPickupDate: '2026-11-16', preferredPickupTime: '9:00 AM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30)] },

  // Carlos Mendoza - 2 orders (returning)
  { id: 'AMK-20261114-004', customerId: 'sample-user-carlos', customerName: 'Carlos Mendoza', customerPhone: '09204567890', status: 'completed', preferredPickupDate: '2026-11-14', preferredPickupTime: '3:00 PM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30)] },
  { id: 'AMK-20261117-008', customerId: 'sample-user-carlos', customerName: 'Carlos Mendoza', customerPhone: '09204567890', status: 'confirmed', preferredPickupDate: '2026-11-17', preferredPickupTime: '12:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50)] },

  // Luzviminda Garcia - 2 orders
  { id: 'AMK-20261119-011', customerId: 'sample-user-luz', customerName: 'Luzviminda Garcia', customerPhone: '09215678901', status: 'cancelled', preferredPickupDate: '2026-11-19', preferredPickupTime: '2:00 PM', paymentMethod: 'Cash on pickup', allergiesOrNotes: '', items: [sampleItem('aluminum-tray', 'Aluminum Tray', 30)] },
  { id: 'AMK-20261119-012', customerId: 'sample-user-luz', customerName: 'Luzviminda Garcia', customerPhone: '09215678901', status: 'pending', preferredPickupDate: '2026-11-19', preferredPickupTime: '10:30 AM', paymentMethod: 'GCash', allergiesOrNotes: '', items: [sampleItem('medium-bilao', 'Medium Bilao', 50)] },
];

async function loadSampleData() {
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

  // Prices come from the server package catalog (GET /packages), matched by tray name.
  let serverPackages = [];
  try {
    const pkgs = await catalog.getPackages();
    if (Array.isArray(pkgs)) serverPackages = pkgs;
  } catch {
    serverPackages = [];
  }
  const priceByName = new Map(serverPackages.map((p) => [String(p.name ?? '').trim().toLowerCase(), Number(p.price) || 0]));

  // Add sample orders with createdAt timestamps
  SAMPLE_ORDERS.forEach((o, i) => {
    o.sampleData = true;
    o.createdAt = new Date(baseTime + (i + 5) * 3600000).toISOString();
    o.items.forEach((it) => {
      it.unitPrice = priceByName.get(String(it.trayPackageName || '').trim().toLowerCase()) || 0;
      it.totalPrice = it.unitPrice * (Number(it.quantity) || 1);
    });
    o.totalPrice = o.items.reduce((sum, it) => sum + (Number(it.totalPrice) || 0), 0);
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

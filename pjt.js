// ================================================================
// PJT.js — NAB ERP SYSTEM — v1.1
// ================================================================
// Changelog v1.1:
//   [V11-1] ACCESS CONTROL — user session, permission check, block NONE,
//           read-only mode untuk READ, user widget render
//   [V11-2] Guard di 9 fungsi write (defense in depth)
//   [V11-3] Bootstrap check di window.onload
// ================================================================

// ================================================================
// SUPABASE CONFIG
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================================================================
// ✅ USER SESSION & ACCESS CONTROL
// ================================================================
let currentSession = {};
let userAccessLevel = 'NONE';   // ✅ default deny
let isReadOnlyMode = false;

function loadUserSession() {
  try {
    const saved = localStorage.getItem('currentUser');
    if (saved) currentSession = JSON.parse(saved) || {};
  } catch (e) { currentSession = {}; }

  // ✅ Belum login sama sekali → NONE
  if (!currentSession || !currentSession.user_id) {
    userAccessLevel = 'NONE';
    console.warn('[Access] Tidak ada session login — akses DITOLAK');
    return;
  }

  const perms = currentSession.permissions || [];
  const pjtPerm = perms.find(p => p.menu === 'pjt');   // ✅ menu key di Mainmenu = 'pjt'

  // ✅ Tidak ada permission → NONE
  userAccessLevel = pjtPerm ? String(pjtPerm.access).toUpperCase() : 'NONE';
  console.log('[Access] User:', currentSession.username, '| PJT Access:', userAccessLevel);
}

function renderUserWidget() {
  const nameEl = document.getElementById('userNameDisplay');
  const roleEl = document.getElementById('userRoleDisplay');
  const avEl   = document.getElementById('userAvatar');
  const fullName = currentSession.full_name || currentSession.username || 'GUEST';

  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) {
    const roles = (currentSession.roles || []).join(', ') || currentSession.role || 'USER';
    const suffix = userAccessLevel === 'READ' ? ' · READ-ONLY'
                 : (userAccessLevel === 'NONE' ? ' · NO ACCESS' : '');
    roleEl.textContent = roles + suffix;
  }
  if (avEl) avEl.textContent = fullName.charAt(0).toUpperCase();
}

// ================================================================
// BLOKIR TOTAL — untuk user NONE / belum login / tanpa permission
// ================================================================
function blockEntirePage() {
  document.body.innerHTML = `
    <div style="
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
      background: linear-gradient(145deg, #0B1120, #0F172A);
      font-family: 'Inter', sans-serif; color: #E9EDF2; padding: 2rem;
    ">
      <div style="
        max-width: 540px; width: 100%; text-align: center; padding: 3rem 2rem;
        background: rgba(17, 24, 39, 0.9);
        border: 2px solid rgba(239, 68, 68, 0.5);
        border-radius: 24px;
        box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7);
      ">
        <div style="
          width: 100px; height: 100px; margin: 0 auto 1.5rem;
          border-radius: 50%; background: rgba(239, 68, 68, 0.15);
          border: 2px solid rgba(239, 68, 68, 0.4);
          display: flex; align-items: center; justify-content: center;
        ">
          <i class="fas fa-ban" style="font-size: 3rem; color: #EF4444;"></i>
        </div>
        <h1 style="font-size: 1.8rem; margin-bottom: 0.8rem; color: #FCA5A5;">
          🚫 AKSES DITOLAK
        </h1>
        <p style="font-size: 1rem; color: #94A3B8; line-height: 1.6; margin-bottom: 0.5rem;">
          Akun <strong style="color: #FCD34D;">${escapeHtml(currentSession.username || 'GUEST')}</strong>
          tidak memiliki izin untuk mengakses modul
          <strong style="color: #93C5FD;">PJT Center</strong>.
        </p>
        <p style="font-size: 0.85rem; color: #64748B; margin-top: 1rem;">
          Hubungi Administrator untuk meminta akses.
        </p>
        <div style="margin-top: 2rem; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
          <button onclick="window.location.href='Mainmenu.html'" style="
            padding: 10px 24px; border-radius: 40px;
            background: rgba(59, 130, 246, 0.2);
            border: 1px solid #3B82F6; color: #93C5FD;
            font-weight: 600; cursor: pointer; font-family: inherit;
            display: inline-flex; align-items: center; gap: 8px;
          ">
            <i class="fas fa-arrow-left"></i> Kembali ke Menu Utama
          </button>
          <button onclick="localStorage.removeItem('currentUser');window.location.href='index.html';" style="
            padding: 10px 24px; border-radius: 40px;
            background: rgba(239, 68, 68, 0.15);
            border: 1px solid #EF4444; color: #FCA5A5;
            font-weight: 600; cursor: pointer; font-family: inherit;
            display: inline-flex; align-items: center; gap: 8px;
          ">
            <i class="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </div>
    </div>
  `;
}

// ================================================================
// READ-ONLY MODE (hanya untuk access === 'READ')
// ================================================================
function setupReadOnlyMode() {
  // === ✅ NONE / belum login → BLOKIR TOTAL ===
  if (userAccessLevel === 'NONE') {
    console.warn('[Access] Blocking page — user:', currentSession.username || 'GUEST');
    blockEntirePage();
    return;
  }

  // === Selain READ → biarkan normal ===
  if (userAccessLevel !== 'READ') return;

  // === READ → aktifkan mode baca saja ===
  isReadOnlyMode = true;
  document.body.classList.add('readonly-mode');

  insertReadOnlyBanner();

  // 1. Block click pada elemen interaktif di dalam .card-elegant
  document.addEventListener('click', function(e) {
    if (!isReadOnlyMode) return;
    if (e.target.closest('#mainTabs')) return;                  // navigasi menu kiri tetap boleh
    if (e.target.closest('.horizontal-tabs')) return;           // subtab tetap boleh
    if (e.target.closest('[data-allow-readonly="true"]')) return;

    const inBody = e.target.closest('.card-elegant');
    if (!inBody) return;

    const interactive = e.target.closest('input, button, select, textarea');
    if (!interactive) return;
    if (interactive.tagName === 'INPUT' && interactive.hasAttribute('readonly')) return;
    if (interactive.closest('#mainTabs')) return;
    if (interactive.closest('.horizontal-tabs')) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    showReadOnlyToast();
    return false;
  }, true);

  // 2. Block ketik di input/textarea
  document.addEventListener('keydown', function(e) {
    if (!isReadOnlyMode) return;
    const tag = (e.target.tagName || '').toUpperCase();
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
    if (e.target.hasAttribute('readonly')) return;
    if (!e.target.closest('.card-elegant')) return;
    if (e.target.closest('#mainTabs') || e.target.closest('.horizontal-tabs')) return;
    e.preventDefault();
    showReadOnlyToast();
  }, true);

  // 3. Block dropdown select
  document.addEventListener('mousedown', function(e) {
    if (!isReadOnlyMode) return;
    const el = e.target;
    if ((el.tagName || '').toUpperCase() !== 'SELECT') return;
    if (!el.closest('.card-elegant')) return;
    if (el.hasAttribute('data-allow-readonly')) return;
    if (el.closest('#mainTabs') || el.closest('.horizontal-tabs')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showReadOnlyToast();
    return false;
  }, true);

  // 4. Block form submission
  document.addEventListener('submit', function(e) {
    if (!isReadOnlyMode) return;
    if (!e.target.closest('.card-elegant')) return;
    e.preventDefault();
    showReadOnlyToast();
  }, true);
}

function insertReadOnlyBanner() {
  const container = document.querySelector('.dashboard-container');
  const mainLayout = document.querySelector('.main-layout');
  if (!container || !mainLayout) return;
  const existing = document.getElementById('readOnlyBanner');
  if (existing) existing.remove();

  const banner = document.createElement('div');
  banner.id = 'readOnlyBanner';
  banner.innerHTML = `
    <i class="fas fa-eye"></i>
    <div>
      <strong>MODE READ-ONLY</strong>
      <span style="margin-left:8px; font-weight:500; opacity:0.95;">
        Akun <b>${escapeHtml(currentSession.full_name || currentSession.username || 'GUEST')}</b> hanya dapat melihat data.
        Navigasi <b>tab menu kiri tetap aktif</b>, tetapi tombol input/simpan/hapus di body kanan tidak dapat digunakan.
      </span>
    </div>
  `;
  container.insertBefore(banner, mainLayout);
}

function showReadOnlyToast() {
  if (window.__readOnlyToastLock) return;
  window.__readOnlyToastLock = true;
  setTimeout(() => { window.__readOnlyToastLock = false; }, 1800);

  let box = document.getElementById('readOnlyToastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'readOnlyToastBox';
    document.body.appendChild(box);
  }

  const toast = document.createElement('div');
  toast.className = 'readonly-toast';
  toast.innerHTML = `
    <i class="fas fa-lock"></i>
    <div>
      <span class="title">🚫 Read-Only Mode</span>
      <span class="msg">Akses Anda hanya BACA. Tidak dapat mengubah / menginput data.</span>
    </div>
  `;
  box.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'slideOutReadOnly 0.35s cubic-bezier(0.4, 0, 0.2, 1)';
    setTimeout(() => toast.remove(), 350);
  }, 3000);
}

// ================================================================
// ✅ GUARD — dipanggil di awal setiap fungsi write
// ================================================================
function requireAccess() {
  if (userAccessLevel === 'NONE') {
    showMessage('🚫 Akses ditolak.', 'error');
    return false;
  }
  if (userAccessLevel === 'READ') {
    showMessage('🚫 Mode Read-Only — Anda tidak bisa mengubah data.', 'error');
    showReadOnlyToast();
    return false;
  }
  return true;
}

// ================================================================
// STATE
// ================================================================
let productionRequests = [];
let pjtCustomerSerialRows = [];
let masterManufList = [];
let masterProductList = [];
let masterCustomerList = [];
let cacheTotalStock = [];
let cacheMarketingPurchases = [];
let cacheDemoRequests = [];
let cacheServiceHistory = [];
let selectedDashboardReqId = null;
let pollingInterval = null;
let currentMainTab = 'PRODUCTION';

// Cache khusus form Service
let cacheServiceProducts = [];   // { product_name, model }

// ================================================================
// KONSTANTA BISNIS
// ================================================================
// PJT submit PER SATUAN (per unit), bukan per batch.
// Untuk N unit → PJT submit N kali request terpisah.
const PJT_UNIT_QTY = 1;

// ================================================================
// HELPERS
// ================================================================
function showLoading() { const el = document.getElementById('loadingOverlay'); if (el) el.style.display = 'flex'; }
function hideLoading() { const el = document.getElementById('loadingOverlay'); if (el) el.style.display = 'none'; }
function showMessage(text, type = 'success') {
  const container = document.getElementById('msgContainer');
  if (!container) return;
  container.innerHTML = `<div class="${type === 'success' ? 'msg-success' : 'msg-error'}">${text}</div>`;
  setTimeout(() => { container.innerHTML = ''; }, 5000);
}
function toUpper(obj) {
  if (!obj) return obj;
  const out = {};
  Object.keys(obj).forEach(k => { out[k.toUpperCase()] = obj[k]; });
  return out;
}
function throwIf(err) { if (err) throw new Error(err.message || JSON.stringify(err)); }
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Helper: ambil objek customer lengkap dari customer_id
function getCustomerById(customerId) {
  return masterCustomerList.find(c => String(c.CUSTOMER_ID) === String(customerId)) || null;
}

// Helper: format tanggal DD-MM-YYYY
function formatDateJS(dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

// Helper: format waktu HH:MM:SS
function formatTimeJS(d = new Date()) {
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

// Helper: cek status aktif (terima AKTIF, ACTIVE, atau kosong)
function isStatusActive(status) {
  const st = String(status || '').trim().toUpperCase();
  return st === 'AKTIF' || st === 'ACTIVE' || st === '';
}

// ================================================================
// NAVIGATION — 2-LEVEL
// ================================================================
function setupNavigationListeners() {
  document.querySelectorAll('#mainTabs .tab-item').forEach(tab => {
    tab.addEventListener('click', function () {
      const mainTab = this.getAttribute('data-main');
      currentMainTab = mainTab;

      document.querySelectorAll('#mainTabs .tab-item').forEach(t => t.classList.remove('active'));
      this.classList.add('active');

      document.getElementById('subTabsProduction').style.display = 'none';
      document.getElementById('subTabsService').style.display = 'none';
      document.getElementById('subTabsMarketing').style.display = 'none';
      document.getElementById('subTabsDemo').style.display = 'none';

      const subId = 'subTabs' + mainTab.charAt(0).toUpperCase() + mainTab.slice(1).toLowerCase();
      const subEl = document.getElementById(subId);
      if (subEl) subEl.style.display = 'flex';

      document.getElementById('panelTitle').textContent = mainTab;

      const firstSub = subEl ? subEl.querySelector('.htab-item') : null;
      if (firstSub) firstSub.click();
    });
  });

  document.querySelectorAll('.htab-item').forEach(htab => {
    htab.addEventListener('click', function () {
      const subTarget = this.getAttribute('data-sub');

      const parent = this.parentElement;
      parent.querySelectorAll('.htab-item').forEach(t => t.classList.remove('active'));
      this.classList.add('active');

      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));

      const panel = document.getElementById(subTarget);
      if (panel) panel.classList.add('active-panel');

      autoLoadForTab(subTarget);
    });
  });
}

async function autoLoadForTab(tabId) {
  switch (tabId) {
    case 'tabDashboard':
      await loadAllData();
      break;
    case 'tabQcApproval':
      if (typeof window.loadPjtQcApprovalQueue === 'function') {
        await window.loadPjtQcApprovalQueue();
      }
      break;
    case 'tabCustomerSerial':
      await loadPjtCustomerSerialRequests();
      break;
    case 'tabRequestService':
      await initServiceForm();
      break;
    case 'tabHistoryService':
      await loadServiceHistory();
      break;
    case 'tabRequestPembelian':
      await generateMarketingRequestNumber();
      break;
    case 'tabStatusStokMarketing':
      await loadMarketingStock();
      break;
    case 'tabListPembelian':
      await loadMarketingPurchases();
      break;
    case 'tabRequestDemo':
      await generateDemoNumber();
      break;
    case 'tabStatusDemo':
      await loadDemoRequests();
      break;
  }
}

// ================================================================
// MASTER DATA
// ================================================================
async function fetchMasterDataForPJT() {
  try {
    const [m, p, c] = await Promise.all([
      sb.from('master_manufacturer').select('*'),
      sb.from('master_product').select('*'),
      sb.from('master_customer').select('*')
    ]);
    if (m.error) throw new Error(m.error.message);
    if (p.error) throw new Error(p.error.message);
    if (c.error) throw new Error('master_customer: ' + c.error.message);

    masterManufList = (m.data || [])
      .filter(r => isStatusActive(r.status))
      .map(r => ({
        MANUFACTURER_ID:   r.manufacturer_id,
        MANUFACTURER_NAME: r.manufacturer_name,
        STATUS:            r.status
      }));

    masterProductList = (p.data || []).map(r => ({
      PRODUCT_ID:      r.product_id,
      MANUFACTURER_ID: r.manufacturer_id,
      PRODUCT_NAME:    r.product_name,
      MODEL:           r.model,
      STATUS:          r.status
    }));

    masterCustomerList = (c.data || [])
      .filter(r => isStatusActive(r.status))
      .map(r => ({
        CUSTOMER_ID:   r.customer_id,
        CUSTOMER_NAME: r.customer_name,
        ADDRESS:       r.address || '',
        CITY:          r.city || '',
        PROVINCE:      r.province || '',
        PHONE:         r.phone || '',
        EMAIL:         r.email || '',
        PIC:           r.pic || '',
        STATUS:        r.status || 'ACTIVE'
      }));

    cacheServiceProducts = masterProductList
      .filter(p => p.PRODUCT_NAME)
      .map(p => ({ product_name: p.PRODUCT_NAME, model: p.MODEL || '' }));

    console.log('[Master] Manufacturers:', masterManufList.length);
    console.log('[Master] Products:', masterProductList.length);
    console.log('[Master] Customers:', masterCustomerList.length);

    populatePJTManufacturerDropdown();
    populateCustomerDropdowns();
    populateManufacturerDropdownsForForms();
    populateServiceFormDropdowns();
  } catch (err) {
    console.error("Gagal memuat Master Data:", err);
    showMessage("Gagal memuat Master Data: " + err.message, "error");
  }
}

function populatePJTManufacturerDropdown() {
  const manufSel = document.getElementById('pjtManufName');
  if (!manufSel) return;
  manufSel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  masterManufList.forEach(m => {
    if (m.MANUFACTURER_NAME) manufSel.appendChild(new Option(m.MANUFACTURER_NAME, m.MANUFACTURER_ID));
  });
}

function populateCustomerDropdowns() {
  const ids = ['mktCustomer', 'demoCustomer', 'pjtCompanyName'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = '<option value="">-- Pilih Perusahaan --</option>';

    if (masterCustomerList.length === 0) {
      const opt = new Option('⚠️ Belum ada customer di master_customer', '');
      opt.disabled = true;
      el.appendChild(opt);
      return;
    }

    masterCustomerList.forEach(c => {
      if (!c.CUSTOMER_NAME) return;
      const label = c.CITY ? `${c.CUSTOMER_NAME} — ${c.CITY}` : c.CUSTOMER_NAME;
      el.appendChild(new Option(label, c.CUSTOMER_ID));
    });
  });
}

function populateManufacturerDropdownsForForms() {
  const ids = ['mktManuf', 'demoManuf'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
    masterManufList.forEach(m => {
      if (m.MANUFACTURER_NAME) el.appendChild(new Option(m.MANUFACTURER_NAME, m.MANUFACTURER_ID));
    });
  });
}

// ================================================================
// POPULATE FORM SERVICE
// ================================================================
function populateServiceFormDropdowns() {
  const namaAlatSel = document.getElementById('svcNamaAlat');
  if (namaAlatSel) {
    namaAlatSel.innerHTML = '<option value="">-- Pilih Nama Alat --</option>';
    const uniqueNames = [...new Set(cacheServiceProducts.map(p => p.product_name).filter(Boolean))].sort();
    uniqueNames.forEach(name => namaAlatSel.appendChild(new Option(name, name)));
  }

  const instansiSel = document.getElementById('svcInstansi');
  if (instansiSel) {
    instansiSel.innerHTML = '<option value="">-- Pilih Instansi --</option>';

    if (masterCustomerList.length === 0) {
      const opt = new Option('⚠️ Belum ada customer di master_customer', '');
      opt.disabled = true;
      instansiSel.appendChild(opt);
      return;
    }

    const sorted = [...masterCustomerList].sort((a, b) =>
      String(a.CUSTOMER_NAME || '').localeCompare(String(b.CUSTOMER_NAME || ''))
    );

    sorted.forEach(c => {
      if (!c.CUSTOMER_NAME) return;
      const label = c.CITY ? `${c.CUSTOMER_NAME} — ${c.CITY}` : c.CUSTOMER_NAME;
      instansiSel.appendChild(new Option(label, c.CUSTOMER_ID));
    });
  }
}

function updateSvcModelDropdown() {
  const selectedProduct = document.getElementById('svcNamaAlat').value;
  const modelSelect = document.getElementById('svcTipe');
  if (!modelSelect) return;
  modelSelect.innerHTML = '<option value="">-- Pilih Model --</option>';
  if (!selectedProduct) return;

  const filtered = cacheServiceProducts.filter(p => p.product_name === selectedProduct);
  const models = [...new Set(filtered.map(p => p.model).filter(Boolean))].sort();
  models.forEach(model => modelSelect.appendChild(new Option(model, model)));
}

function updateSvcCustomerFields() {
  const selectedCustomerId = document.getElementById('svcInstansi').value;
  const picSelect = document.getElementById('svcPIC');
  const phoneSelect = document.getElementById('svcTlp');
  const emailSelect = document.getElementById('svcEmail');

  if (!picSelect || !phoneSelect || !emailSelect) return;

  picSelect.innerHTML = '<option value="">-- Pilih PIC --</option>';
  phoneSelect.innerHTML = '<option value="">-- Pilih No Telepon --</option>';
  emailSelect.innerHTML = '<option value="">-- Pilih Email --</option>';

  if (!selectedCustomerId) return;

  const cust = masterCustomerList.find(c => String(c.CUSTOMER_ID) === String(selectedCustomerId));
  if (!cust) return;

  if (cust.PIC && String(cust.PIC).trim() !== '') {
    picSelect.appendChild(new Option(cust.PIC, cust.PIC));
    picSelect.selectedIndex = 1;
  } else {
    const opt = new Option('(Belum ada PIC)', '');
    opt.disabled = true;
    picSelect.appendChild(opt);
  }

  if (cust.PHONE && String(cust.PHONE).trim() !== '') {
    phoneSelect.appendChild(new Option(cust.PHONE, cust.PHONE));
    phoneSelect.selectedIndex = 1;
  } else {
    const opt = new Option('(Belum ada No Telepon)', '');
    opt.disabled = true;
    phoneSelect.appendChild(opt);
  }

  if (cust.EMAIL && String(cust.EMAIL).trim() !== '') {
    emailSelect.appendChild(new Option(cust.EMAIL, cust.EMAIL));
    emailSelect.selectedIndex = 1;
  } else {
    const opt = new Option('(Belum ada Email)', '');
    opt.disabled = true;
    emailSelect.appendChild(opt);
  }
}

async function initServiceForm() {
  if (cacheServiceProducts.length === 0 || masterCustomerList.length === 0) {
    await fetchMasterDataForPJT();
  }

  populateServiceFormDropdowns();

  const tglEl = document.getElementById('svcTanggal');
  if (tglEl && !tglEl.value) {
    tglEl.value = new Date().toISOString().split('T')[0];
  }
}

// ================================================================
// PRODUCTION — PRODUCT DROPDOWN HELPERS
// ================================================================
function filterPJTProductDropdown() {
  const manufId = document.getElementById('pjtManufName').value;
  const prodSel = document.getElementById('pjtProductName');
  if (!prodSel) return;
  prodSel.innerHTML = '<option value="">-- Pilih Product & Model --</option>';
  if (!manufId) return;
  masterProductList
    .filter(p => String(p.MANUFACTURER_ID) === String(manufId) && isStatusActive(p.STATUS || 'AKTIF'))
    .forEach(p => {
      const display = p.MODEL ? `${p.PRODUCT_NAME} (${p.MODEL})` : p.PRODUCT_NAME;
      const value = JSON.stringify({ product_name: p.PRODUCT_NAME || '', model: p.MODEL || '' });
      prodSel.appendChild(new Option(display, value));
    });
}

function getPjtProductId(productName, model, manufacturerId) {
  const normalizedName = String(productName || '').trim().toUpperCase();
  const normalizedModel = String(model || '').trim().toUpperCase();
  const normalizedManufacturer = String(manufacturerId || '').trim();
  const match = masterProductList.find(product =>
    String(product.PRODUCT_NAME || '').trim().toUpperCase() === normalizedName
    && (!normalizedModel || String(product.MODEL || '').trim().toUpperCase() === normalizedModel)
    && (!normalizedManufacturer || String(product.MANUFACTURER_ID || '').trim() === normalizedManufacturer)
  );
  return match ? match.PRODUCT_ID : null;
}

async function generatePrdCode(productId) {
  if (!productId) throw new Error('PRODUCT_ID wajib ada untuk generate kode PRD');
  const year = new Date().getFullYear();
  const productCode = String(productId).padStart(3, '0');
  const prefix = `PRD ${productCode} ${year}/`;
  const { data, error } = await sb.from('production_request')
    .select('req_id')
    .like('req_id', prefix + '%');
  if (error) throw error;

  const maxSequence = (data || []).reduce((max, row) => {
    const match = String(row.req_id || '').match(/^PRD \d{3} \d{4}\/(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  const sequence = maxSequence + 1;
  return `${prefix}${String(sequence).padStart(3, '0')}`;
}

async function insertProductionRequestWithPrdCode(payload, productId) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const prdCode = await generatePrdCode(productId);
    const result = await sb.from('production_request')
      .insert({ ...payload, req_id: prdCode })
      .select('req_id')
      .single();
    if (!result.error) return result.data.req_id;
    lastError = result.error;
    const duplicate = result.error.code === '23505'
      || /duplicate|already exists|unique/i.test(String(result.error.message || ''));
    if (!duplicate) throw result.error;
  }
  throw lastError || new Error('Gagal membuat kode PRD');
}

function filterProductDropdownByManuf(manufId, targetSelectId) {
  const prodSel = document.getElementById(targetSelectId);
  if (!prodSel) return;
  prodSel.innerHTML = '<option value="">-- Pilih Product & Model --</option>';
  if (!manufId) return;
  masterProductList
    .filter(p => String(p.MANUFACTURER_ID) === String(manufId) && isStatusActive(p.STATUS || 'AKTIF'))
    .forEach(p => {
      const display = p.MODEL ? `${p.PRODUCT_NAME} (${p.MODEL})` : p.PRODUCT_NAME;
      const value = JSON.stringify({ product_name: p.PRODUCT_NAME || '', model: p.MODEL || '' });
      prodSel.appendChild(new Option(display, value));
    });
}

function filterMktProductDropdown() {
  const manufId = document.getElementById('mktManuf').value;
  filterProductDropdownByManuf(manufId, 'mktProduct');
}

function filterDemoProductDropdown() {
  const manufId = document.getElementById('demoManuf').value;
  filterProductDropdownByManuf(manufId, 'demoProduct');
}

// ================================================================
// DATA LAYER — PRODUCTION
// ================================================================
async function sbGetProductionRequests() {
  const [rq, st, es, mr, prp] = await Promise.all([
    sb.from('production_request').select('*').order('created_date', { ascending: false }),
    sb.from('production_status').select('*'),
    sb.from('production_estimation').select('*'),
    sb.from('production_material_request').select('req_id, req_type, status, qty_requested, qty_available, checked_at'),
    sb.from('production_prp').select('req_id, prp_code')
  ]);
  throwIf(rq.error); throwIf(st.error); throwIf(es.error); throwIf(mr.error); throwIf(prp.error);

  const reqs  = (rq.data || []).map(toUpper);
  const stats = (st.data || []).map(toUpper);
  const ests  = (es.data || []).map(toUpper);
  const materialRequests = mr.data || [];
  const prps = (prp.data || []).map(toUpper);

  return reqs.map(r => {
    const reqId = String(r.REQ_ID || '').trim();
    const matchedStat = stats.find(s => String(s.REQ_ID || '').trim() === reqId);
    const matchedEst  = ests.find(e => String(e.REQ_ID || '').trim() === reqId);
    const prpCodes = prps
      .filter(p => String(p.REQ_ID || '').trim() === reqId)
      .map(p => p.PRP_CODE)
      .filter(Boolean);

    let modelValue = r.MODEL || null;
    if (!modelValue && r.PRODUCT_NAME) {
      const m = String(r.PRODUCT_NAME).match(/\(([^)]+)\)/);
      if (m) modelValue = m[1].trim();
    }

    let productNameClean = r.PRODUCT_NAME || '';
    if (productNameClean.includes('(')) {
      productNameClean = productNameClean.replace(/\s*\([^)]*\)\s*/g, '').trim();
    }

    return {
      REQ_ID: r.REQ_ID || '', PROJECT_NAME: r.PROJECT_NAME || '', COMPANY_NAME: r.COMPANY_NAME || '',
      MANUFACTURER_NAME: r.MANUFACTURER_NAME || '', PRODUCT_NAME: productNameClean, MODEL: modelValue,
      PRP_CODE: prpCodes.join(', ') || '-',
      QTY: Number(r.QTY || 0), DELIVERY_TARGET: r.DELIVERY_TARGET || '', NOTES: r.NOTES || '',
      STATUS: r.STATUS || 'Pending Review',
      MATERIAL_STATUS: deriveProductionMaterialStatus(reqId, materialRequests),
      IMPORT_ESTIMATED_DATE: matchedStat ? (matchedStat.EST_IMPORT_ARRIVAL || '-') : '-',
      REAL_IMPORT_ARRIVAL: matchedStat ? (matchedStat.REAL_IMPORT_ARRIVAL || '-') : '-',
      TIME_PREPROD_MIN:     matchedEst ? Number(matchedEst.TIME_PREPROD_MIN || 0) : 0,
      TIME_ASSEMBLY_MIN:    matchedEst ? Number(matchedEst.TIME_ASSEMBLY_MIN || 0) : 0,
      TIME_SETTING_MIN:     matchedEst ? Number(matchedEst.TIME_SETTING_MIN || 0) : 0,
      TIME_QC_MIN:          matchedEst ? Number(matchedEst.TIME_QC_MIN || 0) : 0,
      TIME_CALIB_MIN:       matchedEst ? Number(matchedEst.TIME_CALIB_MIN || 0) : 0,
      TIME_FINISHING_MIN:   matchedEst ? Number(matchedEst.TIME_FINISHING_MIN || 0) : 0,
      TIME_PACKAGING_MIN:   matchedEst ? Number(matchedEst.TIME_PACKAGING_MIN || 0) : 0,
      OPERATOR_PREPROD:     matchedEst ? Number(matchedEst.OPERATOR_PREPROD   || 1) : 1,
      OPERATOR_ASSEMBLY:    matchedEst ? Number(matchedEst.OPERATOR_ASSEMBLY  || 1) : 1,
      OPERATOR_SETTING:     matchedEst ? Number(matchedEst.OPERATOR_SETTING   || 1) : 1,
      OPERATOR_QC:          matchedEst ? Number(matchedEst.OPERATOR_QC        || 1) : 1,
      OPERATOR_CALIB:       matchedEst ? Number(matchedEst.OPERATOR_CALIB     || 1) : 1,
      OPERATOR_FINISHING:   matchedEst ? Number(matchedEst.OPERATOR_FINISHING || 1) : 1,
      OPERATOR_PACKAGING:   matchedEst ? Number(matchedEst.OPERATOR_PACKAGING || 1) : 1,
      TOTAL_DURATION_HOURS: matchedEst ? Number(matchedEst.TOTAL_DURATION_HOURS || 0) : 0,
      ESTIMATED_WORKING_DAYS: matchedEst ? Number(matchedEst.ESTIMATED_WORKING_DAYS || 0) : 0,
      ESTIMATED_FINISH_DATE: matchedEst ? matchedEst.ESTIMATED_FINISH_DATE : null
    };
  });
}

// ================================================================
// PRODUCTION — SAVE
// ================================================================
async function handleSaveRequestPJT(event) {
  event.preventDefault();
  if (!requireAccess()) return;

  showLoading();
  try {
    const manufIdSelected = document.getElementById('pjtManufName').value;
    const manufObj = masterManufList.find(m => m.MANUFACTURER_ID === manufIdSelected);
    const manufName = manufObj ? manufObj.MANUFACTURER_NAME : manufIdSelected;

    const prodValueRaw = document.getElementById('pjtProductName').value;
    let productName = '';
    let modelValue = '';

    if (prodValueRaw) {
      try {
        const parsed = JSON.parse(prodValueRaw);
        productName = parsed.product_name || '';
        modelValue = parsed.model || '';
      } catch (e) {
        productName = prodValueRaw;
        const m = String(prodValueRaw).match(/\(([^)]+)\)/);
        if (m) {
          modelValue = m[1].trim();
          productName = String(prodValueRaw).replace(/\s*\([^)]*\)\s*/g, '').trim();
        }
      }
    }

    if (!productName) { showMessage('Pilih Product terlebih dahulu!', 'error'); hideLoading(); return; }
    const productId = getPjtProductId(productName, modelValue, manufIdSelected);
    if (!productId) {
      showMessage('Product ID tidak ditemukan untuk product/model yang dipilih.', 'error');
      hideLoading();
      return;
    }

    const custId = document.getElementById('pjtCompanyName').value;
    const custObj = getCustomerById(custId);
    if (!custObj) {
      showMessage('⚠️ Pilih Nama Perusahaan terlebih dahulu!', 'error');
      hideLoading();
      return;
    }
    const companyName = custObj.CUSTOMER_NAME;

    const payload = {
      project_name:      document.getElementById('pjtProjectName').value,
      company_name:      companyName,
      manufacturer_name: manufName,
      product_name:      productName,
      model:             modelValue || null,
      qty:               Number(document.getElementById('pjtQty').value || 0),
      delivery_target:   document.getElementById('pjtDeliveryDate').value,
      notes:             document.getElementById('pjtNotes').value,
      status:            'Pending Review Manager',
      created_by:        currentSession.username || 'PJT_SALES'
    };

    const newReqId = await insertProductionRequestWithPrdCode(payload, productId);

    const insStat = await sb.from('production_status').insert({ req_id: newReqId, material_status: 'PENDING_CHECK' });
    if (insStat.error) throw new Error(insStat.error.message);

    showMessage(`Request Production ${newReqId} berhasil disimpan!`);

    document.getElementById('pjtProjectName').value = '';
    document.getElementById('pjtCompanyName').value = '';
    document.getElementById('pjtManufName').value = '';
    document.getElementById('pjtProductName').innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
    document.getElementById('pjtNotes').value = '';

    await loadAllData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function loadPjtCustomerSerialRequests() {
  const select = document.getElementById('pjtCustomerSnReq');
  const tbody = document.getElementById('tableBodyPjtCustomerSerial');
  if (!select || !tbody) return;
  const selectedReqId = select.value;
  try {
    if (!productionRequests.length) productionRequests = await sbGetProductionRequests();
    select.innerHTML = '<option value="">-- Pilih Request --</option>' +
      productionRequests.map(request => {
        const label = [
          request.REQ_ID,
          request.PROJECT_NAME,
          request.PRODUCT_NAME,
          request.MODEL
        ].filter(Boolean).join(' · ');
        return `<option value="${escapeHtml(request.REQ_ID)}">${escapeHtml(label)}</option>`;
      }).join('');
    if (selectedReqId && productionRequests.some(request => String(request.REQ_ID) === selectedReqId)) {
      select.value = selectedReqId;
      await loadPjtCustomerSerialRows(selectedReqId);
    } else {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Pilih Request untuk memuat unit.</td></tr>';
    }
  } catch (error) {
    console.error('[PJT SN Customer] Gagal memuat Request:', error);
    tbody.innerHTML = `<tr><td colspan="4" class="text-center" style="color:#FCA5A5;">Gagal memuat Request: ${escapeHtml(error.message || error)}</td></tr>`;
    showMessage(`Gagal memuat Request untuk SN Customer: ${escapeHtml(error.message || error)}`, 'error');
  }
}

async function loadPjtCustomerSerialRows(reqId) {
  const tbody = document.getElementById('tableBodyPjtCustomerSerial');
  if (!tbody) return;
  if (!reqId) {
    pjtCustomerSerialRows = [];
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Pilih Request untuk memuat unit.</td></tr>';
    return;
  }
  tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Memuat daftar unit...</td></tr>';
  try {
    const { data, error } = await sb.from('production_serial_number')
      .select('sn_id, req_id, unit_no, sn_produksi, sn_pabrikan, sn_customer')
      .eq('req_id', reqId)
      .order('unit_no', { ascending: true });
    if (error) throw error;
    pjtCustomerSerialRows = (data || []).filter(row =>
      row.sn_produksi && String(row.sn_produksi).trim() !== '-'
    );
    if (!pjtCustomerSerialRows.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">SN Produksi belum dibuat untuk Request ini. Hubungi Production setelah penomoran unit tersedia.</td></tr>';
      return;
    }
    tbody.innerHTML = pjtCustomerSerialRows.map(row => {
      const snCustomer = row.sn_customer && String(row.sn_customer).trim() !== '-'
        ? String(row.sn_customer).trim()
        : '';
      const snPabrikan = row.sn_pabrikan && String(row.sn_pabrikan).trim() !== '-'
        ? String(row.sn_pabrikan).trim()
        : '';
      return `<tr>
        <td>${escapeHtml(row.unit_no || '-')}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(row.sn_produksi)}</strong></td>
        <td>${escapeHtml(snPabrikan || '-')}</td>
        <td><input type="text" data-pjt-customer-sn-id="${escapeHtml(row.sn_id)}" value="${escapeHtml(snCustomer)}" placeholder="SN sesuai data customer" style="width:100%;min-width:180px;" /></td>
      </tr>`;
    }).join('');
  } catch (error) {
    console.error('[PJT SN Customer] Gagal memuat unit:', error);
    tbody.innerHTML = `<tr><td colspan="4" class="text-center" style="color:#FCA5A5;">Gagal memuat unit: ${escapeHtml(error.message || error)}</td></tr>`;
  }
}

async function syncPjtCustomerSnSnapshots(snId, snCustomer) {
  for (const table of ['production_fir', 'production_finish_good', 'qc_requests']) {
    const { error } = await sb.from(table)
      .update({ sn_customer: snCustomer || null })
      .eq('sn_id', String(snId));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function savePjtCustomerSerialNumbers() {
  if (!requireAccess()) return;
  const reqId = document.getElementById('pjtCustomerSnReq')?.value;
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  const entries = Array.from(document.querySelectorAll('#tableBodyPjtCustomerSerial [data-pjt-customer-sn-id]'))
    .map(input => ({
      snId: input.getAttribute('data-pjt-customer-sn-id'),
      value: input.value.trim() === '-' ? '' : input.value.trim(),
      row: pjtCustomerSerialRows.find(item => String(item.sn_id) === input.getAttribute('data-pjt-customer-sn-id'))
    }));
  const seen = new Set();
  const duplicates = new Set();
  entries.forEach(entry => {
    if (!entry.value) return;
    const normalized = entry.value.toUpperCase();
    if (seen.has(normalized)) duplicates.add(entry.value);
    seen.add(normalized);
  });
  if (duplicates.size) {
    showMessage(`SN Customer duplikat dalam Request ini: ${escapeHtml(Array.from(duplicates).join(', '))}.`, 'error');
    return;
  }

  showLoading();
  let processed = 0;
  const failures = [];
  try {
    for (const entry of entries) {
      if (!entry.row) {
        failures.push(`SN ${entry.snId}: unit tidak ditemukan pada data yang dimuat.`);
        continue;
      }
      const previous = entry.row.sn_customer && String(entry.row.sn_customer).trim() !== '-'
        ? String(entry.row.sn_customer).trim()
        : '';
      if (entry.value !== previous) {
        const { data, error } = await sb.from('production_serial_number')
          .update({ sn_customer: entry.value || null, updated_date: new Date().toISOString() })
          .eq('sn_id', entry.snId)
          .eq('req_id', reqId)
          .select('sn_id')
          .maybeSingle();
        if (error) {
          failures.push(`${entry.row.sn_produksi}: production_serial_number: ${error.message}`);
          continue;
        }
        if (!data) {
          failures.push(`${entry.row.sn_produksi}: data berubah atau tidak dapat diakses; refresh lalu coba lagi.`);
          continue;
        }
      }
      try {
        await syncPjtCustomerSnSnapshots(entry.snId, entry.value);
        processed += 1;
      } catch (error) {
        failures.push(`${entry.row.sn_produksi}: SN utama tersimpan, tetapi sinkronisasi dokumen gagal: ${error.message}`);
      }
    }
    if (failures.length) {
      showMessage(`SN Customer berhasil diproses untuk ${processed} unit. Periksa kegagalan berikut: ${escapeHtml(failures.slice(0, 5).join(' | '))}`, 'error');
    } else if (!processed) {
      showMessage('Tidak ada unit yang perlu diproses.', 'success');
    } else {
      showMessage(`SN Customer berhasil disimpan dan disinkronkan untuk ${processed} unit.`, 'success');
    }
    await loadPjtCustomerSerialRows(reqId);
  } catch (error) {
    console.error('[PJT SN Customer] Gagal menyimpan SN:', error);
    showMessage(`Gagal menyimpan SN Customer: ${escapeHtml(error.message || error)}`, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// EDIT TARGET & QTY + DELETE (PRODUCTION)
// ================================================================
function openEditRequestModal(reqId) {
  if (!requireAccess()) return;

  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  if (!req) { showMessage('Request tidak ditemukan', 'error'); return; }

  document.getElementById('editModalReqId').value = reqId;

  const qtyEl = document.getElementById('editModalQty');
  if (qtyEl) {
    qtyEl.value = Number(req.QTY || 1);
    qtyEl.min = 1;
  }

  const dtEl = document.getElementById('editModalDeliveryTarget');
  if (dtEl) {
    dtEl.value = req.DELIVERY_TARGET ? String(req.DELIVERY_TARGET).split(' ')[0] : '';
  }

  document.getElementById('editReqModal').style.display = 'flex';
}

function closeEditModal() {
  document.getElementById('editReqModal').style.display = 'none';
  const qtyEl = document.getElementById('editModalQty');
  if (qtyEl) qtyEl.value = 1;
  const dtEl = document.getElementById('editModalDeliveryTarget');
  if (dtEl) dtEl.value = '';
}

async function submitEditRequestTarget() {
  if (!requireAccess()) return;

  const reqId = document.getElementById('editModalReqId').value;
  const newTarget = document.getElementById('editModalDeliveryTarget').value;
  const newQtyRaw = document.getElementById('editModalQty').value;

  const newQty = parseInt(newQtyRaw, 10);
  if (!Number.isFinite(newQty) || newQty < 1) {
    showMessage('⚠️ QTY minimal 1 unit.', 'error');
    return;
  }
  if (!newTarget) {
    showMessage('⚠️ Tanggal target pengiriman wajib diisi.', 'error');
    return;
  }

  showLoading();
  try {
    const upd = await sb.from('production_request')
      .update({
        qty: newQty,
        delivery_target: newTarget
      })
      .eq('req_id', reqId);

    throwIf(upd.error);

    showMessage(`✅ Request ${reqId} berhasil diperbarui (QTY: ${newQty}, Target: ${newTarget}).`);
    closeEditModal();
    await loadAllData();
  } catch (e) {
    showMessage(e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function deleteProductionRequest(reqId) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus request ${reqId}?`)) return;

  showLoading();
  try {
    await Promise.all([
      sb.from('production_status').delete().eq('req_id', reqId),
      sb.from('production_estimation').delete().eq('req_id', reqId),
      sb.from('production_serial_number').delete().eq('req_id', reqId),
      sb.from('production_material').delete().eq('req_id', reqId),
      sb.from('production_service_request').delete().eq('req_id', reqId),
      sb.from('production_l1_return').delete().eq('req_id', reqId)
    ]);
    const del = await sb.from('production_request').delete().eq('req_id', reqId);
    throwIf(del.error);
    showMessage(`Request ${reqId} terhapus!`);
    if (selectedDashboardReqId === reqId) {
      document.getElementById('dashboardDetailBox').style.display = 'none';
      selectedDashboardReqId = null;
    }
    await loadAllData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// DASHBOARD DETAIL & AI
// ================================================================
function loadDashboardDetailBox(reqId) {
  selectedDashboardReqId = reqId;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  if (!req) return;

  const box = document.getElementById('dashboardDetailBox');
  box.style.display = 'block';

  document.getElementById('dashDetailHeader').innerHTML = `<i class="fas fa-info-circle"></i> Rincian: ${escapeHtml(req.REQ_ID)} - ${escapeHtml(req.PROJECT_NAME)}`;
  document.getElementById('dashMatStatus').value = formatProductionMaterialStatus(req.MATERIAL_STATUS);
  document.getElementById('dashImportEstDate').value = req.IMPORT_ESTIMATED_DATE && req.IMPORT_ESTIMATED_DATE !== '-' ? req.IMPORT_ESTIMATED_DATE : (req.REAL_IMPORT_ARRIVAL || 'Ready in Stock');
  document.getElementById('dashImportRealDate').value = req.REAL_IMPORT_ARRIVAL || '-';

  const qty = parseFloat(req.QTY) || 1;
  const pre = Number(req.TIME_PREPROD_MIN || 0);
  const ass = Number(req.TIME_ASSEMBLY_MIN || 0);
  const set = Number(req.TIME_SETTING_MIN || 0);
  const qc  = Number(req.TIME_QC_MIN || 0);
  const cal = Number(req.TIME_CALIB_MIN || 0);
  const fin = Number(req.TIME_FINISHING_MIN || 0);
  const pac = Number(req.TIME_PACKAGING_MIN || 0);

  document.getElementById('dashTable7Stages').innerHTML = `
    <tr><td>a. Pre-Production</td><td>${(pre / qty).toFixed(1)}</td><td>${req.OPERATOR_PREPROD || 1}</td><td>${pre}</td><td>${(pre / 60).toFixed(1)}</td></tr>
    <tr><td>b. Assembly</td><td>${(ass / qty).toFixed(1)}</td><td>${req.OPERATOR_ASSEMBLY || 1}</td><td>${ass}</td><td>${(ass / 60).toFixed(1)}</td></tr>
    <tr><td>c. Setting System</td><td>${(set / qty).toFixed(1)}</td><td>${req.OPERATOR_SETTING || 1}</td><td>${set}</td><td>${(set / 60).toFixed(1)}</td></tr>
    <tr><td>d. QC Inspection</td><td>${(qc / qty).toFixed(1)}</td><td>${req.OPERATOR_QC || 1}</td><td>${qc}</td><td>${(qc / 60).toFixed(1)}</td></tr>
    <tr><td>e. Kalibrasi</td><td>${(cal / qty).toFixed(1)}</td><td>${req.OPERATOR_CALIB || 1}</td><td>${cal}</td><td>${(cal / 60).toFixed(1)}</td></tr>
    <tr><td>f. Finishing</td><td>${(fin / qty).toFixed(1)}</td><td>${req.OPERATOR_FINISHING || 1}</td><td>${fin}</td><td>${(fin / 60).toFixed(1)}</td></tr>
    <tr><td>g. Packaging</td><td>${(pac / qty).toFixed(1)}</td><td>${req.OPERATOR_PACKAGING || 1}</td><td>${pac}</td><td>${(pac / 60).toFixed(1)}</td></tr>
  `;

  document.getElementById('dashTotalBatchText').textContent =
    `TOTAL ESTIMASI DURASI PRODUKSI BATCH: ${req.TOTAL_DURATION_HOURS || 0} Jam | ${req.ESTIMATED_WORKING_DAYS || 0} Hari Produksi | Estimasi selesai: ${req.ESTIMATED_FINISH_DATE || '-'} (${qty} Unit)`;

  runAiBottleneckScenarioAnalysis(req);
}

function runAiBottleneckScenarioAnalysis(req) {
  const targetDeliveryStr = req.DELIVERY_TARGET ? req.DELIVERY_TARGET.split(' ')[0] : null;
  const estImportStr = req.IMPORT_ESTIMATED_DATE && req.IMPORT_ESTIMATED_DATE !== '-' ? req.IMPORT_ESTIMATED_DATE.split(' ')[0] : null;
  const realImportStr = req.REAL_IMPORT_ARRIVAL && req.REAL_IMPORT_ARRIVAL !== '-' ? req.REAL_IMPORT_ARRIVAL.split(' ')[0] : null;
  const estWorkingDays = req.ESTIMATED_WORKING_DAYS || 0;

  let arrivalDate = new Date();
  if (realImportStr) { arrivalDate = new Date(realImportStr); }
  else if (estImportStr) { arrivalDate = new Date(estImportStr); }

  let finishDate = req.ESTIMATED_FINISH_DATE
    ? new Date(`${req.ESTIMATED_FINISH_DATE}T00:00:00.000Z`)
    : new Date(arrivalDate);
  if (!req.ESTIMATED_FINISH_DATE) finishDate.setDate(finishDate.getDate() + Math.ceil(estWorkingDays));

  const finishDateStr = finishDate.toISOString().split('T')[0];
  const importArrivalText = realImportStr || estImportStr || 'Stok Ready';

  let aiBadgeHtml = '', detailDescText = '', marginText = '';

  if (!targetDeliveryStr) {
    aiBadgeHtml = `<span class="status-overdue">PROJECT DATA INCOMPLETE</span>`;
    detailDescText = `Target pengiriman belum ditentukan oleh PJT.`;
  } else {
    const targetDeliveryDate = new Date(targetDeliveryStr);
    if (finishDate <= targetDeliveryDate) {
      const remainingMarginDays = Math.ceil((targetDeliveryDate - finishDate) / (1000 * 60 * 60 * 24));
      aiBadgeHtml = `<span class="status-onschedule"><i class="fas fa-check-circle"></i> Project Onschedule</span>`;
      detailDescText = `Proses dimulai setelah barang datang (${importArrivalText}).<br/>Estimasi Selesai: ${finishDateStr}.`;
      marginText = `Status timeline aman dengan sisa margin ${remainingMarginDays} hari.`;
    } else {
      const overdueDays = Math.ceil((finishDate - targetDeliveryDate) / (1000 * 60 * 60 * 24));
      aiBadgeHtml = `<span class="status-overdue"><i class="fas fa-exclamation-triangle"></i> Project Overdue (${overdueDays} Hari)</span>`;
      detailDescText = `Proses dimulai setelah barang datang (${importArrivalText}).<br/>Estimasi Selesai (${finishDateStr}) MELEWATI target (${targetDeliveryStr}).`;
      marginText = `Rekomendasi AI: ubah target pengiriman atau sesuaikan jadwal lembur mingguan produksi.`;
    }
  }

  document.getElementById('dashAiResult').innerHTML = `
    <h4 style="color:#6EE7B7; font-size:1.05rem; margin-bottom:0.8rem;"><i class="fas fa-robot"></i> AI Analisa Logika & Simulasi Bottleneck</h4>
    <div style="font-size:0.9rem; font-weight:bold; color:#F1F5F9; margin-bottom:0.5rem;">
      Analisa: ${escapeHtml(req.PROJECT_NAME)} (${escapeHtml(req.REQ_ID)})
    </div>
    <div style="margin-bottom:0.8rem;">${aiBadgeHtml}</div>
    <div style="font-size:0.85rem; color:#E2E8F0; line-height:1.6;">${detailDescText}</div>
    <div style="height:12px;"></div>
    <div style="font-size:0.85rem; color:#A5F3FC; line-height:1.6;">${marginText}</div>
  `;
}

// ================================================================
// RENDER DASHBOARD TABLE
// ================================================================
function renderDashboardTable() {
  const tbDash = document.getElementById('tableBodyDashboard');
  if (!tbDash) return;
  tbDash.innerHTML = "";

  if (productionRequests.length === 0) {
    tbDash.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada request production</td></tr>`;
    return;
  }

  productionRequests.forEach(r => {
    const tr = document.createElement('tr');
    tr.className = "row-clickable";
    tr.onclick = function () { loadDashboardDetailBox(r.REQ_ID); };
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.REQ_ID) || '-'}</strong></td>
      <td>${escapeHtml(r.PRP_CODE) || '-'}</td>
      <td>${escapeHtml(r.PROJECT_NAME) || '-'}</td>
      <td>${escapeHtml(r.COMPANY_NAME) || '-'}</td>
      <td>${escapeHtml(r.PRODUCT_NAME) || '-'}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(r.MODEL) || '-'}</strong></td>
      <td>${r.QTY || 0}</td>
      <td>${escapeHtml(r.DELIVERY_TARGET) || '-'}</td>
      <td><span class="badge-status">${escapeHtml(r.STATUS) || 'Pending'}</span></td>
      <td>
        <button class="btn-warning" onclick="event.stopPropagation(); openEditRequestModal('${r.REQ_ID}')"><i class="fas fa-edit"></i> Edit</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteProductionRequest('${r.REQ_ID}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbDash.appendChild(tr);
  });

  if (productionRequests.length > 0 && !selectedDashboardReqId) {
    loadDashboardDetailBox(productionRequests[0].REQ_ID);
  }
}

// ================================================================
// SERVICE — GENERATE REQUEST ID
// ================================================================
async function generateServiceRequestId() {
  try {
    const { data, error } = await sb
      .from('request')
      .select('request_id')
      .order('id', { ascending: false })
      .limit(50);

    let lastNumber = 0;
    if (!error && data) {
      data.forEach(r => {
        const val = r.request_id;
        if (val && String(val).startsWith('REQ-')) {
          const num = parseInt(String(val).replace('REQ-', ''), 10);
          if (!isNaN(num) && num > lastNumber) lastNumber = num;
        }
      });
    }
    return 'REQ-' + ('0000' + (lastNumber + 1)).slice(-4);
  } catch (e) {
    console.error('generateServiceRequestId error:', e);
    return 'REQ-' + Date.now().toString().slice(-4);
  }
}

// ================================================================
// SERVICE — SAVE REQUEST
// ================================================================
async function handleSaveServiceRequest(event) {
  event.preventDefault();
  if (!requireAccess()) return;

  showLoading();

  const submitBtn = document.getElementById('svcSubmitBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-pulse"></i> Mengirim...';
  }

  try {
    const tanggal = document.getElementById('svcTanggal').value;
    const namaAlat = document.getElementById('svcNamaAlat').value;
    const tipe = document.getElementById('svcTipe').value;
    const serialNumber = document.getElementById('svcSerialNumber').value.trim();
    const custId = document.getElementById('svcInstansi').value;
    const nama = document.getElementById('svcPIC').value;
    const tlp = document.getElementById('svcTlp').value;
    const email = document.getElementById('svcEmail').value;
    const divisi = document.getElementById('svcDivisi').value.trim();
    const prioritas = document.getElementById('svcPrioritas').value;
    const kerusakan = document.getElementById('svcKerusakan').value.trim();

    const custObj = getCustomerById(custId);
    const instansi = custObj ? custObj.CUSTOMER_NAME : custId;

    if (!tanggal)         { showMessage('⚠️ Tanggal harus diisi.', 'error'); throw new Error('validasi'); }
    if (!namaAlat)        { showMessage('⚠️ Pilih Nama Alat.', 'error'); throw new Error('validasi'); }
    if (!kerusakan)       { showMessage('⚠️ Deskripsi kerusakan wajib diisi.', 'error'); throw new Error('validasi'); }
    if (!custId || !instansi) { showMessage('⚠️ Pilih Instansi / Perusahaan.', 'error'); throw new Error('validasi'); }
    if (!tlp)             { showMessage('⚠️ Pilih No Telepon / WA.', 'error'); throw new Error('validasi'); }
    if (!nama)            { showMessage('⚠️ Pilih PIC.', 'error'); throw new Error('validasi'); }

    const requestId = await generateServiceRequestId();
    const now = new Date();

    const insertPayload = {
      request_id:      requestId,
      tanggal_request: formatDateJS(tanggal),
      jam_request:     formatTimeJS(now),
      nama_alat:       namaAlat,
      tipe:            tipe,
      serial_number:   serialNumber,
      kerusakan:       kerusakan,
      instansi:        instansi,
      customer_id:     custId,
      divisi:          divisi,
      nama_pemohon:    nama,
      tlp:             tlp,
      email:           email,
      prioritas:       prioritas,
      status:          'REQUEST'
    };

    const { error } = await sb.from('request').insert([insertPayload]);
    if (error) throw error;

    showMessage(`✅ Request Service <b>${requestId}</b> berhasil disimpan!`, 'success');

    document.getElementById('requestForm').reset();
    document.getElementById('svcTanggal').value = new Date().toISOString().split('T')[0];
    document.getElementById('svcTipe').innerHTML = '<option value="">-- Pilih Model --</option>';
    document.getElementById('svcPIC').innerHTML = '<option value="">-- Pilih PIC --</option>';
    document.getElementById('svcTlp').innerHTML = '<option value="">-- Pilih No Telepon --</option>';
    document.getElementById('svcEmail').innerHTML = '<option value="">-- Pilih Email --</option>';

  } catch (e) {
    if (e.message !== 'validasi') {
      console.error('[Service] Error:', e);
      showMessage(`❌ Gagal menyimpan: ${e.message}`, 'error');
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Kirim Request Service';
    }
    hideLoading();
  }
}

// ================================================================
// SERVICE — HISTORY
// ================================================================
async function loadServiceHistory() {
  showLoading();
  try {
    const { data, error } = await sb.from('request')
      .select('*')
      .order('id', { ascending: false });
    if (error) throw new Error(error.message);
    cacheServiceHistory = data || [];
    renderServiceHistory();
  } catch (e) {
    const tb = document.getElementById('tableBodyServiceHistory');
    if (tb) tb.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderServiceHistory() {
  const tb = document.getElementById('tableBodyServiceHistory');
  if (!tb) return;

  if (cacheServiceHistory.length === 0) {
    tb.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada history service</td></tr>`;
    return;
  }

  tb.innerHTML = '';
  cacheServiceHistory.forEach(s => {
    const statusMap = {
      REQUEST:        `<span style="color:#F59E0B;font-weight:600;">📩 REQUEST</span>`,
      TERKONFIRMASI:  `<span style="color:#10B981;font-weight:600;">✅ TERKONFIRMASI</span>`,
      IN_PROGRESS:    `<span style="color:#6366F1;font-weight:600;">🔬 IN PROGRESS</span>`,
      DONE:           `<span style="color:#10B981;font-weight:600;">✅ DONE</span>`,
      CANCELLED:      `<span style="color:#EF4444;font-weight:600;">❌ CANCELLED</span>`
    };
    const badge = statusMap[s.status] || `<span class="badge-status">${escapeHtml(s.status || '-')}</span>`;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(s.request_id || '-')}</strong></td>
      <td>${escapeHtml(s.tanggal_request || '-')}<br><small style="color:#94A3B8;">${escapeHtml(s.jam_request || '')}</small></td>
      <td>${escapeHtml(s.instansi || '-')}</td>
      <td>${escapeHtml(s.nama_alat || '-')}<br><small style="color:#94A3B8;">${escapeHtml(s.tipe || '')}</small></td>
      <td><strong style="color:#6EE7B7;">${escapeHtml(s.serial_number || '-')}</strong></td>
      <td>${escapeHtml(s.nama_pemohon || '-')}</td>
      <td>${escapeHtml(s.prioritas || '-')}</td>
      <td>${badge}</td>
      <td><button class="btn-danger" onclick="deleteServiceHistory('${s.request_id}')"><i class="fas fa-trash"></i></button></td>
    `;
    tb.appendChild(tr);
  });
}

async function deleteServiceHistory(requestId) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus service ${requestId}?`)) return;

  showLoading();
  try {
    const del = await sb.from('request').delete().eq('request_id', requestId);
    if (del.error) throw new Error(del.error.message);
    showMessage('Service terhapus');
    await loadServiceHistory();
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// MARKETING — REQUEST PEMBELIAN
// ================================================================
async function generateMarketingRequestNumber() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const prefix = `PRB/${yyyy}${mm}/`;

  const { data } = await sb.from('marketing_purchase_request').select('request_no').like('request_no', prefix + '%');
  const nextNum = (data ? data.length : 0) + 1;
  const requestNo = `${prefix}${String(nextNum).padStart(4, '0')}`;

  const el = document.getElementById('mktReqNo');
  if (el) el.value = requestNo;
  const dateEl = document.getElementById('mktDate');
  if (dateEl && !dateEl.value) dateEl.value = today.toISOString().split('T')[0];

  const qtyEl = document.getElementById('mktQty');
  if (qtyEl) qtyEl.value = PJT_UNIT_QTY;
}

function calcMktTotal() {
  const harga = parseFloat(document.getElementById('mktHarga').value) || 0;
  const pajak = parseFloat(document.getElementById('mktPajak').value) || 0;
  const total = harga + (harga * pajak / 100);
  document.getElementById('mktTotalHarga').value = total.toFixed(2);
}

async function handleSaveMarketingPurchase(event) {
  event.preventDefault();
  if (!requireAccess()) return;

  showLoading();
  try {
    const custId = document.getElementById('mktCustomer').value;
    const custObj = getCustomerById(custId);
    if (!custObj) { showMessage('Pilih Customer dulu!', 'error'); hideLoading(); return; }

    const manufSelect = document.getElementById('mktManuf');
    const manufObj = masterManufList.find(m => m.MANUFACTURER_ID === manufSelect.value);
    const manufName = manufObj ? manufObj.MANUFACTURER_NAME : manufSelect.value;

    const prodValueRaw = document.getElementById('mktProduct').value;
    let productName = '', modelValue = '';
    if (prodValueRaw) {
      try {
        const parsed = JSON.parse(prodValueRaw);
        productName = parsed.product_name || '';
        modelValue = parsed.model || '';
      } catch (e) { productName = prodValueRaw; }
    }
    if (!productName) { showMessage('Pilih Product dulu!', 'error'); hideLoading(); return; }

    const payload = {
      request_no:          document.getElementById('mktReqNo').value,
      request_date:        document.getElementById('mktDate').value,
      customer_id:         custObj.CUSTOMER_ID,
      customer_name:       custObj.CUSTOMER_NAME,
      customer_phone:      custObj.PHONE || null,
      customer_city:       custObj.CITY || null,
      manufacturer_name:   manufName,
      product_name:        productName,
      model:               modelValue || null,
      qty:                 PJT_UNIT_QTY,
      unit:                document.getElementById('mktUnit').value || 'UNIT',
      harga:               Number(document.getElementById('mktHarga').value || 0),
      pajak:               Number(document.getElementById('mktPajak').value || 0),
      total_harga:         Number(document.getElementById('mktTotalHarga').value || 0),
      estimasi_pengiriman: document.getElementById('mktEstimasiKirim').value || null,
      status:              'PENDING',
      notes:               document.getElementById('mktNotes').value,
      created_by:          currentSession.username || 'PJT_MARKETING'
    };

    console.log('[Marketing] Insert payload:', payload);

    const ins = await sb.from('marketing_purchase_request').insert(payload);
    if (ins.error) throw new Error(ins.error.message);

    showMessage(`✅ Request Pembelian ${payload.request_no} tersimpan! <br><small style="color:#A5F3FC;">(1 request = 1 unit · Untuk unit berikutnya, submit lagi)</small>`, 'success');
    document.getElementById('mktNotes').value = '';
    document.getElementById('mktHarga').value = '0';
    document.getElementById('mktTotalHarga').value = '';
    await generateMarketingRequestNumber();
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// MARKETING — STATUS STOK
// ================================================================
async function loadMarketingStock() {
  showLoading();
  try {
    const { data, error } = await sb.from('total_stok').select('*').order('item_code', { ascending: true });
    if (error) throw new Error(error.message);
    cacheTotalStock = data || [];
    renderMarketingStock();
  } catch (e) {
    const tb = document.getElementById('tableBodyMarketingStock');
    if (tb) tb.innerHTML = `<tr><td colspan="7" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderMarketingStock() {
  const tb = document.getElementById('tableBodyMarketingStock');
  if (!tb) return;

  const search = (document.getElementById('mktStokSearch')?.value || '').toLowerCase();
  let rows = cacheTotalStock;
  if (search) {
    rows = rows.filter(r =>
      String(r.item_code || '').toLowerCase().includes(search) ||
      String(r.item_name || '').toLowerCase().includes(search)
    );
  }

  if (rows.length === 0) {
    tb.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Tidak ada data stok</td></tr>`;
    return;
  }

  tb.innerHTML = '';
  rows.forEach(s => {
    let statusBadge = `<span style="color:#10B981;font-weight:600;">${escapeHtml(s.stock_status || 'Aman')}</span>`;
    if (s.stock_status && s.stock_status.includes('Warning')) statusBadge = `<span style="color:#F59E0B;font-weight:bold;">${escapeHtml(s.stock_status)}</span>`;
    else if (s.stock_status && s.stock_status.includes('Habis')) statusBadge = `<span style="color:#EF4444;font-weight:bold;">${escapeHtml(s.stock_status)}</span>`;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(s.item_code)}</strong></td>
      <td>${escapeHtml(s.item_name)}</td>
      <td>${escapeHtml(s.manufacturer_name || '-')}</td>
      <td>${escapeHtml(s.category || '-')}</td>
      <td>${escapeHtml(s.unit || 'PCS')}</td>
      <td style="font-weight:bold;color:${s.current_stock > 0 ? '#10B981' : '#EF4444'};">${s.current_stock || 0}</td>
      <td>${statusBadge}</td>
    `;
    tb.appendChild(tr);
  });
}

// ================================================================
// MARKETING — LIST PEMBELIAN
// ================================================================
async function loadMarketingPurchases() {
  showLoading();
  try {
    const { data, error } = await sb.from('marketing_purchase_request')
      .select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    cacheMarketingPurchases = data || [];
    renderMarketingPurchases();
  } catch (e) {
    const tb = document.getElementById('tableBodyMarketingPurchases');
    if (tb) tb.innerHTML = `<tr><td colspan="11" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderMarketingPurchases() {
  const tb = document.getElementById('tableBodyMarketingPurchases');
  if (!tb) return;
  if (cacheMarketingPurchases.length === 0) {
    tb.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada data pembelian</td></tr>`;
    return;
  }
  tb.innerHTML = '';
  cacheMarketingPurchases.forEach(p => {
    const statusMap = {
      PENDING: `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>`,
      APPROVED: `<span style="color:#10B981;font-weight:600;">✅ APPROVED</span>`,
      REJECTED: `<span style="color:#EF4444;font-weight:600;">❌ REJECTED</span>`,
      COMPLETED: `<span style="color:#93C5FD;font-weight:600;">📦 COMPLETED</span>`
    };
    const badge = statusMap[p.status] || `<span class="badge-status">${escapeHtml(p.status || '-')}</span>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(p.request_no)}</strong></td>
      <td>${p.request_date || '-'}</td>
      <td>${escapeHtml(p.customer_name || '-')}</td>
      <td>${escapeHtml(p.manufacturer_name || '-')}</td>
      <td>${escapeHtml(p.product_name || '-')}<br><small style="color:#94A3B8;">${escapeHtml(p.model || '')}</small></td>
      <td>${p.qty || 0} ${escapeHtml(p.unit || '')}</td>
      <td>Rp ${(p.harga || 0).toLocaleString('id-ID')}</td>
      <td style="font-weight:bold;color:#FCD34D;">Rp ${(p.total_harga || 0).toLocaleString('id-ID')}</td>
      <td>${p.estimasi_pengiriman || '-'}</td>
      <td>${badge}</td>
      <td><button class="btn-danger" onclick="deleteMarketingPurchase('${p.request_no}')"><i class="fas fa-trash"></i></button></td>
    `;
    tb.appendChild(tr);
  });
}

async function deleteMarketingPurchase(requestNo) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus request ${requestNo}?`)) return;

  showLoading();
  try {
    const del = await sb.from('marketing_purchase_request').delete().eq('request_no', requestNo);
    if (del.error) throw new Error(del.error.message);
    showMessage('Terhapus');
    await loadMarketingPurchases();
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// DEMO — REQUEST DEMO
// ================================================================
async function generateDemoNumber() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const prefix = `DMO/${yyyy}${mm}/`;

  const { data } = await sb.from('demo_request').select('demo_no').like('demo_no', prefix + '%');
  const nextNum = (data ? data.length : 0) + 1;
  const demoNo = `${prefix}${String(nextNum).padStart(4, '0')}`;

  const el = document.getElementById('demoNo');
  if (el) el.value = demoNo;
  const dateEl = document.getElementById('demoDate');
  if (dateEl && !dateEl.value) dateEl.value = today.toISOString().split('T')[0];

  const qtyEl = document.getElementById('demoQty');
  if (qtyEl) qtyEl.value = PJT_UNIT_QTY;
}

async function handleSaveDemoRequest(event) {
  event.preventDefault();
  if (!requireAccess()) return;

  showLoading();
  try {
    const custId = document.getElementById('demoCustomer').value;
    const custObj = getCustomerById(custId);
    if (!custObj) { showMessage('Pilih Customer dulu!', 'error'); hideLoading(); return; }

    const manufSelect = document.getElementById('demoManuf');
    const manufObj = masterManufList.find(m => m.MANUFACTURER_ID === manufSelect.value);
    const manufName = manufObj ? manufObj.MANUFACTURER_NAME : manufSelect.value;

    const prodValueRaw = document.getElementById('demoProduct').value;
    let productName = '', modelValue = '';
    if (prodValueRaw) {
      try {
        const parsed = JSON.parse(prodValueRaw);
        productName = parsed.product_name || '';
        modelValue = parsed.model || '';
      } catch (e) { productName = prodValueRaw; }
    }
    if (!productName) { showMessage('Pilih Product dulu!', 'error'); hideLoading(); return; }

    const payload = {
      demo_no:                document.getElementById('demoNo').value,
      demo_date:              document.getElementById('demoDate').value,
      customer_id:            custObj.CUSTOMER_ID,
      customer_name:          custObj.CUSTOMER_NAME,
      customer_phone:         custObj.PHONE || null,
      customer_city:          custObj.CITY || null,
      manufacturer_name:      manufName,
      product_name:           productName,
      model:                  modelValue || null,
      qty:                    PJT_UNIT_QTY,
      unit:                   document.getElementById('demoUnit').value || 'UNIT',
      estimasi_pengiriman:    document.getElementById('demoEstimasiKirim').value || null,
      estimasi_pengembalian:  document.getElementById('demoEstimasiKembali').value || null,
      status:                 'REQUESTED',
      notes:                  document.getElementById('demoNotes').value,
      created_by:             currentSession.username || 'PJT_DEMO'
    };

    console.log('[Demo] Insert payload:', payload);

    const ins = await sb.from('demo_request').insert(payload);
    if (ins.error) throw new Error(ins.error.message);

    showMessage(`✅ Request Demo ${payload.demo_no} tersimpan! <br><small style="color:#A5F3FC;">(1 request = 1 unit · Untuk unit berikutnya, submit lagi)</small>`, 'success');
    document.getElementById('demoNotes').value = '';
    await generateDemoNumber();
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// DEMO — STATUS
// ================================================================
async function loadDemoRequests() {
  showLoading();
  try {
    const { data, error } = await sb.from('demo_request').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    cacheDemoRequests = data || [];
    renderDemoRequests();
  } catch (e) {
    const tb = document.getElementById('tableBodyDemoRequests');
    if (tb) tb.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderDemoRequests() {
  const tb = document.getElementById('tableBodyDemoRequests');
  if (!tb) return;
  if (cacheDemoRequests.length === 0) {
    tb.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada request demo</td></tr>`;
    return;
  }
  tb.innerHTML = '';
  cacheDemoRequests.forEach(d => {
    const statusMap = {
      REQUESTED: `<span style="color:#F59E0B;font-weight:600;">📩 REQUESTED</span>`,
      DELIVERED: `<span style="color:#93C5FD;font-weight:600;">🚚 DELIVERED</span>`,
      RETURNED: `<span style="color:#10B981;font-weight:600;">✅ RETURNED</span>`,
      CANCELLED: `<span style="color:#EF4444;font-weight:600;">❌ CANCELLED</span>`
    };
    const badge = statusMap[d.status] || `<span class="badge-status">${escapeHtml(d.status || '-')}</span>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(d.demo_no)}</strong></td>
      <td>${d.demo_date || '-'}</td>
      <td>${escapeHtml(d.customer_name || '-')}</td>
      <td>${escapeHtml(d.manufacturer_name || '-')}</td>
      <td>${escapeHtml(d.product_name || '-')}<br><small style="color:#94A3B8;">${escapeHtml(d.model || '')}</small></td>
      <td>${d.qty || 0} ${escapeHtml(d.unit || '')}</td>
      <td>${d.estimasi_pengiriman || '-'}</td>
      <td>${d.estimasi_pengembalian || '-'}</td>
      <td>${badge}</td>
      <td><button class="btn-danger" onclick="deleteDemoRequest('${d.demo_no}')"><i class="fas fa-trash"></i></button></td>
    `;
    tb.appendChild(tr);
  });
}

async function deleteDemoRequest(demoNo) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus demo ${demoNo}?`)) return;

  showLoading();
  try {
    const del = await sb.from('demo_request').delete().eq('demo_no', demoNo);
    if (del.error) throw new Error(del.error.message);
    showMessage('Terhapus');
    await loadDemoRequests();
  } catch (e) { showMessage(e.message, 'error'); }
  finally { hideLoading(); }
}

// ================================================================
// LOAD ALL DATA
// ================================================================
async function loadAllData() {
  if (userAccessLevel === 'NONE') {
    console.warn('[loadAllData] Diblokir karena akses NONE');
    return;
  }

  showLoading();
  try {
    await fetchMasterDataForPJT();
    productionRequests = await sbGetProductionRequests();
    renderDashboardTable();
  } catch (e) {
    showMessage(e.message, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// ✅ BOOTSTRAP — window.onload
// ================================================================
window.onload = async function() {
  // 1. Load session terlebih dahulu
  loadUserSession();

  // 2. ✅ Kalau NONE → blokir total & STOP
  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    setupReadOnlyMode();  // akan panggil blockEntirePage()
    console.warn('[Bootstrap] Akses ditolak — data TIDAK dimuat.');
    return;
  }

  // 3. Setup user widget + read-only mode + navigation listeners
  renderUserWidget();
  setupReadOnlyMode();
  setupNavigationListeners();

  // 4. Load data
  await fetchMasterDataForPJT();
  await loadAllData();
  populateServiceFormDropdowns();
};

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
window.handleSaveRequestPJT = handleSaveRequestPJT;
window.filterPJTProductDropdown = filterPJTProductDropdown;
window.openEditRequestModal = openEditRequestModal;
window.closeEditModal = closeEditModal;
window.submitEditRequestTarget = submitEditRequestTarget;
window.deleteProductionRequest = deleteProductionRequest;
window.filterMktProductDropdown = filterMktProductDropdown;
window.filterDemoProductDropdown = filterDemoProductDropdown;
window.calcMktTotal = calcMktTotal;
window.handleSaveServiceRequest = handleSaveServiceRequest;
window.handleSaveMarketingPurchase = handleSaveMarketingPurchase;
window.handleSaveDemoRequest = handleSaveDemoRequest;
window.loadServiceHistory = loadServiceHistory;
window.loadMarketingStock = loadMarketingStock;
window.loadMarketingPurchases = loadMarketingPurchases;
window.loadDemoRequests = loadDemoRequests;
window.renderMarketingStock = renderMarketingStock;
window.deleteServiceHistory = deleteServiceHistory;
window.deleteMarketingPurchase = deleteMarketingPurchase;
window.deleteDemoRequest = deleteDemoRequest;
window.getCustomerById = getCustomerById;
window.updateSvcModelDropdown = updateSvcModelDropdown;
window.updateSvcCustomerFields = updateSvcCustomerFields;
window.populateServiceFormDropdowns = populateServiceFormDropdowns;
window.initServiceForm = initServiceForm;

// Access control — expose untuk debugging
window.loadUserSession = loadUserSession;
window.renderUserWidget = renderUserWidget;
window.setupReadOnlyMode = setupReadOnlyMode;
window.blockEntirePage = blockEntirePage;
window.requireAccess = requireAccess;
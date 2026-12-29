// ================================================================
// PRODUCTION.js — NAB ERP SYSTEM — v2.1
// ================================================================
// Changelog v2.1:
//   [V21-1] ADD: generateSnProduksi & autoGenerateSnForBatch
//   [V21-2] ADD: printCatatanProduction (5 Halaman sesuai DOCX)
//   [V21-3] MOD: Validasi wajib SN di saveBatchSerialNumbersToDatabase
//   [V21-4] MOD: Validasi wajib SN di requestQcForUnit
// ================================================================

const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ================================================================
// ✅ USER SESSION & ACCESS CONTROL
// ================================================================
let currentSession = {};
let userAccessLevel = 'NONE';
let isReadOnlyMode = false;

function loadUserSession() {
  try {
    const saved = localStorage.getItem('currentUser');
    if (saved) currentSession = JSON.parse(saved) || {};
  } catch (e) { currentSession = {}; }

  if (!currentSession || !currentSession.user_id) {
    userAccessLevel = 'NONE';
    console.warn('[Access] Tidak ada session login — akses DITOLAK');
    return;
  }

  const perms = currentSession.permissions || [];
  const prodPerm = perms.find(p => p.menu === 'production');
  userAccessLevel = prodPerm ? String(prodPerm.access).toUpperCase() : 'NONE';
  console.log('[Access] User:', currentSession.username, '| Production Access:', userAccessLevel);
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

function blockEntirePage() {
  document.body.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(145deg,#0B1120,#0F172A);font-family:'Inter',sans-serif;color:#E9EDF2;padding:2rem;">
      <div style="max-width:540px;width:100%;text-align:center;padding:3rem 2rem;background:rgba(17,24,39,0.9);border:2px solid rgba(239,68,68,0.5);border-radius:24px;box-shadow:0 25px 60px -15px rgba(0,0,0,0.7);">
        <div style="width:100px;height:100px;margin:0 auto 1.5rem;border-radius:50%;background:rgba(239,68,68,0.15);border:2px solid rgba(239,68,68,0.4);display:flex;align-items:center;justify-content:center;">
          <i class="fas fa-ban" style="font-size:3rem;color:#EF4444;"></i>
        </div>
        <h1 style="font-size:1.8rem;margin-bottom:0.8rem;color:#FCA5A5;">🚫 AKSES DITOLAK</h1>
        <p style="font-size:1rem;color:#94A3B8;line-height:1.6;margin-bottom:0.5rem;">
          Akun <strong style="color:#FCD34D;">${escapeHtml(currentSession.username || 'GUEST')}</strong>
          tidak memiliki izin untuk mengakses modul
          <strong style="color:#93C5FD;">Production Control</strong>.
        </p>
        <p style="font-size:0.85rem;color:#64748B;margin-top:1rem;">Hubungi Administrator untuk meminta akses.</p>
        <div style="margin-top:2rem;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button onclick="window.location.href='Mainmenu.html'" style="padding:10px 24px;border-radius:40px;background:rgba(59,130,246,0.2);border:1px solid #3B82F6;color:#93C5FD;font-weight:600;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-arrow-left"></i> Kembali ke Menu Utama
          </button>
          <button onclick="localStorage.removeItem('currentUser');window.location.href='index.html';" style="padding:10px 24px;border-radius:40px;background:rgba(239,68,68,0.15);border:1px solid #EF4444;color:#FCA5A5;font-weight:600;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:8px;">
            <i class="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </div>
    </div>
  `;
}

function setupReadOnlyMode() {
  if (userAccessLevel === 'NONE') { blockEntirePage(); return; }
  if (userAccessLevel !== 'READ') return;

  isReadOnlyMode = true;
  document.body.classList.add('readonly-mode');
  insertReadOnlyBanner();

  document.addEventListener('click', function(e) {
    if (!isReadOnlyMode) return;
    if (e.target.closest('#tabHeaders')) return;
    if (e.target.closest('[data-allow-readonly="true"]')) return;
    if (!e.target.closest('.card-elegant')) return;
    const interactive = e.target.closest('input, button, select, textarea');
    if (!interactive) return;
    if (interactive.tagName === 'INPUT' && interactive.hasAttribute('readonly')) return;
    if (interactive.closest('#tabHeaders')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    showReadOnlyToast();
    return false;
  }, true);

  document.addEventListener('keydown', function(e) {
    if (!isReadOnlyMode) return;
    const tag = (e.target.tagName || '').toUpperCase();
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
    if (e.target.hasAttribute('readonly')) return;
    if (!e.target.closest('.card-elegant')) return;
    if (e.target.closest('#tabHeaders')) return;
    e.preventDefault(); showReadOnlyToast();
  }, true);

  document.addEventListener('mousedown', function(e) {
    if (!isReadOnlyMode) return;
    const el = e.target;
    if ((el.tagName || '').toUpperCase() !== 'SELECT') return;
    if (!el.closest('.card-elegant')) return;
    if (el.hasAttribute('data-allow-readonly')) return;
    if (el.closest('#tabHeaders')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    showReadOnlyToast();
    return false;
  }, true);

  document.addEventListener('submit', function(e) {
    if (!isReadOnlyMode) return;
    if (!e.target.closest('.card-elegant')) return;
    e.preventDefault(); showReadOnlyToast();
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
      <span style="margin-left:8px;font-weight:500;opacity:0.95;">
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
  if (!box) { box = document.createElement('div'); box.id = 'readOnlyToastBox'; document.body.appendChild(box); }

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

function requireAccess() {
  if (userAccessLevel === 'NONE') { showMessage('🚫 Akses ditolak.', 'error'); return false; }
  if (userAccessLevel === 'READ') {
    showMessage('🚫 Mode Read-Only — Anda tidak bisa mengubah data.', 'error');
    showReadOnlyToast(); return false;
  }
  return true;
}

// ================================================================
// STATE
// ================================================================
let productionRequests = [];
let masterManufList = [];
let masterProductList = [];
let stagedSerialNumbers = [];
let selectedDashboardReqId = null;
let liveTimers = {};
let cachePRPList = [];
let cachePrpDetail = [];
let cachePreProdDetail = [];
let selectedPrpId = null;
let cacheMasterBOM = [];
let cacheMasterBomDetail = [];
let cacheProductionMatReq = [];
let lastStatusSnapshot = {};
let lastL1Snapshot = {};
let pollingInterval = null;

let currentExecReq = null;
let currentChecklistSnId = null;
let currentChecklistItems = [];
let cachedIpcData = null;
let currentProductionServiceRequest = null;

let cacheProductionOrders = [];
let cacheOrderItems = {};
let currentViewOrderId = null;
let currentParafOrderId = null;
let orderVariantRows = [];

let cacheFinishGoodList = [];
let cacheStockProductionList = [];
let _operatorStatsCache = null;
let _kpiProdCache = { managerial: null, operators: [] };

let cacheSprReadiness = {};

// ✅ State untuk Pre-Production Checklist
let currentPreProdDetailId = null;
let currentPreProdSopItems = [];
let currentPreProdChecklistState = {};
let currentIpcSerialDetailId = null;

// [V20-1][V20-2] State Dokumentasi
let currentDocPreProd = 'perintah';
let currentDocProduction = 'perintah';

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
function nowIso() { return new Date().toISOString(); }

function isRealComponent(d) {
  const code = String(d.COMPONENT_ITEM_CODE || d.component_item_code || '').trim();
  if (!code || code === '-') return false;
  return true;
}

function getRealComponents(bomId) {
  return cacheMasterBomDetail.filter(d =>
    String(d.BOM_ID) === String(bomId) && isRealComponent(d)
  );
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function norm(v) { return String(v ?? '').trim().toUpperCase(); }

function normalizeItemCode(code) {
  if (!code) return '';
  let s = String(code).toUpperCase().trim();
  s = s.replace(/^N-/, '');
  s = s.replace(/[^A-Z0-9]/g, '');
  return s;
}

function pickStockValue(row) {
  if (!row) return 0;
  const candidates = ['current_stock','stock','qty','stok','quantity','qty_available','available','total_stock','stock_qty','jumlah','jumlah_stok','saldo'];
  for (const k of candidates) {
    if (row[k] !== undefined && row[k] !== null) return parseStock(row[k]);
    const upper = k.toUpperCase();
    if (row[upper] !== undefined && row[upper] !== null) return parseStock(row[upper]);
  }
  return 0;
}

function parseStock(val) {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let s = String(val).trim();
  if (s === '') return 0;
  s = s.replace(/[^\d.,-]/g, '');
  if (s === '' || s === '-' || s === '.' || s === ',') return 0;
  if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) {
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length <= 2) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
  }
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

function fmtValue(v, suffix = '') {
  if (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) return 'N/A';
  return v + suffix;
}

function fmtPct(v) {
  if (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) return 'N/A';
  return v + '%';
}

function scoreCls(score) {
  if (score === null || score === undefined) return 'na';
  if (score >= 85) return 'good';
  if (score >= 70) return 'warn';
  return 'bad';
}

function computeWeightedScore(items) {
  let total = 0, totalWeight = 0;
  items.forEach(({ score, weight }) => {
    if (score !== null && score !== undefined && !isNaN(score)) { total += score * weight; totalWeight += weight; }
  });
  if (totalWeight === 0) return null;
  return Math.round(total / totalWeight);
}

function getProductIdByName(productName) {
  if (!productName) return null;
  const match = (masterProductList || []).find(m =>
    String(m.PRODUCT_NAME || '').trim().toUpperCase() === String(productName).trim().toUpperCase()
  );
  return match ? match.PRODUCT_ID : null;
}

function formatDateIndo(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch (e) { return String(dateStr); }
}

// ================================================================
// SIDEBAR NAV — [V20-3] Handle Documentation tabs
// ================================================================
function setupSidebarNavigation() {
  document.querySelectorAll('.tab-item').forEach(tab => {
    tab.addEventListener('click', function () {
      const targetId = this.getAttribute('data-tab');
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active-panel'));
      document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.add('active-panel');
      this.classList.add('active');
      document.querySelectorAll('.tab-group').forEach(group => group.classList.remove('active-group'));
      const activeGroup = this.closest('.tab-group');
      if (activeGroup) activeGroup.classList.add('active-group');
      if (window.innerWidth <= 1024 && activeGroup) {
        activeGroup.classList.add('collapsed');
      }
      document.getElementById('panelTitle').textContent = this.textContent.trim();

      if (targetId === 'tabL1FinalAsm') { const sel = document.getElementById('l1FinalAsmReqSelect'); if (sel && sel.value) loadL1FinalAsmList(); }
      if (targetId === 'tabPreProdExec') { const sel = document.getElementById('preProdPrpSelect'); if (sel && sel.value) loadPreProdExecList(); }
      if (targetId === 'tabIpcReport') { const sel = document.getElementById('ipcReqSelect'); if (sel && sel.value) loadIpcReport(); }
      if (targetId === 'tabPerintahProduksi') { fetchProductionOrders().then(renderPerintahProduksiList); }
      if (targetId === 'tabQCInspection') { const sel = document.getElementById('qcReqSelect'); if (sel && sel.value) loadProductionQcTab(); }
      if (targetId === 'tabQcApproval' && typeof window.loadProductionQcApprovalQueue === 'function') { window.loadProductionQcApprovalQueue(); }
      if (targetId === 'tabFinishGood') { loadFinishGoodList(); }
      if (targetId === 'tabProductionErrors') { loadProductionErrors(); }
      if (targetId === 'tabStockProduction') { loadStockProduction(); }
      if (targetId === 'tabKpiProduction') { loadKpiProduction(); }
      if (targetId === 'tabSuratPerintahPRP') { loadSuratPerintahPRPList(); }
      if (targetId === 'tabCatatanPreProd') { populateCatatanPrpSelect(); }
      // [V20-3] Documentation tabs
      if (targetId === 'tabDocPreProd') { populateDocPreProdSelect(); renderDocPreProd(); }
      if (targetId === 'tabDocProduction') { populateDocProductionSelect(); renderDocProduction(); }
    });
  });
}

// [V19-1] Toggle group collapse state
function toggleTabGroup(groupName) {
  const group = document.querySelector(`.tab-group[data-group="${groupName}"]`);
  if (!group) return;
  document.querySelectorAll('.tab-group').forEach(item => {
    item.classList.toggle('active-group', item === group);
  });
  if (window.innerWidth <= 1024 && group.classList.contains('collapsed')) {
    document.querySelectorAll('.tab-group').forEach(item => item.classList.add('collapsed'));
    group.classList.remove('collapsed');
  } else {
    group.classList.toggle('collapsed');
  }

  try {
    const state = JSON.parse(localStorage.getItem('sidebarGroupState') || '{}');
    document.querySelectorAll('.tab-group').forEach(item => {
      state[item.dataset.group] = item.classList.contains('collapsed') ? 'collapsed' : 'expanded';
    });
    localStorage.setItem('sidebarGroupState', JSON.stringify(state));
  } catch (e) { /* localStorage blocked */ }
}

// [V19-1] Restore group state dari localStorage
function restoreSidebarState() {
  const groups = document.querySelectorAll('.tab-group');
  if (window.innerWidth <= 1024) {
    groups.forEach(group => group.classList.add('collapsed'));
    const activeGroup = document.querySelector('.tab-item.active')?.closest('.tab-group');
    if (activeGroup) activeGroup.classList.add('active-group');
    return;
  }
  try {
    const state = JSON.parse(localStorage.getItem('sidebarGroupState') || '{}');
    Object.keys(state).forEach(groupName => {
      const group = document.querySelector(`.tab-group[data-group="${groupName}"]`);
      if (!group) return;
      if (state[groupName] === 'collapsed') group.classList.add('collapsed');
      else group.classList.remove('collapsed');
    });
    const activeGroup = document.querySelector('.tab-item.active')?.closest('.tab-group');
    if (activeGroup) activeGroup.classList.add('active-group');
  } catch (e) { /* noop */ }
}

// [V19-1] Update badge counters per grup
function updateGroupBadges() {
  try {
    if (Array.isArray(cachePRPList)) {
      const draftPrp = cachePRPList.filter(p => p.status === 'DRAFT').length;
      const badgePreProd = document.getElementById('badgeGroupPreProd');
      if (badgePreProd) {
        if (draftPrp > 0) { badgePreProd.textContent = draftPrp; badgePreProd.style.display = 'inline-block'; }
        else { badgePreProd.style.display = 'none'; }
      }
    }
    if (Array.isArray(cacheProductionOrders)) {
      const issuedWO = cacheProductionOrders.filter(o => o.status === 'ISSUED').length;
      const badgeProd = document.getElementById('badgeGroupProduction');
      if (badgeProd) {
        if (issuedWO > 0) { badgeProd.textContent = issuedWO; badgeProd.style.display = 'inline-block'; }
        else { badgeProd.style.display = 'none'; }
      }
    }
  } catch (e) { /* noop */ }
}

// ================================================================
// [V20-1][V20-2] DOKUMENTASI PREPRODUCTION & PRODUCTION
// ================================================================

// ---- POPULATE SELECTS ----
function populateDocPreProdSelect() {
  const sel = document.getElementById('docPreProdReqSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">-- Pilih NO PO / REQ ID --</option>';
  try {
    if (Array.isArray(productionRequests)) {
      productionRequests.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.REQ_ID;
        opt.textContent = `${r.REQ_ID} - ${r.PROJECT_NAME || '-'}`;
        sel.appendChild(opt);
      });
    }
  } catch (e) { console.warn('[DocPreProd] populate error:', e); }
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

function populateDocProductionSelect() {
  const sel = document.getElementById('docProductionReqSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">-- Pilih NO PO / REQ ID --</option>';
  try {
    if (Array.isArray(productionRequests)) {
      productionRequests.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.REQ_ID;
        opt.textContent = `${r.REQ_ID} - ${r.PROJECT_NAME || '-'}`;
        sel.appendChild(opt);
      });
    }
  } catch (e) { console.warn('[DocProduction] populate error:', e); }
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

// ---- SUBTAB SWITCH ----
function switchDocPreProd(docType) {
  currentDocPreProd = docType;
  document.querySelectorAll('#tabDocPreProd .doc-subtab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-doc') === docType);
  });
  renderDocPreProd();
}

function switchDocProduction(docType) {
  currentDocProduction = docType;
  document.querySelectorAll('#tabDocProduction .doc-subtab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-doc') === docType);
  });
  renderDocProduction();
}

// ---- MAIN RENDERERS ----
async function renderDocPreProd() {
  const reqId = document.getElementById('docPreProdReqSelect')?.value;
  const container = document.getElementById('docPreProdContent');
  if (!container) return;

  if (!reqId) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Pilih NO PO / REQ ID untuk menampilkan dokumen.</div>`;
    return;
  }

  container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;"><i class="fas fa-spinner fa-spin"></i> Memuat...</div>`;

  try {
    switch (currentDocPreProd) {
      case 'perintah': await renderDocPreProdPerintah(reqId, container); break;
      case 'catatan': await renderDocPreProdCatatan(reqId, container); break;
      case 'ipc': await renderDocPreProdIpc(reqId, container); break;
      case 'hasil': await renderDocPreProdHasil(reqId, container); break;
      case 'ttd': await renderDocPreProdTtd(reqId, container); break;
      default: container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Dokumen tidak dikenali.</div>`;
    }
  } catch (e) {
    console.error('[DocPreProd] error:', e);
    container.innerHTML = `<div class="text-center" style="color:#FCA5A5;padding:2rem;">Error: ${e.message}</div>`;
  }
}

async function renderDocProduction() {
  const reqId = document.getElementById('docProductionReqSelect')?.value;
  const dynamicArea = document.getElementById('docProdDynamicArea');
  const ipcView = document.getElementById('docProdIpcView');
  if (!dynamicArea || !ipcView) return;

  // Toggle IPC view vs dynamic view
  if (currentDocProduction === 'ipc') {
    dynamicArea.style.display = 'none';
    ipcView.style.display = 'block';
    if (reqId) {
      const ipcReqSel = document.getElementById('ipcReqSelect');
      if (ipcReqSel) {
        ipcReqSel.value = reqId;
        try {
          if (typeof loadIpcReport === 'function') loadIpcReport();
        } catch (e) { console.warn('[DocProduction IPC] load error:', e); }
      }
    } else {
      const previewArea = document.getElementById('ipcPreviewArea');
      if (previewArea) previewArea.style.display = 'none';
      const emptyMsg = document.getElementById('ipcEmptyMsg');
      if (emptyMsg) { emptyMsg.style.display = 'block'; emptyMsg.textContent = 'Pilih NO PO / REQ ID untuk memuat laporan IPC.'; }
      const summary = document.getElementById('ipcSummaryBox');
      if (summary) summary.style.display = 'none';
    }
    return;
  }

  dynamicArea.style.display = 'block';
  ipcView.style.display = 'none';

  if (!reqId) {
    dynamicArea.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Pilih NO PO / REQ ID untuk menampilkan dokumen.</div>`;
    return;
  }

  dynamicArea.innerHTML = `<div class="text-center text-muted" style="padding:2rem;"><i class="fas fa-spinner fa-spin"></i> Memuat...</div>`;

  try {
    switch (currentDocProduction) {
      case 'perintah': await renderDocProdPerintah(reqId, dynamicArea); break;
      case 'mrs': await renderDocProdMrs(reqId, dynamicArea); break;
      case 'dpb': await renderDocProdDpb(reqId, dynamicArea); break;
      case 'ttg': await renderDocProdTtg(reqId, dynamicArea); break;
      case 'catatan': await renderDocProdCatatan(reqId, dynamicArea); break;
      case 'setting': await renderDocProdSetting(reqId, dynamicArea); break;
      case 'hasil': await renderDocProdHasil(reqId, dynamicArea); break;
      case 'ttd': await renderDocProdTtd(reqId, dynamicArea); break;
      default: dynamicArea.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Dokumen tidak dikenali.</div>`;
    }
  } catch (e) {
    console.error('[DocProduction] error:', e);
    dynamicArea.innerHTML = `<div class="text-center" style="color:#FCA5A5;padding:2rem;">Error: ${e.message}</div>`;
  }
}

// ---- PREPRODUCTION DOCUMENT RENDERERS ----
async function renderDocPreProdPerintah(reqId, container) {
  const { data: prps, error } = await sb.from('production_prp').select('*').eq('req_id', reqId).order('created_date', { ascending: false });
  if (error) throw error;

  if (!prps || prps.length === 0) {
    container.innerHTML = `
      <div class="text-center text-muted" style="padding:2rem;">
        Belum ada Perintah Pre-Production (PRP) untuk REQ <strong style="color:#FCD34D;">${escapeHtml(reqId)}</strong>.
      </div>`;
    return;
  }

  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;">
    <i class="fas fa-clipboard-check"></i> Daftar Perintah Pre-Production (PRP) — ${escapeHtml(reqId)}
  </h5>`;

  html += `<div class="service-table-container">
    <table class="service-table">
      <thead>
        <tr>
          <th>PRP CODE</th>
          <th>PRODUCT</th>
          <th>MODEL</th>
          <th>SETS</th>
          <th>TOTAL Lv2</th>
          <th>TANGGAL</th>
          <th>PERAKIT</th>
          <th>STATUS</th>
          <th>AKSI</th>
        </tr>
      </thead>
      <tbody>`;

  prps.forEach(prp => {
    let statusBadge;
    if (prp.status === 'DRAFT')            statusBadge = `<span class="badge-status" style="background:rgba(148,163,184,0.15);border-color:#94A3B8;color:#CBD5E1;">📝 DRAFT</span>`;
    else if (prp.status === 'ISSUED')      statusBadge = `<span style="color:#FCD34D;font-weight:600;">📋 ISSUED</span>`;
    else if (prp.status === 'IN_PROGRESS') statusBadge = `<span style="color:#3B82F6;font-weight:600;">⚙️ IN PROGRESS</span>`;
    else if (prp.status === 'DONE')        statusBadge = `<span class="status-onschedule"><i class="fas fa-check-circle"></i> DONE</span>`;
    else if (prp.status === 'CANCELLED')   statusBadge = `<span class="status-overdue">🚫 CANCELLED</span>`;
    else                                   statusBadge = `<span class="badge-status">${escapeHtml(prp.status)}</span>`;

    let actionBtns = `<button class="btn-primary" onclick="loadPrpDetail('${prp.prp_id}')" title="Detail"><i class="fas fa-eye"></i></button>`;
    if (prp.status === 'DRAFT') {
      actionBtns += ` <button class="btn-success" onclick="releasePRP('${prp.prp_id}')" title="Release PRP"><i class="fas fa-paper-plane"></i> Release</button>`;
      actionBtns += ` <button class="btn-danger" onclick="deletePRP('${prp.prp_id}')" title="Hapus DRAFT"><i class="fas fa-trash"></i></button>`;
    } else {
      actionBtns += ` <button class="btn-success" onclick="printSuratPerintahPreProduction('${prp.prp_id}')" title="Print"><i class="fas fa-print"></i></button>`;
      if (prp.status !== 'DONE' && prp.status !== 'CANCELLED') {
        actionBtns += ` <button class="btn-warning" onclick="cancelPRP('${prp.prp_id}')" title="Cancel PRP"><i class="fas fa-ban"></i></button>`;
      }
    }

    html += `<tr>
      <td><strong>${escapeHtml(prp.prp_code || prp.prp_id)}</strong></td>
      <td>${escapeHtml(prp.product_name) || '-'}</td>
      <td>${escapeHtml(prp.model_type) || '-'}</td>
      <td>${prp.target_sets || 0}</td>
      <td>${prp.target_qty || 0}</td>
      <td>${escapeHtml(prp.prp_date) || '-'}</td>
      <td>${escapeHtml(prp.perakit) || '-'}</td>
      <td>${statusBadge}</td>
      <td>${actionBtns}</td>
    </tr>`;
  });

  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocPreProdCatatan(reqId, container) {
  const { data: prps, error } = await sb.from('production_prp').select('*').eq('req_id', reqId).order('created_date', { ascending: false });
  if (error) throw error;
  if (!prps || prps.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada PRP untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-clipboard-list"></i> Catatan Preproduksi — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>PRP CODE</th><th>PRODUCT</th><th>PERAKIT</th><th>TANGGAL</th><th>STATUS</th><th>AKSI</th>
  </tr></thead><tbody>`;
  prps.forEach(p => {
    html += `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(p.prp_code || p.prp_id)}</strong></td>
      <td>${escapeHtml(p.product_name) || '-'}</td>
      <td>${escapeHtml(p.perakit) || '-'}</td>
      <td>${escapeHtml(p.prp_date) || '-'}</td>
      <td><span class="badge-status">${p.status}</span></td>
      <td><button class="btn-success" onclick="printCatatanPreProduction('${p.prp_id}')"><i class="fas fa-print"></i> Print</button></td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocPreProdIpc(reqId, container) {
  const { data: prps, error: prpErr } = await sb.from('production_prp').select('*').eq('req_id', reqId);
  if (prpErr) throw prpErr;
  if (!prps || prps.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada PRP untuk REQ ${reqId}.</div>`;
    return;
  }

  const prpIds = prps.map(p => p.prp_id);
  const { data: details } = await sb.from('production_prp_detail').select('*').in('prp_id', prpIds).eq('is_single_part', false);

  if (!details || details.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Tidak ada item assembly untuk IPC Components.</div>`;
    return;
  }

  const { data: checklists } = await sb.from('production_preproduction_checklist').select('*').in('prp_id', prpIds).eq('set_no', 0);
  const checklistByDetail = {};
  (checklists || []).forEach(c => { checklistByDetail[c.detail_id] = c; });

  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-microscope"></i> IPC Components — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>PRP CODE</th><th>ITEM CODE</th><th>ITEM NAME</th><th>QTY TARGET</th><th>CHECKLIST STATUS</th><th>PROGRESS</th><th>DIPERIKSA OLEH</th>
  </tr></thead><tbody>`;
  details.forEach(d => {
    const prp = prps.find(p => p.prp_id === d.prp_id);
    const cl = checklistByDetail[d.detail_id];
    const total = cl ? (cl.total_steps || 0) : 0;
    const done = cl ? (cl.total_checked || 0) : 0;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    const statusBadge = !cl ? `<span style="color:#64748B;">Belum di-checklist</span>` :
                         cl.status === 'DONE' ? `<span style="color:#10B981;font-weight:600;">✅ DONE</span>` :
                         `<span style="color:#FCD34D;font-weight:600;">⏳ IN PROGRESS</span>`;
    html += `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(prp?.prp_code || '-')}</strong></td>
      <td>${escapeHtml(d.l2_item_code) || '-'}</td>
      <td>${escapeHtml(d.l2_item_name) || '-'}</td>
      <td>${d.qty_target || 0}</td>
      <td>${statusBadge}</td>
      <td style="color:${pct === 100 ? '#10B981' : '#FCD34D'};">${done}/${total}</td>
      <td>${cl ? escapeHtml(cl.checked_by || '-') : '-'}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocPreProdHasil(reqId, container) {
  const { data: prps } = await sb.from('production_prp').select('*').eq('req_id', reqId);
  const isPmS12 = (prps || []).some(prp => isPmS12Preproduction(prp));
  const isPmP15 = (prps || []).some(prp => isPmP15Preproduction(prp));
  const isIpS500 = (prps || []).some(prp => isIpS500Preproduction(prp));
  const isSpS300 = (prps || []).some(prp => isSpS300Preproduction(prp));
  const printButton = isPmS12
    ? `<button type="button" class="btn-success" onclick="printHasilPreProductionPmS12FromReq('${escapeHtml(reqId)}')"><i class="fas fa-print"></i> Cetak Hasil Preproduksi PM S12</button>`
    : isPmP15
      ? `<button type="button" class="btn-success" onclick="printHasilPreProductionPmP15FromReq('${escapeHtml(reqId)}')"><i class="fas fa-print"></i> Cetak Hasil Preproduksi PM P15</button>`
      : isIpS500
        ? `<button type="button" class="btn-success" onclick="printHasilPreProductionIpS500FromReq('${escapeHtml(reqId)}')"><i class="fas fa-print"></i> Cetak Hasil Preproduksi IP S500</button>`
        : isSpS300
          ? `<button type="button" class="btn-success" onclick="printHasilPreProductionSpS300FromReq('${escapeHtml(reqId)}')"><i class="fas fa-print"></i> Cetak Hasil Preproduksi SP S300</button>`
          : '';
  const headerHtml = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:0.8rem;">
    <h5 style="color:#A5F3FC;margin:0;"><i class="fas fa-check-circle"></i> Hasil Preproduksi — ${escapeHtml(reqId)}</h5>${printButton}
  </div>`;
  const prpIds = (prps || []).map(prp => prp.prp_id).filter(Boolean);
  if (prpIds.length === 0) {
    container.innerHTML = `${headerHtml}<div class="text-center text-muted" style="padding:2rem;">Belum ada PRP untuk REQ ${escapeHtml(reqId)}.</div>`;
    return;
  }
  const { data: details, error } = await sb.from('production_prp_detail')
    .select('detail_id, prp_id, l2_item_code, l2_item_name, qty_target, qty_completed, status_l2, l1_sn_list, updated_date')
    .in('prp_id', prpIds)
    .eq('is_single_part', false)
    .eq('status_l2', 'DONE')
    .order('created_date', { ascending: true });
  if (error) throw error;
  if (!details || details.length === 0) {
    container.innerHTML = `${headerHtml}<div class="text-center text-muted" style="padding:2rem;">Belum ada item yang berstatus Sudah dikirim.</div>`;
    return;
  }
  let html = headerHtml;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>PRP CODE</th><th>ITEM CODE</th><th>ITEM NAME</th><th>QTY TARGET</th><th>SERIAL NUMBER</th><th>JUMLAH SN</th><th>STATUS</th><th>UPDATE</th>
  </tr></thead><tbody>`;
  details.forEach(d => {
    const prp = (prps || []).find(p => p.prp_id === d.prp_id);
    const serials = parseIpcComponentSerialList(d.l1_sn_list);
    const serialHtml = serials.length > 0
      ? serials.map(sn => escapeHtml(sn)).join('<br/>')
      : '<span style="color:#64748B;">Belum input SN IPC</span>';
    const updatedAt = d.updated_date
      ? new Date(d.updated_date).toLocaleString('id-ID', {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
      : '-';
    html += `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(prp?.prp_code || '-')}</strong></td>
      <td><strong style="color:#93C5FD;">${escapeHtml(d.l2_item_code) || '-'}</strong></td>
      <td>${escapeHtml(d.l2_item_name) || '-'}</td>
      <td style="color:#FCD34D;font-weight:600;">${d.qty_target || 0}</td>
      <td style="font-family:'Courier New',monospace;font-size:0.72rem;">${serialHtml}</td>
      <td style="color:#6EE7B7;font-weight:600;">${serials.length}/${d.qty_target || 0}</td>
      <td><span style="color:#10B981;font-weight:600;">✅ Sudah dikirim</span></td>
      <td style="font-size:0.7rem;">${updatedAt}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocPreProdTtd(reqId, container) {
  const { data: returns, error } = await sb.from('production_l1_return').select('*').eq('req_id', reqId).eq('status', 'SENT_BACK').order('received_at', { ascending: false });
  if (error) throw error;
  if (!returns || returns.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Lv2 yang di-ACC gudang untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-signature"></i> Tanda Terima Preproduksi — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>ITEM CODE</th><th>ITEM NAME</th><th>QTY DITERIMA</th><th>DITERIMA OLEH</th><th>TANGGAL TERIMA</th><th>CATATAN</th>
  </tr></thead><tbody>`;
  returns.forEach(r => {
    const recvAt = r.received_at ? new Date(r.received_at).toLocaleString('id-ID', {day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '-';
    html += `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(r.l1_item_code) || '-'}</strong></td>
      <td>${escapeHtml(r.l1_item_name) || '-'}</td>
      <td style="color:#6EE7B7;font-weight:600;">${r.qty_accepted || 0}</td>
      <td>${escapeHtml(r.received_by) || '-'}</td>
      <td style="font-size:0.75rem;">${recvAt}</td>
      <td style="font-size:0.7rem;color:#94A3B8;">${escapeHtml(r.notes) || '-'}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

// ---- PRODUCTION DOCUMENT RENDERERS ----
async function renderDocProdPerintah(reqId, container) {
  const { data: orders, error } = await sb.from('production_order').select('*').eq('req_id', reqId).order('created_at', { ascending: false });
  if (error) throw error;
  if (!orders || orders.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Work Order untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-file-invoice"></i> Daftar Perintah Produksi — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>KODE PRODUKSI</th><th>NO PO</th><th>PRODUCT</th><th>MODEL</th><th>QTY</th><th>TGL PRODUKSI</th><th>STATUS</th><th>AKSI</th>
  </tr></thead><tbody>`;
  orders.forEach(o => {
    const statusBadge = o.status === 'ISSUED' ? '<span style="color:#FCD34D;">ISSUED</span>' :
                        o.status === 'IN_PROGRESS' ? '<span style="color:#3B82F6;">IN PROGRESS</span>' :
                        o.status === 'DONE' ? '<span style="color:#10B981;">DONE</span>' :
                        `<span class="badge-status">${o.status}</span>`;
    html += `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(o.order_number) || '-'}</strong></td>
      <td>${escapeHtml(o.po_number) || '-'}</td>
      <td>${escapeHtml(o.product_name) || '-'}</td>
      <td>${escapeHtml(o.model_type) || '-'}</td>
      <td>${o.qty_production || 0}</td>
      <td>${o.production_date || '-'}</td>
      <td>${statusBadge}</td>
      <td><button class="btn-success" onclick="printPerintahProduksi('${o.order_id}')"><i class="fas fa-print"></i> Print</button></td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocProdMrs(reqId, container) {
  const { data: materials, error } = await sb.from('production_material').select('*').eq('req_id', reqId).order('updated_date', { ascending: false });
  if (error) throw error;
  if (!materials || materials.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Material Requirement untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-clipboard-list"></i> Material Requirement Slip — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>TRANS ID</th><th>ITEM CODE</th><th>ITEM NAME</th><th>LEVEL</th><th>QTY REQ</th><th>QTY CONSUMED</th><th>STATUS</th>
  </tr></thead><tbody>`;
  materials.forEach(m => {
    html += `<tr>
      <td>${escapeHtml(m.material_trans_id) || '-'}</td>
      <td><strong style="color:#93C5FD;">${escapeHtml(m.item_code) || '-'}</strong></td>
      <td>${escapeHtml(m.item_name) || '-'}</td>
      <td><span class="badge-status">${escapeHtml(m.bom_level) || '-'}</span></td>
      <td style="color:#FCD34D;font-weight:600;">${m.qty_required || 0}</td>
      <td>${m.qty_consumed || 0}</td>
      <td><span class="badge-status">${escapeHtml(m.stage_status) || '-'}</span></td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  html += `<div style="margin-top:1rem; background:rgba(59,130,246,0.08); border-left:4px solid #3B82F6; padding:10px 16px; border-radius:8px; font-size:0.8rem; color:#94A3B8;">
    <i class="fas fa-info-circle" style="color:#60A5FA;"></i> Material Requirement Slip menampilkan semua material yang diperlukan untuk WO di REQ ini.
  </div>`;
  container.innerHTML = html;
}

async function renderDocProdDpb(reqId, container) {
  const { data: reqs, error } = await sb.from('production_material_request')
    .select('*').eq('req_id', reqId).eq('req_type', 'LV2').order('requested_at', { ascending: false });
  if (error) throw error;
  if (!reqs || reqs.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Daftar Permintaan Barang untuk REQ ${reqId}.</div>`;
    return;
  }
  const orderIds = [...new Set((reqs || []).map(r => String(r.order_id || '').trim()).filter(Boolean))];
  const printActions = orderIds.length
    ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:0.8rem;">${orderIds.map(id =>
        `<button class="btn-success" onclick="printDaftarPermintaanBarangProduksi('${escapeHtml(id)}')"><i class="fas fa-print"></i> Print DPB</button>`
      ).join('')}</div>`
    : '';
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-paper-plane"></i> Daftar Permintaan Barang Produksi — ${reqId}</h5>${printActions}`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>REQ ID</th><th>ITEM CODE</th><th>ITEM NAME</th><th>QTY REQ</th><th>QTY SENT</th><th>STATUS</th><th>CHECKED BY</th><th>CHECKED AT</th>
  </tr></thead><tbody>`;
  reqs.forEach(r => {
    const statusBadge = r.status === 'AVAILABLE' ? '<span style="color:#10B981;">✅ READY</span>' :
                        r.status === 'PARTIAL' ? '<span style="color:#FCD34D;">⚠️ PARTIAL</span>' :
                        r.status === 'SHORTAGE' ? '<span style="color:#EF4444;">🔴 SHORTAGE</span>' :
                        '<span style="color:#F59E0B;">⏳ PENDING</span>';
    const checkedAt = r.checked_at ? new Date(r.checked_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    html += `<tr>
      <td>${escapeHtml(r.request_id) || '-'}</td>
      <td><strong style="color:#93C5FD;">${escapeHtml(r.l1_item_code) || '-'}</strong></td>
      <td>${escapeHtml(r.l1_item_name) || '-'}</td>
      <td style="color:#FCD34D;font-weight:600;">${r.qty_requested || 0}</td>
      <td>${r.qty_sent || 0}</td>
      <td>${statusBadge}</td>
      <td>${escapeHtml(r.checked_by) || '-'}</td>
      <td style="font-size:0.7rem;">${checkedAt}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocProdTtg(reqId, container) {
  const { data: orders, error: oErr } = await sb.from('production_order').select('order_id, order_number, po_number, product_name, model_type').eq('req_id', reqId);
  if (oErr) throw oErr;
  if (!orders || orders.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Work Order untuk REQ ${reqId}.</div>`;
    return;
  }
  const orderIds = orders.map(o => o.order_id);
  const { data: items, error: iErr } = await sb.from('production_order_items').select('*').in('order_id', orderIds).order('no_urut', { ascending: true });
  if (iErr) throw iErr;
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Tidak ada item di Work Order.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-signature"></i> Tanda Terima Gudang - Produksi — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>KODE PRODUKSI</th><th>KODE STOK</th><th>NAMA KOMPONEN</th><th>SATUAN</th><th>JUMLAH</th><th>PARAF PENERIMA</th><th>DITERIMA OLEH</th><th>TANGGAL</th>
  </tr></thead><tbody>`;
  items.forEach(it => {
    const order = orders.find(o => o.order_id === it.order_id);
    const recvAt = it.received_at ? new Date(it.received_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    html += `<tr${it.is_sub_item ? ' style="background:rgba(30,58,138,0.08);"' : ''}>
      <td style="font-size:0.7rem;">${escapeHtml(order?.order_number || '-')}</td>
      <td style="font-family:monospace;color:${it.is_sub_item ? '#93C5FD' : '#FCD34D'};${it.is_sub_item ? 'padding-left:24px;' : 'font-weight:bold;'}">${escapeHtml(it.kode_stok) || '-'}</td>
      <td>${escapeHtml(it.nama_komponen) || '-'}</td>
      <td style="text-align:center;">${it.is_sub_item ? '' : (escapeHtml(it.satuan) || '')}</td>
      <td style="text-align:center;">${it.is_sub_item ? '' : (it.jumlah || '')}</td>
      <td style="text-align:center;color:#6EE7B7;font-weight:600;">${escapeHtml(it.received_paraf) || '-'}</td>
      <td>${escapeHtml(it.received_by) || '-'}</td>
      <td style="font-size:0.7rem;">${recvAt}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocProdCatatan(reqId, container) {
  const { data: sns, error } = await sb.from('production_serial_number').select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
  if (error) throw error;
  if (!sns || sns.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Serial Number untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-clipboard-check"></i> Catatan Produksi — ${reqId}</h5>`;
  const stepHeaders = Array.from({ length: 15 }, (_, idx) => `<th style="width:44px;text-align:center;">${idx + 1}</th>`).join('');
  html += `<div class="service-table-container"><table class="service-table" style="min-width:980px;table-layout:fixed;"><thead><tr>
    <th style="width:52px;text-align:center;">NO</th><th style="min-width:220px;">SN PRODUK</th>${stepHeaders}
  </tr></thead><tbody>`;
  sns.forEach((sn, idx) => {
    let checklistResult = sn.checklist_result;
    if (typeof checklistResult === 'string') {
      try { checklistResult = JSON.parse(checklistResult); } catch (e) { checklistResult = null; }
    }
    const items = checklistResult && Array.isArray(checklistResult.items) ? checklistResult.items : [];
    const itemByStep = {};
    items.forEach(item => { itemByStep[Number(item.step_no)] = item; });
    const stepCells = Array.from({ length: 15 }, (_, stepIdx) => {
      const item = itemByStep[stepIdx + 1];
      const result = item && (item.result === 'SESUAI' || item.is_checked === true)
        ? 'SESUAI'
        : item && (item.result === 'TIDAK_SESUAI' || (item.is_checked === false && item.touched === true))
          ? 'TIDAK_SESUAI'
          : '';
      const symbol = result === 'SESUAI' ? '✓' : result === 'TIDAK_SESUAI' ? '✗' : '';
      const color = result === 'SESUAI' ? '#10B981' : result === 'TIDAK_SESUAI' ? '#EF4444' : '#64748B';
      return `<td style="text-align:center;color:${color};font-size:1rem;font-weight:700;">${symbol}</td>`;
    }).join('');
    html += `<tr>
      <td style="text-align:center;">${sn.unit_no || idx + 1}</td>
      <td><strong style="color:#6EE7B7;">${escapeHtml(sn.sn_produksi) || '-'}</strong></td>
      ${stepCells}
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

const PRODUCTION_UNIT_SETTING_CHECKS = {
  software: [
    { key: 'module_ecg_iec', label: 'i. MODULE - ECG - IEC' },
    { key: 'module_co2_c5', label: 'ii. MODULE - CO2 - C5' },
    { key: 'review_all', label: 'iii. REVIEW - Ceklis Semua' },
    { key: 'time_utc7', label: 'iv. TIME - UTC+7' },
    { key: 'others_co2_stpd', label: 'v. OTHERS - CO2 stpd' },
    { key: 'change_date_time', label: '2. TIME - Ubah tanggal - Ubah jam' }
  ],
  parameter: [
    { key: 'dm_lamp', label: '1. DM - Lampu Aksesoris DM menyala.' },
    { key: 't1_temperature', label: '2. T1 - Muncul angka suhu pada T1 di S12.' },
    { key: 't2_temperature', label: '3. T2 - Muncul angka suhu pada T2 di S12.' },
    { key: 'spo2_pleth', label: '4. SpO2 - Pasangkan ke jempol hingga menunjukkan grafik dan angka pada Pleth S12.' },
    { key: 'ecg_leads_off', label: '5. ECG - ECG Leads Off berwarna kuning. Tunggu beberapa detik setelah pemasangan aksesoris.' },
    { key: 'nibp_reading', label: '6. NIBP - Start NIBP, pastikan cuff menggembung lalu Stop NIBP. Pada S12 muncul angka NIBP.' }
  ]
};

const PRODUCTION_ECG_FACTORY_SETTING_CHECKS = [
  { key: 'lead_name_iec', label: '1. Penamaan Lead', description: 'Next page > System > Lead & Sampling > Lead Name > IEC' },
  { key: 'date_time', label: '2. Tanggal & Waktu', description: 'Next page > System > Date & Time > Date/Time' },
  { key: 'working_mode', label: '3. Working Mode', description: 'Next page > System > Working Mode > RR/Analisa IBP' },
  { key: 'patient_identity', label: '4. Identitas Data', description: 'Next page > System > Patient Info > Name/Family, Weight, Pacemaker, Gender, NIBP, Doctor, Height, Bed No.' },
  { key: 'patient_auto_save', label: '5. Save Data patient', description: 'Next page > System > File > Auto Save > ON' }
];

const PRODUCTION_ECG_QC_CHECKS = [
  { key: 'handle', label: 'Handle', description: 'Cek fisik handle, pastikan tidak retak dan nyaman digenggam.' },
  { key: 'rubber_pad_bottom_base', label: 'Rubber pad Bottom Base', description: 'Periksa bagian bawah unit. Pastikan karet dasar terpasang (4).' },
  { key: 'ac_indicator', label: 'AC Indicator', description: 'Hubungkan kabel power dan pastikan lampu indikator AC menyala. Pastikan indikator AC muncul pada LCD (pojok kanan atas).' },
  { key: 'battery_indicator', label: 'Battery Indicator', description: 'Lepas kabel power dan pastikan lampu indikator baterai aktif/mengisi (hijau saat pengisian, kuning saat digunakan tanpa kabel power). Pastikan indikator baterai muncul pada LCD (pojok kanan atas).' },
  { key: 'button_on_off', label: 'Button On/Off', description: 'Tekan tombol, pastikan alat menyala/mati dengan responsif.' },
  { key: 'speaker', label: 'Speaker', description: 'Bunyikan alarm, pastikan suara terdengar jelas.' },
  { key: 'alarm_light_indicator', label: 'Alarm Light Indicator', description: 'Saat unit menyala, pastikan lampu indikator menyala/berkedip (merah, oranye, biru).' },
  { key: 'touchscreen', label: 'Touchscreen', description: 'Sentuh seluruh area layar, pastikan fungsi input akurat.' },
  { key: 'print_button', label: 'Print Button', description: 'Tekan tombol print, pastikan berfungsi dengan baik.' },
  { key: 'printer_door', label: 'Printer Door', description: 'Buka pintu unit, pastikan printer mudah dibuka (6).' },
  { key: 'positioning_paper', label: 'Positioning Paper', description: 'Masukkan paper thermal, tutup, lalu pastikan paper melakukan positioning.' }
];

const PRODUCTION_PATIENT_MONITOR_QC_CHECKS = [
  { key: 'hardware_fisik_unit', label: 'Hardware - Fisik Unit', description: 'Pastikan seluruh bodi dan casing unit tidak retak, pecah, penyok, atau tergores dalam.' },
  { key: 'hardware_port_cover', label: 'Hardware - Port Cover', description: 'Pastikan pintu port USB berfungsi dengan baik.' },
  { key: 'hardware_ac_indicator', label: 'Hardware - AC Indicator', description: 'Hubungkan kabel power, pastikan lampu indikator AC menyala dan indikator AC muncul pada LCD (pojok kanan atas).' },
  { key: 'hardware_battery_indicator', label: 'Hardware - Battery Indicator', description: 'Lepas kabel power, pastikan lampu indikator baterai aktif/mengisi (hijau saat pengisian, kuning saat digunakan tanpa kabel power) dan indikator baterai muncul pada LCD (pojok kanan atas).' },
  { key: 'hardware_button_on_off', label: 'Hardware - Button On/Off', description: 'Tekan tombol, pastikan alat menyala/mati dengan responsif.' },
  { key: 'hardware_speaker', label: 'Hardware - Speaker', description: 'Bunyikan alarm, pastikan suara terdengar jelas.' },
  { key: 'hardware_alarm_light_indicator', label: 'Hardware - Alarm Light Indicator', description: 'Saat unit nyala, pastikan lampu indikator menyala/berkedip (merah, oranye, biru).' },
  { key: 'hardware_touchscreen', label: 'Hardware - Touchscreen', description: 'Sentuh seluruh area layar, pastikan fungsi input akurat.' },
  { key: 'hardware_printer_door', label: 'Hardware - Printer Door', description: 'Buka pintu unit, pastikan printer mudah dibuka.' },
  { key: 'hardware_recorder_indicator', label: 'Hardware - Recorder Indicator', description: 'Periksa recorder indicator menyala: PWR (kuning) dan EER (orange).' },
  { key: 'software_version', label: 'Software - Versi Software Terbaru (1.1.0.0108)', description: 'Menu - Version - Internal Version. Pastikan sudah menggunakan versi terbaru.' },
  { key: 'software_serial_number', label: 'Software - Serial Number', description: 'Menu - Information - Sequence No. Pastikan sesuai dengan casing.' },
  { key: 'software_alarm', label: 'Software - Alarm', description: 'Menu - Sound. Pastikan alarm minimal 2.' },
  { key: 'software_brightness', label: 'Software - Brightness', description: 'Menu - Other - Brightness. AC: 10 dan Battery: 5.' },
  { key: 'software_patient', label: 'Software - Patient', description: 'Coba add patient ADULT, PEDIATRIC, dan NEONATE.' },
  { key: 'software_date_time', label: 'Software - Date & Time', description: 'Pastikan Date menggunakan current date dan Time menggunakan current time.' },
  { key: 'software_usb_indicator', label: 'Software - Indicator USB on Screen', description: 'Pasang USB pada port, cek USB indicator pada LCD (pojok kanan atas).' }
];

const PRODUCTION_INFUSION_PUMP_HARDWARE_CHECKS = [
  { key: 'power_supply', label: 'Power Supply', description: 'Colok power cord lalu nyalakan. Pastikan simbol daya pada LCD menggunakan AC power dan lampu indikator AC pada unit menyala. Jika tidak tercapai, cek kabel koneksi power supply ke mainboard; jika tetap gagal, masukkan unit ke service.' },
  { key: 'battery', label: 'Baterai', description: 'Pastikan baterai terpasang lalu nyalakan. Pastikan simbol daya pada LCD menggunakan baterai power dan lampu indikator baterai menyala. Jika tidak tercapai, cek kabel koneksi baterai ke mainboard; jika tetap gagal, masukkan unit ke service.' },
  { key: 'speaker', label: 'Speaker', description: 'Nyalakan unit. Saat loading/booting, pastikan suara speaker terdengar. Jika tidak, cek kabel koneksi speaker ke mainboard; jika tetap gagal, masukkan unit ke service.' },
  { key: 'door', label: 'Door', description: 'Saat unit menyala, tekan tombol door untuk membuka dan menutup. Pastikan tidak ada suara aneh dan tidak muncul error. Jika ada masalah, masukkan unit ke service.' },
  { key: 'touchscreen', label: 'Touchscreen', description: 'Saat unit menyala, pastikan touchscreen berfungsi baik dan tidak ada cacat tampilan pada layar. Jika tidak, masukkan unit ke service.' },
  { key: 'a_connector', label: 'A Connector', description: 'Pasangkan kabel Biolink dan pastikan data muncul pada patient monitor. Jika tidak, cek kabel koneksi A Connector ke mainboard; jika tetap gagal, masukkan unit ke service.' },
  { key: 'prime', label: 'Prime', description: 'Nyalakan unit, tekan tombol door, pasangkan IV set, lalu lakukan prime. Pastikan proses berjalan hingga selesai tanpa kendala/error. Jika gagal, cek pemasangan IV set dan ulangi; jika tetap gagal, masukkan unit ke service.' },
  { key: 'occlusion', label: 'Occlusion', description: 'Nyalakan unit, tekan tombol door, pasangkan IV set dan lakukan prime. Tutup ujung keluar IV set hingga muncul error occlusion. Jika gagal, cek pemasangan IV set dan ulangi; jika tetap gagal, masukkan unit ke service.' }
];

const PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS = [
  { key: 'software_version_latest', label: 'Versi Software Terbaru', description: 'Menu > System > Version > Internal Version. Pastikan versi sudah yang terbaru.' },
  { key: 'alarm', label: 'Alarm', description: 'Menu > System > Alarm > Occlusion Warning (On) dan CMS Disconnect (On).' },
  { key: 'brightness', label: 'Brightness', description: 'Menu > System > AC (8) dan Battery (5).' },
  { key: 'pressure_unit', label: 'Pressure Unit', description: 'Menu > Maintenance > Unit > Pressure Unit (Psi).' },
  { key: 'date_time', label: 'Date & Time', description: 'Menu > Maintenance > Time & Language. Atur Date dan Time sesuai tanggal dan waktu saat ini.' },
  { key: 'nurse_call', label: 'Nurse Call', description: 'Menu > Maintenance > Nurse Call > Call Switch (On).' },
  { key: 'alarm_volume_minimum', label: 'Alarm Volume Minimum', description: 'Menu > Maintenance > Alarm > Alarm Minimum Volume (1).' },
  { key: 'brand_consumable', label: 'Brand Consumable', description: 'Pasang USB pada port. Menu > Maintenance > Manufacturer > Research Debug > Debug Consumable > Import User Consumables. Pastikan muncul pemberitahuan berhasil.' },
  { key: 'drug_library', label: 'Drug Library', description: 'Pasang USB pada port. Menu > Maintenance > Drug Library > Import Drug Library.' },
  { key: 'upgrade_logo', label: 'Upgrade Logo', description: 'Pasang USB pada port. Menu > Maintenance > Upgrade > Logo, lalu pilih gambar logo yang diinginkan.' },
  { key: 'parameter_switch', label: 'Parameter Switch', description: 'Menu > Maintenance > Parameter Switch. Pastikan semua parameter On.' },
  { key: 'password_setup', label: 'Password Setup', description: 'Menu > Maintenance > Password Setup > View Password Switch (On).' },
  { key: 'wifi', label: 'Wifi', description: 'Menu > Maintenance > Network Setup > Wifi (On).' }
];

const PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_HARDWARE_CHECKS = [
  { key: 'fixer_function', label: 'Fixer function', description: 'Pasang pada pole clamp, pastikan alat terkunci kokoh.' },
  { key: 'handle', label: 'Handle', description: 'Cek fisik handle, pastikan tidak retak dan nyaman digenggam.' },
  { key: 'rubber_pad_bottom_base', label: 'Rubber pad Bottom Base', description: 'Periksa bagian bawah unit. Pastikan karet dasar terpasang (11).' },
  { key: 'ac_indicator', label: 'AC Indicator', description: 'Hubungkan kabel power, pastikan lampu indikator AC menyala. Pastikan indikator AC muncul pada LCD (pojok kanan atas).' },
  { key: 'battery_indicator', label: 'Battery Indicator', description: 'Lepas kabel power, pastikan lampu indikator baterai aktif/mengisi (hijau saat pengisian, kuning saat digunakan tanpa kabel power). Pastikan indikator baterai muncul pada LCD (pojok kanan atas).' },
  { key: 'logo', label: 'Logo', description: 'Pastikan logonya sudah sesuai (SMW).' },
  { key: 'button_on_off', label: 'Button On/Off', description: 'Tekan tombol, pastikan alat menyala/mati dengan responsif.' },
  { key: 'speaker', label: 'Speaker', description: 'Bunyikan alarm, pastikan suara terdengar jelas.' },
  { key: 'alarm_light_indicator', label: 'Alarm Light Indicator', description: 'Saat unit nyala, pastikan lampu indikator menyala/berkedip (merah, oranye, biru).' },
  { key: 'touchscreen', label: 'Touchscreen', description: 'Sentuh seluruh area layar, pastikan fungsi input akurat.' },
  { key: 'door_button', label: 'Door Button', description: 'Tekan tombol pintu, pastikan mekanisme kunci terbuka lancar.' },
  { key: 'rubber_pad_inside_door', label: 'Rubber pad Inside Door', description: 'Buka pintu unit. Pastikan karet pintu terpasang (7).' },
  { key: 'stop_button', label: 'Stop Button', description: 'Prime, lalu tekan saat alat bekerja. Pastikan proses berhenti instan.' }
];

const PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_SOFTWARE_CHECKS = [
  { key: 'software_version_latest', label: 'Versi Software Terbaru', description: 'Menu > System > Version > Internal Version. Pastikan sudah yang terbaru.' },
  { key: 'serial_number', label: 'Serial Number', description: 'Menu > System > Information > Sequence No. Pastikan sesuai dengan casing.' },
  { key: 'alarm', label: 'Alarm', description: 'Menu > System > Alarm. Pastikan Occlusion Warning (On) dan CMS Disconnect (On).' },
  { key: 'brightness', label: 'Brightness', description: 'Menu > System > Brightness. Pastikan AC (8) dan Battery (5).' },
  { key: 'wifi', label: 'WIFI', description: 'Menu > System > Communication > Wifi Setup. Cek Wifi.' },
  { key: 'patient', label: 'Patient', description: 'Menu > Patient. Coba add patient.' },
  { key: 'password_setup', label: 'Password Setup', description: 'Menu > Maintenance. Pastikan ada Logo Mata di teks bar.' },
  { key: 'remove_password', label: 'Hilangin Password', description: 'Menu > Maintenance > Manufacture > Research Debug > Debug (ON).' },
  { key: 'pressure_unit', label: 'Pressure Unit', description: 'Periksa Pressure Grafik sampai P15 dengan satuan Psi.' },
  { key: 'date_time', label: 'Date & Time', description: 'Menu > Maintenance > Time & Language. Atur Date dan Time sesuai waktu saat ini dan tampilan utama unit (pojok kanan atas).' },
  { key: 'nurse_call', label: 'Nurse Call', description: 'Menu > Maintenance > Nurse Call > Call Switch (On).' },
  { key: 'alarm_volume_minimum', label: 'Alarm Volume Minimum', description: 'Menu > Maintenance > Alarm > Alarm Minimum Volume (1).' },
  { key: 'parameter_switch', label: 'Parameter Switch', description: 'Menu > Maintenance > Parameter Switch. Pastikan semua On.' },
  { key: 'usb_indicator', label: 'Indicator USB on screen', description: 'Pasang USB pada port. Cek USB indicator pada LCD (pojok kanan atas).' },
  { key: 'drug_library', label: 'Drug Library', description: 'Pasang Infus Set, pilih acak brand, lalu cek Drug Library (14 slide).' },
  { key: 'standard_brand', label: 'Standar Brand', description: 'Pasang Infus Set. Pastikan standar brand muncul semua (31): 5 slide + 1 slide 1 brand.' },
  { key: 'prime', label: 'Prime', description: 'Pasang Infus Set > Swipe > Prime minimal 10 detik.' },
  { key: 'occlusion', label: 'Occlusion', description: 'Pasang Infus Set, jepit ujung selang, lalu pastikan Alarm Occlusion menyala.' },
  { key: 'amount_volume', label: 'Amount & Drug', description: 'Menu > Maintenance > Conc Config (diganti dengan Amount and Volume).' }
];

const PRODUCTION_SP_S300_POSTPRODUCTION_HARDWARE_CHECKS = [
  { key: 'fixer_function', label: 'Fixer function', description: 'Pasang pada pole clamp, pastikan alat terkunci kokoh.' },
  { key: 'handle', label: 'Handle', description: 'Cek fisik handle, pastikan tidak retak dan nyaman digenggam.' },
  { key: 'rubber_pad_bottom_base', label: 'Rubber pad Bottom Base', description: 'Periksa bagian bawah unit. Pastikan karet dasar terpasang (10).' },
  { key: 'ac_indicator', label: 'AC Indicator', description: 'Hubungkan kabel power, pastikan lampu indikator AC menyala dan indikator AC muncul pada LCD (pojok kanan atas).' },
  { key: 'battery_indicator', label: 'Battery Indicator', description: 'Lepas kabel power, pastikan lampu indikator baterai aktif/mengisi (hijau saat pengisian, kuning saat digunakan tanpa kabel power) dan indikator baterai muncul pada LCD (pojok kanan atas).' },
  { key: 'logo', label: 'Logo', description: 'Pastikan logonya sudah sesuai (SMW).' },
  { key: 'button_on_off', label: 'Button On/Off', description: 'Tekan tombol, pastikan alat menyala/mati dengan responsif.' },
  { key: 'speaker', label: 'Speaker', description: 'Bunyikan alarm, pastikan suara terdengar jelas.' },
  { key: 'alarm_light_indicator', label: 'Alarm Light Indicator', description: 'Saat unit nyala, pastikan lampu indikator menyala/berkedip (merah, oranye, biru).' },
  { key: 'touchscreen', label: 'Touchscreen', description: 'Sentuh seluruh area layar, pastikan fungsi input akurat.' },
  { key: 'door_button', label: 'Door Button', description: 'Tekan tombol pintu, pastikan mekanisme kunci terbuka lancar.' },
  { key: 'rubber_pad_inside_door', label: 'Rubber pad Inside Door', description: 'Buka pintu unit. Pastikan karet pintu terpasang (6).' },
  { key: 'stop_button', label: 'Stop Button', description: 'Prime, lalu tekan saat alat bekerja. Pastikan proses berhenti instan.' }
];

const PRODUCTION_SP_S300_POSTPRODUCTION_SOFTWARE_CHECKS = [
  { key: 'software_version_latest', label: 'Versi Software Terbaru', description: 'Menu > System > Version > Internal Version. Pastikan sudah yang terbaru.' },
  { key: 'serial_number', label: 'Serial Number', description: 'Menu > System > Information > Sequence No. Pastikan sesuai dengan casing.' },
  { key: 'alarm', label: 'Alarm', description: 'Menu > System > Alarm. Pastikan Occlusion Warning (On) dan CMS Disconnect (On).' },
  { key: 'brightness', label: 'Brightness', description: 'Menu > System > Brightness. Pastikan AC (8) dan Battery (5).' },
  { key: 'wifi', label: 'WIFI', description: 'Menu > System > Communication > Wifi Setup. Cek Wifi.' },
  { key: 'patient', label: 'Patient', description: 'Menu > Patient. Coba add patient.' },
  { key: 'password_setup', label: 'Password Setup', description: 'Menu > Maintenance. Pastikan ada Logo Mata di teks bar.' },
  { key: 'remove_password', label: 'Hilangin Password', description: 'Menu > Maintenance > Manufacture > Research Debug > Debug (ON).' },
  { key: 'pressure_unit', label: 'Pressure Unit', description: 'Periksa Pressure Grafik sampai P15 dengan satuan Psi.' },
  { key: 'date_time', label: 'Date & Time', description: 'Menu > Maintenance > Time & Language > Date (Current Date) & Time (Current time). Pastikan sesuai dengan waktu di tampilan utama unit (pojok kanan atas).' },
  { key: 'nurse_call', label: 'Nurse Call', description: 'Menu > Maintenance > Nurse Call > Call Switch (On).' },
  { key: 'alarm_volume_minimum', label: 'Alarm Volume Minimum', description: 'Menu > Maintenance > Alarm > Alarm Minimum Volume (1).' },
  { key: 'parameter_switch', label: 'Parameter Switch', description: 'Menu > Maintenance > Parameter Switch. Pastikan semua On.' },
  { key: 'amount_drug', label: 'Amount & Drug', description: 'Menu > Maintenance > Conc Config (diganti dengan Amount and Volume).' },
  { key: 'standard_brand', label: 'Standar Brand', description: 'Menu > Maintenance > Brand Management > Common Brand. Pastikan standar brand muncul semua (11) (3 Slide).' }
];

function isProductionEcgProduct(productName) {
  const normalizedName = String(productName || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return ['ELECTROCARDIOGRAPH', 'ELECTROCARDIOGRAPHY', 'ECG'].includes(normalizedName);
}

function isProductionInfusionPumpProduct(productName) {
  return String(productName || '').toUpperCase().includes('INFUSION PUMP');
}

function isProductionDockingStationDirectAssembly(productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return normalize(productName) === 'IP SP DOCKING STATION'
    && (!normalize(modelType) || normalize(modelType) === '-');
}

function isProductionTemporaryLv2ActionBypass(productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const product = normalize(productName);
  const model = normalize(modelType);
  const isSpS300 = product.includes('SYRINGE PUMP')
    && (model.includes('S300') || model === 'SP' || model.startsWith('SP '));
  const isPmS12 = product.includes('PATIENT MONITOR')
    && (model.includes('S12') || model === 'PM S12');
  return isSpS300 || isPmS12;
}

function isProductionSpS300PostProductionQc(productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase().replace(/^NAB\s+/, '');
  const product = normalize(productName);
  const model = normalize(modelType);
  return product.includes('SYRINGE PUMP')
    && (product.includes('S300') || model.includes('S300') || /\b(ADT|PRO)\b/.test(model));
}

function isProductionInfusionPumpSettingComplete(value) {
  const setting = parseProductionSettingChecks(value);
  const checks = parseProductionSettingChecks(setting.checks);
  const allChecks = [...PRODUCTION_INFUSION_PUMP_HARDWARE_CHECKS, ...PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS];
  return Boolean(String(setting.software_version || '').trim())
    && areProductionSettingChecksComplete(checks, allChecks);
}

function isProductionInfusionPumpPostProductionQcComplete(value) {
  const qc = parseProductionSettingChecks(value);
  const checks = parseProductionSettingChecks(qc.checks);
  const allChecks = [
    ...PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_HARDWARE_CHECKS,
    ...PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_SOFTWARE_CHECKS
  ];
  return Boolean(String(qc.software_version || '').trim())
    && areProductionSettingChecksComplete(checks, allChecks);
}

function isProductionSpS300PostProductionQcComplete(value) {
  const qc = parseProductionSettingChecks(value);
  const checks = parseProductionSettingChecks(qc.checks);
  const allChecks = [
    ...PRODUCTION_SP_S300_POSTPRODUCTION_HARDWARE_CHECKS,
    ...PRODUCTION_SP_S300_POSTPRODUCTION_SOFTWARE_CHECKS
  ];
  return Boolean(String(qc.software_version || '').trim())
    && areProductionSettingChecksComplete(checks, allChecks);
}

function isProductionSpS300SettingComplete(value) {
  const setting = parseProductionSettingChecks(value);
  const checks = parseProductionSettingChecks(setting.checks);
  return Boolean(String(setting.software_version || '').trim())
    && areProductionSettingChecksComplete(checks, PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS);
}

function getProductionUnitQcCheckConfig(productName) {
  if (isProductionEcgProduct(productName)) {
    return {
      productType: 'ECG',
      title: 'QC Check ECG',
      checks: PRODUCTION_ECG_QC_CHECKS,
      checksColumn: 'factory_qc_checks',
      checkerColumn: 'factory_qc_checked_by',
      checkedAtColumn: 'factory_qc_checked_at'
    };
  }
  if (String(productName || '').toUpperCase().includes('PATIENT MONITOR')) {
    return {
      productType: 'PATIENT_MONITOR',
      title: 'QC Post Production Patient Monitor',
      checks: PRODUCTION_PATIENT_MONITOR_QC_CHECKS,
      checksColumn: 's12_qc_checks',
      checkerColumn: 's12_qc_checked_by',
      checkedAtColumn: 's12_qc_checked_at'
    };
  }
  return null;
}

let currentProductionUnitSetting = null;
let currentProductionUnitQcCheck = null;
let currentProductionInfusionPumpSetting = null;
let currentProductionInfusionPumpPostProductionQc = null;
let currentProductionSpS300PostProductionQc = null;
let currentProductionSpS300Setting = null;

function isMissingProductionUnitSettingTable(error) {
  const message = String(error?.message || error);
  return error?.code === '42P01' || error?.code === 'PGRST205' ||
    /production_unit_setting.*(schema cache|does not exist)|relation .* does not exist/i.test(message);
}

function parseProductionSettingChecks(value) {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch (e) { return {}; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function areProductionSettingChecksComplete(value, checklist) {
  const checks = parseProductionSettingChecks(value);
  return checklist.every(item => checks[item.key] === true);
}

function isProductionAssemblyChecklistComplete(value) {
  const checklist = parseProductionSettingChecks(value);
  const items = Array.isArray(checklist.items) ? checklist.items : [];
  return items.length > 0 && items.every(item =>
    item.is_required === false
    || item.result === 'SESUAI'
    || item.result === 'TIDAK_SESUAI'
    || item.is_checked === true
    || (item.is_checked === false && item.touched === true)
  );
}

function isProductionUnitSettingComplete(record, productName) {
  if (!record) return false;
  if (isProductionInfusionPumpProduct(productName)) {
    return isProductionInfusionPumpSettingComplete(record.infusion_pump_checks);
  }
  if (isProductionSpS300PostProductionQc(productName, currentExecReq?.MODEL)) {
    return isProductionSpS300SettingComplete(record.sp_s300_setting_checks);
  }
  if (isProductionEcgProduct(productName)) {
    return areProductionSettingChecksComplete(record.software_checks, PRODUCTION_ECG_FACTORY_SETTING_CHECKS);
  }
  if (String(productName || '').toUpperCase().includes('PATIENT MONITOR')) {
    return areProductionSettingChecksComplete(record.software_checks, PRODUCTION_UNIT_SETTING_CHECKS.software)
      && areProductionSettingChecksComplete(record.parameter_checks, PRODUCTION_UNIT_SETTING_CHECKS.parameter);
  }
  return false;
}

function isProductionUnitQcCheckComplete(record, productName) {
  const config = getProductionUnitQcCheckConfig(productName);
  return Boolean(config && areProductionSettingChecksComplete(record?.[config.checksColumn], config.checks));
}

function refreshLiveAssemblyActionAvailability(snId) {
  const button = document.getElementById(`btnQc_${snId}`);
  const startButton = document.getElementById(`btnStart_${snId}`);
  if (!button || !startButton) return;

  const temporaryLv2ActionBypass = isProductionTemporaryLv2ActionBypass(
    currentExecReq?.PRODUCT_NAME,
    currentExecReq?.MODEL
  );

  const started = startButton.dataset.assemblyStarted === 'true';
  const finished = startButton.dataset.assemblyFinished === 'true';
  const bypassProductionChecklist = startButton.dataset.bypassProductionChecklist === 'true';
  const checklistButton = document.getElementById(`btnChecklist_${snId}`);
  const checklistComplete = checklistButton?.dataset.checklistComplete === 'true';
  const assemblerInput = document.getElementById(`assemblerInput_${snId}`);
  const settingButtons = [
    document.getElementById(`btnSetting_${snId}`),
    document.getElementById(`btnInfusionSetting_${snId}`),
    document.getElementById(`btnSpS300Setting_${snId}`)
  ].filter(Boolean);
  const settingComplete = settingButtons.length > 0
    && settingButtons.every(item => item.dataset.settingSaved === 'true'
      || item.dataset.infusionSettingSaved === 'true'
      || item.dataset.spS300SettingSaved === 'true');
  const qcChecklistButtons = [
    document.getElementById(`btnInfusionPostProductionQc_${snId}`),
    document.getElementById(`btnSpS300PostProductionQc_${snId}`),
    document.getElementById(`btnUnitQcCheck_${snId}`)
  ].filter(Boolean);
  const qcChecklistsComplete = qcChecklistButtons.length > 0
    && qcChecklistButtons.every(item => item.dataset.infusionPostProductionQcSaved === 'true'
      || item.dataset.spS300PostproductionQcSaved === 'true'
      || item.dataset.qcCheckSaved === 'true');
  const finishedAndChecklistComplete = finished && (bypassProductionChecklist || checklistComplete);

  const updateDisabled = (element, disabled) => {
    if (!element) return;
    element.disabled = disabled;
    element.classList.toggle('btn-disabled', disabled);
  };
  updateDisabled(startButton, started || finished || !String(assemblerInput?.value || '').trim());
  updateDisabled(document.getElementById(`btnPause_${snId}`), !started || finished);
  updateDisabled(checklistButton, !started && !finished);
  updateDisabled(document.getElementById(`btnFinish_${snId}`), !started || finished || (!bypassProductionChecklist && !checklistComplete));
  settingButtons.forEach(item => updateDisabled(item, temporaryLv2ActionBypass ? false : !finishedAndChecklistComplete));
  qcChecklistButtons.forEach(item => updateDisabled(item, temporaryLv2ActionBypass
    ? false
    : (!finishedAndChecklistComplete || !settingComplete)));

  const requestQcReady = (temporaryLv2ActionBypass
      || (finishedAndChecklistComplete
        && (bypassProductionChecklist || (settingComplete && qcChecklistsComplete))))
    && button.dataset.qcRequested !== 'true'
    && button.dataset.qcRequestPending !== 'true';
  updateDisabled(button, !requestQcReady);

  const serviceButton = document.getElementById(`btnProductionService_${snId}`);
  updateDisabled(serviceButton, (temporaryLv2ActionBypass
    ? serviceButton?.dataset.serviceRequested === 'true'
    : (!finishedAndChecklistComplete || serviceButton?.dataset.serviceRequested === 'true')));
}

function refreshProductionQcButtonAvailability(snId) {
  refreshLiveAssemblyActionAvailability(snId);
}

function isMissingProductionQcCheckColumns(error) {
  const message = String(error?.message || error);
  return error?.code === '42703' || error?.code === 'PGRST204' ||
    /(factory_qc|s12_qc)_(checks|checked_by|checked_at).*(schema cache|does not exist|column)|column .*(factory_qc|s12_qc)_(checks|checked_by|checked_at)/i.test(message);
}

async function renderDocProdSetting(reqId, container, selectedSnId = null) {
  const req = productionRequests.find(r => String(r.REQ_ID) === String(reqId));
  const isPatientMonitor = String(req?.PRODUCT_NAME || '').toUpperCase().includes('PATIENT MONITOR');
  const isFactorySetting = isProductionEcgProduct(req?.PRODUCT_NAME);
  if (!isPatientMonitor && !isFactorySetting) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Dokumentasi Setting hanya tersedia untuk Patient Monitor dan Electrocardiograph/ECG.</div>`;
    return;
  }

  const { data: units, error: unitsError } = await sb.from('production_serial_number')
    .select('sn_id, unit_no, sn_produksi')
    .eq('req_id', reqId)
    .order('unit_no', { ascending: true });
  if (unitsError) throw unitsError;
  if (!units || units.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada unit/SN untuk REQ ${escapeHtml(reqId)}.</div>`;
    return;
  }

  const { data: records, error: recordsError } = await sb.from('production_unit_setting')
    .select('*')
    .eq('req_id', reqId);
  if (recordsError) {
    const message = String(recordsError.message || recordsError);
    if (isMissingProductionUnitSettingTable(recordsError)) {
      container.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCD34D;">Tabel data Setting belum tersedia. Jalankan file <strong>production_unit_setting.sql</strong> di Supabase SQL Editor, lalu muat ulang halaman.<br/><small style="color:#94A3B8;">${escapeHtml(message)}</small></div>`;
      return;
    }
    throw recordsError;
  }

  const recordsBySn = {};
  (records || []).forEach(record => { recordsBySn[String(record.sn_id)] = record; });
  currentProductionUnitSetting = { reqId, container, units, recordsBySn, settingType: isFactorySetting ? 'factory' : 'patient-monitor' };
  const modalTitle = document.getElementById('productionUnitSettingModalTitle');
  if (modalTitle) modalTitle.textContent = isFactorySetting ? 'Factory Setting Unit ECG' : 'Setting Unit Patient Monitor';

  const renderCheckbox = (group, item) => `
    <label style="display:flex;align-items:flex-start;gap:9px;padding:8px 10px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:8px;font-size:0.78rem;color:#E2E8F0;line-height:1.4;">
      <input type="checkbox" data-setting-group="${group}" data-setting-key="${item.key}" style="width:auto;margin-top:2px;flex-shrink:0;" />
      <span><strong>${escapeHtml(item.label)}</strong>${item.description ? `<br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span>` : ''}</span>
    </label>`;
  const unitOptions = units.map((unit, idx) => {
    const label = `Unit ${unit.unit_no || idx + 1} · ${unit.sn_produksi || '-'}`;
    const selected = selectedSnId !== null && String(unit.sn_id) === String(selectedSnId) ? ' selected' : '';
    return `<option value="${escapeHtml(String(unit.sn_id))}"${selected}>${escapeHtml(label)}</option>`;
  }).join('');
  const serviceRequestButton = container.id === 'productionUnitSettingModalContent'
    ? '<button class="btn-danger" type="button" onclick="requestProductionServiceFromSetting()"><i class="fas fa-exclamation-triangle"></i> Request Service</button>'
    : '';

  container.innerHTML = `
    <h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-sliders-h"></i> ${isFactorySetting ? 'Factory Setting Unit ECG' : 'Setting Unit Patient Monitor'} — ${escapeHtml(reqId)}</h5>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:1rem;">
      <div class="input-group">
        <label><i class="fas fa-user-check"></i> PETUGAS</label>
        <input id="productionSettingOperator" type="text" placeholder="Nama petugas" />
      </div>
      <div class="input-group">
        <label><i class="fas fa-barcode"></i> PILIH UNIT / SN</label>
        <select id="productionSettingSnSelect" onchange="renderProductionUnitSettingForm()">${unitOptions}</select>
      </div>
    </div>
    ${isFactorySetting
      ? `<section style="background:rgba(15,23,42,0.45);border:1px solid #334155;border-radius:12px;padding:1rem;">
          <h5 style="color:#6EE7B7;margin-bottom:0.8rem;">Factory Setting</h5>
          <div style="display:grid;gap:8px;">${PRODUCTION_ECG_FACTORY_SETTING_CHECKS.map(item => renderCheckbox('factory', item)).join('')}</div>
        </section>`
      : `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;">
          <section style="background:rgba(15,23,42,0.45);border:1px solid #334155;border-radius:12px;padding:1rem;">
            <h5 style="color:#6EE7B7;margin-bottom:0.8rem;">Software</h5>
            <div style="font-size:0.78rem;color:#FCD34D;font-weight:700;margin-bottom:6px;">1. MAIN MENU - MAINTENCE (785623)</div>
            <div style="display:grid;gap:6px;">${PRODUCTION_UNIT_SETTING_CHECKS.software.slice(0, 5).map(item => renderCheckbox('software', item)).join('')}</div>
            <div style="font-size:0.78rem;color:#FCD34D;font-weight:700;margin:12px 0 6px;">2. TIME - Ubah tanggal - Ubah jam</div>
            <div style="display:grid;gap:6px;">${renderCheckbox('software', PRODUCTION_UNIT_SETTING_CHECKS.software[5])}</div>
          </section>
          <section style="background:rgba(15,23,42,0.45);border:1px solid #334155;border-radius:12px;padding:1rem;">
            <h5 style="color:#6EE7B7;margin-bottom:0.8rem;">Parameter</h5>
            <div style="display:grid;gap:6px;">${PRODUCTION_UNIT_SETTING_CHECKS.parameter.map(item => renderCheckbox('parameter', item)).join('')}</div>
          </section>
        </div>`}
    <div class="production-setting-actions" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      ${serviceRequestButton}
      <button class="btn-success" type="button" onclick="saveProductionUnitSetting()"><i class="fas fa-save"></i> Simpan Setting Unit</button>
    </div>`;
  renderProductionUnitSettingForm();
}

function renderProductionUnitSettingForm() {
  const state = currentProductionUnitSetting;
  if (!state) return;
  const snSelect = state.container.querySelector('#productionSettingSnSelect');
  const operatorInput = state.container.querySelector('#productionSettingOperator');
  if (!snSelect || !operatorInput) return;
  const record = state.recordsBySn[String(snSelect.value)] || {};
  operatorInput.value = record.performed_by || currentSession.full_name || currentSession.username || '';
  const checksByGroup = state.settingType === 'factory'
    ? { factory: parseProductionSettingChecks(record.software_checks) }
    : {
        software: parseProductionSettingChecks(record.software_checks),
        parameter: parseProductionSettingChecks(record.parameter_checks)
      };
  state.container.querySelectorAll('input[data-setting-group]').forEach(input => {
    const group = input.getAttribute('data-setting-group');
    const key = input.getAttribute('data-setting-key');
    input.checked = checksByGroup[group][key] === true;
  });
}

function requestProductionServiceFromSetting() {
  const snId = currentProductionInfusionPumpSetting?.snId
    || currentProductionUnitSetting?.container.querySelector('#productionSettingSnSelect')?.value;
  if (!snId) {
    showMessage('Pilih unit pada popup Setting terlebih dahulu.', 'error');
    return;
  }
  openProductionServiceRequest(snId, 'SETTING');
}

function requestProductionServiceFromPostProductionQc() {
  const snId = currentProductionInfusionPumpPostProductionQc?.snId;
  if (!snId) {
    showMessage('Pilih unit pada popup QC Post Production terlebih dahulu.', 'error');
    return;
  }
  openProductionServiceRequest(snId, 'POST_PRODUCTION_QC');
}

async function openSpS300SettingForSn(snId) {
  if (!requireAccess()) return;
  const settingButton = document.getElementById(`btnSpS300Setting_${snId}`);
  if (!settingButton || settingButton.disabled) return;
  const req = currentExecReq;
  if (!req || !isProductionSpS300PostProductionQc(req.PRODUCT_NAME, req.MODEL)) {
    showMessage('Setting ini hanya tersedia untuk Syringe Pump SP S300 Pro/ADT.', 'error');
    return;
  }
  const modal = document.getElementById('spS300SettingModal');
  const content = document.getElementById('spS300SettingContent');
  if (!modal || !content) {
    showMessage('Popup Setting Syringe Pump SP S300 tidak ditemukan.', 'error');
    return;
  }

  currentProductionSpS300Setting = null;
  modal.style.display = 'flex';
  content.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat checklist Setting...</div>';
  const saveButton = document.getElementById('btnSaveSpS300Setting');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const [{ data: unit, error: unitError }, { data: setting, error: settingError }] = await Promise.all([
      sb.from('production_serial_number').select('sn_id, req_id, sn_produksi').eq('sn_id', String(snId)).single(),
      sb.from('production_unit_setting')
        .select('sn_id, performed_by, sp_s300_setting_checks, sp_s300_setting_checked_by, sp_s300_setting_checked_at')
        .eq('sn_id', String(snId))
        .maybeSingle()
    ]);
    if (unitError) throw unitError;
    if (settingError) {
      if (isMissingProductionUnitSettingTable(settingError)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingSpS300SettingColumns(settingError)) {
        throw new Error('Kolom Setting SP S300 belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw settingError;
    }

    const savedSetting = parseProductionSettingChecks(setting?.sp_s300_setting_checks);
    const savedChecks = parseProductionSettingChecks(savedSetting.checks);
    const items = PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS.map((item, index) => `
      <label style="display:flex;align-items:flex-start;gap:12px;padding:12px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:10px;font-size:0.83rem;color:#E2E8F0;line-height:1.5;">
        <input type="checkbox" data-sp-s300-setting-check-key="${item.key}" ${savedChecks[item.key] === true ? 'checked' : ''} style="width:20px;height:20px;margin-top:2px;flex-shrink:0;" />
        <span><strong style="color:#F1F5F9;">${index + 1}. ${escapeHtml(item.label)}</strong><br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span></span>
      </label>`).join('');
    const operator = currentSession.full_name || currentSession.username || '';
    currentProductionSpS300Setting = {
      snId: String(unit.sn_id),
      reqId: String(unit.req_id || req.REQ_ID),
      snProduksi: unit.sn_produksi || '-',
      settingRecord: setting || {}
    };
    content.innerHTML = `
      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <strong>REQ:</strong> ${escapeHtml(unit.req_id || req.REQ_ID)} &nbsp; <strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(unit.sn_produksi || '-')}</span>
      </div>
      <div class="input-group" style="margin-bottom:1rem;">
        <label for="spS300SettingOperator"><i class="fas fa-user-check"></i> PETUGAS SETTING</label>
        <input id="spS300SettingOperator" type="text" value="${escapeHtml(operator)}" readonly aria-readonly="true" title="Otomatis mengikuti akun yang sedang login" />
      </div>
      <section>
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Software Setting</h4>
        <div class="input-group" style="margin-bottom:0.8rem;">
          <label for="spS300SettingSoftwareVersion">Versi Software Terbaru</label>
          <input id="spS300SettingSoftwareVersion" type="text" value="${escapeHtml(savedSetting.software_version || '')}" placeholder="Isi Internal Version terbaru" />
        </div>
        <div style="display:grid;gap:8px;">${items}</div>
      </section>
      <small style="display:block;color:#94A3B8;margin-top:0.8rem;">Lengkapi versi software dan seluruh 13 checklist Software Setting sebelum menyimpan.</small>`;
    if (saveButton) saveButton.disabled = false;
  } catch (e) {
    console.error('[SP S300 Setting] open error:', e);
    content.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat checklist: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka Setting SP S300: ${e.message || e}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveSpS300Setting() {
  if (!requireAccess()) return;
  const state = currentProductionSpS300Setting;
  const content = document.getElementById('spS300SettingContent');
  if (!state || !content) {
    showMessage('Pilih unit Syringe Pump SP S300 terlebih dahulu.', 'error');
    return;
  }
  const checkedBy = String(currentSession.full_name || currentSession.username || '').trim();
  if (!checkedBy) {
    showMessage('Nama petugas tidak ditemukan pada sesi login. Silakan login ulang.', 'error');
    return;
  }
  const inputs = [...content.querySelectorAll('input[data-sp-s300-setting-check-key]')];
  const softwareVersion = String(content.querySelector('#spS300SettingSoftwareVersion')?.value || '').trim();
  if (inputs.length !== PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS.length
    || inputs.some(input => !input.checked) || !softwareVersion) {
    showMessage('Isi versi software dan lengkapi semua 13 checklist Software Setting sebelum menyimpan.', 'error');
    return;
  }

  const checks = {};
  inputs.forEach(input => {
    checks[input.getAttribute('data-sp-s300-setting-check-key')] = input.checked;
  });
  const checkedAt = nowIso();
  const saveButton = document.getElementById('btnSaveSpS300Setting');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const existing = state.settingRecord;
    const { error } = await sb.from('production_unit_setting')
      .upsert({
        req_id: state.reqId,
        sn_id: state.snId,
        sn_produksi: state.snProduksi,
        performed_by: String(existing.performed_by || checkedBy).trim(),
        sp_s300_setting_checks: { software_version: softwareVersion, checks },
        sp_s300_setting_checked_by: checkedBy,
        sp_s300_setting_checked_at: checkedAt,
        sp_s300_postproduction_qc_checks: {},
        sp_s300_postproduction_qc_checked_by: null,
        sp_s300_postproduction_qc_checked_at: null,
        updated_at: checkedAt
      }, { onConflict: 'sn_id' });
    if (error) {
      if (isMissingProductionUnitSettingTable(error)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingSpS300SettingColumns(error)) {
        throw new Error('Kolom Setting SP S300 belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingSpS300PostProductionQcColumns(error)) {
        throw new Error('Kolom QC Post Production SP S300 belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }

    const button = document.getElementById(`btnSpS300Setting_${state.snId}`);
    const qcButton = document.getElementById(`btnSpS300PostProductionQc_${state.snId}`);
    if (button) {
      const complete = isProductionSpS300SettingComplete({ software_version: softwareVersion, checks });
      button.dataset.spS300SettingSaved = String(complete);
      button.className = `${complete ? 'btn-success' : 'btn-primary'}`;
      button.innerHTML = `<i class="fas ${complete ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${complete ? ' (Selesai)' : ''}`;
    }
    if (qcButton) {
      qcButton.dataset.spS300PostproductionQcSaved = 'false';
      qcButton.className = 'btn-primary';
      qcButton.innerHTML = '<i class="fas fa-clipboard-check"></i> QC Post Production';
    }
    refreshLiveAssemblyActionAvailability(state.snId);
    showMessage(`Software Setting SP S300 ${state.snProduksi} berhasil disimpan.`);
    closeSpS300SettingModal();
  } catch (e) {
    console.error('[SP S300 Setting] save error:', e);
    showMessage(`Gagal menyimpan Setting SP S300: ${e.message || e}`, 'error');
  } finally {
    if (saveButton) saveButton.disabled = false;
    hideLoading();
  }
}

function closeSpS300SettingModal() {
  const modal = document.getElementById('spS300SettingModal');
  if (modal) modal.style.display = 'none';
  currentProductionSpS300Setting = null;
}

async function saveProductionUnitSetting() {
  if (!requireAccess()) return;
  const state = currentProductionUnitSetting;
  if (!state) return;
  const snId = String(state.container.querySelector('#productionSettingSnSelect')?.value || '');
  const unit = state.units.find(item => String(item.sn_id) === snId);
  const performedBy = (state.container.querySelector('#productionSettingOperator')?.value || '').trim();
  if (!unit) { showMessage('Pilih unit Patient Monitor terlebih dahulu.', 'error'); return; }
  if (!performedBy) { showMessage('Nama petugas wajib diisi.', 'error'); return; }

  const settingInputs = [...state.container.querySelectorAll('input[data-setting-group]')];
  if (state.settingType === 'factory' && settingInputs.some(input => !input.checked)) {
    showMessage('Lengkapi semua 5 checklist Factory Setting sebelum menyimpan.', 'error');
    return;
  }
  const patientMonitorSettingCount = PRODUCTION_UNIT_SETTING_CHECKS.software.length
    + PRODUCTION_UNIT_SETTING_CHECKS.parameter.length;
  if (state.settingType === 'patient-monitor'
    && (settingInputs.length !== patientMonitorSettingCount || settingInputs.some(input => !input.checked))) {
    showMessage(`Lengkapi semua ${patientMonitorSettingCount} checklist Setting Patient Monitor sebelum menyimpan.`, 'error');
    return;
  }
  const softwareChecks = {}, parameterChecks = {};
  settingInputs.forEach(input => {
    const group = input.getAttribute('data-setting-group');
    const key = input.getAttribute('data-setting-key');
    (group === 'parameter' ? parameterChecks : softwareChecks)[key] = input.checked;
  });
  const payload = {
    req_id: state.reqId,
    sn_id: snId,
    sn_produksi: unit.sn_produksi || '-',
    performed_by: performedBy,
    software_checks: softwareChecks,
    parameter_checks: parameterChecks,
    updated_at: nowIso(),
    ...(state.settingType === 'factory' ? {
      factory_qc_checks: {},
      factory_qc_checked_by: null,
      factory_qc_checked_at: null
    } : state.settingType === 'patient-monitor' ? {
      s12_qc_checks: {},
      s12_qc_checked_by: null,
      s12_qc_checked_at: null
    } : {})
  };

  showLoading();
  try {
    const { error } = await sb.from('production_unit_setting').upsert(payload, { onConflict: 'sn_id' });
    if (error) throw error;
    state.recordsBySn[snId] = payload;
    const settingComplete = isProductionUnitSettingComplete(payload, currentExecReq?.PRODUCT_NAME);
    const settingButton = document.getElementById(`btnSetting_${snId}`);
    const qcCheckButton = document.getElementById(`btnUnitQcCheck_${snId}`);
    const qcButton = document.getElementById(`btnQc_${snId}`);
    if (settingButton) {
      settingButton.dataset.settingSaved = String(settingComplete);
      settingButton.className = `${settingComplete ? 'btn-success' : 'btn-primary'}`;
      settingButton.innerHTML = `<i class="fas ${settingComplete ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${settingComplete ? ' (Selesai)' : ''}`;
    }
    if (qcCheckButton) {
      qcCheckButton.dataset.settingSaved = String(settingComplete);
      qcCheckButton.dataset.qcCheckSaved = 'false';
      qcCheckButton.className = 'btn-primary';
      const qcLabel = isPmS12ProductionChecklist(currentExecReq?.PRODUCT_NAME, currentExecReq?.MODEL)
        ? 'QC Post Production'
        : 'QC Check';
      qcCheckButton.innerHTML = `<i class="fas fa-clipboard-check"></i> ${qcLabel}`;
    }
    if (qcButton) qcButton.dataset.settingSaved = String(settingComplete);
    refreshProductionQcButtonAvailability(snId);
    showMessage(`Setting unit ${unit.sn_produksi || unit.unit_no} berhasil disimpan.`);
  } catch (e) {
    console.error('[Production unit setting] save error:', e);
    const message = isMissingProductionQcCheckColumns(e)
      ? 'Kolom QC Check belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.'
      : `Gagal menyimpan Setting Unit: ${e.message}`;
    showMessage(message, 'error');
  } finally { hideLoading(); }
}

function openProductionUnitSettingForSn(snId) {
  if (!requireAccess()) return;
  const settingButton = document.getElementById(`btnSetting_${snId}`);
  if (!settingButton || settingButton.disabled) return;
  const reqId = currentExecReq && currentExecReq.REQ_ID;
  const productName = currentExecReq && currentExecReq.PRODUCT_NAME;
  if (!reqId || (!String(productName || '').toUpperCase().includes('PATIENT MONITOR') && !isProductionEcgProduct(productName))) {
    showMessage('Setting hanya tersedia untuk unit Patient Monitor dan Electrocardiograph/ECG.', 'error');
    return;
  }

  const modal = document.getElementById('productionUnitSettingModal');
  const container = document.getElementById('productionUnitSettingModalContent');
  if (!modal || !container) {
    showMessage('Popup Setting Unit tidak ditemukan.', 'error');
    return;
  }

  modal.style.display = 'flex';
  container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Memuat Setting Unit...</div>`;
  Promise.resolve(renderDocProdSetting(reqId, container, snId)).then(() => {
    const snSelect = container.querySelector('#productionSettingSnSelect');
    if (!snSelect) return;
    const requestedSnId = String(snId);
    if (![...snSelect.options].some(option => option.value === requestedSnId)) {
      showMessage('SN unit tidak ditemukan pada daftar Setting.', 'error');
      return;
    }
    snSelect.value = requestedSnId;
    renderProductionUnitSettingForm();
  }).catch(e => {
    console.error('[Production unit setting] open error:', e);
    container.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat Setting Unit: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka Setting Unit: ${e.message}`, 'error');
  });
}

function closeProductionUnitSettingModal() {
  const modal = document.getElementById('productionUnitSettingModal');
  if (modal) modal.style.display = 'none';
  const container = document.getElementById('productionUnitSettingModalContent');
  if (currentProductionUnitSetting?.container === container) currentProductionUnitSetting = null;
}

function isMissingInfusionPumpSettingColumns(error) {
  const message = String(error?.message || error);
  return /infusion_pump_(checks|checked_by|checked_at).*(schema cache|does not exist|column)|column .*infusion_pump_(checks|checked_by|checked_at)/i.test(message);
}

function isMissingInfusionPumpPostProductionQcColumns(error) {
  const message = String(error?.message || error);
  return /infusion_pump_postproduction_qc_(checks|checked_by|checked_at).*(schema cache|does not exist|column)|column .*infusion_pump_postproduction_qc_(checks|checked_by|checked_at)/i.test(message);
}

function isMissingSpS300PostProductionQcColumns(error) {
  const message = String(error?.message || error);
  return /sp_s300_postproduction_qc_(checks|checked_by|checked_at).*(schema cache|does not exist|column)|column .*sp_s300_postproduction_qc_(checks|checked_by|checked_at)/i.test(message);
}

function isMissingSpS300SettingColumns(error) {
  const message = String(error?.message || error);
  return /sp_s300_setting_(checks|checked_by|checked_at).*(schema cache|does not exist|column)|column .*sp_s300_setting_(checks|checked_by|checked_at)/i.test(message);
}

async function openInfusionPumpSettingForSn(snId) {
  if (!requireAccess()) return;
  const settingButton = document.getElementById(`btnInfusionSetting_${snId}`);
  if (!settingButton || settingButton.disabled) return;
  const req = currentExecReq;
  if (!req || !isProductionInfusionPumpProduct(req.PRODUCT_NAME)) {
    showMessage('Checklist Setting ini hanya tersedia untuk Infusion Pump.', 'error');
    return;
  }
  const modal = document.getElementById('infusionPumpSettingModal');
  const content = document.getElementById('infusionPumpSettingContent');
  if (!modal || !content) {
    showMessage('Popup Setting Infusion Pump tidak ditemukan.', 'error');
    return;
  }

  currentProductionInfusionPumpSetting = null;
  modal.style.display = 'flex';
  content.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat checklist Infusion Pump...</div>';
  showLoading();
  try {
    const [{ data: unit, error: unitError }, { data: setting, error: settingError }] = await Promise.all([
      sb.from('production_serial_number').select('sn_id, req_id, sn_produksi, assembler_name').eq('sn_id', String(snId)).single(),
      sb.from('production_unit_setting')
        .select('infusion_pump_checks, infusion_pump_checked_by, infusion_pump_checked_at')
        .eq('sn_id', String(snId))
        .maybeSingle()
    ]);
    if (unitError) throw unitError;
    if (settingError) {
      if (isMissingProductionUnitSettingTable(settingError)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingInfusionPumpSettingColumns(settingError)) {
        throw new Error('Kolom checklist Infusion Pump belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw settingError;
    }

    const saved = parseProductionSettingChecks(setting?.infusion_pump_checks);
    const savedChecks = parseProductionSettingChecks(saved.checks);
    const renderItems = (items) => items.map(item => `
      <label style="display:flex;align-items:flex-start;gap:12px;padding:12px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:10px;font-size:0.83rem;color:#E2E8F0;line-height:1.5;">
        <input type="checkbox" data-infusion-check-key="${item.key}" ${savedChecks[item.key] === true ? 'checked' : ''} style="width:20px;height:20px;margin-top:2px;flex-shrink:0;" />
        <span><strong style="color:#F1F5F9;">${escapeHtml(item.label)}</strong><br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span></span>
      </label>`).join('');
    const operator = currentSession.full_name || currentSession.username || '';
    currentProductionInfusionPumpSetting = {
      snId: String(unit.sn_id),
      reqId: String(unit.req_id || req.REQ_ID),
      snProduksi: unit.sn_produksi || '-'
    };
    content.innerHTML = `
      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <strong>REQ:</strong> ${escapeHtml(unit.req_id || req.REQ_ID)} &nbsp; <strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(unit.sn_produksi || '-')}</span>
      </div>
      <div class="input-group" style="margin-bottom:1rem;">
        <label for="infusionPumpSettingOperator"><i class="fas fa-user-check"></i> PETUGAS SETTING</label>
        <input id="infusionPumpSettingOperator" type="text" value="${escapeHtml(operator)}" readonly aria-readonly="true" title="Otomatis mengikuti akun yang sedang login" />
      </div>
      <section style="margin-bottom:1rem;">
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Pemeriksaan Unit</h4>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_INFUSION_PUMP_HARDWARE_CHECKS)}</div>
      </section>
      <section>
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Software Setting</h4>
        <div class="input-group" style="margin-bottom:0.8rem;">
          <label for="infusionPumpSoftwareVersion">Versi Software Terpasang</label>
          <input id="infusionPumpSoftwareVersion" type="text" value="${escapeHtml(saved.software_version || '')}" placeholder="Isi Internal Version" />
        </div>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_INFUSION_PUMP_SOFTWARE_CHECKS)}</div>
      </section>
      <div class="input-group" style="margin-top:1rem;">
        <label for="infusionPumpSettingNotes">Catatan / Tindak Lanjut (opsional)</label>
        <textarea id="infusionPumpSettingNotes" rows="2" placeholder="Catat item yang belum sesuai atau perlu service">${escapeHtml(saved.notes || '')}</textarea>
      </div>
      <small style="display:block;color:#94A3B8;margin-top:0.7rem;">Checklist dapat disimpan bertahap. Request QC baru aktif jika semua item sesuai dan versi software diisi.</small>`;
  } catch (e) {
    console.error('[Infusion Pump Setting] open error:', e);
    content.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat checklist: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka Setting Infusion Pump: ${e.message || e}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveInfusionPumpSetting() {
  if (!requireAccess()) return;
  const state = currentProductionInfusionPumpSetting;
  const content = document.getElementById('infusionPumpSettingContent');
  if (!state || !content) {
    showMessage('Pilih unit Infusion Pump terlebih dahulu.', 'error');
    return;
  }
  const performedBy = String(currentSession.full_name || currentSession.username || '').trim();
  if (!performedBy) {
    showMessage('Nama petugas tidak ditemukan pada sesi login. Silakan login ulang.', 'error');
    return;
  }
  const checks = {};
  content.querySelectorAll('input[data-infusion-check-key]').forEach(input => {
    checks[input.getAttribute('data-infusion-check-key')] = input.checked;
  });
  const checkedAt = nowIso();
  const payload = {
    req_id: state.reqId,
    sn_id: state.snId,
    sn_produksi: state.snProduksi,
    performed_by: performedBy,
    infusion_pump_checks: {
      software_version: (content.querySelector('#infusionPumpSoftwareVersion')?.value || '').trim(),
      checks,
      notes: (content.querySelector('#infusionPumpSettingNotes')?.value || '').trim()
    },
    infusion_pump_checked_by: performedBy,
    infusion_pump_checked_at: checkedAt,
    infusion_pump_postproduction_qc_checks: {},
    infusion_pump_postproduction_qc_checked_by: null,
    infusion_pump_postproduction_qc_checked_at: null,
    updated_at: checkedAt
  };
  const saveButton = document.getElementById('btnSaveInfusionPumpSetting');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const { error } = await sb.from('production_unit_setting').upsert(payload, { onConflict: 'sn_id' });
    if (error) {
      if (isMissingProductionUnitSettingTable(error)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingInfusionPumpSettingColumns(error)) {
        throw new Error('Kolom checklist Infusion Pump belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingInfusionPumpPostProductionQcColumns(error)) {
        throw new Error('Kolom QC Post Production belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }
    const complete = isProductionInfusionPumpSettingComplete(payload.infusion_pump_checks);
    const settingButton = document.getElementById(`btnInfusionSetting_${state.snId}`);
    if (settingButton) {
      settingButton.dataset.infusionSettingSaved = String(complete);
      settingButton.className = `${complete ? 'btn-success' : 'btn-primary'} ${settingButton.disabled ? 'btn-disabled' : ''}`.trim();
      settingButton.innerHTML = `<i class="fas ${complete ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${complete ? ' (Selesai)' : ''}`;
    }
    const qcButton = document.getElementById(`btnQc_${state.snId}`);
    if (qcButton) {
      qcButton.dataset.infusionSettingSaved = String(complete);
      qcButton.dataset.infusionPostProductionQcSaved = 'false';
    }
    const postProductionQcButton = document.getElementById(`btnInfusionPostProductionQc_${state.snId}`);
    if (postProductionQcButton) {
      postProductionQcButton.disabled = false;
      postProductionQcButton.className = 'btn-primary';
      postProductionQcButton.dataset.infusionPostProductionQcSaved = 'false';
      postProductionQcButton.innerHTML = '<i class="fas fa-clipboard-check"></i> QC Post Production';
    }
    refreshProductionQcButtonAvailability(state.snId);
    showMessage(`Checklist Setting Infusion Pump ${state.snProduksi} berhasil disimpan.`);
    closeInfusionPumpSettingModal();
  } catch (e) {
    console.error('[Infusion Pump Setting] save error:', e);
    showMessage(`Gagal menyimpan Setting Infusion Pump: ${e.message || e}`, 'error');
  } finally {
    if (saveButton) saveButton.disabled = false;
    hideLoading();
  }
}

function closeInfusionPumpSettingModal() {
  const modal = document.getElementById('infusionPumpSettingModal');
  if (modal) modal.style.display = 'none';
  currentProductionInfusionPumpSetting = null;
}

async function openInfusionPumpPostProductionQcForSn(snId) {
  if (!requireAccess()) return;
  const qcButton = document.getElementById(`btnInfusionPostProductionQc_${snId}`);
  if (!qcButton || qcButton.disabled) return;
  const req = currentExecReq;
  if (!req || !isProductionInfusionPumpProduct(req.PRODUCT_NAME)) {
    showMessage('QC Post Production hanya tersedia untuk Infusion Pump.', 'error');
    return;
  }
  const modal = document.getElementById('infusionPumpPostProductionQcModal');
  const content = document.getElementById('infusionPumpPostProductionQcContent');
  if (!modal || !content) {
    showMessage('Popup QC Post Production Infusion Pump tidak ditemukan.', 'error');
    return;
  }

  currentProductionInfusionPumpPostProductionQc = null;
  modal.style.display = 'flex';
  content.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat checklist QC Post Production...</div>';
  const saveButton = document.getElementById('btnSaveInfusionPumpPostProductionQc');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const [{ data: unit, error: unitError }, { data: setting, error: settingError }] = await Promise.all([
      sb.from('production_serial_number').select('sn_id, req_id, sn_produksi').eq('sn_id', String(snId)).single(),
      sb.from('production_unit_setting')
        .select('sn_id, performed_by, software_checks, parameter_checks, infusion_pump_checks, infusion_pump_postproduction_qc_checks, infusion_pump_postproduction_qc_checked_by, infusion_pump_postproduction_qc_checked_at')
        .eq('sn_id', String(snId))
        .maybeSingle()
    ]);
    if (unitError) throw unitError;
    if (settingError) {
      if (isMissingProductionUnitSettingTable(settingError)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingInfusionPumpPostProductionQcColumns(settingError)) {
        throw new Error('Kolom QC Post Production belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw settingError;
    }
    const savedQc = parseProductionSettingChecks(setting?.infusion_pump_postproduction_qc_checks);
    const savedChecks = parseProductionSettingChecks(savedQc.checks);
    const renderItems = (items) => items.map((item, index) => `
      <label style="display:flex;align-items:flex-start;gap:12px;padding:12px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:10px;font-size:0.83rem;color:#E2E8F0;line-height:1.5;">
        <input type="checkbox" data-infusion-postproduction-check-key="${item.key}" ${savedChecks[item.key] === true ? 'checked' : ''} style="width:20px;height:20px;margin-top:2px;flex-shrink:0;" />
        <span><strong style="color:#F1F5F9;">${index + 1}. ${escapeHtml(item.label)}</strong><br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span></span>
      </label>`).join('');
    const operator = currentSession.full_name || currentSession.username || '';
    currentProductionInfusionPumpPostProductionQc = {
      snId: String(unit.sn_id),
      reqId: String(unit.req_id || req.REQ_ID),
      snProduksi: unit.sn_produksi || '-',
      settingRecord: setting || {}
    };
    content.innerHTML = `
      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <strong>REQ:</strong> ${escapeHtml(unit.req_id || req.REQ_ID)} &nbsp; <strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(unit.sn_produksi || '-')}</span>
      </div>
      <div class="input-group" style="margin-bottom:1rem;">
        <label for="infusionPumpPostProductionQcOperator"><i class="fas fa-user-check"></i> PETUGAS QC</label>
        <input id="infusionPumpPostProductionQcOperator" type="text" value="${escapeHtml(operator)}" readonly aria-readonly="true" title="Otomatis mengikuti akun yang sedang login" />
      </div>
      <section style="margin-bottom:1rem;">
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Hardware</h4>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_HARDWARE_CHECKS)}</div>
      </section>
      <section>
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Software</h4>
        <div class="input-group" style="margin-bottom:0.8rem;">
          <label for="infusionPumpPostProductionSoftwareVersion">Versi Software Terbaru</label>
          <input id="infusionPumpPostProductionSoftwareVersion" type="text" value="${escapeHtml(savedQc.software_version || '')}" placeholder="Isi Internal Version terbaru" />
        </div>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_SOFTWARE_CHECKS)}</div>
      </section>
      <small style="display:block;color:#94A3B8;margin-top:0.8rem;">Lengkapi semua checklist Hardware dan Software serta versi software sebelum menyimpan.</small>`;
    if (saveButton) saveButton.disabled = false;
  } catch (e) {
    console.error('[Infusion Pump QC Post Production] open error:', e);
    content.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat checklist: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka QC Post Production Infusion Pump: ${e.message || e}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveInfusionPumpPostProductionQc() {
  if (!requireAccess()) return;
  const state = currentProductionInfusionPumpPostProductionQc;
  const content = document.getElementById('infusionPumpPostProductionQcContent');
  if (!state || !content) {
    showMessage('Pilih unit Infusion Pump terlebih dahulu.', 'error');
    return;
  }
  const checkedBy = String(currentSession.full_name || currentSession.username || '').trim();
  if (!checkedBy) {
    showMessage('Nama petugas tidak ditemukan pada sesi login. Silakan login ulang.', 'error');
    return;
  }
  const inputs = [...content.querySelectorAll('input[data-infusion-postproduction-check-key]')];
  const allChecks = [
    ...PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_HARDWARE_CHECKS,
    ...PRODUCTION_INFUSION_PUMP_POSTPRODUCTION_SOFTWARE_CHECKS
  ];
  const softwareVersion = String(content.querySelector('#infusionPumpPostProductionSoftwareVersion')?.value || '').trim();
  if (inputs.length !== allChecks.length || inputs.some(input => !input.checked) || !softwareVersion) {
    showMessage(`Isi versi software dan lengkapi semua ${allChecks.length} checklist QC Post Production sebelum menyimpan.`, 'error');
    return;
  }

  const checks = {};
  inputs.forEach(input => {
    checks[input.getAttribute('data-infusion-postproduction-check-key')] = input.checked;
  });
  const checkedAt = nowIso();
  const saveButton = document.getElementById('btnSaveInfusionPumpPostProductionQc');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const existing = state.settingRecord;
    const { error } = await sb.from('production_unit_setting')
      .upsert({
        req_id: state.reqId,
        sn_id: state.snId,
        sn_produksi: state.snProduksi,
        performed_by: String(existing.performed_by || checkedBy).trim(),
        software_checks: parseProductionSettingChecks(existing.software_checks),
        parameter_checks: parseProductionSettingChecks(existing.parameter_checks),
        infusion_pump_checks: parseProductionSettingChecks(existing.infusion_pump_checks),
        infusion_pump_postproduction_qc_checks: { software_version: softwareVersion, checks },
        infusion_pump_postproduction_qc_checked_by: checkedBy,
        infusion_pump_postproduction_qc_checked_at: checkedAt,
        updated_at: checkedAt
      }, { onConflict: 'sn_id' });
    if (error) {
      if (isMissingProductionUnitSettingTable(error)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingInfusionPumpPostProductionQcColumns(error)) {
        throw new Error('Kolom QC Post Production belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }

    const button = document.getElementById(`btnInfusionPostProductionQc_${state.snId}`);
    if (button) {
      button.dataset.infusionPostProductionQcSaved = 'true';
      button.className = 'btn-success';
      button.innerHTML = '<i class="fas fa-check-double"></i> QC Post Production (Selesai)';
    }
    const qcButton = document.getElementById(`btnQc_${state.snId}`);
    if (qcButton) qcButton.dataset.infusionPostProductionQcSaved = 'true';
    refreshProductionQcButtonAvailability(state.snId);
    showMessage(`QC Post Production Infusion Pump ${state.snProduksi} berhasil disimpan.`);
    closeInfusionPumpPostProductionQcModal();
  } catch (e) {
    console.error('[Infusion Pump QC Post Production] save error:', e);
    showMessage(`Gagal menyimpan QC Post Production Infusion Pump: ${e.message || e}`, 'error');
  } finally {
    if (saveButton) saveButton.disabled = false;
    hideLoading();
  }
}

function closeInfusionPumpPostProductionQcModal() {
  const modal = document.getElementById('infusionPumpPostProductionQcModal');
  if (modal) modal.style.display = 'none';
  currentProductionInfusionPumpPostProductionQc = null;
}

async function openSpS300PostProductionQcForSn(snId) {
  if (!requireAccess()) return;
  const qcButton = document.getElementById(`btnSpS300PostProductionQc_${snId}`);
  if (!qcButton || qcButton.disabled) return;
  const req = currentExecReq;
  if (!req || !isProductionSpS300PostProductionQc(req.PRODUCT_NAME, req.MODEL)) {
    showMessage('QC Post Production ini hanya tersedia untuk Syringe Pump SP S300 Pro/ADT.', 'error');
    return;
  }
  const modal = document.getElementById('spS300PostProductionQcModal');
  const content = document.getElementById('spS300PostProductionQcContent');
  if (!modal || !content) {
    showMessage('Popup QC Post Production Syringe Pump SP S300 tidak ditemukan.', 'error');
    return;
  }

  currentProductionSpS300PostProductionQc = null;
  modal.style.display = 'flex';
  content.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat checklist QC Post Production...</div>';
  const saveButton = document.getElementById('btnSaveSpS300PostProductionQc');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const [{ data: unit, error: unitError }, { data: setting, error: settingError }] = await Promise.all([
      sb.from('production_serial_number').select('sn_id, req_id, sn_produksi').eq('sn_id', String(snId)).single(),
      sb.from('production_unit_setting')
        .select('sn_id, performed_by, sp_s300_postproduction_qc_checks, sp_s300_postproduction_qc_checked_by, sp_s300_postproduction_qc_checked_at')
        .eq('sn_id', String(snId))
        .maybeSingle()
    ]);
    if (unitError) throw unitError;
    if (settingError) {
      if (isMissingProductionUnitSettingTable(settingError)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingSpS300PostProductionQcColumns(settingError)) {
        throw new Error('Kolom QC Post Production SP S300 belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw settingError;
    }

    const savedQc = parseProductionSettingChecks(setting?.sp_s300_postproduction_qc_checks);
    const savedChecks = parseProductionSettingChecks(savedQc.checks);
    const renderItems = (items) => items.map((item, index) => `
      <label style="display:flex;align-items:flex-start;gap:12px;padding:12px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:10px;font-size:0.83rem;color:#E2E8F0;line-height:1.5;">
        <input type="checkbox" data-sp-s300-postproduction-check-key="${item.key}" ${savedChecks[item.key] === true ? 'checked' : ''} style="width:20px;height:20px;margin-top:2px;flex-shrink:0;" />
        <span><strong style="color:#F1F5F9;">${index + 1}. ${escapeHtml(item.label)}</strong><br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span></span>
      </label>`).join('');
    const operator = currentSession.full_name || currentSession.username || '';
    currentProductionSpS300PostProductionQc = {
      snId: String(unit.sn_id),
      reqId: String(unit.req_id || req.REQ_ID),
      snProduksi: unit.sn_produksi || '-',
      settingRecord: setting || {}
    };
    content.innerHTML = `
      <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
        <strong>REQ:</strong> ${escapeHtml(unit.req_id || req.REQ_ID)} &nbsp; <strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(unit.sn_produksi || '-')}</span>
      </div>
      <div class="input-group" style="margin-bottom:1rem;">
        <label for="spS300PostProductionQcOperator"><i class="fas fa-user-check"></i> PETUGAS QC</label>
        <input id="spS300PostProductionQcOperator" type="text" value="${escapeHtml(operator)}" readonly aria-readonly="true" title="Otomatis mengikuti akun yang sedang login" />
      </div>
      <section style="margin-bottom:1rem;">
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Hardware</h4>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_SP_S300_POSTPRODUCTION_HARDWARE_CHECKS)}</div>
      </section>
      <section>
        <h4 style="color:#6EE7B7;margin:0 0 0.7rem;">Software</h4>
        <div class="input-group" style="margin-bottom:0.8rem;">
          <label for="spS300PostProductionSoftwareVersion">Versi Software Terbaru</label>
          <input id="spS300PostProductionSoftwareVersion" type="text" value="${escapeHtml(savedQc.software_version || '')}" placeholder="Isi Internal Version terbaru" />
        </div>
        <div style="display:grid;gap:8px;">${renderItems(PRODUCTION_SP_S300_POSTPRODUCTION_SOFTWARE_CHECKS)}</div>
      </section>
      <small style="display:block;color:#94A3B8;margin-top:0.8rem;">Lengkapi versi software dan seluruh checklist Hardware serta Software sebelum menyimpan.</small>`;
    if (saveButton) saveButton.disabled = false;
  } catch (e) {
    console.error('[SP S300 QC Post Production] open error:', e);
    content.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat checklist: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka QC Post Production SP S300: ${e.message || e}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveSpS300PostProductionQc() {
  if (!requireAccess()) return;
  const state = currentProductionSpS300PostProductionQc;
  const content = document.getElementById('spS300PostProductionQcContent');
  if (!state || !content) {
    showMessage('Pilih unit Syringe Pump SP S300 terlebih dahulu.', 'error');
    return;
  }
  const checkedBy = String(currentSession.full_name || currentSession.username || '').trim();
  if (!checkedBy) {
    showMessage('Nama petugas tidak ditemukan pada sesi login. Silakan login ulang.', 'error');
    return;
  }
  const inputs = [...content.querySelectorAll('input[data-sp-s300-postproduction-check-key]')];
  const allChecks = [
    ...PRODUCTION_SP_S300_POSTPRODUCTION_HARDWARE_CHECKS,
    ...PRODUCTION_SP_S300_POSTPRODUCTION_SOFTWARE_CHECKS
  ];
  const softwareVersion = String(content.querySelector('#spS300PostProductionSoftwareVersion')?.value || '').trim();
  if (inputs.length !== allChecks.length || inputs.some(input => !input.checked) || !softwareVersion) {
    showMessage(`Isi versi software dan lengkapi semua ${allChecks.length} checklist QC Post Production sebelum menyimpan.`, 'error');
    return;
  }

  const checks = {};
  inputs.forEach(input => {
    checks[input.getAttribute('data-sp-s300-postproduction-check-key')] = input.checked;
  });
  const checkedAt = nowIso();
  const saveButton = document.getElementById('btnSaveSpS300PostProductionQc');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const existing = state.settingRecord;
    const { error } = await sb.from('production_unit_setting')
      .upsert({
        req_id: state.reqId,
        sn_id: state.snId,
        sn_produksi: state.snProduksi,
        performed_by: String(existing.performed_by || checkedBy).trim(),
        sp_s300_postproduction_qc_checks: { software_version: softwareVersion, checks },
        sp_s300_postproduction_qc_checked_by: checkedBy,
        sp_s300_postproduction_qc_checked_at: checkedAt,
        updated_at: checkedAt
      }, { onConflict: 'sn_id' });
    if (error) {
      if (isMissingProductionUnitSettingTable(error)) {
        throw new Error('Tabel Setting unit belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingSpS300PostProductionQcColumns(error)) {
        throw new Error('Kolom QC Post Production SP S300 belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }

    const button = document.getElementById(`btnSpS300PostProductionQc_${state.snId}`);
    if (button) {
      button.dataset.spS300PostproductionQcSaved = 'true';
      button.className = 'btn-success';
      button.innerHTML = '<i class="fas fa-check-double"></i> QC Post Production (Selesai)';
    }
    refreshLiveAssemblyActionAvailability(state.snId);
    showMessage(`QC Post Production SP S300 ${state.snProduksi} berhasil disimpan.`);
    closeSpS300PostProductionQcModal();
  } catch (e) {
    console.error('[SP S300 QC Post Production] save error:', e);
    showMessage(`Gagal menyimpan QC Post Production SP S300: ${e.message || e}`, 'error');
  } finally {
    if (saveButton) saveButton.disabled = false;
    hideLoading();
  }
}

function closeSpS300PostProductionQcModal() {
  const modal = document.getElementById('spS300PostProductionQcModal');
  if (modal) modal.style.display = 'none';
  currentProductionSpS300PostProductionQc = null;
}

function renderProductionUnitQcCheck(record) {
  const content = document.getElementById('productionUnitQcCheckContent');
  const state = currentProductionUnitQcCheck;
  if (!content || !state) return;
  const config = state.config;
  const savedChecks = parseProductionSettingChecks(record[config.checksColumn]);
  const checker = record[config.checkerColumn] || currentSession.full_name || currentSession.username || '';
  const items = config.checks.map((item, index) => `
    <label style="display:flex;align-items:flex-start;gap:12px;padding:14px;background:rgba(15,23,42,0.65);border:1px solid #334155;border-radius:10px;font-size:0.9rem;color:#E2E8F0;line-height:1.5;">
      <input type="checkbox" data-unit-qc-key="${item.key}" ${savedChecks[item.key] === true ? 'checked' : ''} style="width:20px;height:20px;margin-top:2px;flex-shrink:0;" />
      <span><strong style="color:#F1F5F9;">${index + 1}. ${escapeHtml(item.label)}</strong><br/><span style="color:#94A3B8;">${escapeHtml(item.description)}</span></span>
    </label>`).join('');
  content.innerHTML = `
    <div style="background:rgba(30,58,138,0.25);border:1px solid #3B82F6;padding:0.8rem;border-radius:10px;margin-bottom:1rem;font-size:0.85rem;">
      <strong>SN Produksi:</strong> ${escapeHtml(state.snProduksi || '-')}
    </div>
    <div class="input-group" style="margin-bottom:1rem;">
      <label for="productionUnitQcChecker"><i class="fas fa-user-check"></i> PETUGAS QC CHECK</label>
      <input id="productionUnitQcChecker" type="text" value="${escapeHtml(checker)}" placeholder="Nama petugas QC Check" />
    </div>
    <div style="display:grid;gap:10px;">${items}</div>`;
  const saveButton = document.getElementById('btnSaveProductionUnitQcCheck');
  if (saveButton) saveButton.disabled = false;
}

async function openProductionUnitQcCheckForSn(snId) {
  if (!requireAccess()) return;
  const qcCheckButton = document.getElementById(`btnUnitQcCheck_${snId}`);
  if (!qcCheckButton || qcCheckButton.disabled) return;
  const reqId = currentExecReq && currentExecReq.REQ_ID;
  const productName = currentExecReq && currentExecReq.PRODUCT_NAME;
  const modelType = currentExecReq && currentExecReq.MODEL;
  const isPmS12 = isPmS12ProductionChecklist(productName, modelType);
  const qcLabel = isPmS12 ? 'QC Post Production' : 'QC Check';
  const config = getProductionUnitQcCheckConfig(productName);
  if (!reqId || !config) {
    showMessage('QC Check hanya tersedia untuk Patient Monitor dan Electrocardiograph/ECG.', 'error');
    return;
  }
  const modal = document.getElementById('productionUnitQcCheckModal');
  const content = document.getElementById('productionUnitQcCheckContent');
  if (!modal || !content) {
    showMessage('Popup QC Check tidak ditemukan.', 'error');
    return;
  }

  currentProductionUnitQcCheck = null;
  modal.style.display = 'flex';
  document.getElementById('productionUnitQcCheckModalTitle').textContent = config.title;
  content.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat checklist QC...</div>';
  const saveButton = document.getElementById('btnSaveProductionUnitQcCheck');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const { data: record, error } = await sb.from('production_unit_setting')
      .select('sn_id, req_id, sn_produksi, software_checks, factory_qc_checks, factory_qc_checked_by, factory_qc_checked_at, s12_qc_checks, s12_qc_checked_by, s12_qc_checked_at')
      .eq('sn_id', String(snId))
      .maybeSingle();
    if (error) {
      if (isMissingProductionUnitSettingTable(error)) {
        throw new Error('Tabel Setting belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.');
      }
      if (isMissingProductionQcCheckColumns(error)) {
        throw new Error('Kolom QC Check belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }
    if (!record) {
      throw new Error('Simpan Setting unit ini terlebih dahulu sebelum melakukan QC Check.');
    }
    if (config.productType === 'ECG'
      && !areProductionSettingChecksComplete(record.software_checks, PRODUCTION_ECG_FACTORY_SETTING_CHECKS)) {
      throw new Error('Lengkapi dan simpan semua Factory Setting terlebih dahulu.');
    }

    currentProductionUnitQcCheck = {
      snId: String(snId),
      reqId: String(reqId),
      snProduksi: record.sn_produksi || '-',
      config,
      record
    };
    renderProductionUnitQcCheck(record);
  } catch (e) {
    console.error('[Production unit QC Check] open error:', e);
    content.innerHTML = `<div class="text-center" style="padding:1.5rem;color:#FCA5A5;">Gagal memuat QC Check: ${escapeHtml(e.message || e)}</div>`;
    showMessage(`Gagal membuka QC Check: ${e.message || e}`, 'error');
  } finally {
    hideLoading();
  }
}

async function saveProductionUnitQcCheck() {
  if (!requireAccess()) return;
  const state = currentProductionUnitQcCheck;
  if (!state) {
    showMessage('Pilih unit untuk QC Check terlebih dahulu.', 'error');
    return;
  }
  const content = document.getElementById('productionUnitQcCheckContent');
  const checker = (content?.querySelector('#productionUnitQcChecker')?.value || '').trim();
  const inputs = [...(content?.querySelectorAll('input[data-unit-qc-key]') || [])];
  if (!checker) {
    showMessage('Nama petugas QC Check wajib diisi.', 'error');
    return;
  }
  if (inputs.length !== state.config.checks.length || inputs.some(input => !input.checked)) {
    showMessage(`Lengkapi semua ${state.config.checks.length} checklist ${state.config.productType} sebelum menyimpan.`, 'error');
    return;
  }

  const qcChecks = {};
  inputs.forEach(input => { qcChecks[input.getAttribute('data-unit-qc-key')] = input.checked; });
  const checkedAt = nowIso();
  const saveButton = document.getElementById('btnSaveProductionUnitQcCheck');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const payload = {
      [state.config.checksColumn]: qcChecks,
      [state.config.checkerColumn]: checker,
      [state.config.checkedAtColumn]: checkedAt,
      updated_at: checkedAt
    };
    const { error } = await sb.from('production_unit_setting').update(payload).eq('sn_id', state.snId);
    if (error) {
      if (isMissingProductionQcCheckColumns(error)) {
        throw new Error('Kolom QC Check belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
      }
      throw error;
    }

    state.record[state.config.checksColumn] = qcChecks;
    state.record[state.config.checkerColumn] = checker;
    state.record[state.config.checkedAtColumn] = checkedAt;
    const qcCheckButton = document.getElementById(`btnUnitQcCheck_${state.snId}`);
    if (qcCheckButton) {
      qcCheckButton.disabled = false;
      qcCheckButton.className = 'btn-success';
      qcCheckButton.dataset.qcCheckSaved = 'true';
      const qcLabel = isPmS12ProductionChecklist(currentExecReq?.PRODUCT_NAME, currentExecReq?.MODEL)
        ? 'QC Post Production'
        : 'QC Check';
      qcCheckButton.innerHTML = `<i class="fas fa-check-double"></i> ${qcLabel} (Selesai)`;
    }
    const requestQcButton = document.getElementById(`btnQc_${state.snId}`);
    if (requestQcButton) requestQcButton.dataset.qcCheckSaved = 'true';
    refreshProductionQcButtonAvailability(state.snId);
    showMessage(`QC Check unit ${state.snProduksi} berhasil disimpan.`);
    closeProductionUnitQcCheckModal();
  } catch (e) {
    console.error('[Production unit QC Check] save error:', e);
    showMessage(`Gagal menyimpan QC Check: ${e.message || e}`, 'error');
  } finally {
    if (saveButton && currentProductionUnitQcCheck) saveButton.disabled = false;
    hideLoading();
  }
}

function closeProductionUnitQcCheckModal() {
  const modal = document.getElementById('productionUnitQcCheckModal');
  if (modal) modal.style.display = 'none';
  currentProductionUnitQcCheck = null;
}

async function renderDocProdHasil(reqId, container) {
  const { data: fgs, error } = await sb.from('production_finish_good').select('*').eq('req_id', reqId).order('created_at', { ascending: false });
  if (error) throw error;
  if (!fgs || fgs.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada Hasil Produksi untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-box-open"></i> Hasil Produksi (Finish Good) — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>NO</th><th>SN PRODUKSI</th><th>SN CUSTOMER</th><th>PRODUCT</th><th>MODEL</th><th>LOKASI</th><th>STATUS</th><th>QC CONFIRMED</th>
  </tr></thead><tbody>`;
  fgs.forEach((fg, idx) => {
    const statusBadge = fg.status === 'READY' ? '<span style="color:#F59E0B;">⏳ READY</span>' :
                        fg.status === 'SENT' ? '<span style="color:#93C5FD;">📤 SENT</span>' :
                        fg.status === 'RECEIVED' ? '<span style="color:#10B981;">✅ RECEIVED</span>' :
                        `<span class="badge-status">${fg.status}</span>`;
    const confirmedAt = fg.qc_confirmed_at ? new Date(fg.qc_confirmed_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    html += `<tr>
      <td style="text-align:center;">${idx + 1}</td>
      <td><strong style="color:#6EE7B7;">${escapeHtml(fg.sn_produksi) || '-'}</strong></td>
      <td>${escapeHtml(fg.sn_customer) || '-'}</td>
      <td>${escapeHtml(fg.product_name) || '-'}</td>
      <td>${escapeHtml(fg.model) || '-'}</td>
      <td>${escapeHtml(fg.location) || '-'}</td>
      <td>${statusBadge}</td>
      <td style="font-size:0.7rem;">${confirmedAt}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

async function renderDocProdTtd(reqId, container) {
  const { data: fgs, error } = await sb.from('production_finish_good').select('*').eq('req_id', reqId).in('status', ['SENT', 'RECEIVED']).order('sent_at', { ascending: false });
  if (error) throw error;
  if (!fgs || fgs.length === 0) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:2rem;">Belum ada FG yang dikirim ke gudang untuk REQ ${reqId}.</div>`;
    return;
  }
  let html = `<h5 style="color:#A5F3FC;margin-bottom:0.8rem;"><i class="fas fa-signature"></i> Tanda Terima Produksi — ${reqId}</h5>`;
  html += `<div class="service-table-container"><table class="service-table"><thead><tr>
    <th>SN PRODUKSI</th><th>SN CUSTOMER</th><th>PRODUCT</th><th>MODEL</th><th>DIKIRIM OLEH</th><th>TANGGAL KIRIM</th><th>STATUS</th><th>DITERIMA OLEH</th><th>TANGGAL TERIMA</th>
  </tr></thead><tbody>`;
  fgs.forEach(fg => {
    const sentAt = fg.sent_at ? new Date(fg.sent_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    const recvAt = fg.received_at ? new Date(fg.received_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    const statusBadge = fg.status === 'SENT' ? '<span style="color:#93C5FD;">📤 SENT</span>' : '<span style="color:#10B981;">✅ RECEIVED</span>';
    html += `<tr>
      <td><strong style="color:#6EE7B7;">${escapeHtml(fg.sn_produksi) || '-'}</strong></td>
      <td>${escapeHtml(fg.sn_customer) || '-'}</td>
      <td>${escapeHtml(fg.product_name) || '-'}</td>
      <td>${escapeHtml(fg.model) || '-'}</td>
      <td>${escapeHtml(fg.sent_by) || '-'}</td>
      <td style="font-size:0.7rem;">${sentAt}</td>
      <td>${statusBadge}</td>
      <td>${escapeHtml(fg.received_by) || '-'}</td>
      <td style="font-size:0.7rem;">${recvAt}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;
  container.innerHTML = html;
}

// [V20-6] IPC loader dari Documentation context
function docLoadIpcFromContext() {
  const reqId = document.getElementById('docProductionReqSelect')?.value;
  if (!reqId) {
    if (typeof showMessage === 'function') showMessage('Pilih NO PO / REQ ID terlebih dahulu!', 'error');
    return;
  }

  let ipcReqSel = document.getElementById('ipcReqSelect');
  if (!ipcReqSel) {
    ipcReqSel = document.createElement('select');
    ipcReqSel.id = 'ipcReqSelect';
    ipcReqSel.style.display = 'none';
    document.body.appendChild(ipcReqSel);
  }
  ipcReqSel.innerHTML = `<option value="${reqId}" selected>${reqId}</option>`;
  ipcReqSel.value = reqId;

  if (typeof loadIpcReport === 'function') {
    loadIpcReport();
  }
}

// ================================================================
// MASTER DATA
// ================================================================
async function fetchMasterDataForPJT() {
  try {
    const [m, p] = await Promise.all([
      sb.from('master_manufacturer').select('*').eq('status', 'Aktif'),
      sb.from('master_product').select('*')
    ]);
    if (m.error) throw new Error(m.error.message);
    if (p.error) throw new Error(p.error.message);

    masterManufList = (m.data || []).map(r => ({
      MANUFACTURER_ID: r.manufacturer_id, MANUFACTURER_NAME: r.manufacturer_name,
      COUNTRY_TYPE: r.country_type, COUNTRY: r.country, STATUS: r.status
    }));
    masterProductList = (p.data || []).map(r => ({
      PRODUCT_ID: r.product_id, MANUFACTURER_ID: r.manufacturer_id,
      PRODUCT_NAME: r.product_name, MODEL: r.model, STATUS: r.status
    }));
    populatePJTManufacturerDropdown();
  } catch (err) {
    console.error("Gagal memuat Master Data:", err);
    showMessage("Gagal memuat Master Data: " + err.message, "error");
  }
}

async function fetchMasterBOMData() {
  try {
    const [b, bd] = await Promise.all([
      sb.from('master_bom').select('*').in('status', ['ACTIVE', 'Aktif']),
      sb.from('master_bom_detail').select('*')
    ]);
    if (b.error) throw new Error(b.error.message);
    if (bd.error) throw new Error(bd.error.message);

    cacheMasterBOM = (b.data || []).map(r => ({
      BOM_ID: r.bom_id, MANUFACTURER_NAME: r.manufacturer_name, PRODUCT_NAME: r.product_name,
      MODEL: r.model, CATEGORY: r.category, PARENT_ITEM_CODE: r.parent_item_code,
      PARENT_ITEM_NAME: r.parent_item_name, REVISION: r.revision, STATUS: r.status
    }));
    cacheMasterBomDetail = (bd.data || []).map(r => ({
      BOM_DETAIL_ID: r.bom_detail_id, BOM_ID: r.bom_id,
      PARENT_ITEM_CODE: r.parent_item_code, PARENT_ITEM_NAME: r.parent_item_name,
      BOM_LEVEL: r.bom_level, COMPONENT_ITEM_CODE: r.component_item_code,
      COMPONENT_ITEM_NAME: r.component_item_name, QTY: Number(r.qty || 1), UNIT: r.unit
    }));
  } catch (e) { console.error('fetchMasterBOMData error:', e); }
}

function populatePJTManufacturerDropdown() {
  const manufSel = document.getElementById('pjtManufName');
  if (!manufSel) return;
  manufSel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  masterManufList.forEach(m => {
    if (m.MANUFACTURER_NAME) manufSel.appendChild(new Option(m.MANUFACTURER_NAME, m.MANUFACTURER_ID));
  });
}

function filterPJTProductDropdown() {
  const manufId = document.getElementById('pjtManufName').value;
  const prodSel = document.getElementById('pjtProductName');
  if (!prodSel) return;
  prodSel.innerHTML = '<option value="">-- Pilih Product & Model --</option>';
  if (!manufId) return;
  masterProductList
    .filter(p => String(p.MANUFACTURER_ID) === String(manufId) && (p.STATUS || 'Aktif') === 'Aktif')
    .forEach(p => {
      const display = p.MODEL ? `${p.PRODUCT_NAME} (${p.MODEL})` : p.PRODUCT_NAME;
      prodSel.appendChild(new Option(display, display));
    });
}

// ================================================================
// DATA LAYER — production requests
// ================================================================
async function sbGetProductionRequests() {
  const [rq, st, es, mr, prp] = await Promise.all([
    sb.from('production_request').select('*').order('created_date', { ascending: false }),
    sb.from('production_status').select('*'),
    sb.from('production_estimation').select('*'),
    sb.from('production_material_request').select('req_id, prp_id, req_type, status, qty_requested, qty_available, checked_at'),
    sb.from('production_prp').select('prp_id, req_id, prp_code, product_name, model_type')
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
    const requestPrpIds = new Set(materialRequests
      .filter(m => String(m.req_id || '').trim() === reqId)
      .map(m => String(m.prp_id || '').trim())
      .filter(Boolean));
    const matchedPrps = prps.filter(p =>
      String(p.REQ_ID || '').trim() === reqId || requestPrpIds.has(String(p.PRP_ID || '').trim())
    );
    const prpCodes = matchedPrps
      .map(p => p.PRP_CODE || p.PRP_ID)
      .filter(Boolean);
    const prpProducts = [...new Set(matchedPrps.map(p => String(p.PRODUCT_NAME || '').trim()).filter(Boolean))];
    const models = [...new Set(matchedPrps.map(p => String(p.MODEL_TYPE || '').trim()).filter(Boolean))];
    const requestProduct = String(r.PRODUCT_NAME || '').trim();

    return {
      REQ_ID: r.REQ_ID || '', PROJECT_NAME: r.PROJECT_NAME || '', COMPANY_NAME: r.COMPANY_NAME || '',
      MANUFACTURER_NAME: r.MANUFACTURER_NAME || '',
      PRODUCT_NAME: requestProduct && requestProduct !== '-' ? requestProduct : (prpProducts[0] || ''),
      MODEL: models.join(' / '),
      PRP_CODE: prpCodes.join(', ') || '-',
      QTY: Number(r.QTY || 0), DELIVERY_TARGET: r.DELIVERY_TARGET || '', NOTES: r.NOTES || '',
      STATUS: r.STATUS || 'Pending Review',
      MATERIAL_STATUS: deriveProductionMaterialStatus(reqId, materialRequests),
      IMPORT_ESTIMATED_DATE: matchedStat ? (matchedStat.EST_IMPORT_ARRIVAL || '-') : '-',
      REAL_IMPORT_ARRIVAL: matchedStat ? (matchedStat.REAL_IMPORT_ARRIVAL || '-') : '-',
      TIME_PREPROD_MIN: matchedEst ? Number(matchedEst.TIME_PREPROD_MIN || 0) : 0,
      TIME_ASSEMBLY_MIN: matchedEst ? Number(matchedEst.TIME_ASSEMBLY_MIN || 0) : 0,
      TIME_SETTING_MIN: matchedEst ? Number(matchedEst.TIME_SETTING_MIN || 0) : 0,
      TIME_QC_MIN: matchedEst ? Number(matchedEst.TIME_QC_MIN || 0) : 0,
      TIME_CALIB_MIN: matchedEst ? Number(matchedEst.TIME_CALIB_MIN || 0) : 0,
      TIME_FINISHING_MIN: matchedEst ? Number(matchedEst.TIME_FINISHING_MIN || 0) : 0,
      TIME_PACKAGING_MIN: matchedEst ? Number(matchedEst.TIME_PACKAGING_MIN || 0) : 0,
      OPERATOR_PREPROD: matchedEst ? Number(matchedEst.OPERATOR_PREPROD || 1) : 1,
      OPERATOR_ASSEMBLY: matchedEst ? Number(matchedEst.OPERATOR_ASSEMBLY || 1) : 1,
      OPERATOR_SETTING: matchedEst ? Number(matchedEst.OPERATOR_SETTING || 1) : 1,
      OPERATOR_QC: matchedEst ? Number(matchedEst.OPERATOR_QC || 1) : 1,
      OPERATOR_CALIB: matchedEst ? Number(matchedEst.OPERATOR_CALIB || 1) : 1,
      OPERATOR_FINISHING: matchedEst ? Number(matchedEst.OPERATOR_FINISHING || 1) : 1,
      OPERATOR_PACKAGING: matchedEst ? Number(matchedEst.OPERATOR_PACKAGING || 1) : 1,
      EFFECTIVE_MIN_PER_UNIT: matchedEst ? Number(matchedEst.EFFECTIVE_MIN_PER_UNIT || 0) : 0,
      OVERTIME_MIN_PER_DAY: matchedEst ? Number(matchedEst.OVERTIME_MIN_PER_DAY || 0) : 0,
      WORK_SCHEDULE: matchedEst ? matchedEst.WORK_SCHEDULE : null,
      ESTIMATED_FINISH_DATE: matchedEst ? matchedEst.ESTIMATED_FINISH_DATE : null,
      TOTAL_DURATION_MIN: matchedEst ? Number(matchedEst.TOTAL_DURATION_MIN || 0) : 0,
      TOTAL_DURATION_HOURS: matchedEst ? Number(matchedEst.TOTAL_DURATION_HOURS || 0) : 0,
      ESTIMATED_WORKING_DAYS: matchedEst ? Number(matchedEst.ESTIMATED_WORKING_DAYS || 0) : 0
    };
  });
}

// ================================================================
// TAB REQUEST PRODUCTION (PJT)
// ================================================================
async function handleSaveRequestPJT(event) {
  event.preventDefault();
  if (!requireAccess()) return;

  showLoading();
  try {
    const manufIdSelected = document.getElementById('pjtManufName').value;
    const manufObj = masterManufList.find(m => m.MANUFACTURER_ID === manufIdSelected);
    const manufName = manufObj ? manufObj.MANUFACTURER_NAME : manufIdSelected;

    const payload = {
      project_name: document.getElementById('pjtProjectName').value,
      company_name: document.getElementById('pjtCompanyName').value,
      manufacturer_name: manufName,
      product_name: document.getElementById('pjtProductName').value,
      qty: Number(document.getElementById('pjtQty').value || 0),
      delivery_target: document.getElementById('pjtDeliveryDate').value,
      notes: document.getElementById('pjtNotes').value,
      status: 'Pending Review Manager',
      created_by: currentSession.username || 'PJT_SALES'
    };

    const ins = await sb.from('production_request').insert(payload).select('req_id').single();
    if (ins.error) throw new Error(ins.error.message);
    const newReqId = ins.data.req_id;

    const insStat = await sb.from('production_status').insert({ req_id: newReqId, material_status: 'PENDING_CHECK' });
    if (insStat.error) throw new Error(insStat.error.message);

    showMessage(`Request Production ${newReqId} berhasil disimpan!`);
    document.getElementById('pjtProjectName').value = '';
    document.getElementById('pjtCompanyName').value = '';
    document.getElementById('pjtNotes').value = '';
    await loadAllProductionData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// ESTIMASI 7 TAHAP
// ================================================================
const ESTIMATION_WEEKDAYS = [
  { index: 1, label: 'Senin', inputId: 'estOvertimeMon' },
  { index: 2, label: 'Selasa', inputId: 'estOvertimeTue' },
  { index: 3, label: 'Rabu', inputId: 'estOvertimeWed' },
  { index: 4, label: 'Kamis', inputId: 'estOvertimeThu' },
  { index: 5, label: 'Jumat', inputId: 'estOvertimeFri' },
  { index: 6, label: 'Sabtu', inputId: 'estOvertimeSat' },
  { index: 0, label: 'Minggu', inputId: 'estOvertimeSun' }
];
const ESTIMATION_NORMAL_MINUTES_PER_DAY = 480;

function getLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getEstimationScheduleFromForm() {
  const overtimeMinutesByWeekday = Array(7).fill(0);
  ESTIMATION_WEEKDAYS.forEach(day => {
    const value = Number(document.getElementById(day.inputId).value);
    if (!Number.isInteger(value) || value < 0 || value > 1440) {
      throw new Error(`Lembur hari ${day.label} harus berupa bilangan bulat 0–1440 menit.`);
    }
    overtimeMinutesByWeekday[day.index] = value;
  });

  const startDate = document.getElementById('estStartDate').value;
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new Error('Tanggal mulai produksi wajib diisi.');
  }
  const parsedStartDate = new Date(`${startDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedStartDate.getTime()) || parsedStartDate.toISOString().slice(0, 10) !== startDate) {
    throw new Error('Tanggal mulai produksi tidak valid.');
  }

  return { start_date: startDate, overtime_minutes_by_weekday: overtimeMinutesByWeekday };
}

function calculateScheduledProductionDuration(totalMinutes, schedule) {
  if (!Number.isFinite(totalMinutes) || totalMinutes < 0) {
    throw new Error('Total durasi produksi tidak valid.');
  }
  const finishDate = new Date(`${schedule.start_date}T00:00:00.000Z`);
  const overtime = schedule.overtime_minutes_by_weekday;
  if (Number.isNaN(finishDate.getTime()) || !Array.isArray(overtime) || overtime.length !== 7) {
    throw new Error('Jadwal produksi tidak valid.');
  }
  if (overtime.some(minutes => !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) {
    throw new Error('Jadwal lembur harus berupa bilangan bulat 0–1440 menit per hari.');
  }

  let remainingMinutes = totalMinutes;
  let productionDays = 0;
  let daysElapsed = 0;
  while (remainingMinutes > 0) {
    if (daysElapsed >= 36500) {
      throw new Error('Estimasi melebihi 100 tahun. Periksa durasi tahapan atau jumlah unit.');
    }
    const dailyCapacity = ESTIMATION_NORMAL_MINUTES_PER_DAY + overtime[finishDate.getUTCDay()];
    const minutesWorked = Math.min(remainingMinutes, dailyCapacity);
    productionDays += minutesWorked / dailyCapacity;
    remainingMinutes -= minutesWorked;
    if (remainingMinutes > 0) {
      finishDate.setUTCDate(finishDate.getUTCDate() + 1);
      daysElapsed++;
    }
  }

  return { productionDays, finishDate: finishDate.toISOString().slice(0, 10) };
}

function formatEstimationDate(dateValue) {
  if (!dateValue || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateValue))) return '-';
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  }).format(date);
}

function openEstimationPanel(reqId) {
  if (!requireAccess()) return;
  document.getElementById('estReqId').value = reqId;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  let legacyOvertime = 0;
  let schedule = null;
  if (req) {
    const qty = parseFloat(req.QTY) || 1;
    document.getElementById('estPreProdMin').value  = req.TIME_PREPROD_MIN   ? (req.TIME_PREPROD_MIN   / qty).toFixed(0) : 15;
    document.getElementById('estAssemblyMin').value = req.TIME_ASSEMBLY_MIN  ? (req.TIME_ASSEMBLY_MIN  / qty).toFixed(0) : 25;
    document.getElementById('estSettingMin').value  = req.TIME_SETTING_MIN   ? (req.TIME_SETTING_MIN   / qty).toFixed(0) : 10;
    document.getElementById('estQcMin').value       = req.TIME_QC_MIN        ? (req.TIME_QC_MIN        / qty).toFixed(0) : 15;
    document.getElementById('estCalibMin').value    = req.TIME_CALIB_MIN     ? (req.TIME_CALIB_MIN     / qty).toFixed(0) : 20;
    document.getElementById('estFinishMin').value   = req.TIME_FINISHING_MIN ? (req.TIME_FINISHING_MIN / qty).toFixed(0) : 10;
    document.getElementById('estPackMin').value     = req.TIME_PACKAGING_MIN ? (req.TIME_PACKAGING_MIN / qty).toFixed(0) : 10;
    document.getElementById('estPreProdOp').value   = req.OPERATOR_PREPROD   || 1;
    document.getElementById('estAssemblyOp').value  = req.OPERATOR_ASSEMBLY  || 1;
    document.getElementById('estSettingOp').value   = req.OPERATOR_SETTING   || 1;
    document.getElementById('estQcOp').value        = req.OPERATOR_QC        || 1;
    document.getElementById('estCalibOp').value     = req.OPERATOR_CALIB     || 1;
    document.getElementById('estFinishOp').value    = req.OPERATOR_FINISHING || 1;
    document.getElementById('estPackOp').value      = req.OPERATOR_PACKAGING || 1;
    legacyOvertime = Number(req.OVERTIME_MIN_PER_DAY || 0);
    schedule = req.WORK_SCHEDULE;
    if (typeof schedule === 'string') {
      try {
        schedule = JSON.parse(schedule);
      } catch (error) {
        showMessage('Jadwal estimasi tersimpan tidak dapat dibaca. Periksa data estimasi pada database.', 'error');
        return;
      }
    }
  }
  const arrivalDate = req && (req.REAL_IMPORT_ARRIVAL !== '-' ? req.REAL_IMPORT_ARRIVAL : req.IMPORT_ESTIMATED_DATE);
  const defaultStartDateMatch = arrivalDate && String(arrivalDate).match(/\d{4}-\d{2}-\d{2}/);
  const startDate = schedule && schedule.start_date
    ? schedule.start_date
    : (defaultStartDateMatch ? defaultStartDateMatch[0] : getLocalDateInputValue());
  document.getElementById('estStartDate').value = startDate;
  const overtimeByDay = schedule && Array.isArray(schedule.overtime_minutes_by_weekday)
    && schedule.overtime_minutes_by_weekday.length === 7
    ? schedule.overtime_minutes_by_weekday
    : Array(7).fill(Number.isFinite(legacyOvertime) && legacyOvertime > 0 ? legacyOvertime : 0);
  ESTIMATION_WEEKDAYS.forEach(day => {
    document.getElementById(day.inputId).value = overtimeByDay[day.index];
  });
  ['estPreProdOp','estAssemblyOp','estSettingOp','estQcOp','estCalibOp','estFinishOp','estPackOp']
    .forEach(id => { const el = document.getElementById(id); if (el) el.style.borderColor = ''; });
  document.getElementById('panelEstimasiManager').style.display = 'block';
  calcTotal7StageDurations();
}

function calcTotal7StageDurations() {
  const reqId = document.getElementById('estReqId').value;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  const qty = (req && req.QTY) ? parseFloat(req.QTY) : 1;

  const stages = [
    { minId: 'estPreProdMin', opId: 'estPreProdOp', totId: 'estPreProdTotal' },
    { minId: 'estAssemblyMin', opId: 'estAssemblyOp', totId: 'estAssemblyTotal' },
    { minId: 'estSettingMin', opId: 'estSettingOp', totId: 'estSettingTotal' },
    { minId: 'estQcMin', opId: 'estQcOp', totId: 'estQcTotal' },
    { minId: 'estCalibMin', opId: 'estCalibOp', totId: 'estCalibTotal' },
    { minId: 'estFinishMin', opId: 'estFinishOp', totId: 'estFinishTotal' },
    { minId: 'estPackMin', opId: 'estPackOp', totId: 'estPackTotal' }
  ];

  let sumEffectivePerUnit = 0;
  stages.forEach(s => {
    const min = parseFloat(document.getElementById(s.minId).value || 0);
    const opRaw = document.getElementById(s.opId).value;
    const op = parseFloat(opRaw || 0);
    const opValid = (!isNaN(op) && op >= 1);
    const opEl = document.getElementById(s.opId);
    opEl.style.borderColor = opValid ? '' : '#EF4444';
    const effective = opValid ? (min / op) : min;
    const totalStage = effective * qty;
    document.getElementById(s.totId).value = `${totalStage.toFixed(1)} menit`;
    sumEffectivePerUnit += effective;
  });

  const totalMinBatch  = sumEffectivePerUnit * qty;
  const totalHours     = (totalMinBatch / 60).toFixed(1);
  const output = document.getElementById('estTotalDurationText');
  try {
    const schedule = getEstimationScheduleFromForm();
    const result = calculateScheduledProductionDuration(totalMinBatch, schedule);
    const overtimeSummary = ESTIMATION_WEEKDAYS
      .filter(day => schedule.overtime_minutes_by_weekday[day.index] > 0)
      .map(day => `${day.label} ${schedule.overtime_minutes_by_weekday[day.index]} menit`)
      .join(', ') || 'tanpa lembur';
    output.value = `${totalHours} Jam | ${result.productionDays.toFixed(1)} Hari Produksi | Selesai: ${formatEstimationDate(result.finishDate)} (Effective ${sumEffectivePerUnit.toFixed(1)} menit/unit × ${qty} unit | Lembur: ${overtimeSummary})`;
  } catch (error) {
    output.value = error.message;
  }
}

async function saveManager7StageEstimations() {
  if (!requireAccess()) return;

  const reqId = document.getElementById('estReqId').value;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  const qty = (req && req.QTY) ? parseFloat(req.QTY) : 1;
  let schedule;
  try {
    schedule = getEstimationScheduleFromForm();
  } catch (error) {
    showMessage(error.message, 'error');
    return;
  }

  const opFields = [
    { id: 'estPreProdOp', label: 'a. Pre-Production' }, { id: 'estAssemblyOp', label: 'b. Assembly' },
    { id: 'estSettingOp', label: 'c. Setting System' }, { id: 'estQcOp', label: 'd. QC Inspection' },
    { id: 'estCalibOp', label: 'e. Kalibrasi' }, { id: 'estFinishOp', label: 'f. Finishing' },
    { id: 'estPackOp', label: 'g. Packaging' }
  ];
  for (const f of opFields) {
    const el = document.getElementById(f.id);
    const val = parseInt(el.value, 10);
    if (isNaN(val) || val < 1) {
      el.style.borderColor = '#EF4444'; el.focus();
      showMessage(`Jumlah operator untuk tahap "${f.label}" minimal 1!`, 'error'); return;
    }
    el.style.borderColor = '';
  }

  const preMin = parseFloat(document.getElementById('estPreProdMin').value || 0);
  const assMin = parseFloat(document.getElementById('estAssemblyMin').value || 0);
  const setMin = parseFloat(document.getElementById('estSettingMin').value || 0);
  const qcMin  = parseFloat(document.getElementById('estQcMin').value || 0);
  const calMin = parseFloat(document.getElementById('estCalibMin').value || 0);
  const finMin = parseFloat(document.getElementById('estFinishMin').value || 0);
  const pacMin = parseFloat(document.getElementById('estPackMin').value || 0);

  const preOp = parseInt(document.getElementById('estPreProdOp').value, 10);
  const assOp = parseInt(document.getElementById('estAssemblyOp').value, 10);
  const setOp = parseInt(document.getElementById('estSettingOp').value, 10);
  const qcOp  = parseInt(document.getElementById('estQcOp').value, 10);
  const calOp = parseInt(document.getElementById('estCalibOp').value, 10);
  const finOp = parseInt(document.getElementById('estFinishOp').value, 10);
  const pacOp = parseInt(document.getElementById('estPackOp').value, 10);

  const effectivePerUnit = (preMin/preOp) + (assMin/assOp) + (setMin/setOp) + (qcMin/qcOp) + (calMin/calOp) + (finMin/finOp) + (pacMin/pacOp);
  const totalBatchMin = effectivePerUnit * qty;
  const totalHours = Number((totalBatchMin / 60).toFixed(1));
  let scheduleResult;
  try {
    scheduleResult = calculateScheduledProductionDuration(totalBatchMin, schedule);
  } catch (error) {
    showMessage(error.message, 'error');
    return;
  }
  const estimatedWorkingDays = Number(scheduleResult.productionDays.toFixed(1));
  const averageOvertimePerDay = Math.round(schedule.overtime_minutes_by_weekday.reduce((sum, minutes) => sum + minutes, 0) / 7);

  showLoading();
  try {
    const payload = {
      req_id: reqId,
      time_preprod_min: preMin * qty, time_assembly_min: assMin * qty, time_setting_min: setMin * qty,
      time_qc_min: qcMin * qty, time_calib_min: calMin * qty, time_finishing_min: finMin * qty,
      time_packaging_min: pacMin * qty,
      operator_preprod: preOp, operator_assembly: assOp, operator_setting: setOp,
      operator_qc: qcOp, operator_calib: calOp, operator_finishing: finOp, operator_packaging: pacOp,
      effective_min_per_unit: effectivePerUnit, overtime_min_per_day: averageOvertimePerDay,
      work_schedule: schedule, estimated_finish_date: scheduleResult.finishDate,
      total_duration_min: totalBatchMin, total_duration_hours: totalHours,
      estimated_working_days: estimatedWorkingDays
    };
    const upsert = await sb.from('production_estimation').upsert(payload, { onConflict: 'req_id' });
    if (upsert.error) throw new Error(upsert.error.message);
    showMessage("Estimasi 7 Tahap Produksi & Lembur Tersimpan!");
    document.getElementById('panelEstimasiManager').style.display = 'none';
    await loadAllProductionData();
    if (selectedDashboardReqId === reqId) loadDashboardDetailBox(reqId);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// EDIT TARGET & DELETE (production request)
// ================================================================
function openEditRequestModal(reqId) {
  if (!requireAccess()) return;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  if (!req) return;
  document.getElementById('editModalReqId').value = reqId;
  document.getElementById('editModalDeliveryTarget').value = req.DELIVERY_TARGET ? req.DELIVERY_TARGET.split(' ')[0] : '';
  document.getElementById('editReqModal').style.display = 'flex';
}
function closeEditModal() { document.getElementById('editReqModal').style.display = 'none'; }

async function submitEditRequestTarget() {
  if (!requireAccess()) return;
  const reqId = document.getElementById('editModalReqId').value;
  const newTarget = document.getElementById('editModalDeliveryTarget').value;
  showLoading();
  try {
    const upd = await sb.from('production_request').update({ delivery_target: newTarget }).eq('req_id', reqId);
    throwIf(upd.error);
    showMessage("Target pengiriman berhasil diubah!");
    closeEditModal();
    await loadAllProductionData();
    if (selectedDashboardReqId === reqId) loadDashboardDetailBox(reqId);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function deleteProductionRequest(reqId) {
  if (!requireAccess()) return;
  if (!confirm(`Hapus request ${reqId} dari database?`)) return;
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
    await loadAllProductionData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// STATUS MATERIAL
// ================================================================
async function fetchProductionMaterialRequest() {
  try {
    const { data, error } = await sb.from('production_material_request').select('*').order('requested_at', { ascending: false });
    if (error) throw error;
    cacheProductionMatReq = data || [];
  } catch (e) { console.error('fetchProductionMaterialRequest error:', e); cacheProductionMatReq = []; }
}

async function refreshStatusMaterial() {
  showLoading();
  try { await fetchProductionMaterialRequest(); renderStatusMaterial(); showMessage('Status material di-refresh.'); }
  finally { hideLoading(); }
}

function renderStatusMaterial() {
  const tbody = document.getElementById('tableBodyInventoryCheck');
  if (!tbody) return;
  tbody.innerHTML = '';
  const rows = (cacheProductionMatReq || []).filter(r => String(r.req_type || 'LV1').toUpperCase() !== 'LV2');
  const cnt = s => rows.filter(r => r.status === s).length;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('statPending', cnt('PENDING')); set('statReady', cnt('AVAILABLE')); set('statPartial', cnt('PARTIAL')); set('statShortage', cnt('SHORTAGE'));
  if (rows.length === 0) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada permintaan part Lv1. Klik "Buat Permintaan Part Lv1".</td></tr>`; return; }
  rows.forEach(row => {
    let statusBadge = `<span style="color:#F59E0B;font-weight:600;">⏳ MENUNGGU</span>`;
    if (row.status === 'AVAILABLE') statusBadge = `<span style="color:#10B981;font-weight:600;">✅ READY</span>`;
    else if (row.status === 'SHORTAGE') statusBadge = `<span style="color:#EF4444;font-weight:600;">🔴 KOSONG</span>`;
    else if (row.status === 'PARTIAL') statusBadge = `<span style="color:#FCD34D;font-weight:600;">⚠️ PARTIAL</span>`;
    const handoverLabel = row.handover_no || (Number(row.qty_sent || 0) > 0 ? `Terkirim ${row.qty_sent} unit` : '');
    const handoverDate = row.handover_at || row.checked_at;
    const bst = isLv1RequestHandedOver(row)
      ? `<span style="color:#6EE7B7;font-weight:600;">✅ ${escapeHtml(handoverLabel)}</span><br/><small style="color:#64748B;">${handoverDate ? new Date(handoverDate).toLocaleString('id-ID') : ''}</small>`
      : `<span style="color:#64748B;">Belum diserahterimakan</span>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(row.request_id) || '-'}</strong></td>
      <td>${escapeHtml(row.request_group_no || row.req_id || '-')}<br/><small style="color:#64748B;">${escapeHtml(row.product_name || '')}</small></td>
      <td><strong style="color:#93C5FD;">${escapeHtml(row.l1_item_code) || '-'}</strong></td>
      <td>${escapeHtml(row.l1_item_name) || '-'}</td>
      <td style="color:#FCD34D;">${row.qty_requested || 0}</td>
      <td>${row.qty_available || 0}</td>
      <td>${statusBadge}</td>
      <td style="font-size:0.72rem;">${bst}</td>
      <td style="font-size:0.72rem;">${row.prp_id ? '<span style="color:#93C5FD;">Sudah dipakai PRP</span>' : '-'}</td>
      <td style="font-size:0.7rem;color:#64748B;">${row.checked_at ? new Date(row.checked_at).toLocaleString('id-ID') : '-'}</td>`;
    tbody.appendChild(tr);
  });
}

function showToast(title, message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const colors = {
    info:    { bg: 'rgba(59,130,246,0.95)', border: '#3B82F6', icon: 'fa-info-circle' },
    success: { bg: 'rgba(16,185,129,0.95)', border: '#10B981', icon: 'fa-check-circle' },
    warning: { bg: 'rgba(217,119,6,0.95)', border: '#D97706', icon: 'fa-exclamation-triangle' },
    danger:  { bg: 'rgba(220,38,38,0.95)', border: '#DC2626', icon: 'fa-times-circle' }
  };
  const c = colors[type] || colors.info;
  const toast = document.createElement('div');
  toast.style.cssText = `background:${c.bg};border:1px solid ${c.border};color:white;padding:12px 16px;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.4);min-width:300px;max-width:400px;display:flex;align-items:start;gap:10px;`;
  toast.innerHTML = `
    <i class="fas ${c.icon}" style="font-size:1.2rem;margin-top:2px;"></i>
    <div style="flex:1;">
      <div style="font-weight:bold;font-size:0.85rem;margin-bottom:3px;">${escapeHtml(title)}</div>
      <div style="font-size:0.75rem;line-height:1.4;">${escapeHtml(message)}</div>
    </div>
    <button onclick="this.parentElement.remove()" style="background:transparent;border:none;color:white;cursor:pointer;font-size:1.1rem;">&times;</button>
  `;
  container.appendChild(toast);
  setTimeout(() => { if (toast.parentElement) toast.remove(); }, 8000);
}

async function pollStatusMaterial() {
  if (userAccessLevel === 'NONE') return;
  try {
    const { data, error } = await sb.from('production_material_request').select('*');
    if (error || !data) return;
    data.forEach(row => {
      const prev = lastStatusSnapshot[row.request_id];
      if (prev && prev !== row.status) {
        let type = 'info', message = `${row.l1_item_code} — ${row.l1_item_name}`;
        if (row.status === 'AVAILABLE') { type = 'success'; message += ` · ✅ READY (${row.qty_available}/${row.qty_requested})`; }
        else if (row.status === 'SHORTAGE') { type = 'danger'; message += ` · 🔴 KOSONG — diteruskan ke Purchasing`; }
        else if (row.status === 'PARTIAL') { type = 'warning'; message += ` · ⚠️ PARTIAL (${row.qty_available}/${row.qty_requested})`; }
        showToast('Status Material Update', message, type);
      }
      lastStatusSnapshot[row.request_id] = row.status;
    });
    cacheProductionMatReq = data;
    renderStatusMaterial();
  } catch (e) { console.error('Poll error:', e); }
}

async function pollL1Arrivals() {
  if (userAccessLevel === 'NONE') return;
  try {
    const { data, error } = await sb.from('production_l1_return').select('*');
    if (error || !data) return;
    data.forEach(row => {
      const prev = lastL1Snapshot[row.return_id];
      if (prev && prev !== row.status && row.status === 'SENT_BACK') {
        showToast('Lv2 Siap Final Assembly', `${row.l1_item_code} — ${row.l1_item_name} · ✅ Di-ACC Inventory (${row.qty_accepted}/${row.qty_assembled})`, 'success');
      }
      lastL1Snapshot[row.return_id] = row.status;
    });
  } catch (e) { console.error('pollL1Arrivals error:', e); }
}

function startPolling() {
  if (userAccessLevel === 'NONE') return;
  if (pollingInterval) clearInterval(pollingInterval);
  pollingInterval = setInterval(() => { pollStatusMaterial(); pollL1Arrivals(); }, 30000);
}

// ================================================================
// IMPORT / PRE-PROD
// ================================================================
async function saveImportMaterialEstimation() {
  if (!requireAccess()) return;
  const reqId = document.getElementById('importReqSelect').value;
  const estDate = document.getElementById('importEstArrivalDate').value || null;
  const realDate = document.getElementById('importRealArrivalDate').value || null;
  showLoading();
  try {
    const payload = { last_updated: nowIso() };
    if (estDate)  payload.est_import_arrival  = estDate;
    if (realDate) payload.real_import_arrival = realDate;
    const upd = await sb.from('production_status').update(payload).eq('req_id', reqId);
    throwIf(upd.error);
    showMessage("Data Import Tersimpan!");
    await loadAllProductionData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// MATERIAL LEVEL 1
// ================================================================
async function loadMaterialDataForReq() {
  const reqId = document.getElementById('matStatusReqSelect').value;
  if (!reqId) return;
  showLoading();
  try {
    const { data, error } = await sb.from('production_material').select('*').eq('req_id', reqId);
    throwIf(error);
    const tbody = document.getElementById('tableBodyMaterialStatus');
    tbody.innerHTML = "";
    if (data && data.length > 0) {
      data.map(toUpper).forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${escapeHtml(m.MATERIAL_TRANS_ID) || '-'}</td>
          <td><strong>${escapeHtml(m.REQ_ID) || '-'}</strong></td>
          <td>${escapeHtml(m.ITEM_NAME) || '-'}</td>
          <td>${escapeHtml(m.BOM_LEVEL) || 'Level 1'}</td>
          <td>${m.QTY_REQUIRED || 0}</td>
          <td>${m.QTY_CONSUMED || 0}</td>
          <td><span class="badge-status">${escapeHtml(m.STAGE_STATUS) || 'DIKIRIM GUDANG'}</span></td>
        `;
        tbody.appendChild(tr);
      });
    } else {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada kiriman data material untuk request ini</td></tr>`;
    }
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// SERIAL NUMBERING (UPDATED v2.1)
// ================================================================
async function findProductionSerialNumberConflicts(snList, excludedSnIds = []) {
  const excludedIds = new Set(excludedSnIds.map(id => String(id)));
  const [unitResult, finishGoodResult] = await Promise.all([
    sb.from('production_serial_number').select('sn_id, req_id, unit_no, sn_produksi').in('sn_produksi', snList),
    sb.from('production_finish_good').select('sn_id, req_id, sn_produksi').in('sn_produksi', snList)
  ]);
  if (unitResult.error) throw unitResult.error;
  if (finishGoodResult.error) throw finishGoodResult.error;

  const conflicts = new Map();
  const addConflict = (row, source) => {
    if (!row.sn_produksi || excludedIds.has(String(row.sn_id))) return;
    const sn = String(row.sn_produksi).trim().toUpperCase();
    const ownerKey = row.sn_id
      ? String(row.sn_id)
      : `${source}:${row.req_id || '-'}:${row.unit_no || '-'}`;
    let conflict = conflicts.get(sn);
    if (!conflict) {
      conflict = { sn, owners: new Map() };
      conflicts.set(sn, conflict);
    }
    let owner = conflict.owners.get(ownerKey);
    if (!owner) {
      owner = {
        label: source === 'production_serial_number'
          ? `REQ ${row.req_id || '-'} / Unit ${row.unit_no || '-'}`
          : `Finish Good / REQ ${row.req_id || '-'}`,
        sources: new Set()
      };
      conflict.owners.set(ownerKey, owner);
    }
    owner.sources.add(source);
  };

  (unitResult.data || []).forEach(row => addConflict(row, 'production_serial_number'));
  (finishGoodResult.data || []).forEach(row => addConflict(row, 'production_finish_good'));
  return [...conflicts.values()].map(conflict => ({
    sn: conflict.sn,
    owners: [...conflict.owners.values()].map(owner => ({
      label: owner.label,
      isFinishGood: owner.sources.has('production_finish_good')
    }))
  }));
}

async function findExistingProductionSerialNumbers(snList, excludedSnIds = []) {
  const conflicts = await findProductionSerialNumberConflicts(snList, excludedSnIds);
  return conflicts.map(conflict => conflict.sn);
}

async function generateSnProduksi(productId, dateStr, qty) {
  if (!productId) throw new Error('Product ID tidak valid');
  const d = dateStr ? new Date(dateStr) : new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const pidPadded = String(productId).padStart(3, '0');
  const prefix = `XXX ${pidPadded} ${year}/${month}/`;

  // Urutan terakhir diambil dari SN produksi DAN stok FG di inventory, supaya nomor lanjut & tidak kembar
  let maxSeq = 0;
  for (const tbl of ['production_serial_number', 'production_finish_good']) {
    const { data, error } = await sb.from(tbl).select('sn_produksi').like('sn_produksi', prefix + '%').order('sn_produksi', { ascending: false }).limit(1);
    if (error) throw error;
    if (data && data.length > 0) {
      const m = String(data[0].sn_produksi || '').match(/\/(\d{5})$/);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
  }
  let nextSeq = maxSeq + 1;
  for (let attempt = 0; attempt < 5; attempt++) {
    const sns = [];
    for (let i = 0; i < qty; i++) sns.push(`${prefix}${String(nextSeq + i).padStart(5, '0')}`);
    const duplicates = await findExistingProductionSerialNumbers(sns);
    if (duplicates.length === 0) return sns;

    const duplicateMax = duplicates.reduce((max, sn) => {
      const match = sn.match(/\/(\d{5})$/);
      return match ? Math.max(max, parseInt(match[1], 10)) : max;
    }, nextSeq - 1);
    if (duplicateMax < nextSeq) throw new Error('SN duplikat ditemukan, tetapi nomor urut tidak dapat dibaca.');
    nextSeq = duplicateMax + 1;
  }
  throw new Error('Belum berhasil menemukan urutan SN yang tersedia. Coba Auto-Generate kembali.');
}

async function autoGenerateSnForBatch() {
  if (!requireAccess()) return;
  const reqId = document.getElementById('finalReqSelect').value;
  if (!reqId) { showMessage('Pilih Request dulu!', 'error'); return; }

  const req = productionRequests.find(r => String(r.REQ_ID) === String(reqId));
  if (!req) { showMessage('Data Request tidak ditemukan', 'error'); return; }

  const productId = getProductIdByName(req.PRODUCT_NAME);
  if (!productId) { showMessage(`Product ID untuk "${req.PRODUCT_NAME}" tidak ditemukan di Master Product.`, 'error'); return; }

  const qty = parseInt(req.QTY) || 1;

  showLoading();
  try {
    const sns = await generateSnProduksi(productId, new Date(), qty);
    
    stagedSerialNumbers = sns.map((sn, i) => ({
      UNIT_NO: i + 1,
      SN_PABRIKAN: '-', // Diisi oleh gudang
      SN_PRODUKSI: sn,
      SN_CUSTOMER: '-',
      IS_LOCKED: false
    }));

    const tbody = document.getElementById('tableBodySnTracking');
    tbody.innerHTML = "";
    stagedSerialNumbers.forEach((s, idx) => {
      renderSnTableRow(s.UNIT_NO, s.SN_PABRIKAN, s.SN_PRODUKSI, s.SN_CUSTOMER, idx, s.IS_LOCKED);
    });
    showMessage(`✅ Berhasil generate ${sns.length} SN Produksi otomatis.`, 'success');
  } catch (e) {
    console.error(e);
    showMessage('Gagal generate SN: ' + e.message, 'error');
  } finally { hideLoading(); }
}

function handleSnFileUpload(event) {
  if (!requireAccess()) { event.target.value = ''; return; }
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    const content = e.target.result;
    const lines = content.split(/\r\n|\n/).filter(l => l.trim() !== '');
    stagedSerialNumbers = [];
    const tbody = document.getElementById('tableBodySnTracking');
    tbody.innerHTML = "";
    let parsedCount = 0;
    lines.forEach((line) => {
      const delimiter = line.includes(';') ? ';' : ',';
      const parts = line.split(delimiter).map(p => p.trim());
      if (parts[0].toUpperCase().includes('SN_PAB') || parts[1].toUpperCase().includes('SN_PROD')) return;
      if (parts.length >= 1 && parts[0] !== '') {
        parsedCount++;
        const snPab = parts[0] || '-', snProd = parts[1] || '-', snCust = parts[2] || '-';
        stagedSerialNumbers.push({ UNIT_NO: parsedCount, SN_PABRIKAN: snPab, SN_PRODUKSI: snProd, SN_CUSTOMER: snCust, IS_LOCKED: false });
        renderSnTableRow(parsedCount, snPab, snProd, snCust, parsedCount - 1, false);
      }
    });
    if (parsedCount > 0) showMessage(`Berhasil membaca ${parsedCount} Serial Number!`);
  };
  reader.readAsText(file);
}

function renderSnTableRow(unitNo, pab, prod, cust, idx, isLocked) {
  const tbody = document.getElementById('tableBodySnTracking');
  const tr = document.createElement('tr');
  const lockBadge = isLocked ? 'LOCKED' : 'STAGED';
  const disabledAttr = isLocked ? 'disabled' : '';
  tr.innerHTML = `
    <td><input type="number" min="1" step="1" value="${escapeHtml(unitNo)}" ${disabledAttr} id="snUnit_${idx}" style="background:rgba(15,23,42,0.6);border:1px solid #1E293B;color:#F1F5F9;width:75px;padding:6px 8px;border-radius:6px;font-size:0.75rem;text-align:center;" /></td>
    <td><input type="text" value="${escapeHtml(pab)}" ${disabledAttr} id="snPab_${idx}" style="background:rgba(15,23,42,0.6);border:1px solid #1E293B;color:#F1F5F9;width:100%;min-width:140px;padding:6px 8px;border-radius:6px;font-size:0.75rem;" /></td>
    <td><input type="text" value="${escapeHtml(prod)}" ${disabledAttr} id="snPro_${idx}" style="background:rgba(15,23,42,0.6);border:1px solid #1E293B;color:#6EE7B7;font-weight:bold;width:100%;min-width:140px;padding:6px 8px;border-radius:6px;font-size:0.75rem;" /></td>
    <td><input type="text" value="${escapeHtml(cust)}" ${disabledAttr} id="snCus_${idx}" style="background:rgba(15,23,42,0.6);border:1px solid #1E293B;color:#FCD34D;width:100%;min-width:140px;padding:6px 8px;border-radius:6px;font-size:0.75rem;" /></td>
    <td style="text-align:center;"><span class="badge-status">${lockBadge}</span></td>
    <td style="text-align:center;"><button class="btn-warning" onclick="toggleEditSn(${idx})"><i class="fas fa-edit"></i> Edit</button></td>
  `;
  tbody.appendChild(tr);
}

function toggleEditSn(idx) {
  if (!requireAccess()) return;
  const unit = document.getElementById(`snUnit_${idx}`);
  const p = document.getElementById(`snPab_${idx}`);
  const pr = document.getElementById(`snPro_${idx}`);
  const c = document.getElementById(`snCus_${idx}`);
  if (!unit || !p || !pr || !c) return;
  const isDisable = p.disabled;
  unit.disabled = !isDisable; p.disabled = !isDisable; pr.disabled = !isDisable; c.disabled = !isDisable;
  if (!isDisable && stagedSerialNumbers[idx]) {
    stagedSerialNumbers[idx].UNIT_NO = Number(unit.value);
    stagedSerialNumbers[idx].SN_PABRIKAN = p.value;
    stagedSerialNumbers[idx].SN_PRODUKSI = pr.value;
    stagedSerialNumbers[idx].SN_CUSTOMER = c.value;
  }
}

async function loadExistingSerialNumbersForReq() {
  const reqId = document.getElementById('finalReqSelect').value;
  if (!reqId) return;
  showLoading();
  try {
    const { data, error } = await sb.from('production_serial_number').select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    throwIf(error);
    if (data && data.length > 0) {
      stagedSerialNumbers = data.map(toUpper);
      const tbody = document.getElementById('tableBodySnTracking');
      tbody.innerHTML = "";
      stagedSerialNumbers.forEach((s, idx) => {
        renderSnTableRow(s.UNIT_NO || (idx + 1), s.SN_PABRIKAN, s.SN_PRODUKSI, s.SN_CUSTOMER, idx, s.IS_LOCKED);
      });
    }
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function saveBatchSerialNumbersToDatabase() {
  if (!requireAccess()) return;
  const reqId = document.getElementById('finalReqSelect').value;
  if (!reqId || stagedSerialNumbers.length === 0) { showMessage("Pilih Request dan upload CSV / Auto-Generate SN!", "error"); return; }

  stagedSerialNumbers = stagedSerialNumbers.map((item, index) => {
    const unitInput = document.getElementById(`snUnit_${index}`);
    const pabInput = document.getElementById(`snPab_${index}`);
    const prodInput = document.getElementById(`snPro_${index}`);
    const customerInput = document.getElementById(`snCus_${index}`);
    return {
      ...item,
      UNIT_NO: unitInput ? unitInput.value.trim() : item.UNIT_NO,
      SN_PABRIKAN: pabInput ? pabInput.value : item.SN_PABRIKAN,
      SN_PRODUKSI: prodInput ? prodInput.value : item.SN_PRODUKSI,
      SN_CUSTOMER: customerInput ? customerInput.value : item.SN_CUSTOMER
    };
  });
  const invalidUnitNos = stagedSerialNumbers.filter(item =>
    !Number.isInteger(Number(item.UNIT_NO)) || Number(item.UNIT_NO) < 1
  );
  if (invalidUnitNos.length) {
    showMessage('❌ UNIT NO harus berupa bilangan bulat lebih besar dari 0.', 'error');
    return;
  }
  const unitNos = stagedSerialNumbers.map(item => Number(item.UNIT_NO));
  if (new Set(unitNos).size !== unitNos.length) {
    showMessage('❌ UNIT NO tidak boleh duplikat dalam satu request.', 'error');
    return;
  }
  stagedSerialNumbers.forEach(item => { item.UNIT_NO = Number(item.UNIT_NO); });
  
  // [V21-3] VALIDASI WAJIB SN
  const missingSn = stagedSerialNumbers.filter(s => !s.SN_PRODUKSI || String(s.SN_PRODUKSI).trim() === '-' || String(s.SN_PRODUKSI).trim() === '');
  if (missingSn.length > 0) {
    showMessage(`❌ Gagal simpan: ${missingSn.length} baris belum memiliki SN Produksi. Setiap unit wajib memiliki SN.`, 'error');
    return;
  }

  showLoading();
  try {
    const stagedSnList = stagedSerialNumbers.map(s => String(s.SN_PRODUKSI).trim().toUpperCase());
    const seenSn = new Set();
    const duplicateInBatch = [...new Set(stagedSnList.filter(sn => {
      if (seenSn.has(sn)) return true;
      seenSn.add(sn);
      return false;
    }))];
    if (duplicateInBatch.length) {
      showMessage(`❌ SN duplikat di dalam file/batch: ${duplicateInBatch.slice(0, 5).join(', ')}. Periksa file sebelum menyimpan.`, 'error');
      return;
    }

    const { data: existingUnits, error: existingUnitsError } = await sb.from('production_serial_number')
      .select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    throwIf(existingUnitsError);
    const existingByUnitNo = new Map((existingUnits || []).map(unit => [Number(unit.unit_no), unit]));
    const existingBySnId = new Map((existingUnits || []).map(unit => [String(unit.sn_id), unit]));
    const isCorrection = existingByUnitNo.size > 0;
    if (isCorrection && stagedSerialNumbers.length !== existingByUnitNo.size) {
      showMessage(`❌ Request ini sudah memiliki ${existingByUnitNo.size} unit. Jumlah SN pada file (${stagedSerialNumbers.length}) harus sama agar koreksi dapat dipasangkan dengan unit yang benar.`, 'error');
      return;
    }

    const corrections = isCorrection ? stagedSerialNumbers.map((item, index) => {
      const unitNo = Number(item.UNIT_NO);
      const existing = item.SN_ID
        ? existingBySnId.get(String(item.SN_ID))
        : existingByUnitNo.get(unitNo);
      if (!existing) throw new Error(`Unit No ${unitNo} tidak ditemukan pada request ini; koreksi dibatalkan.`);
      return {
        snId: String(existing.sn_id),
        unitNo,
        originalUnitNo: Number(existing.unit_no),
        existing,
        snPabrikan: String(item.SN_PABRIKAN || '-').trim(),
        snProduksi: String(item.SN_PRODUKSI).trim().toUpperCase(),
        snCustomer: String(item.SN_CUSTOMER || '-').trim()
      };
    }) : [];

    const excludedSnIds = corrections.map(item => item.snId);
    // Cek bahan Lv2 dari gudang sudah diserahterimakan (peringatan, bukan blokir)
    const lv2 = await sb.from('production_material_request').select('handover_no').eq('req_type', 'LV2').eq('req_id', reqId);
    if (!lv2.error && !(lv2.data || []).some(r => r.handover_no)) {
      if (!confirm('Belum ada Bahan Baku Lv2 yang diserahterimakan gudang untuk request ini. Tetap simpan SN?')) return;
    }
    // Abaikan SN lama milik unit yang sedang dikoreksi, tetapi tetap blokir pemakaian di unit lain.
    const dupMsgs = await findProductionSerialNumberConflicts(stagedSnList, excludedSnIds);
    if (dupMsgs.length > 0) {
      const duplicateDetails = dupMsgs.slice(0, 5).map(conflict => {
        const owners = conflict.owners.map(owner =>
          `${escapeHtml(owner.label)}${owner.isFinishGood ? ' (Finish Good)' : ''}`
        ).join('; ');
        return `${escapeHtml(conflict.sn)} → ${owners}`;
      }).join(', ');
      showMessage(`❌ SN sudah terpakai: ${duplicateDetails}. Gunakan SN Produksi baru yang belum terdaftar atau periksa kembali SN pada file.`, 'error');
      return;
    }

    if (isCorrection) {
      const changedCorrections = corrections.filter(item =>
        Number(item.existing.unit_no) !== item.unitNo ||
        String(item.existing.sn_pabrikan || '-').trim() !== item.snPabrikan ||
        String(item.existing.sn_produksi || '').trim().toUpperCase() !== item.snProduksi ||
        String(item.existing.sn_customer || '-').trim() !== item.snCustomer
      );
      if (!changedCorrections.length) {
        showMessage('Tidak ada perubahan SN untuk disimpan.', 'warning');
        return;
      }

      const activeUnits = changedCorrections.filter(item => {
        const unit = item.existing;
        const hasAssembler = unit.assembler_name && String(unit.assembler_name).trim() !== '-';
        const currentStage = String(unit.current_stage || '').trim().toLowerCase();
        const hasChecklist = unit.checklist_result && typeof unit.checklist_result === 'object' &&
          Object.keys(unit.checklist_result).length > 0;
        const hasStartedStage = currentStage && currentStage !== 'ready assembly';
        return unit.start_prod_time || unit.end_prod_time || hasAssembler || hasChecklist || hasStartedStage;
      });

      const changedIds = changedCorrections.map(item => item.snId);
      const dependentChecks = await Promise.all([
        sb.from('production_fir').select('sn_id').in('sn_id', changedIds).limit(1),
        sb.from('production_finish_good').select('sn_id').in('sn_id', changedIds).limit(1),
        sb.from('production_unit_setting').select('sn_id').in('sn_id', changedIds).limit(1),
        sb.from('qc_requests').select('sn_id').in('sn_id', changedIds).limit(1)
      ]);
      const dependentError = dependentChecks.find(result => result.error);
      if (dependentError) throw dependentError.error;
      const hasDependentHistory = dependentChecks.some(result => (result.data || []).length > 0);
      if (activeUnits.length || hasDependentHistory) {
        const unitList = activeUnits.map(item => item.unitNo).join(', ');
        const warning = [
          activeUnits.length ? `Unit No ${unitList} sudah memiliki aktivitas produksi` : '',
          hasDependentHistory ? 'terdapat catatan QC/FIR/Setting/Finish Good terkait' : ''
        ].filter(Boolean).join(' dan ');
        const confirmed = confirm(
          `⚠️ ${warning}.\n\nUNIT NO dan SN baru akan diselaraskan ke data unit dan catatan terkait (checklist, QC/FIR, Setting, Finish Good, serta request/service produksi). ` +
          'Waktu, operator, hasil pemeriksaan, dan aktivitas historis tetap dipertahankan.\n\n' +
          'Lanjutkan koreksi dan sinkronisasi semua catatan?'
        );
        if (!confirmed) {
          showMessage('Koreksi SN dibatalkan.', 'warning');
          return;
        }
      }

      const { data: correctedCount, error: correctionError } = await sb.rpc('correct_production_unit_serial_numbers', {
        p_req_id: reqId,
        p_corrections: changedCorrections.map(item => ({
          sn_id: item.snId,
          unit_no: item.unitNo,
          original_unit_no: item.originalUnitNo,
          sn_pabrikan: item.snPabrikan,
          sn_produksi: item.snProduksi,
          sn_customer: item.snCustomer
        }))
      });
      if (correctionError) {
        if (/correct_production_unit_serial_numbers|PGRST202|schema cache/i.test(correctionError.message || '')) {
          throw new Error('Fitur sinkronisasi belum aktif. Jalankan file correct_production_unit_serial_numbers.sql di Supabase SQL Editor, lalu muat ulang aplikasi.');
        }
        throw correctionError;
      }
      if (Number(correctedCount) !== changedCorrections.length) {
        throw new Error(`Jumlah unit yang diperbarui tidak sesuai. Diharapkan ${changedCorrections.length}, hasil ${correctedCount}. Periksa riwayat unit.`);
      }

      showMessage(`✅ UNIT NO/SN dan semua catatan terkait berhasil diselaraskan untuk ${changedCorrections.length} unit.`, 'success');
      await loadExistingSerialNumbersForReq();
      return;
    }

    const rows = stagedSerialNumbers.map((item, i) => ({
      req_id: reqId, wo_id: `WO-${reqId}`,
      unit_no: item.UNIT_NO || (i + 1),
      sn_pabrikan: item.SN_PABRIKAN || '-',
      sn_produksi: String(item.SN_PRODUKSI).trim().toUpperCase(),
      sn_customer: item.SN_CUSTOMER || '-',
      is_locked: true, current_stage: 'Ready Assembly'
    }));
    const ins = await sb.from('production_serial_number').insert(rows);
    throwIf(ins.error);
    showMessage("Batch Serial Number Tersimpan ke Supabase!");
    await loadAllProductionData();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// STOPWATCH
// ================================================================
function formatStopwatchTime(secondsTotal) {
  const hrs = Math.floor(secondsTotal / 3600);
  const mins = Math.floor((secondsTotal % 3600) / 60);
  const secs = secondsTotal % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ================================================================
// LIVE ASSEMBLY EXECUTION
// ================================================================
let cacheProductionAssemblerNames = [];

async function loadProductionAssemblerNames() {
  const { data, error } = await sb.from('master_employee')
    .select('nama_lengkap')
    .order('nama_lengkap', { ascending: true });
  if (error) throw error;

  cacheProductionAssemblerNames = [...new Set(
    (data || [])
      .map(employee => String(employee.nama_lengkap || '').trim())
      .filter(Boolean)
  )];
}

function renderProductionAssemblerOptions(selectedName) {
  const names = [...cacheProductionAssemblerNames];
  if (selectedName && !names.includes(selectedName)) names.unshift(selectedName);

  return `<option value="">-- Pilih Nama Perakit --</option>${names.map(name =>
    `<option value="${escapeHtml(name)}" ${name === selectedName ? 'selected' : ''}>${escapeHtml(name)}</option>`
  ).join('')}`;
}

function getFinishedAssemblyDurationDisplay(unit) {
  const savedMinutes = Number(unit.PROD_DURATION_MIN);
  if (unit.PROD_DURATION_MIN !== null && unit.PROD_DURATION_MIN !== undefined
    && String(unit.PROD_DURATION_MIN).trim() !== '' && Number.isFinite(savedMinutes) && savedMinutes > 0) {
    return `${savedMinutes} Menit`;
  }

  if (!unit.START_PROD_TIME || !unit.END_PROD_TIME) return '-';
  const startMs = new Date(unit.START_PROD_TIME).getTime();
  const endMs = new Date(unit.END_PROD_TIME).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return '-';
  const elapsedSec = Math.floor((endMs - startMs) / 1000);
  const pausedSec = Number(unit.TOTAL_PAUSED_SEC || 0);
  const netSec = Math.max(0, elapsedSec - pausedSec);
  const minutes = netSec > 0 ? Math.max(1, Math.round(netSec / 60)) : 0;
  return `${minutes} Menit`;
}

async function loadLiveAssemblyUnits() {
  const reqId = document.getElementById('execReqSelect').value;
  const container = document.getElementById('unitExecContainer');
  const requestInfo = document.getElementById('execReqProductInfo');
  if (!reqId) {
    currentExecReq = null;
    if (requestInfo) {
      requestInfo.style.display = 'none';
      requestInfo.innerHTML = '';
    }
    container.innerHTML = `<div class="text-center text-muted">Pilih request terlebih dahulu...</div>`;
    const panel = document.getElementById('operatorSummaryPanel');
    if (panel) panel.style.display = 'none';
    return;
  }
  currentExecReq = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim()) || null;
  if (requestInfo) {
    requestInfo.innerHTML = `<strong>Nama Produk:</strong> ${escapeHtml(currentExecReq?.PRODUCT_NAME || '-')} &nbsp; <strong>Tipe / Model:</strong> ${escapeHtml(currentExecReq?.MODEL || '-')}`;
    requestInfo.style.display = 'block';
  }
  Object.keys(liveTimers).forEach(snId => { if (liveTimers[snId] && liveTimers[snId].interval) clearInterval(liveTimers[snId].interval); });
  liveTimers = {};

  showLoading();
  try {
    try {
      await loadProductionAssemblerNames();
    } catch (error) {
      showMessage('Gagal memuat Daftar Employee untuk Nama Perakit: ' + escapeHtml(error.message), 'error');
    }

    const isPatientMonitor = String(currentExecReq?.PRODUCT_NAME || '').toUpperCase().includes('PATIENT MONITOR');
    const isPmS12 = isPmS12ProductionChecklist(currentExecReq?.PRODUCT_NAME, currentExecReq?.MODEL);
    const isEcg = isProductionEcgProduct(currentExecReq?.PRODUCT_NAME);
    const isInfusionPump = isProductionInfusionPumpProduct(currentExecReq?.PRODUCT_NAME);
    const isSpS300PostProductionQc = isProductionSpS300PostProductionQc(currentExecReq?.PRODUCT_NAME, currentExecReq?.MODEL);
    const bypassProductionChecklist = isProductionDockingStationDirectAssembly(currentExecReq?.PRODUCT_NAME, currentExecReq?.MODEL);
    const supportsSetting = isPatientMonitor || isEcg;
    const completedSettingSnIds = new Set();
    const completedQcCheckSnIds = new Set();
    const completedInfusionPumpSettingSnIds = new Set();
    const completedInfusionPumpPostProductionQcSnIds = new Set();
    const completedSpS300SettingSnIds = new Set();
    const completedSpS300PostProductionQcSnIds = new Set();
    if (supportsSetting || isInfusionPump || isSpS300PostProductionQc) {
      const { data: settingRecords, error: settingError } = await sb.from('production_unit_setting')
        .select('*')
        .eq('req_id', reqId);
      if (settingError) {
        if (isMissingProductionUnitSettingTable(settingError)) {
          showMessage('Tabel data Setting belum tersedia. Jalankan production_unit_setting.sql di Supabase SQL Editor.', 'error');
        } else if (isMissingProductionQcCheckColumns(settingError)) {
          throw new Error('Kolom QC Check belum tersedia. Jalankan pembaruan production_unit_setting.sql di Supabase SQL Editor.');
        } else {
          throw settingError;
        }
      } else {
        (settingRecords || []).forEach(record => {
          const settingIsComplete = isProductionUnitSettingComplete(record, currentExecReq?.PRODUCT_NAME);
          if (settingIsComplete) {
            completedSettingSnIds.add(String(record.sn_id));
            if (isProductionUnitQcCheckComplete(record, currentExecReq?.PRODUCT_NAME)) {
              completedQcCheckSnIds.add(String(record.sn_id));
            }
          }
          if (isInfusionPump && isProductionInfusionPumpSettingComplete(record.infusion_pump_checks)) {
            completedInfusionPumpSettingSnIds.add(String(record.sn_id));
          }
          if (isInfusionPump && isProductionInfusionPumpPostProductionQcComplete(record.infusion_pump_postproduction_qc_checks)) {
            completedInfusionPumpPostProductionQcSnIds.add(String(record.sn_id));
          }
          if (isSpS300PostProductionQc && isProductionSpS300PostProductionQcComplete(record.sp_s300_postproduction_qc_checks)) {
            completedSpS300PostProductionQcSnIds.add(String(record.sn_id));
          }
          if (isSpS300PostProductionQc && isProductionSpS300SettingComplete(record.sp_s300_setting_checks)) {
            completedSpS300SettingSnIds.add(String(record.sn_id));
          }
        });
      }
    }
    const { data, error } = await sb.from('production_serial_number').select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    throwIf(error);
    const serviceRequestSnIds = new Set();
    const serviceSerialNumbers = [...new Set((data || []).map(unit =>
      String(unit.sn_produksi || unit.sn_pabrikan || unit.sn_id || '').trim()
    ).filter(Boolean))];
    if (serviceSerialNumbers.length) {
      const { data: serviceRequests, error: serviceRequestError } = await sb.from('request')
        .select('serial_number')
        .eq('instansi', `Request Production: ${reqId}`)
        .in('serial_number', serviceSerialNumbers);
      throwIf(serviceRequestError);
      (serviceRequests || []).forEach(request => serviceRequestSnIds.add(String(request.serial_number)));
    }
    container.innerHTML = "";
    if (data && data.length > 0) {
      data.map(toUpper).forEach((u) => {
        const isStarted  = u.START_PROD_TIME && u.START_PROD_TIME !== '-';
        const isFinished = u.END_PROD_TIME && u.END_PROD_TIME !== '-';
        const isQcRequested = u.STATUS_QC === 'REQUESTED' || u.STATUS_QC === 'PASSED';
        const hasSavedSetting = completedSettingSnIds.has(String(u.SN_ID));
        const hasCompletedQcCheck = completedQcCheckSnIds.has(String(u.SN_ID));
        const hasCompletedInfusionPumpSetting = completedInfusionPumpSettingSnIds.has(String(u.SN_ID));
        const hasCompletedInfusionPumpPostProductionQc = completedInfusionPumpPostProductionQcSnIds.has(String(u.SN_ID));
        const hasCompletedSpS300Setting = completedSpS300SettingSnIds.has(String(u.SN_ID));
        const hasCompletedSpS300PostProductionQc = completedSpS300PostProductionQcSnIds.has(String(u.SN_ID));
        const isPaused = u.IS_PAUSED === true;
        const checklistComplete = isProductionAssemblyChecklistComplete(u.CHECKLIST_RESULT);
        const serviceSerialNumber = String(u.SN_PRODUKSI || u.SN_PABRIKAN || u.SN_ID || '').trim();
        const hasServiceRequest = serviceRequestSnIds.has(serviceSerialNumber);

        let durationDisplay = '-';
        if (isFinished) durationDisplay = getFinishedAssemblyDurationDisplay(u);
        else if (isStarted) durationDisplay = `<span id="timer_${u.SN_ID}" style="color:${isPaused ? '#FCD34D' : '#6EE7B7'};font-weight:bold;">00:00:00</span>`;

        const pauseBtnLabel = isPaused ? `<i class="fas fa-play"></i> Resume` : `<i class="fas fa-pause"></i> Pause`;
        const pauseBtnClass = isPaused ? 'btn-primary' : 'btn-warning';
        const checklistLabel = checklistComplete ? `<i class="fas fa-check-double"></i> Catatan Produksi (Selesai)` : `<i class="fas fa-clipboard-check"></i> Catatan Produksi`;
        const checklistClass = checklistComplete ? 'btn-success' : 'btn-primary';
        const checklistButton = bypassProductionChecklist ? '' :
          `<button id="btnChecklist_${u.SN_ID}" class="${checklistClass} btn-disabled" disabled data-checklist-complete="${checklistComplete}" onclick="openChecklistModal('${u.SN_ID}')">${checklistLabel}</button>`;
        const hasAssemblerName = u.ASSEMBLER_NAME && u.ASSEMBLER_NAME !== '-';
        const settingButton = supportsSetting
          ? `<button id="btnSetting_${u.SN_ID}" class="${hasSavedSetting ? 'btn-success' : 'btn-primary'} ${!isFinished ? 'btn-disabled' : ''}" ${!isFinished ? 'disabled' : ''} data-setting-saved="${hasSavedSetting}" onclick="openProductionUnitSettingForSn('${u.SN_ID}')"><i class="fas ${hasSavedSetting ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${hasSavedSetting ? ' (Selesai)' : ''}</button>`
          : '';
        const qcCheckButton = supportsSetting
          ? `<button id="btnUnitQcCheck_${u.SN_ID}" class="${hasCompletedQcCheck ? 'btn-success' : 'btn-primary'} btn-disabled" disabled data-setting-saved="${hasSavedSetting}" data-qc-check-saved="${hasCompletedQcCheck}" onclick="openProductionUnitQcCheckForSn('${u.SN_ID}')"><i class="fas ${hasCompletedQcCheck ? 'fa-check-double' : 'fa-clipboard-check'}"></i> ${isPmS12 ? 'QC Post Production' : 'QC Check'}${hasCompletedQcCheck ? ' (Selesai)' : ''}</button>`
          : '';
        const infusionPumpSettingButton = isInfusionPump
          ? `<button id="btnInfusionSetting_${u.SN_ID}" class="${hasCompletedInfusionPumpSetting ? 'btn-success' : 'btn-primary'} ${!isFinished ? 'btn-disabled' : ''}" ${!isFinished ? 'disabled' : ''} data-infusion-setting-saved="${hasCompletedInfusionPumpSetting}" onclick="openInfusionPumpSettingForSn('${u.SN_ID}')"><i class="fas ${hasCompletedInfusionPumpSetting ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${hasCompletedInfusionPumpSetting ? ' (Selesai)' : ''}</button>`
          : '';
        const infusionPumpPostProductionQcButton = isInfusionPump
          ? `<button id="btnInfusionPostProductionQc_${u.SN_ID}" class="${hasCompletedInfusionPumpPostProductionQc ? 'btn-success' : 'btn-primary'} btn-disabled" disabled data-infusion-post-production-qc-saved="${hasCompletedInfusionPumpPostProductionQc}" onclick="openInfusionPumpPostProductionQcForSn('${u.SN_ID}')"><i class="fas ${hasCompletedInfusionPumpPostProductionQc ? 'fa-check-double' : 'fa-clipboard-check'}"></i> QC Post Production${hasCompletedInfusionPumpPostProductionQc ? ' (Selesai)' : ''}</button>`
          : '';
        const spS300PostProductionQcButton = isSpS300PostProductionQc
          ? `<button id="btnSpS300PostProductionQc_${u.SN_ID}" class="${hasCompletedSpS300PostProductionQc ? 'btn-success' : 'btn-primary'} btn-disabled" disabled data-sp-s300-postproduction-qc-saved="${hasCompletedSpS300PostProductionQc}" onclick="openSpS300PostProductionQcForSn('${u.SN_ID}')"><i class="fas ${hasCompletedSpS300PostProductionQc ? 'fa-check-double' : 'fa-clipboard-check'}"></i> QC Post Production${hasCompletedSpS300PostProductionQc ? ' (Selesai)' : ''}</button>`
          : '';
        const spS300SettingButton = isSpS300PostProductionQc
          ? `<button id="btnSpS300Setting_${u.SN_ID}" class="${hasCompletedSpS300Setting ? 'btn-success' : 'btn-primary'} ${!isFinished ? 'btn-disabled' : ''}" ${!isFinished ? 'disabled' : ''} data-sp-s300-setting-saved="${hasCompletedSpS300Setting}" onclick="openSpS300SettingForSn('${u.SN_ID}')"><i class="fas ${hasCompletedSpS300Setting ? 'fa-check-double' : 'fa-sliders-h'}"></i> Setting${hasCompletedSpS300Setting ? ' (Selesai)' : ''}</button>`
          : '';
        const card = document.createElement('div');
        card.className = "unit-exec-card";
        if (isPaused) card.style.borderColor = '#FCD34D';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong style="color:#3B82F6;font-size:1rem;">UNIT URUT PRODUKSI #${u.UNIT_NO}</strong>
            <div style="display:flex;gap:8px;align-items:center;">
              ${isPaused ? `<span class="badge-status" style="background:rgba(252,211,77,0.15);border-color:#FCD34D;color:#FCD34D;">⏸ PAUSED</span>` : ''}
              <span class="badge-status" id="badgeStage_${u.SN_ID}">${escapeHtml(u.CURRENT_STAGE) || 'Ready Assembly'}</span>
            </div>
          </div>
          <div class="grid-pro" style="margin-bottom:12px;">
            <div><small style="color:#94A3B8;">SN PABRIKAN:</small><br/><strong>${escapeHtml(u.SN_PABRIKAN) || '-'}</strong></div>
            <div><small style="color:#94A3B8;">SN PRODUKSI:</small><br/><strong style="color:#6EE7B7;">${escapeHtml(u.SN_PRODUKSI) || '-'}</strong></div>
            <div>
              <small style="color:#94A3B8;">NAMA PERAKIT:</small><br/>
              <select id="assemblerInput_${u.SN_ID}" ${isStarted || isFinished ? 'disabled' : ''} style="padding:4px 8px;font-size:0.8rem;background:#020617;border-radius:6px;border:1px solid #1E293B;">
                ${renderProductionAssemblerOptions(hasAssemblerName ? u.ASSEMBLER_NAME : '')}
              </select>
            </div>
            <div>
              <small style="color:#94A3B8;">DURASI PERAKITAN:</small><br/>
              <strong style="color:#FCD34D;" id="durDisplay_${u.SN_ID}">${durationDisplay}</strong>
              ${u.TOTAL_PAUSED_SEC ? `<br/><small style="color:#94A3B8;font-size:0.65rem;">Total pause: ${Math.round(u.TOTAL_PAUSED_SEC / 60)} menit</small>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button id="btnStart_${u.SN_ID}" class="btn-primary ${isStarted || isFinished || !String(hasAssemblerName ? u.ASSEMBLER_NAME : '').trim() ? 'btn-disabled' : ''}" ${isStarted || isFinished || !String(hasAssemblerName ? u.ASSEMBLER_NAME : '').trim() ? 'disabled' : ''} data-assembly-started="${Boolean(isStarted)}" data-assembly-finished="${Boolean(isFinished)}" data-bypass-production-checklist="${bypassProductionChecklist}" onclick="startUnitProduction('${u.SN_ID}')"><i class="fas fa-play"></i> Start Production</button>
              <button id="btnPause_${u.SN_ID}" class="${pauseBtnClass} btn-disabled" disabled onclick="togglePauseUnit('${u.SN_ID}')">${pauseBtnLabel}</button>
              ${checklistButton}
              <button id="btnFinish_${u.SN_ID}" class="btn-success btn-disabled" disabled onclick="finishUnitProduction('${u.SN_ID}')"><i class="fas fa-check-circle"></i> Selesai</button>
            ${infusionPumpSettingButton}
            ${infusionPumpPostProductionQcButton}
            ${settingButton}
            ${spS300SettingButton}
            ${spS300PostProductionQcButton}
            ${qcCheckButton}
            <button id="btnQc_${u.SN_ID}" class="btn-warning btn-disabled" disabled data-assembly-finished="${Boolean(isFinished)}" data-qc-requested="${Boolean(isQcRequested)}" data-qc-check-saved="${hasCompletedQcCheck}" onclick="requestQcForUnit('${u.SN_ID}')"><i class="fas fa-paper-plane"></i> Request QC</button>
            <button type="button" id="btnProductionService_${u.SN_ID}" class="btn-danger btn-disabled" disabled data-service-requested="${hasServiceRequest}" onclick="openProductionServiceRequest('${u.SN_ID}', 'ASSEMBLY')"><i class="fas fa-exclamation-triangle"></i> Request Service</button>
          </div>
        `;
        container.appendChild(card);
        const assemblerSelect = document.getElementById(`assemblerInput_${u.SN_ID}`);
        if (assemblerSelect) assemblerSelect.onchange = () => refreshLiveAssemblyActionAvailability(u.SN_ID);
        refreshLiveAssemblyActionAvailability(u.SN_ID);
        if (isStarted && !isFinished) startLiveStopwatchUI(u.SN_ID, u.START_PROD_TIME, Number(u.TOTAL_PAUSED_SEC || 0), isPaused, u.PAUSED_AT);
      });
    } else {
      container.innerHTML = `<div class="text-center text-muted">Belum ada Serial Number di-upload untuk request ini.</div>`;
    }
    await loadOperatorSummary();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

function startLiveStopwatchUI(snId, startIsoStr, totalPausedSec = 0, isPaused = false, pausedAtIso = null) {
  if (liveTimers[snId] && liveTimers[snId].interval) clearInterval(liveTimers[snId].interval);
  const startMs = startIsoStr ? new Date(startIsoStr).getTime() : Date.now();
  const pausedAtMs = pausedAtIso ? new Date(pausedAtIso).getTime() : null;

  const computeElapsed = () => {
    const nowMs = isPaused && pausedAtMs ? pausedAtMs : Date.now();
    const totalPausedMs = totalPausedSec * 1000;
    return Math.max(0, Math.floor((nowMs - startMs - totalPausedMs) / 1000));
  };
  const updateClock = () => {
    const el = document.getElementById(`timer_${snId}`);
    if (el) el.textContent = formatStopwatchTime(computeElapsed());
  };
  updateClock();
  let interval = null;
  if (!isPaused) interval = setInterval(updateClock, 1000);
  liveTimers[snId] = { interval, startIso: startIsoStr, startMs, totalPausedSec, isPaused, pausedAtMs };
}

async function startUnitProduction(snId) {
  if (!requireAccess()) return;
  const btnStart = document.getElementById(`btnStart_${snId}`);
  if (!btnStart || btnStart.disabled) return;
  const inputEl = document.getElementById(`assemblerInput_${snId}`);
  const opName = inputEl ? inputEl.value.trim() : '';
  if (!opName) {
    showMessage('Pilih Nama Perakit terlebih dahulu sebelum Start Production.', 'error');
    refreshLiveAssemblyActionAvailability(snId);
    return;
  }

  const nowIsoStr = nowIso();
  btnStart.disabled = true;
  showLoading();
  try {
    const { error } = await sb.from('production_serial_number').update({
      assembler_name: opName, start_prod_time: nowIsoStr, current_stage: 'In-Assembly',
      is_paused: false, paused_at: null, total_paused_sec: 0, updated_date: nowIsoStr
    }).eq('sn_id', snId);
    throwIf(error);

    if (inputEl) inputEl.disabled = true;
    btnStart.dataset.assemblyStarted = 'true';
    const badge = document.getElementById(`badgeStage_${snId}`);
    const durBox = document.getElementById(`durDisplay_${snId}`);
    if (badge) badge.textContent = 'In-Assembly';
    if (durBox) durBox.innerHTML = `<span id="timer_${snId}" style="color:#6EE7B7;font-weight:bold;">00:00:00</span>`;
    startLiveStopwatchUI(snId, nowIsoStr, 0, false, null);
    refreshLiveAssemblyActionAvailability(snId);
  } catch (error) {
    showMessage(`Gagal mencatat Start Production: ${error.message || error}`, 'error');
    refreshLiveAssemblyActionAvailability(snId);
  } finally {
    hideLoading();
  }
}

async function finishUnitProduction(snId) {
  if (!requireAccess()) return;
  const btnFinish = document.getElementById(`btnFinish_${snId}`);
  if (!btnFinish || btnFinish.disabled) return;
  btnFinish.disabled = true;
  showLoading();
  try {
    const { data: unitData, error: unitError } = await sb.from('production_serial_number')
      .select('*')
      .eq('sn_id', String(snId))
      .single();
    if (unitError) throw unitError;
    if (!unitData) throw new Error('Data unit production tidak ditemukan.');
    const unit = toUpper(unitData);
    if (!unit.START_PROD_TIME || unit.END_PROD_TIME) {
      throw new Error('Unit harus sedang dirakit dan belum selesai untuk menekan Selesai.');
    }
    const unitRequest = productionRequests.find(r => String(r.REQ_ID).trim() === String(unit.REQ_ID || '').trim())
      || (String(currentExecReq?.REQ_ID || '').trim() === String(unit.REQ_ID || '').trim() ? currentExecReq : null);
    const bypassProductionChecklist = isProductionDockingStationDirectAssembly(unitRequest?.PRODUCT_NAME, unitRequest?.MODEL);
    if (!bypassProductionChecklist && !isProductionAssemblyChecklistComplete(unit.CHECKLIST_RESULT)) {
      throw new Error('Lengkapi dan simpan Catatan Produksi terlebih dahulu.');
    }

  const t = liveTimers[snId];
  let totalPausedSec = t ? t.totalPausedSec : Number(unit.TOTAL_PAUSED_SEC || 0);
  if (t && t.isPaused && t.pausedAtMs) totalPausedSec += Math.floor((Date.now() - t.pausedAtMs) / 1000);

    const endTime = nowIso();
    const totalSec = Math.max(0, Math.floor((new Date(endTime) - new Date(unit.START_PROD_TIME)) / 1000));
    const netSec = Math.max(0, totalSec - totalPausedSec);
    const durationMin = netSec > 0 ? Math.max(1, Math.round(netSec / 60)) : 0;
    const { error } = await sb.from('production_serial_number').update({
      end_prod_time: endTime, prod_duration_min: durationMin, current_stage: 'Assembly Finished',
      is_paused: false, paused_at: null, total_paused_sec: totalPausedSec, updated_date: endTime
    }).eq('sn_id', snId);
    throwIf(error);

    if (t?.interval) clearInterval(t.interval);
    delete liveTimers[snId];
    const startButton = document.getElementById(`btnStart_${snId}`);
    if (startButton) startButton.dataset.assemblyFinished = 'true';
    const qcButton = document.getElementById(`btnQc_${snId}`);
    if (qcButton) qcButton.dataset.assemblyFinished = 'true';
    const badge = document.getElementById(`badgeStage_${snId}`);
    const durBox = document.getElementById(`durDisplay_${snId}`);
    if (badge) badge.textContent = 'Assembly Finished';
    if (durBox) durBox.textContent = `${durationMin} Menit (${formatStopwatchTime(netSec)})`;
    refreshLiveAssemblyActionAvailability(snId);
    showMessage(bypassProductionChecklist
      ? 'Perakitan selesai. Tombol Request QC kini dapat digunakan.'
      : 'Perakitan selesai. Tombol Setting kini dapat digunakan.');
    setTimeout(() => loadOperatorSummary(), 800);
  } catch (error) {
    showMessage(`Gagal menyelesaikan perakitan: ${error.message || error}`, 'error');
    refreshLiveAssemblyActionAvailability(snId);
  } finally {
    hideLoading();
  }
}

// ================================================================
// OPERATOR SUMMARY
// ================================================================
async function loadOperatorSummary() {
  const reqId = document.getElementById('execReqSelect')?.value;
  const panel = document.getElementById('operatorSummaryPanel');
  if (!panel) return;
  if (!reqId) { panel.style.display = 'none'; return; }
  panel.style.display = 'block';
  const tbody = document.getElementById('tableBodyOperatorSummary');
  if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted"><i class="fas fa-spinner fa-spin"></i> Memuat data operator...</td></tr>`;

  try {
    const { data, error } = await sb.from('production_serial_number')
      .select('assembler_name, prod_duration_min, total_paused_sec, start_prod_time, end_prod_time, unit_no, sn_produksi')
      .eq('req_id', reqId).not('end_prod_time', 'is', null)
      .not('assembler_name', 'is', null).neq('assembler_name', '-');
    if (error) throw error;

    if (!data || data.length === 0) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada unit yang selesai dirakit untuk request ini.</td></tr>`;
      renderOperatorSummaryCards([]); _operatorStatsCache = []; return;
    }

    const filterEl = document.getElementById('opSummaryFilter');
    const filter = filterEl ? filterEl.value : 'ALL';
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const filtered = data.filter(row => {
      if (filter === 'ALL') return true;
      const endTime = new Date(row.end_prod_time);
      if (filter === 'TODAY') return endTime >= startOfDay;
      if (filter === 'WEEK')  return endTime >= weekAgo;
      if (filter === 'MONTH') return endTime >= startOfMonth;
      return true;
    });

    const grouped = {};
    filtered.forEach(row => {
      const op = String(row.assembler_name || '').trim();
      if (!op) return;
      if (!grouped[op]) grouped[op] = { name: op, units: [], durations: [], pauses: [], totalDuration: 0, totalPause: 0 };
      const dur = Number(row.prod_duration_min || 0);
      const pause = Math.round(Number(row.total_paused_sec || 0) / 60);
      grouped[op].units.push(row); grouped[op].durations.push(dur); grouped[op].pauses.push(pause);
      grouped[op].totalDuration += dur; grouped[op].totalPause += pause;
    });

    const operatorStats = Object.values(grouped).map(g => {
      const totalUnits = g.units.length;
      const validDurs = g.durations.filter(d => d > 0);
      const avgDur = validDurs.length > 0 ? validDurs.reduce((a, b) => a + b, 0) / validDurs.length : null;
      const minDur = validDurs.length > 0 ? Math.min(...validDurs) : null;
      const maxDur = validDurs.length > 0 ? Math.max(...validDurs) : null;
      const totalWork = g.totalDuration + g.totalPause;
      const efficiency = (totalWork > 0 && g.totalDuration > 0) ? Math.round((g.totalDuration / totalWork) * 100) : null;
      return {
        name: g.name, totalUnits,
        avgDur: avgDur === null ? null : Number(avgDur.toFixed(1)),
        minDur, maxDur, totalDuration: g.totalDuration, totalPause: g.totalPause, efficiency
      };
    });

    operatorStats.sort((a, b) => {
      if (a.totalUnits !== b.totalUnits) return b.totalUnits - a.totalUnits;
      if (a.avgDur === null && b.avgDur !== null) return 1;
      if (b.avgDur === null && a.avgDur !== null) return -1;
      if (a.avgDur !== null && b.avgDur !== null && a.avgDur !== b.avgDur) return a.avgDur - b.avgDur;
      if (a.efficiency === null && b.efficiency !== null) return 1;
      if (b.efficiency === null && a.efficiency !== null) return -1;
      if (a.efficiency !== null && b.efficiency !== null && a.efficiency !== b.efficiency) return b.efficiency - a.efficiency;
      return a.name.localeCompare(b.name);
    });

    _operatorStatsCache = operatorStats;
    window._operatorStatsCache = operatorStats;
    renderOperatorSummaryCards(operatorStats);
    renderOperatorSummaryTable(operatorStats);
  } catch (e) {
    console.error('[OperatorSummary] Error:', e);
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  }
}

function renderOperatorSummaryCards(stats) {
  const container = document.getElementById('opSummaryCards');
  if (!container) return;
  if (!stats || stats.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#64748B;padding:1rem;font-size:0.85rem;">Belum ada data untuk ditampilkan.</div>`;
    return;
  }
  const totalUnits = stats.reduce((s, x) => s + x.totalUnits, 0);
  const totalPause = stats.reduce((s, x) => s + x.totalPause, 0);
  const validOps = stats.filter(x => x.avgDur !== null);
  const avgAll = validOps.length > 0 ? (validOps.reduce((s, x) => s + x.avgDur, 0) / validOps.length).toFixed(1) : 'N/A';
  const bestOp = stats[0];
  const cardStyle = `background:rgba(15,23,42,0.7);border:1px solid #334155;border-radius:12px;padding:0.9rem 1rem;`;

  container.innerHTML = `
    <div style="${cardStyle}"><div style="font-size:0.65rem;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;"><i class="fas fa-users"></i> Total Operator</div><div style="font-size:1.5rem;font-weight:700;color:#60A5FA;">${stats.length}</div><div style="font-size:0.7rem;color:#64748B;margin-top:2px;">${totalUnits} unit selesai</div></div>
    <div style="${cardStyle}"><div style="font-size:0.65rem;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;"><i class="fas fa-stopwatch"></i> Avg Durasi Tim</div><div style="font-size:1.5rem;font-weight:700;color:#6EE7B7;">${avgAll}</div><div style="font-size:0.7rem;color:#64748B;margin-top:2px;">${avgAll === 'N/A' ? 'data belum cukup' : 'menit / unit'}</div></div>
    <div style="${cardStyle}"><div style="font-size:0.65rem;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;"><i class="fas fa-pause-circle"></i> Total Pause</div><div style="font-size:1.5rem;font-weight:700;color:#FCD34D;">${totalPause}</div><div style="font-size:0.7rem;color:#64748B;margin-top:2px;">menit (semua operator)</div></div>
    <div style="${cardStyle};border-color:#10B981;"><div style="font-size:0.65rem;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;"><i class="fas fa-trophy" style="color:#FCD34D;"></i> Operator Terbaik</div><div style="font-size:1.1rem;font-weight:700;color:#10B981;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(bestOp.name)}">${escapeHtml(bestOp.name)}</div><div style="font-size:0.7rem;color:#64748B;margin-top:2px;">${bestOp.totalUnits} unit · avg ${bestOp.avgDur === null ? 'N/A' : bestOp.avgDur + ' mnt'} · efisiensi ${bestOp.efficiency === null ? 'N/A' : bestOp.efficiency + '%'}</div></div>
  `;
}

function renderOperatorSummaryTable(stats) {
  const tbody = document.getElementById('tableBodyOperatorSummary');
  if (!tbody) return;
  if (!stats || stats.length === 0) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data.</td></tr>`; return; }
  tbody.innerHTML = '';
  stats.forEach((s, idx) => {
    const rank = idx + 1;
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
    let effColor = '#94A3B8', effDisplay = 'N/A', effBarWidth = 0;
    if (s.efficiency !== null) {
      effDisplay = s.efficiency + '%'; effBarWidth = s.efficiency;
      if (s.efficiency >= 90) effColor = '#10B981';
      else if (s.efficiency >= 75) effColor = '#FCD34D';
      else if (s.efficiency >= 60) effColor = '#F59E0B';
      else effColor = '#EF4444';
    }
    const tr = document.createElement('tr');
    if (rank === 1 && s.efficiency !== null) tr.style.background = 'rgba(16,185,129,0.08)';
    tr.innerHTML = `
      <td style="text-align:center;font-weight:700;font-size:1rem;">${medal}</td>
      <td><strong style="color:#E2E8F0;">${escapeHtml(s.name)}</strong></td>
      <td style="text-align:center;color:#60A5FA;font-weight:600;">${s.totalUnits}</td>
      <td style="text-align:center;color:#6EE7B7;font-weight:600;">${s.avgDur === null ? '<span style="color:#64748B;font-style:italic;">N/A</span>' : s.avgDur + ' mnt'}</td>
      <td style="text-align:center;color:#10B981;">${s.minDur === null ? 'N/A' : s.minDur + ' mnt'}</td>
      <td style="text-align:center;color:#FCA5A5;">${s.maxDur === null ? 'N/A' : s.maxDur + ' mnt'}</td>
      <td style="text-align:center;color:#FCD34D;">${s.totalDuration} mnt</td>
      <td style="text-align:center;color:#FCD34D;">${s.totalPause} mnt</td>
      <td style="text-align:center;"><span style="color:${effColor};font-weight:700;">${effDisplay}</span><div style="height:4px;background:#1E293B;border-radius:2px;margin-top:3px;overflow:hidden;"><div style="width:${effBarWidth}%;height:100%;background:${effColor};"></div></div></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderOperatorSummary() {
  const cached = _operatorStatsCache || window._operatorStatsCache;
  if (cached) { renderOperatorSummaryCards(cached); renderOperatorSummaryTable(cached); }
  else loadOperatorSummary();
}

const PRODUCTION_SERVICE_STAGES = {
  ASSEMBLY: 'Perakitan Lv2 → FG',
  SETTING: 'Setting',
  POST_PRODUCTION_QC: 'QC Post Production'
};

function openProductionServiceRequest(snId, stage) {
  if (!requireAccess()) return;
  const serviceButton = document.getElementById(`btnProductionService_${snId}`);
  if (!serviceButton || serviceButton.disabled) {
    showMessage('Request Service aktif setelah perakitan selesai dan Catatan Produksi lengkap.', 'error');
    return;
  }
  const stageLabel = PRODUCTION_SERVICE_STAGES[stage];
  if (!stageLabel || !currentExecReq) {
    showMessage('Informasi proses produksi tidak tersedia. Muat ulang daftar unit terlebih dahulu.', 'error');
    return;
  }
  const modal = document.getElementById('productionServiceRequestModal');
  const info = document.getElementById('productionServiceRequestInfo');
  const issue = document.getElementById('productionServiceRequestIssue');
  if (!modal || !info || !issue) {
    showMessage('Form Request Service Production tidak ditemukan.', 'error');
    return;
  }
  currentProductionServiceRequest = {
    snId: String(snId),
    reqId: String(currentExecReq.REQ_ID),
    stage: stageLabel
  };
  info.innerHTML = `<strong>Proses:</strong> ${escapeHtml(stageLabel)}<br><strong>Request Production:</strong> ${escapeHtml(currentExecReq.REQ_ID)}<br><strong>Produk:</strong> ${escapeHtml(currentExecReq.PRODUCT_NAME || '-')}<br><strong>Unit:</strong> ${escapeHtml(snId)}`;
  issue.value = '';
  modal.style.display = 'flex';
  issue.focus();
}

function closeProductionServiceRequestModal() {
  const modal = document.getElementById('productionServiceRequestModal');
  if (modal) modal.style.display = 'none';
  currentProductionServiceRequest = null;
}

async function generateProductionServiceRequestId(date = new Date()) {
  const prefix = `SRV ${date.getFullYear()}/PRD/`;
  const { data, error } = await sb.from('request')
    .select('request_id')
    .like('request_id', `${prefix}%`)
    .order('request_id', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const match = String(data?.request_id || '').match(/\/(\d+)$/);
  const lastNumber = match ? Number(match[1]) : 0;
  return `${prefix}${String(lastNumber + 1).padStart(5, '0')}`;
}

async function submitProductionServiceRequest() {
  if (!requireAccess()) return;
  const state = currentProductionServiceRequest;
  const issue = String(document.getElementById('productionServiceRequestIssue')?.value || '').trim();
  const submitButton = document.getElementById('btnSubmitProductionServiceRequest');
  if (!state) {
    showMessage('Pilih unit production terlebih dahulu.', 'error');
    return;
  }
  if (!issue) {
    showMessage('Jelaskan kerusakan atau kondisi unit sebelum mengirim request.', 'error');
    return;
  }
  if (submitButton) submitButton.disabled = true;
  showLoading();
  try {
    const { data: unit, error: unitError } = await sb.from('production_serial_number')
      .select('sn_id, req_id, unit_no, sn_pabrikan, sn_produksi, sn_customer, assembler_name, start_prod_time, end_prod_time, checklist_result')
      .eq('sn_id', state.snId)
      .single();
    if (unitError) throw unitError;
    if (!unit) throw new Error('Data unit production tidak ditemukan.');
    const productionUnit = toUpper(unit);
    if (!productionUnit.START_PROD_TIME || productionUnit.START_PROD_TIME === '-'
      || !productionUnit.END_PROD_TIME || productionUnit.END_PROD_TIME === '-') {
      throw new Error('Request Service hanya dapat dikirim setelah perakitan selesai.');
    }
    if (!isProductionAssemblyChecklistComplete(productionUnit.CHECKLIST_RESULT)) {
      throw new Error('Lengkapi dan simpan Catatan Produksi terlebih dahulu.');
    }
    const req = productionRequests.find(r => String(r.REQ_ID) === state.reqId);
    const now = new Date();
    const requestId = await generateProductionServiceRequestId(now);
    const serialNumber = productionUnit.SN_PRODUKSI || productionUnit.SN_PABRIKAN || productionUnit.SN_ID;
    const { data: existingServiceRequest, error: existingServiceRequestError } = await sb.from('request')
      .select('request_id')
      .eq('instansi', `Request Production: ${state.reqId}`)
      .eq('serial_number', serialNumber)
      .limit(1)
      .maybeSingle();
    if (existingServiceRequestError) throw existingServiceRequestError;
    if (existingServiceRequest) {
      const serviceButton = document.getElementById(`btnProductionService_${state.snId}`);
      if (serviceButton) {
        serviceButton.dataset.serviceRequested = 'true';
        refreshLiveAssemblyActionAvailability(state.snId);
      }
      showMessage(`Request Service untuk ${serialNumber} sudah pernah dikirim.`, 'warning');
      return;
    }
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const payload = {
      request_id: requestId,
      tanggal_request: localDate,
      jam_request: now.toTimeString().slice(0, 8),
      nama_alat: req?.PRODUCT_NAME || 'Unit Production',
      tipe: req?.MODEL || '',
      serial_number: serialNumber,
      kerusakan: issue,
      instansi: `Request Production: ${state.reqId}`,
      divisi: `Produksi - ${state.stage}`,
      nama_pemohon: currentSession.full_name || currentSession.username || productionUnit.ASSEMBLER_NAME || 'Tim Produksi',
      tlp: '',
      email: '',
      prioritas: 'NORMAL',
      status: 'REQUEST'
    };
    const { error } = await sb.from('request').insert([payload]);
    if (error) throw error;
    const serviceButton = document.getElementById(`btnProductionService_${state.snId}`);
    if (serviceButton) {
      serviceButton.dataset.serviceRequested = 'true';
      refreshLiveAssemblyActionAvailability(state.snId);
    }
    showMessage(`Request Service ${requestId} untuk ${serialNumber} berhasil dikirim ke Service.`, 'success');
    closeProductionServiceRequestModal();
    const container = document.getElementById('productionErrorsContainer');
    if (container) await loadProductionErrors();
  } catch (error) {
    console.error('[Production Service Request] Error:', error);
    showMessage(`Gagal mengirim Request Service: ${error.message || error}`, 'error');
  } finally {
    if (submitButton) submitButton.disabled = false;
    hideLoading();
  }
}

async function loadProductionErrors() {
  const container = document.getElementById('productionErrorsContainer');
  if (!container) return;
  container.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Memuat daftar error production...</div>';
  try {
    const { data: requests, error: requestError } = await sb.from('request')
      .select('request_id, tanggal_request, nama_alat, tipe, serial_number, kerusakan, instansi, divisi, nama_pemohon, status')
      .like('divisi', 'Produksi - %')
      .order('tanggal_request', { ascending: false });
    if (requestError) throw requestError;
    const productionRequestsList = (requests || []).filter(row =>
      String(row.instansi || '').startsWith('Request Production: ')
    );
    if (productionRequestsList.length === 0) {
      container.innerHTML = '<div class="text-center text-muted" style="padding:2rem;">Belum ada unit error dari Request Production.</div>';
      return;
    }

    const requestIds = productionRequestsList.map(row => row.request_id).filter(Boolean);
    const { data: services, error: serviceError } = requestIds.length
      ? await sb.from('service')
        .select('request_id, no_service, status, teknisi, updated_at')
        .in('request_id', requestIds)
      : { data: [], error: null };
    if (serviceError) throw serviceError;
    const servicesByRequestId = new Map((services || []).map(row => [String(row.request_id), row]));
    const rows = productionRequestsList.map(row => {
      const service = servicesByRequestId.get(String(row.request_id));
      const reqId = String(row.instansi).replace('Request Production: ', '');
      return `<tr>
        <td><strong>${escapeHtml(row.request_id)}</strong><br><small>${escapeHtml(row.tanggal_request || '-')}</small></td>
        <td>${escapeHtml(reqId)}</td>
        <td>${escapeHtml(row.nama_alat || '-')}<br><small>${escapeHtml(row.tipe || '-')}</small></td>
        <td><strong>${escapeHtml(row.serial_number || '-')}</strong></td>
        <td>${escapeHtml(String(row.divisi || '').replace('Produksi - ', ''))}</td>
        <td style="white-space:pre-wrap;">${escapeHtml(row.kerusakan || '-')}</td>
        <td>${escapeHtml(service?.no_service || '-')}</td>
        <td>${escapeHtml(service?.status || row.status || 'REQUEST')}</td>
        <td>${escapeHtml(service?.teknisi || '-')}</td>
      </tr>`;
    }).join('');
    container.innerHTML = `<table class="service-table"><thead><tr>
      <th>Request Service / Tanggal</th><th>Request Production</th><th>Produk / Tipe</th><th>SN Unit</th>
      <th>Proses</th><th>Kerusakan</th><th>No Service</th><th>Status Service</th><th>Teknisi</th>
    </tr></thead><tbody>${rows}</tbody></table>`;
  } catch (error) {
    console.error('[Production Errors] Load error:', error);
    container.innerHTML = `<div class="text-center" style="padding:2rem;color:#FCA5A5;">Gagal memuat daftar error production: ${escapeHtml(error.message || error)}</div>`;
  }
}

// ================================================================
// REQUEST QC
// ================================================================
async function requestQcForUnit(snId) {
  if (!requireAccess()) return;
  const btnQc = document.getElementById(`btnQc_${snId}`);
  const badge = document.getElementById(`badgeStage_${snId}`);

  if (!btnQc || btnQc.disabled || btnQc.dataset.qcRequested === 'true'
    || btnQc.dataset.qcRequestPending === 'true') return;
  btnQc.dataset.qcRequestPending = 'true';
  refreshProductionQcButtonAvailability(snId);
  let requestCreated = false;
  showLoading();
  try {
    const { data: snRow, error: snErr } = await sb.from('production_serial_number').select('*').eq('sn_id', snId).single();
    if (snErr || !snRow) throw new Error("Data SN tidak ditemukan.");
    const sn = toUpper(snRow);

    if (!sn.SN_PRODUKSI || String(sn.SN_PRODUKSI).trim() === '-' || String(sn.SN_PRODUKSI).trim() === '') {
       showMessage("❌ Gagal Request QC: Unit ini belum memiliki SN Produksi. Silakan input SN terlebih dahulu.", "error");
       refreshProductionQcButtonAvailability(snId);
       return;
    }

    const reqId = sn.REQ_ID || null;
    const reqInfo = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId || '').trim())
      || (String(currentExecReq?.REQ_ID || '').trim() === String(reqId || '').trim() ? currentExecReq : null);
    const manufacturerName = reqInfo ? reqInfo.MANUFACTURER_NAME : null;
    const productName      = reqInfo ? reqInfo.PRODUCT_NAME      : null;
    const modelType        = reqInfo ? (reqInfo.MODEL || null)   : null;
    const bypassProductionChecklist = isProductionDockingStationDirectAssembly(productName, modelType);
    const temporaryLv2ActionBypass = isProductionTemporaryLv2ActionBypass(productName, modelType);
    if (!bypassProductionChecklist && !temporaryLv2ActionBypass && !isProductionAssemblyChecklistComplete(sn.CHECKLIST_RESULT)) {
      throw new Error('Lengkapi dan simpan semua item wajib Catatan Produksi terlebih dahulu.');
    }
    if (!temporaryLv2ActionBypass && (!sn.END_PROD_TIME || sn.END_PROD_TIME === '-')) {
      showMessage("Request QC hanya dapat dilakukan setelah unit ditekan Selesai.", "error");
      refreshProductionQcButtonAvailability(snId);
      return;
    }
    if (!bypassProductionChecklist && !temporaryLv2ActionBypass) {
      const isInfusionPump = isProductionInfusionPumpProduct(productName);
      const isSpS300 = isProductionSpS300PostProductionQc(productName, modelType);
      const qcCheckConfig = getProductionUnitQcCheckConfig(productName);
      const { data: settingRecord, error: settingError } = await sb.from('production_unit_setting')
        .select('*')
        .eq('sn_id', String(snId))
        .maybeSingle();
      if (settingError) throw settingError;
      if (!isProductionUnitSettingComplete(settingRecord, productName)) {
        throw new Error('Lengkapi dan simpan seluruh checklist Setting unit terlebih dahulu.');
      }
      if (isInfusionPump) {
        if (!isProductionInfusionPumpPostProductionQcComplete(settingRecord?.infusion_pump_postproduction_qc_checks)) {
          throw new Error('Lengkapi dan simpan seluruh checklist QC Post Production terlebih dahulu.');
        }
      } else if (isSpS300) {
        if (!isProductionSpS300PostProductionQcComplete(settingRecord?.sp_s300_postproduction_qc_checks)) {
          throw new Error('Lengkapi dan simpan seluruh checklist QC Post Production terlebih dahulu.');
        }
      } else if (qcCheckConfig) {
        if (!isProductionUnitQcCheckComplete(settingRecord, productName)) {
          throw new Error('Lengkapi dan simpan seluruh checklist QC Post Production terlebih dahulu.');
        }
      } else {
        throw new Error('Checklist Setting dan QC untuk model ini belum tersedia. Request QC tetap dikunci.');
      }
    }
    if (['REQUESTED', 'PASSED'].includes(String(sn.STATUS_QC || '').toUpperCase())) {
      if (btnQc) {
        btnQc.dataset.qcRequested = 'true';
        refreshProductionQcButtonAvailability(snId);
      }
      showMessage('Request QC untuk unit ini sudah pernah dikirim.', 'warning');
      return;
    }

    const { data: existingReqs, error: existErr } = await sb.from('qc_requests').select('id, status, qc_count').eq('sn_id', String(snId));
    if (existErr) throw existErr;
    const isPassed = (existingReqs || []).some(r => r.status === 'pass');
    const hasActiveRequest = (existingReqs || []).some(r => ['pending', 'scheduled', 'in_progress'].includes(String(r.status || '').toLowerCase()));
    if (isPassed || hasActiveRequest) {
      if (btnQc) {
        btnQc.dataset.qcRequested = 'true';
        refreshProductionQcButtonAvailability(snId);
      }
      showMessage(isPassed
        ? 'Unit ini sudah berstatus QC PASS — request dikunci.'
        : 'Unit ini sudah memiliki Request QC aktif.', 'warning');
      return;
    }
    const qcCount = (existingReqs ? existingReqs.length : 0) + 1;
    const payloadQC = {
      source: 'production', no_service: null, req_id: reqId, sn_id: String(snId),
      sn_produksi: sn.SN_PRODUKSI || null, sn_customer: sn.SN_CUSTOMER || null,
      manufacturer: manufacturerName, product: productName, product_type: modelType,
      qc_count: qcCount, requester_divisi: 'Produksi',
      requester_name: sn.ASSEMBLER_NAME || currentSession.username || 'Tim Produksi',
      priority: 'normal', description: `Request QC dari Produksi — unit SN ${sn.SN_PRODUKSI || '-'}`,
      technician_note: null, status: 'pending', request_date: new Date().toISOString()
    };
    const { data: inserted, error: insErr } = await sb.from('qc_requests').insert([payloadQC]).select();
    if (insErr) { let hint = insErr.message || ''; if (hint.toLowerCase().includes('does not exist')) hint = 'Tabel qc_requests belum dibuat. Jalankan DDL terlebih dahulu.'; throw new Error(hint); }
    requestCreated = true;
    if (btnQc) {
      btnQc.dataset.qcRequested = 'true';
      refreshProductionQcButtonAvailability(snId);
    }
    const { error: updateError } = await sb.from('production_serial_number')
      .update({ status_qc: 'REQUESTED', current_stage: 'Waiting QC Inspection', updated_date: nowIso() })
      .eq('sn_id', snId);
    if (updateError) throw updateError;
    if (badge) badge.textContent = "Waiting QC Inspection";
    showMessage(`✅ Unit ${sn.SN_PRODUKSI || snId} berhasil dikirim ke Request QC!`, "success");
  } catch (e) {
    console.error('[QC-Production] Error:', e);
    showMessage(requestCreated
      ? `Request QC sudah dibuat, tetapi status unit gagal diperbarui: ${e.message}`
      : "❌ Gagal request QC: " + e.message, 'error');
  } finally {
    if (btnQc) {
      delete btnQc.dataset.qcRequestPending;
      if (requestCreated) btnQc.dataset.qcRequested = 'true';
    }
    refreshProductionQcButtonAvailability(snId);
    hideLoading();
  }
}

// ================================================================
// PAUSE / RESUME
// ================================================================
async function togglePauseUnit(snId) {
  if (!requireAccess()) return;
  const btnPause = document.getElementById(`btnPause_${snId}`);
  if (!btnPause || btnPause.disabled) return;
  const t = liveTimers[snId];
  if (!t) { showMessage('Timer belum berjalan. Mulai Start Production dulu.', 'error'); return; }
  btnPause.disabled = true;
  const timerEl = document.getElementById(`timer_${snId}`);
  const badge = document.getElementById(`badgeStage_${snId}`);
  const durBox = document.getElementById(`durDisplay_${snId}`);

  try {
    if (!t.isPaused) {
      const nowMs = Date.now();
      const pausedAt = new Date(nowMs).toISOString();
      const { error } = await sb.from('production_serial_number').update({
        is_paused: true, paused_at: pausedAt, current_stage: 'Paused', updated_date: nowIso()
      }).eq('sn_id', snId);
      throwIf(error);
      t.isPaused = true;
      t.pausedAtMs = nowMs;
      if (t.interval) { clearInterval(t.interval); t.interval = null; }
      if (timerEl) timerEl.style.color = '#FCD34D';
      btnPause.innerHTML = '<i class="fas fa-play"></i> Resume';
      btnPause.classList.remove('btn-warning');
      btnPause.classList.add('btn-primary');
      if (badge) badge.textContent = 'Paused';
      if (durBox) durBox.style.opacity = '0.7';
      showMessage('Timer dijeda.', 'warning');
    } else {
      const nowMs = Date.now();
      const pausedDurationSec = Math.floor((nowMs - (t.pausedAtMs || nowMs)) / 1000);
      const newTotalPausedSec = (t.totalPausedSec || 0) + pausedDurationSec;
      const { error } = await sb.from('production_serial_number').update({
        is_paused: false, paused_at: null, total_paused_sec: newTotalPausedSec,
        current_stage: 'In-Assembly', updated_date: nowIso()
      }).eq('sn_id', snId);
      throwIf(error);
      t.isPaused = false;
      t.pausedAtMs = null;
      t.totalPausedSec = newTotalPausedSec;
      if (timerEl) timerEl.style.color = '#6EE7B7';
      btnPause.innerHTML = '<i class="fas fa-pause"></i> Pause';
      btnPause.classList.remove('btn-primary');
      btnPause.classList.add('btn-warning');
      if (badge) badge.textContent = 'In-Assembly';
      if (durBox) durBox.style.opacity = '1';
      startLiveStopwatchUI(snId, t.startIso, newTotalPausedSec, false, null);
      showMessage(`Timer dilanjutkan (pause: ${Math.round(pausedDurationSec / 60)} menit).`, 'success');
    }
  } catch (error) {
    showMessage(`Gagal memperbarui status Pause: ${error.message || error}`, 'error');
  } finally {
    refreshLiveAssemblyActionAvailability(snId);
  }
}

// ================================================================
// CHECKLIST PRODUKSI (Per SN / IPC Final)
// ================================================================
function isSpS300ProductionChecklist(productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase().replace(/^NAB\s+/, '');
  const product = normalize(productName);
  const model = normalize(modelType);
  return isProductionSpS300PostProductionQc(productName, modelType)
    || (product === 'SYRINGE PUMP' && (!model || model === '-'));
}

function isPmS12ProductionChecklist(productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase().replace(/^NAB\s+/, '');
  const product = normalize(productName);
  const model = normalize(modelType);
  const isPmS12Model = model === 'PM S12' || model === 'S12' || model === 'PATIENT MONITOR S12';
  return product === 'PATIENT MONITOR' && isPmS12Model;
}

function getBuiltInChecklistTemplate(manufacturer, productName, modelType) {
  const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const normalizeProduct = normalize(productName);
  const toChecklistItems = groups => {
    let stepNo = 0;
    const items = [];
    groups.forEach(group => group.steps.forEach(([step_name, step_description]) => {
      items.push({
        step_no: ++stepNo,
        step_name,
        step_description,
        group_no: group.group_no,
        group_name: group.group_name,
        is_required: true
      });
    }));
    return items;
  };

  if (isSpS300ProductionChecklist(productName, modelType)) {
    const assemblyGroups = [
      { group_no: 1, group_name: 'Langkah Pertama (Perakitan Komponen Backshell)', steps: [
        ['Pasangkan Mainboard pada Backshell, kemudian kencangkan dengan baut', ''],
        ['Pasangkan AC Connector dan Cover Connector AC pada Backshell, kemudian pasang socket male ke socket female pada Mainboard', ''],
        ['Pasangkan Speaker pada Backshell, kemudian pasang socket male ke socket female pada Mainboard', ''],
        ['Masukkan Power Supply Board ke dalam Power Supply Case, kemudian pasangkan pada Backshell menggunakan baut, lalu pasang socket male ke socket female pada Mainboard', ''],
        ['Pasangkan Connection Board Docking Station pada Backshell, kemudian pasang socket male ke socket female pada Mainboard', ''],
        ['Pastikan seluruh socket terpasang dengan baik', '']
      ]},
      { group_no: 2, group_name: 'Langkah Kedua (Perakitan Panel Motor Module)', steps: [
        ['Pasangkan Motor pada Motor Module with LCD kemudian hubungkan socket female dengan konektor male', ''],
        ['Pasangkan Air Bubble sensor (Ultrasound) pada Motor Module with LCD kemudian hubungkan soket female dengan konektor male', ''],
        ['Pasangkan Motor pada Motor Module with LCD kemudian hubungkan socket female dengan konektor male', ''],
        ['Pastikan seluruh socket terpasang dengan baik', '']
      ]},
      { group_no: 3, group_name: 'Langkah Ketiga (Penggabungan Panel Motor Module dengan Backshell)', steps: [
        ['Rakit dan pasangkan Panel Motor Module pada Backshell kemudian hubungkan socket female dengan konektor male', ''],
        ['Kencangkan dengan baut Panel Motor Module pada Backshell sehingga Panel Motor Module terpasang dengan baik', '']
      ]},
      { group_no: 4, group_name: 'Langkah Keempat (Penggabungan Panel Motor Module, Backshell dan Top Casing)', steps: [
        ['Pasangkan Top Casing pada Panel Motor Module dan Backshell yang sudah terpasang komponen-komponen pada saat penutupan/penggabungan keseluruhan posisi kisi-kisi samping kiri dan kanan Top Casing harus masuk secara presisi pada guide', ''],
        ['Top Casing baru boleh dirapatkan, jika sudah terpasang sempurna kedua bagian tersebut, kencangkan sambungan dengan pada lubang baut tersedia pada bagian Backshell', ''],
        ['Pasangkan Baterai pada slot-nya yang terdapat dibagian bawah Backshell pastikan konektor terpasang sesuai dan kabel tidak tertekuk parah, lalu pasangkan Battery Cover pada slot Baterai kemudian kencangkan dengan baut', ''],
        ['Pasangkan Fixer pada dratnya yang berada dibagian belakang unit', '']
      ]},
      { group_no: 5, group_name: 'Langkah Kelima (Pengecekan Kompatibilitas Aksesoris)', steps: [
        ['Pasangkan Fixer pada dratnya yang berada dibagian belakang unit, jika sudah sesuai lepaskan fixer untuk dikemas terpisah dengan unit dalam 1 kemasan', ''],
        ['Pasangkan Handle pada guide-nya yang berada dibagian atas unit, jika sudah sesuai lepaskan Handle untuk dikemas terpisah dengan unit dalam 1 kemasan', ''],
        ['Pasangkan Power Cord pada slot-nya yang berada dibagian belakang unit, jika sudah sesuai lepaskan Power Cord untuk dikemas terpisah dengan unit dalam 1 kemasan', '']
      ]}
    ];
    return {
      label: 'Bawaan aplikasi: Syringe Pump SP S300',
      items: toChecklistItems(assemblyGroups)
    };
  }

  if (isPmS12ProductionChecklist(productName, modelType)) {
    const assemblyGroups = [
      { group_no: 1, group_name: 'Langkah Pertama', steps: [
        ['Pasang modul atau rangkaian catu daya', 'Pasangkan modul atau rangkaian catu daya pada front shell yang telah dialasi cover plastic berwarna hitam. Pastikan posisi dudukan dan arah pemasangan kabel power AC sesuai.'],
        ['Hubungkan output power supply', 'Hubungkan kabel output konektor power supply male socket dengan socket female yang berada pada mainboard.']
      ]},
      { group_no: 2, group_name: 'Langkah Kedua', steps: [
        ['Pasang LED Indicator (alarm lamp)', 'Pasangkan LED Indicator (alarm lamp) pada kisi sebelah kanan atas front body shell. Pastikan arah dudukan PCB sesuai, lalu eratkan dengan memasang 2 skrup pada PCB.'],
        ['Hubungkan konektor LED Indicator', 'Hubungkan kabel konektor LED Indicator ke socket female pada mainboard.'],
        ['Pasang speaker', 'Pasangkan speaker pada sisi samping kiri frontshell dekat motor pompa NIBP. Cukup masukkan atau selipkan speaker pada sisi kisi unit hingga mentok. Desain kisi akan mengunci dudukan speaker.'],
        ['Hubungkan konektor speaker', 'Hubungkan kabel konektor male speaker dengan konektor female pada mainboard.']
      ]},
      { group_no: 3, group_name: 'Langkah Ketiga', steps: [
        ['Pasang multiparameter connector dan PCB processing', 'Pasangkan multiparameter connector bersama PCB processing pada sisi kanan frontshell.'],
        ['Hubungkan selang NIBP', 'Hubungkan selang NIBP dari front shell ke konektor outlet NIBP yang terhubung pada sensor tekanan pada mainboard dengan valve udara serta motor pompa udara.'],
        ['Kunci multiparameter connector', 'Setelah selang NIBP terpasang dengan sesuai dan erat, masukkan kisi multiparameter connector pada kisi frontshell sebelah kanan sesuai jalur penempatan. Eratkan dengan skrup pada 2 titik pengunci dan pastikan terpasang erat.'],
        ['Hubungkan tiga konektor ke mainboard', 'Terdapat 3 socket kabel male yang harus dihubungkan dengan socket female pada mainboard. Hubungkan sesuai ukuran socket; ukuran socket berbeda-beda untuk memudahkan pemasangan.']
      ]},
      { group_no: 4, group_name: 'Langkah Keempat', steps: [
        ['Hubungkan kabel AC dan grounding', 'Sebelum digabungkan, sambungkan kabel socket AC yang terdapat ferit ke socket male pada power supply. Pasangkan kabel grounding dengan dibautkan pada lempengan plat metal di dudukan bagian bawah power supply.'],
        ['Gabungkan rearshell dengan frontshell', 'Pasangkan rearshell dengan frontshell. Pastikan dudukan kisi kedua body terpasang sesuai dan rapi. Tekan perlahan sisi tepi kedua body hingga kedua kisi saling mengunci.'],
        ['Eratkan sambungan body', 'Eratkan setiap titik sambungan body dengan baut.'],
        ['Sambungkan baterai', 'Pasang baterai pada bagian dudukan bawah unit. Hubungkan konektor baterai ke socket baterai unit.'],
        ['Rapikan kabel dan tutup ruang baterai', 'Pada saat pemasangan baterai, atur posisi kabel serapi mungkin untuk menghindari kabel terjepit. Kemudian tutup kembali penutup tempat baterai.']
      ]}
    ];
    return {
      label: 'Bawaan aplikasi: GUANGDONG BIOLIGHT MEDITECH CO., LTD / PATIENT MONITOR / PM S12',
      items: toChecklistItems(assemblyGroups)
    };
  }

  if (['ELECTROCARDIOGRAPH', 'ELECTROCARDIOGRAPHY', 'ECG'].includes(normalizeProduct)) {
    const groups = [
      { group_no: 1, group_name: 'Langkah Pertama', steps: [
        ['Pasangkan modul catu daya pada backshell', 'Pasangkan modul atau rangkaian catu daya pada sisi kanan bawah body backshell. Posisikan konektor input tegangan AC dekat dengan Connector Input AC Power.'],
        ['Hubungkan AC Power dan grounding', 'Hubungkan socket AC Power ke board/rangkaian power suplai. Pastikan kabel grounding terpasang pada baut ke PCB Power Suplai. Kunci dudukan power suplai pada lower body (backshell) dengan skrup di 4 titik dan pastikan terpasang erat.']
      ]},
      { group_no: 2, group_name: 'Langkah Kedua', steps: [
        ['Pasangkan speaker aktif', 'Pasangkan speaker aktif pada backshell. Gunakan 3 screw kecil beserta holder sebagai pengunci dudukan speaker dan eratkan secukupnya.'],
        ['Hubungkan kabel konektor speaker', 'Masukkan kabel konektor speaker melalui sleeve penahan kabel di dekat dudukan Mainboard.'],
        ['Pasangkan PCB Modul ECG', 'Pasangkan PCB Modul ECG pada sisi kanan backshell bagian bawah, sejajar dengan posisi pemasangan power suplai. Pastikan konektor I/O interface ECG unit dengan kabel electrode terpasang rapi pada dudukannya.'],
        ['Kunci PCB Modul ECG dan grounding', 'Gunakan 4 screw/baut untuk mengunci PCB Modul ECG ke backshell. Salah satu screw lebih pendek dan digunakan untuk mengunci kabel grounding ke PCB Modul ECG. Kunci dan eratkan secukupnya.']
      ]},
      { group_no: 3, group_name: 'Langkah Ketiga', steps: [
        ['Pasangkan Mainboard dengan perlindungan ESD', 'Perhatian: jangan menyentuh board berwarna hijau di tengah dengan tangan kosong untuk menghindari listrik statis. Pasangkan Mainboard pada dudukan backshell dan pastikan 5 port I/O interface communication terpasang rapi pada dudukannya.'],
        ['Kunci Mainboard', 'Gunakan 5 screw untuk mengunci Mainboard pada dudukannya, lalu eratkan secukupnya.'],
        ['Hubungkan dua kabel power suplai ke Mainboard', 'Pada Mainboard terdapat 5 line socket yang harus dihubungkan. Pasangkan 2 line kabel konektor bertipe socket male dari power suplai ke socket female pada Mainboard. Masing-masing socket berbeda.'],
        ['Hubungkan kabel ECG, speaker, dan recorder/printer', 'Hubungkan kabel konektor ECG Board ke Mainboard, kabel konektor speaker ke Mainboard, serta kabel konektor interface recorder/printer ke Mainboard.']
      ]},
      { group_no: 4, group_name: 'Langkah Keempat', steps: [
        ['Pasangkan front shell dengan backshell', 'Miringkan front shell dari sisi atas secara perlahan ke bawah. Hubungkan kabel konektor LCD Display dan keyboard dari front shell ke socket pada Mainboard. Setelah terhubung, satukan front shell dengan backshell dan tekan sisi-sisi sambungan perlahan hingga kisi-kisinya saling mengunci.'],
        ['Pasangkan rear shell dengan front shell', 'Pastikan kisi pada dudukan kedua body terpasang sesuai dan rapi. Tekan perlahan sisi tepi kedua body hingga kisi-kisinya saling mengunci.'],
        ['Kunci sambungan body dan pintu printer', 'Balik unit dengan layar menghadap meja dan gunakan alas pelindung. Pasang serta eratkan screw pada setiap titik sambungan, termasuk titik penguncian di sisi pintu recorder/printer. Buka pintu printer untuk memasang screw, lalu tutup kembali.'],
        ['Pasangkan baterai', 'Pasangkan baterai pada kisi penempatannya dan hubungkan ke kabel socket baterai. Atur posisi baterai agar tidak menekan atau menekuk jalur kabel.']
      ]}
    ];
    return {
      label: 'Bawaan aplikasi: ELECTROCARDIOGRAPH / ECG',
      items: toChecklistItems(groups)
    };
  }

  if (normalize(manufacturer) !== 'GUANGDONG BIOLIGHT MEDITECH CO., LTD'
    || normalizeProduct !== 'PATIENT MONITOR'
    || (normalize(modelType) && normalize(modelType) !== '-')) return null;

  const groups = [
    { group_no: 1, group_name: 'Langkah Pertama', steps: [
      ['Pasang modul atau rangkaian catu daya', 'Pasangkan modul atau rangkaian catu daya pada front shell yang telah dialasi cover plastic berwarna hitam. Pastikan posisi dudukan dan arah pemasangan kabel power AC sesuai.'],
      ['Hubungkan output power supply', 'Hubungkan kabel output konektor power supply male socket dengan socket female yang berada pada mainboard.']
    ]},
    { group_no: 2, group_name: 'Langkah Kedua', steps: [
      ['Pasang LED Indicator (alarm lamp)', 'Pasangkan LED Indicator (alarm lamp) pada kisi sebelah kanan atas front body shell. Pastikan arah dudukan PCB sesuai, lalu eratkan dengan memasang 2 skrup pada PCB.'],
      ['Hubungkan konektor LED Indicator', 'Hubungkan kabel konektor LED Indicator ke socket female pada mainboard.'],
      ['Pasang speaker', 'Pasangkan speaker pada sisi samping kiri frontshell dekat motor pompa NIBP. Selipkan speaker pada kisi unit hingga mentok; desain kisi akan mengunci dudukan speaker.'],
      ['Hubungkan konektor speaker', 'Hubungkan kabel konektor male speaker dengan konektor female pada mainboard.']
    ]},
    { group_no: 3, group_name: 'Langkah Ketiga', steps: [
      ['Pasang multiparameter connector dan PCB processing', 'Pasangkan multiparameter connector bersama PCB processing pada sisi kanan frontshell.'],
      ['Hubungkan selang NIBP', 'Hubungkan selang NIBP dari front shell ke konektor outlet NIBP yang terhubung pada sensor tekanan di mainboard, valve udara, dan motor pompa udara.'],
      ['Kunci multiparameter connector', 'Setelah selang NIBP terpasang dengan erat, masukkan kisi multiparameter connector pada kisi frontshell sebelah kanan mengikuti jalur penempatan. Eratkan dengan skrup pada 2 titik pengunci dan pastikan terpasang kuat.'],
      ['Hubungkan tiga konektor ke mainboard', 'Hubungkan 3 socket kabel male ke socket female pada mainboard sesuai ukurannya. Ukuran socket berbeda-beda untuk memudahkan pemasangan yang benar.']
    ]},
    { group_no: 4, group_name: 'Langkah Keempat', steps: [
      ['Hubungkan kabel AC dan grounding', 'Sebelum frontshell dan rearshell digabungkan, sambungkan kabel socket AC (terdapat ferit) ke socket male pada power supply. Pasangkan juga kabel grounding dengan membautkannya pada lempengan plat metal di dudukan bagian bawah power supply.'],
      ['Gabungkan rearshell dengan frontshell', 'Pasangkan rearshell dengan frontshell. Pastikan dudukan kisi antara kedua body terpasang dengan sesuai dan rapi. Tekan perlahan sisi tepi kedua body hingga kedua kisi saling mengunci.'],
      ['Eratkan sambungan body', 'Eratkan setiap titik sambungan body dengan baut.'],
      ['Sambungkan baterai', 'Pasang baterai pada dudukan bawah unit dengan menghubungkan konektor baterai ke socket baterai unit.'],
      ['Rapikan kabel dan tutup ruang baterai', 'Atur posisi kabel serapi mungkin agar tidak terjepit, kemudian tutup kembali penutup tempat baterai.']
    ]}
  ];

  return {
    label: 'Bawaan aplikasi: GUANGDONG BIOLIGHT MEDITECH CO., LTD / PATIENT MONITOR (model kosong)',
    items: toChecklistItems(groups)
  };
}

async function openChecklistModal(snId) {
  if (!requireAccess()) return;
  const checklistButton = document.getElementById(`btnChecklist_${snId}`);
  if (!checklistButton || checklistButton.disabled) return;
  currentChecklistSnId = snId;
  currentChecklistItems = [];
  const container = document.getElementById('checklistItemsContainer');
  const progressBar = document.getElementById('checklistProgressBar');
  const progressText = document.getElementById('checklistProgressText');
  const unitLabel = document.getElementById('checklistUnitLabel');
  const unitInfo = document.getElementById('checklistUnitInfo');

  container.innerHTML = `<div class="text-center text-muted" style="padding:1rem;">Memuat checklist...</div>`;
  progressBar.style.width = '0%';
  progressText.textContent = '0/0';

  showLoading();
  let snRow = null;
  try {
    const { data, error } = await sb.from('production_serial_number').select('*').eq('sn_id', snId).single();
    if (error) throw error;
    snRow = toUpper(data);
  } catch (e) { hideLoading(); showMessage('Gagal memuat data SN: ' + e.message, 'error'); return; }

  const reqIdFromSn = snRow.REQ_ID;
  const reqInfo = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqIdFromSn).trim())
    || (String(currentExecReq?.REQ_ID || '').trim() === String(reqIdFromSn).trim() ? currentExecReq : null);
  const manufacturer = String(reqInfo?.MANUFACTURER_NAME || '').trim();
  const productName = String(reqInfo?.PRODUCT_NAME || '').trim();
  const modelType = String(reqInfo?.MODEL || '').trim();

  unitLabel.textContent = snRow.SN_PRODUKSI || snRow.SN_PABRIKAN || snId;
  unitInfo.innerHTML = `
    <div style="display:flex;gap:20px;flex-wrap:wrap;color:#E2E8F0;">
      <div><strong>SN Pabrikan:</strong> ${escapeHtml(snRow.SN_PABRIKAN) || '-'}</div>
      <div><strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(snRow.SN_PRODUKSI) || '-'}</span></div>
      <div><strong>Perakit:</strong> ${escapeHtml(snRow.ASSEMBLER_NAME) || '-'}</div>
      <div><strong>Manufacturer:</strong> ${escapeHtml(manufacturer) || '-'}</div>
      <div><strong>Produk:</strong> ${escapeHtml(productName) || '-'}</div>
      <div><strong>Model:</strong> <span style="color:#FCD34D;">${escapeHtml(modelType) || '-'}</span></div>
    </div>
  `;
  const operatorInput = document.getElementById('checklistOperatorInput');
  const assemblerInput = document.getElementById(`assemblerInput_${snId}`);
  if (operatorInput) operatorInput.value = (assemblerInput?.value || snRow.ASSEMBLER_NAME || '').trim();

  try {
    let tmpl = null, matchedLevel = '';
    if (isSpS300ProductionChecklist(productName, modelType)
      || isPmS12ProductionChecklist(productName, modelType)) {
      const builtIn = getBuiltInChecklistTemplate(manufacturer, productName, modelType);
      if (builtIn) {
        tmpl = builtIn.items;
        matchedLevel = builtIn.label;
      }
    }
    if (!tmpl && manufacturer && productName && modelType) {
      const { data } = await sb.from('master_checklist').select('*').eq('status', 'Aktif').ilike('manufacturer_name', manufacturer).ilike('product_name', productName).ilike('model', modelType).order('step_no', { ascending: true });
      if (data && data.length > 0) { tmpl = data; matchedLevel = `L1: ${manufacturer} / ${productName} / ${modelType}`; }
    }
    if (!tmpl && manufacturer && productName) {
      const { data } = await sb.from('master_checklist').select('*').eq('status', 'Aktif').ilike('manufacturer_name', manufacturer).ilike('product_name', productName).order('step_no', { ascending: true });
      if (data && data.length > 0) { tmpl = data; matchedLevel = `L2: ${manufacturer} / ${productName} (semua model)`; }
    }
    if (!tmpl) {
      const builtIn = getBuiltInChecklistTemplate(manufacturer, productName, modelType);
      if (builtIn) { tmpl = builtIn.items; matchedLevel = builtIn.label; }
    }
    if (!tmpl && productName) {
      const { data } = await sb.from('master_checklist').select('*').eq('status', 'Aktif').ilike('product_name', productName).order('step_no', { ascending: true });
      if (data && data.length > 0) { tmpl = data; matchedLevel = `L3: ${productName} (universal)`; }
    }
    if (!tmpl) {
      const { data } = await sb.from('master_checklist').select('*').eq('status', 'Aktif').ilike('product_name', 'DEFAULT').order('step_no', { ascending: true });
      if (data && data.length > 0) { tmpl = data; matchedLevel = 'L4: DEFAULT (generik)'; }
    }
    if (!tmpl || tmpl.length === 0) {
      container.innerHTML = `<div class="text-center text-muted" style="padding:1rem;"><i class="fas fa-exclamation-circle" style="font-size:2rem;color:#FCD34D;margin-bottom:0.5rem;"></i><div>Belum ada template checklist untuk kombinasi ini:</div><div style="font-size:0.75rem;margin-top:0.5rem;color:#94A3B8;"><div><b>Manufacturer:</b> ${escapeHtml(manufacturer) || '<i>kosong</i>'}</div><div><b>Product:</b> ${escapeHtml(productName) || '<i>kosong</i>'}</div><div><b>Model:</b> ${escapeHtml(modelType) || '<i>kosong</i>'}</div></div></div>`;
      hideLoading(); document.getElementById('checklistModal').style.display = 'flex'; return;
    }
    const infoEl = document.getElementById('checklistUnitInfo');
    if (infoEl && !infoEl.querySelector('.template-source-info')) {
      const tInfo = document.createElement('div');
      tInfo.className = 'template-source-info';
      tInfo.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid rgba(59,130,246,0.2);font-size:0.72rem;color:#93C5FD;';
      tInfo.innerHTML = `<i class="fas fa-clipboard-list"></i> Template: <b>${escapeHtml(matchedLevel)}</b> · ${tmpl.length} langkah`;
      infoEl.appendChild(tInfo);
    }
    const existing = snRow.CHECKLIST_RESULT && typeof snRow.CHECKLIST_RESULT === 'object' ? snRow.CHECKLIST_RESULT : null;
    currentChecklistItems = tmpl.map(t => {
      const prevItem = existing && Array.isArray(existing.items)
        ? existing.items.find(x => String(x.step_no) === String(t.step_no) && String(x.step_name || '') === String(t.step_name || ''))
        : null;
      let result = null;
      if (prevItem) {
        if (prevItem.result === 'SESUAI' || prevItem.result === 'TIDAK_SESUAI') result = prevItem.result;
        else if (prevItem.is_checked === true) result = 'SESUAI';
        else if (prevItem.is_checked === false && prevItem.touched === true) result = 'TIDAK_SESUAI';
      }
      return {
        step_no: t.step_no, step_name: t.step_name, step_description: t.step_description || '',
        group_no: Number(t.group_no || 1), group_name: t.group_name || ('Langkah ' + Number(t.group_no || 1)),
        is_required: t.is_required !== false, result, notes: prevItem ? (prevItem.notes || '') : ''
      };
    });
    renderChecklistItems();
  } catch (e) {
    console.error('[Checklist] Error:', e);
    container.innerHTML = `<div class="text-center text-muted" style="padding:1rem;color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally {
    hideLoading();
    document.getElementById('checklistModal').style.display = 'flex';
  }
}

function renderChecklistItems() {
  const container = document.getElementById('checklistItemsContainer');
  container.innerHTML = '';
  if (currentChecklistItems.length === 0) { container.innerHTML = `<div class="text-center text-muted" style="padding:1rem;">Tidak ada checklist</div>`; return; }

  const legend = document.createElement('div');
  legend.className = 'checklist-legend';
  legend.style.cssText = `display:flex;gap:16px;font-size:0.72rem;color:#94A3B8;margin-bottom:0.7rem;padding:0.4rem 0.6rem;background:rgba(15,23,42,0.6);border-radius:8px;border:1px solid #1E293B;`;
  legend.innerHTML = `<span><strong style="color:#10B981;">✓</strong> = Sesuai</span><span><strong style="color:#EF4444;">✗</strong> = Tidak Sesuai</span><span style="margin-left:auto;font-style:italic;">Klik tombol untuk menandai hasil</span>`;
  container.appendChild(legend);

  const groups = [];
  currentChecklistItems.forEach((it, idx) => {
    const g = Number(it.group_no || 1);
    let found = groups.find(x => x.group_no === g);
    if (!found) { found = { group_no: g, group_name: it.group_name || ('Langkah ' + g), items: [] }; groups.push(found); }
    found.items.push({ item: it, globalIdx: idx });
  });
  groups.sort((a, b) => a.group_no - b.group_no);

  groups.forEach(g => {
    const groupDiv = document.createElement('div');
    groupDiv.className = 'checklist-group';
    groupDiv.style.cssText = 'margin-bottom:1rem;';
    const headerDiv = document.createElement('div');
    headerDiv.style.cssText = `background:linear-gradient(135deg,#1E40AF,#1E3A8A);color:#FFFFFF;padding:0.55rem 0.9rem;border-radius:10px 10px 0 0;font-weight:700;font-size:0.8rem;border:1px solid #3B82F6;border-bottom:none;`;
    headerDiv.innerHTML = `<i class="fas fa-layer-group"></i> ${escapeHtml(g.group_name)}`;
    groupDiv.appendChild(headerDiv);

    const bodyDiv = document.createElement('div');
    bodyDiv.style.cssText = `background:rgba(15,23,42,0.5);border:1px solid #3B82F6;border-top:none;border-radius:0 0 10px 10px;padding:0.5rem;`;

    g.items.forEach(({ item: it, globalIdx: idx }) => {
      const isSesuai = it.result === 'SESUAI';
      const isTidak = it.result === 'TIDAK_SESUAI';
      const itemDiv = document.createElement('div');
      itemDiv.style.cssText = `background:${isSesuai ? 'rgba(16,185,129,0.15)' : (isTidak ? 'rgba(239,68,68,0.15)' : 'rgba(30,58,138,0.08)')};border:1px solid ${isSesuai ? '#10B981' : (isTidak ? '#EF4444' : '#334155')};border-radius:8px;padding:1.2rem 1.4rem;margin-bottom:0.7rem;min-height:150px;box-sizing:border-box;display:flex;align-items:flex-start;gap:16px;`;
      itemDiv.innerHTML = `
        <div style="flex:1;min-width:0;">
          <div style="font-size:1rem;font-weight:600;color:#F1F5F9;line-height:1.5;"><span style="color:#FCD34D;">${it.step_no}.</span> ${escapeHtml(it.step_name)} ${it.is_required ? '<span style="color:#EF4444;font-size:0.85rem;">*</span>' : ''}</div>
          ${it.step_description ? `<div style="font-size:0.85rem;color:#94A3B8;line-height:1.5;margin-top:6px;">${escapeHtml(it.step_description)}</div>` : ''}
          <input type="text" placeholder="Catatan (opsional)..." value="${escapeHtml(it.notes)}" oninput="onChecklistNote(${idx}, this.value)" style="width:100%;padding:8px 10px;font-size:0.85rem;background:#020617;border:1px solid #1E293B;border-radius:6px;margin-top:8px;min-height:38px;" />
        </div>
        <div style="display:flex;gap:8px;flex-shrink:0;padding-top:4px;">
          <button type="button" onclick="onChecklistResult(${idx}, 'SESUAI')" title="Sesuai" style="width:48px;height:48px;border-radius:8px;border:2px solid ${isSesuai ? '#10B981' : '#334155'};background:${isSesuai ? '#10B981' : 'rgba(15,23,42,0.9)'};color:${isSesuai ? '#fff' : '#10B981'};font-size:1.4rem;font-weight:bold;cursor:pointer;">✓</button>
          <button type="button" onclick="onChecklistResult(${idx}, 'TIDAK_SESUAI')" title="Tidak Sesuai" style="width:48px;height:48px;border-radius:8px;border:2px solid ${isTidak ? '#EF4444' : '#334155'};background:${isTidak ? '#EF4444' : 'rgba(15,23,42,0.9)'};color:${isTidak ? '#fff' : '#EF4444'};font-size:1.4rem;font-weight:bold;cursor:pointer;">✗</button>
        </div>
      `;
      bodyDiv.appendChild(itemDiv);
    });
    groupDiv.appendChild(bodyDiv);
    container.appendChild(groupDiv);
  });
  updateChecklistProgress();
}

function onChecklistResult(idx, result) {
  if (!currentChecklistItems[idx]) return;
  if (currentChecklistItems[idx].result === result) currentChecklistItems[idx].result = null;
  else currentChecklistItems[idx].result = result;
  renderChecklistItems();
}
function onChecklistNote(idx, val) { if (currentChecklistItems[idx]) currentChecklistItems[idx].notes = val || ''; }
function updateChecklistProgress() {
  const total = currentChecklistItems.length;
  const done = currentChecklistItems.filter(x => x.result === 'SESUAI' || x.result === 'TIDAK_SESUAI').length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  document.getElementById('checklistProgressBar').style.width = pct + '%';
  document.getElementById('checklistProgressText').textContent = `${done}/${total}`;
}
function closeChecklistModal() {
  document.getElementById('checklistModal').style.display = 'none';
  currentChecklistSnId = null; currentChecklistItems = [];
}

async function submitChecklist() {
  if (!requireAccess()) return;
  if (!currentChecklistSnId) { showMessage('Unit Catatan Produksi belum dipilih.', 'error'); return; }
  const snIdRef = currentChecklistSnId;
  const missing = currentChecklistItems.filter(x => x.is_required && (x.result !== 'SESUAI' && x.result !== 'TIDAK_SESUAI'));
  if (missing.length > 0) { showMessage(`Masih ada ${missing.length} item wajib yang belum diisi (✓/✗)!`, 'error'); return; }
  const modalOperatorInput = document.getElementById('checklistOperatorInput');
  const assemblerInput = document.getElementById(`assemblerInput_${snIdRef}`);
  const opName = (modalOperatorInput?.value || assemblerInput?.value || '').trim();
  if (!opName) { showMessage('Harap isi Nama Perakit terlebih dahulu!', 'error'); return; }

  showLoading();
  try {
    const { data: snData, error: snErr } = await sb.from('production_serial_number').select('*').eq('sn_id', snIdRef).single();
    if (snErr) throw new Error(snErr.message);
    const sn = toUpper(snData);
    if ((!sn.ASSEMBLER_NAME || sn.ASSEMBLER_NAME === '-') && opName) {
      const operatorUpdate = await sb.from('production_serial_number')
        .update({ assembler_name: opName, updated_date: nowIso() })
        .eq('sn_id', snIdRef);
      throwIf(operatorUpdate.error);
    }
    const reqId = sn.REQ_ID || (currentExecReq ? currentExecReq.REQ_ID : null);
    const reqInfo = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId || '').trim())
      || (String(currentExecReq?.REQ_ID || '').trim() === String(reqId || '').trim() ? currentExecReq : null);
    const productName = reqInfo?.PRODUCT_NAME || null;
    const modelType = reqInfo?.MODEL || null;

    const itemsForSave = currentChecklistItems.map(it => ({
      step_no: it.step_no, step_name: it.step_name, step_description: it.step_description,
      group_no: it.group_no, group_name: it.group_name, is_required: it.is_required,
      result: it.result, is_checked: it.result === 'SESUAI', touched: true, notes: it.notes || ''
    }));
    const totalSesuai = itemsForSave.filter(x => x.result === 'SESUAI').length;
    const totalTidak  = itemsForSave.filter(x => x.result === 'TIDAK_SESUAI').length;
    const payload = {
      submitted_at: nowIso(), submitted_by: opName || '-',
      total_items: itemsForSave.length, total_checked: totalSesuai,
      total_sesuai: totalSesuai, total_tidak_sesuai: totalTidak, items: itemsForSave
    };
    const upd = await sb.from('production_serial_number').update({ checklist_result: payload, updated_date: nowIso() }).eq('sn_id', snIdRef);
    throwIf(upd.error);

    const logPayload = {
      sn_id: snIdRef, req_id: reqId, wo_id: sn.WO_ID || null, unit_no: sn.UNIT_NO || null,
      sn_pabrikan: sn.SN_PABRIKAN || '-', sn_produksi: sn.SN_PRODUKSI || '-', sn_customer: sn.SN_CUSTOMER || '-',
      product_name: productName, model: modelType,
      assembler_name: sn.ASSEMBLER_NAME || opName || '-',
      start_prod_time: sn.START_PROD_TIME || null, end_prod_time: sn.END_PROD_TIME || null,
      prod_duration_min: Number(sn.PROD_DURATION_MIN || 0), total_paused_sec: Number(sn.TOTAL_PAUSED_SEC || 0),
      submitted_at: payload.submitted_at, submitted_by: payload.submitted_by,
      total_items: payload.total_items, total_checked: payload.total_checked,
      items: payload.items, notes: `Sesuai: ${totalSesuai} · Tidak Sesuai: ${totalTidak}`
    };
    const insLog = await sb.from('production_checklist_log').insert(logPayload);
    if (insLog.error) console.warn('Gagal insert ke log:', insLog.error.message);

    let msg = `Catatan Produksi tersimpan! ✓ ${totalSesuai} Sesuai`;
    if (totalTidak > 0) msg += ` · ✗ ${totalTidak} Tidak Sesuai`;
    showMessage(msg);
    closeChecklistModal();

    const btn = document.getElementById(`btnChecklist_${snIdRef}`);
    if (btn) {
      btn.dataset.checklistComplete = String(isProductionAssemblyChecklistComplete(payload));
      btn.className = 'btn-success';
      btn.innerHTML = `<i class="fas fa-check-double"></i> Catatan Produksi (Selesai)`;
    }
    refreshLiveAssemblyActionAvailability(snIdRef);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// QC TAB
// ================================================================
async function loadProductionQcTab() {
  const reqId = document.getElementById('qcReqSelect').value;
  const tbReq = document.getElementById('tableBodyProductionQcRequest');
  const tbFir = document.getElementById('tableBodyProductionFirInfo');
  if (!tbReq || !tbFir) return;
  if (!reqId) {
    tbReq.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Pilih Request untuk memuat List Request QC...</td></tr>`;
    tbFir.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Pilih Request untuk memuat List FIR...</td></tr>`;
    return;
  }
  showLoading();
  try {
    const { data: qcReqs, error: qcErr } = await sb.from('qc_requests').select('*').eq('req_id', reqId).order('request_date', { ascending: false });
    if (qcErr) console.warn('[QC Tab] load qc_requests:', qcErr);
    const { data: firs, error: firErr } = await sb.from('production_fir').select('fir_id, fir_number, sn_id, sn_produksi, product_name, model, status, approval_status, conclusion, is_all_pass, is_active, test_date, submitted_at, prepared_by, manager_qc_approved_by, manager_qc_approved_at, pjt_approved_by, pjt_approved_at').eq('req_id', reqId).eq('approval_status', 'APPROVED').order('created_at', { ascending: false });
    if (firErr) console.warn('[QC Tab] load production_fir:', firErr);
    const { data: fgList } = await sb.from('production_finish_good').select('sn_id').eq('req_id', reqId);
    const fgConfirmedSet = new Set((fgList || []).map(x => String(x.sn_id)));

    if (!qcReqs || qcReqs.length === 0) {
      tbReq.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada Request QC untuk request ini.</td></tr>`;
    } else {
      tbReq.innerHTML = qcReqs.map(r => {
        const statusMap = {
          pending: `<span style="color:#F59E0B;font-weight:700;">⏳ PENDING</span>`,
          scheduled: `<span style="color:#3B82F6;font-weight:700;">📅 SCHEDULED</span>`,
          in_progress: `<span style="color:#6366F1;font-weight:700;">🔬 IN PROGRESS</span>`,
          approval_pending: `<span style="color:#FCD34D;font-weight:700;">⏳ MENUNGGU APPROVAL</span>`,
          pass: `<span style="color:#22c55e;font-weight:700;">✅ PASS</span>`,
          fail: `<span style="color:#ef4444;font-weight:700;">❌ FAIL</span>`,
          rework: `<span style="color:#FCD34D;font-weight:700;">🔁 REWORK</span>`,
          closed: `<span style="color:#94A3B8;font-weight:700;">✔ CLOSED</span>`
        };
        const badge = statusMap[r.status] || `<span style="color:#94A3B8;">${r.status}</span>`;
        const snCust = r.sn_customer ? `<strong style="color:#FCD34D;">${escapeHtml(r.sn_customer)}</strong>` : `<span style="color:#64748B;">-</span>`;
        const snProd = r.sn_produksi ? `<strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi)}</strong>` : `<span style="color:#64748B;">-</span>`;
        const reqDate = r.request_date ? new Date(r.request_date).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
        let aksiHtml = `<span style="color:#64748B;">—</span>`;
        if (r.status === 'pass' && r.sn_id) {
          if (fgConfirmedSet.has(String(r.sn_id))) aksiHtml = `<span style="color:#10B981;font-size:0.7rem;font-weight:600;">✓ Masuk FG</span>`;
          else aksiHtml = `<button class="btn-success" style="padding:5px 10px;font-size:0.7rem;" onclick="confirmQcToFinishGood('${r.sn_id}')"><i class="fas fa-check"></i> Konfirmasi FG</button>`;
        }
        return `<tr><td><strong style="color:#FCD34D;">${escapeHtml(r.request_no || '-')}</strong></td><td style="font-size:0.7rem;">${reqDate}</td><td>${escapeHtml(r.source || '-')}</td><td>${escapeHtml(r.no_service || '-')}</td><td>${escapeHtml(r.product || '-')}<br><small style="color:#94A3B8;">${escapeHtml(r.product_type || '')}</small></td><td>${snCust}</td><td>${snProd}</td><td>${escapeHtml(r.priority || 'normal')}</td><td>${badge}</td><td>${aksiHtml}</td></tr>`;
      }).join('');
    }

    if (!firs || firs.length === 0) {
      tbFir.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada FIR final untuk request ini.</td></tr>`;
    } else {
      tbFir.innerHTML = firs.map(f => {
        const statusBadge = `<span style="color:#10B981;font-weight:600;">✅ APPROVED &amp; SIGNED</span>`;
        let kesimpulan = `<span style="color:#64748B;">-</span>`;
        if (f.is_all_pass === true)  kesimpulan = `<span style="color:#10B981;font-weight:600;">✅ LAIK PAKAI</span>`;
        if (f.is_all_pass === false) kesimpulan = `<span style="color:#EF4444;font-weight:600;">❌ TIDAK LAIK</span>`;
        const activeMark = f.is_active === true ? '' : ' <span style="color:#64748B;font-size:0.65rem;">(arsip)</span>';
        const signedCell = (name, at, role) => name
          ? `<strong style="color:#6EE7B7;">${escapeHtml(name)}</strong><br><small>${escapeHtml(at ? new Date(at).toLocaleString('id-ID') : '')}</small><br><span style="color:#10B981;font-size:.65rem;">✓ Disetujui</span>`
          : `<span style="color:#64748B;">-</span>`;
        return `<tr><td style="text-align:center;font-size:0.7rem;">${escapeHtml(String(f.sn_id || '').slice(0, 8))}</td><td><strong style="color:#6EE7B7;">${escapeHtml(f.sn_produksi || '-')}</strong></td><td><strong style="color:#FCD34D;font-family:monospace;">${escapeHtml(f.fir_number || '-')}</strong>${activeMark}</td><td>${statusBadge}</td><td>${kesimpulan}</td><td style="font-size:0.75rem;">${escapeHtml(f.test_date || '-')}</td><td>${escapeHtml(f.prepared_by || '-')}</td><td>${signedCell(f.manager_qc_approved_by, f.manager_qc_approved_at, 'manager_qc')}</td><td>${signedCell(f.pjt_approved_by, f.pjt_approved_at, 'pjt')}</td></tr>`;
      }).join('');
    }
  } catch (e) {
    console.error('[QC Tab] Error:', e);
    tbReq.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
    tbFir.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

// ================================================================
// FINISH GOOD
// ================================================================
async function loadFinishGoodList() {
  showLoading();
  try {
    const { data, error } = await sb.from('production_finish_good').select('*').order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    cacheFinishGoodList = data || [];
    renderFinishGoodList();
  } catch (e) {
    console.error('loadFinishGoodList error:', e);
    const tbody = document.getElementById('tableBodyFinishGood');
    if (tbody) tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { hideLoading(); }
}

function renderFinishGoodList() {
  const tbody = document.getElementById('tableBodyFinishGood');
  if (!tbody) return;
  const cntReady    = cacheFinishGoodList.filter(r => r.status === 'READY').length;
  const cntSent     = cacheFinishGoodList.filter(r => r.status === 'SENT').length;
  const cntReceived = cacheFinishGoodList.filter(r => r.status === 'RECEIVED').length;
  const el1 = document.getElementById('fgStatReady');    if (el1) el1.textContent = cntReady;
  const el2 = document.getElementById('fgStatSent');     if (el2) el2.textContent = cntSent;
  const el3 = document.getElementById('fgStatReceived'); if (el3) el3.textContent = cntReceived;
  const qtyInput = document.getElementById('fgQtyToSend');
  if (qtyInput) { qtyInput.max = cntReady; if (parseInt(qtyInput.value) > cntReady) qtyInput.value = cntReady > 0 ? 1 : 0; }
  if (cacheFinishGoodList.length === 0) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada unit Finish Good. Konfirmasi dari tab QC terlebih dahulu.</td></tr>`; return; }
  tbody.innerHTML = '';
  cacheFinishGoodList.forEach((r, idx) => {
    const isReady = r.status === 'READY';
    const isSent  = r.status === 'SENT';
    let statusBadge;
    if (isReady) statusBadge = `<span style="color:#F59E0B;font-weight:600;">⏳ READY</span>`;
    else if (isSent) statusBadge = `<span style="color:#93C5FD;font-weight:600;">📤 SENT</span>`;
    else statusBadge = `<span style="color:#10B981;font-weight:600;">✅ RECEIVED</span>`;
    const sentAt = r.sent_at ? new Date(r.sent_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
    const recvAt = r.received_at ? new Date(r.received_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
    const tr = document.createElement('tr');
    tr.innerHTML = `<td style="text-align:center;font-weight:bold;">${idx + 1}</td><td><strong>${escapeHtml(r.req_id) || '-'}</strong></td><td><strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi) || '-'}</strong></td><td>${escapeHtml(r.sn_customer) || '-'}</td><td>${escapeHtml(r.product_name) || '-'}</td><td>${escapeHtml(r.model) || '-'}</td><td><span style="color:#A5F3FC;">${escapeHtml(r.location) || 'Gudang Produksi'}</span></td><td>${statusBadge}</td><td style="font-size:0.7rem;color:#94A3B8;">${sentAt}</td><td style="font-size:0.7rem;color:#94A3B8;">${recvAt}</td>`;
    tbody.appendChild(tr);
  });
}

async function sendFinishGoodToInventory() {
  if (!requireAccess()) return;
  const qtyInput = document.getElementById('fgQtyToSend');
  const qtyToSend = parseInt(qtyInput?.value) || 0;
  if (qtyToSend <= 0) { showMessage('Jumlah unit yang dikirim harus > 0!', 'error'); return; }
  const readyList = cacheFinishGoodList.filter(r => r.status === 'READY').sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  if (readyList.length === 0) { showMessage('Tidak ada unit READY untuk dikirim!', 'error'); return; }
  if (qtyToSend > readyList.length) { showMessage(`Jumlah melebihi stok! Maksimal ${readyList.length} unit.`, 'error'); return; }
  const selected = readyList.slice(0, qtyToSend);
  const selectedIds = selected.map(r => r.finish_good_id);
  const sentBy = (document.getElementById('fgSentBy')?.value || '').trim() || currentSession.username || 'PRODUKSI';

  showLoading();
  try {
    // Aturan: FG hanya boleh dikirim kalau SEMUA unit pada request itu sudah lolos QC (jumlah sudah sama)
    const problems = [];
    const reqIds = [...new Set(selected.map(r => String(r.req_id || '')).filter(Boolean))];
    for (const rid of reqIds) {
      const { data: sns, error } = await sb.from('production_serial_number').select('sn_id').eq('req_id', rid);
      if (error) throw new Error(error.message);
      const reqInfo = productionRequests.find(r => String(r.REQ_ID).trim() === rid.trim());
      const expected = Math.max((sns || []).length, parseInt(reqInfo?.QTY) || 0);
      const inFg = cacheFinishGoodList.filter(r => String(r.req_id || '') === rid).length;
      if (inFg < expected) problems.push(`REQ ${rid}: baru ${inFg} dari ${expected} unit yang lolos QC`);
    }
    if (problems.length) { showMessage('❌ Belum bisa kirim ke gudang. ' + problems.join(' | ') + '. Selesaikan QC semua unit dulu.', 'error'); return; }

    if (!confirm(`Kirim ${qtyToSend} unit Finish Good ke Gudang?\n\nSurat Serah Terima Unit Produksi ke Gudang akan otomatis terbuka untuk dicetak.`)) return;
    const batchId = `FGBATCH-${Date.now()}`;
    const docNo = genDocNo('STU-PG');
    const nowStr = new Date().toISOString();
    let upd = await sb.from('production_finish_good').update({ status: 'SENT', sent_at: nowStr, sent_by: sentBy, sent_batch_id: batchId, handover_no: docNo }).in('finish_good_id', selectedIds);
    if (upd.error && String(upd.error.message || '').includes('handover_no')) {
      upd = await sb.from('production_finish_good').update({ status: 'SENT', sent_at: nowStr, sent_by: sentBy, sent_batch_id: batchId }).in('finish_good_id', selectedIds);
    }
    if (upd.error) throw new Error(upd.error.message);
    showMessage(`✅ ${selectedIds.length} unit dikirim ke Gudang. No. Surat: ${docNo}`);
    qtyInput.value = 1;
    printSuratUnitProduksiKeGudang({ no: docNo, sentBy, units: selected });
    await loadFinishGoodList();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function confirmQcToFinishGood(snId) {
  if (!requireAccess()) return;
  showLoading();
  try {
    const { data: existing } = await sb.from('production_finish_good').select('finish_good_id').eq('sn_id', String(snId)).maybeSingle();
    if (existing) { showMessage('Unit ini sudah pernah dikonfirmasi ke Finish Good.', 'warning'); hideLoading(); return; }
    const { data: sn, error: snErr } = await sb.from('production_serial_number').select('*').eq('sn_id', snId).single();
    if (snErr) throw new Error(snErr.message);
    const snU = toUpper(sn);
    const { data: fir } = await sb.from('production_fir').select('fir_id, is_all_pass, conclusion, approval_status').eq('sn_id', String(snId)).eq('is_active', true).eq('approval_status', 'APPROVED').maybeSingle();
    if (!fir || fir.is_all_pass !== true) { showMessage('Unit ini belum lulus QC (FIR belum PASS).', 'error'); hideLoading(); return; }
    const reqInfo = productionRequests.find(r => String(r.REQ_ID).trim() === String(snU.REQ_ID || '').trim());
    const productName = reqInfo ? reqInfo.PRODUCT_NAME : 'FINISH GOOD';
    const model = reqInfo ? (reqInfo.MODEL || '-') : '-';
    const payload = {
      req_id: snU.REQ_ID || null, sn_id: String(snId),
      sn_produksi: snU.SN_PRODUKSI || null, sn_customer: snU.SN_CUSTOMER || null,
      product_name: productName, model: model,
      manufacturer_name: reqInfo ? (reqInfo.MANUFACTURER_NAME || 'NAB') : 'NAB',
      qc_fir_id: fir.fir_id, qc_confirmed_by: currentSession.username || 'PRODUKSI',
      qc_confirmed_at: new Date().toISOString(),
      status: 'READY', location: 'Gudang Produksi',
      notes: `Lolos QC — ${fir.conclusion || 'LAIK PAKAI'}`
    };
    const ins = await sb.from('production_finish_good').insert([payload]);
    if (ins.error) throw new Error(ins.error.message);
    showMessage(`✅ Unit ${snU.SN_PRODUKSI || snId} dikonfirmasi ke Finish Good.`);
    await loadProductionQcTab();
    await loadFinishGoodList();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// STOCK PRODUCTION — Read-only viewer FG di Gudang Production
// ================================================================
async function loadStockProduction() {
  const tbody = document.getElementById('tableBodyStockProduction');
  if (!tbody) return;

  tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted"><i class="fas fa-spinner fa-spin"></i> Memuat data...</td></tr>`;

  try {
    if (userAccessLevel === 'NONE') {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="color:#FCA5A5;">Akses ditolak.</td></tr>`;
      return;
    }

    const { data, error } = await sb
      .from('production_finish_good')
      .select('*')
      .eq('location', 'Gudang Produksi')
      .eq('status', 'RECEIVED')
      .order('received_at', { ascending: false });

    if (error) throw error;
    cacheStockProductionList = data || [];
    renderStockProductionTable(cacheStockProductionList);
  } catch (e) {
    console.error('[Stock Production] Error:', e);
    tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  }
}

function renderStockProductionTable(data) {
  const tbody = document.getElementById('tableBodyStockProduction');
  if (!tbody) return;

  const uniqueProducts = new Set(data.map(d => d.product_name).filter(Boolean)).size;
  const elTotal = document.getElementById('stockProdStatTotal');
  const elUnique = document.getElementById('stockProdStatUniqueProduct');
  const elLastUpdate = document.getElementById('stockProdStatLastUpdate');

  if (elTotal) elTotal.textContent = data.length;
  if (elUnique) elUnique.textContent = uniqueProducts;
  if (elLastUpdate) elLastUpdate.textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada unit FG di Gudang Production.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map((r, idx) => {
    const receivedAt = r.received_at
      ? new Date(r.received_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '—';
    const batchNo = r.production_batch_no || r.batch_no || '—';
    const rak = r.rak || r.lokasi_rak || '—';

    return `
      <tr>
        <td style="text-align:center;color:#64748B;">${idx + 1}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi) || '-'}</strong></td>
        <td>${escapeHtml(r.sn_customer) || '—'}</td>
        <td>${escapeHtml(r.product_name) || '-'}</td>
        <td>${escapeHtml(r.model) || '-'}</td>
        <td>${escapeHtml(batchNo)}</td>
        <td style="font-size:0.75rem;">${receivedAt}</td>
        <td>${escapeHtml(rak)}</td>
      </tr>
    `;
  }).join('');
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
  document.getElementById('dashDetailHeader').innerHTML = `<i class="fas fa-info-circle"></i> Rincian Estimasi & Status Project: ${escapeHtml(req.REQ_ID)} - ${escapeHtml(req.PROJECT_NAME)}`;
  document.getElementById('dashMatStatus').value = formatProductionMaterialStatus(req.MATERIAL_STATUS);
  document.getElementById('dashImportEstDate').value = req.IMPORT_ESTIMATED_DATE && req.IMPORT_ESTIMATED_DATE !== '-' ? req.IMPORT_ESTIMATED_DATE : (req.REAL_IMPORT_ARRIVAL || 'Ready in Stock');
  document.getElementById('dashImportRealDate').value = req.REAL_IMPORT_ARRIVAL || '-';
  const qty = parseFloat(req.QTY) || 1;
  const pre = Number(req.TIME_PREPROD_MIN || 0), ass = Number(req.TIME_ASSEMBLY_MIN || 0), set = Number(req.TIME_SETTING_MIN || 0);
  const qc  = Number(req.TIME_QC_MIN || 0), cal = Number(req.TIME_CALIB_MIN || 0), fin = Number(req.TIME_FINISHING_MIN || 0), pac = Number(req.TIME_PACKAGING_MIN || 0);
  document.getElementById('dashTable7Stages').innerHTML = `
    <tr><td>a. Pre-Production</td><td>${(pre / qty).toFixed(1)}</td><td>${req.OPERATOR_PREPROD || 1}</td><td>${pre}</td><td>${(pre / 60).toFixed(1)}</td></tr>
    <tr><td>b. Assembly</td><td>${(ass / qty).toFixed(1)}</td><td>${req.OPERATOR_ASSEMBLY || 1}</td><td>${ass}</td><td>${(ass / 60).toFixed(1)}</td></tr>
    <tr><td>c. Setting System</td><td>${(set / qty).toFixed(1)}</td><td>${req.OPERATOR_SETTING || 1}</td><td>${set}</td><td>${(set / 60).toFixed(1)}</td></tr>
    <tr><td>d. QC Inspection</td><td>${(qc / qty).toFixed(1)}</td><td>${req.OPERATOR_QC || 1}</td><td>${qc}</td><td>${(qc / 60).toFixed(1)}</td></tr>
    <tr><td>e. Kalibrasi</td><td>${(cal / qty).toFixed(1)}</td><td>${req.OPERATOR_CALIB || 1}</td><td>${cal}</td><td>${(cal / 60).toFixed(1)}</td></tr>
    <tr><td>f. Finishing</td><td>${(fin / qty).toFixed(1)}</td><td>${req.OPERATOR_FINISHING || 1}</td><td>${fin}</td><td>${(fin / 60).toFixed(1)}</td></tr>
    <tr><td>g. Packaging</td><td>${(pac / qty).toFixed(1)}</td><td>${req.OPERATOR_PACKAGING || 1}</td><td>${pac}</td><td>${(pac / 60).toFixed(1)}</td></tr>
  `;
  document.getElementById('dashTotalBatchText').textContent = `TOTAL ESTIMASI DURASI PRODUKSI BATCH: ${req.TOTAL_DURATION_HOURS || 0} Jam | ${req.ESTIMATED_WORKING_DAYS || 0} Hari Produksi | Estimasi selesai: ${formatEstimationDate(req.ESTIMATED_FINISH_DATE)} (${qty} Unit)`;
  runAiBottleneckScenarioAnalysis(req);
}

function runAiBottleneckScenarioAnalysis(req) {
  const targetDeliveryStr = req.DELIVERY_TARGET ? req.DELIVERY_TARGET.split(' ')[0] : null;
  const estImportStr = req.IMPORT_ESTIMATED_DATE && req.IMPORT_ESTIMATED_DATE !== '-' ? req.IMPORT_ESTIMATED_DATE.split(' ')[0] : null;
  const realImportStr = req.REAL_IMPORT_ARRIVAL && req.REAL_IMPORT_ARRIVAL !== '-' ? req.REAL_IMPORT_ARRIVAL.split(' ')[0] : null;
  const estWorkingDays = req.ESTIMATED_WORKING_DAYS || 0;

  let arrivalDate = new Date();
  if (realImportStr) arrivalDate = new Date(realImportStr);
  else if (estImportStr) arrivalDate = new Date(estImportStr);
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
      detailDescText = `Proses Pre-produksi dan Produksi dapat dimulai setelah barang datang (${importArrivalText}).<br/>Estimasi Selesai: ${finishDateStr}.`;
      marginText = `Status timeline aman dengan sisa margin ${remainingMarginDays} hari dari target pengiriman.`;
    } else {
      const overdueDays = Math.ceil((finishDate - targetDeliveryDate) / (1000 * 60 * 60 * 24));
      aiBadgeHtml = `<span class="status-overdue"><i class="fas fa-exclamation-triangle"></i> Project Overdue (${overdueDays} Hari Keterlambatan)</span>`;
      detailDescText = `Proses Pre-produksi dan Produksi dimulai setelah barang datang (${importArrivalText}).<br/>Estimasi Selesai (${finishDateStr}) MELEWATI target pengiriman (${targetDeliveryStr}).`;
      marginText = `Rekomendasi AI: Silahkan ubah waktu estimasi pengiriman atau sesuaikan jadwal lembur mingguan produksi.`;
    }
  }

  document.getElementById('dashAiResult').innerHTML = `
    <h4 style="color:#6EE7B7;font-size:1.05rem;margin-bottom:0.8rem;"><i class="fas fa-robot"></i> AI Analisa Logika & Simulasi Bottleneck</h4>
    <div style="font-size:0.9rem;font-weight:bold;color:#F1F5F9;margin-bottom:0.5rem;">Analisa Feasibility Project: ${escapeHtml(req.PROJECT_NAME)} (${escapeHtml(req.REQ_ID)})</div>
    <div style="margin-bottom:0.8rem;">${aiBadgeHtml}</div>
    <div style="font-size:0.85rem;color:#E2E8F0;line-height:1.6;">${detailDescText}</div>
    <div style="height:12px;"></div>
    <div style="font-size:0.85rem;color:#A5F3FC;line-height:1.6;">${marginText}</div>
  `;
}

// ================================================================
// PRP
// ================================================================
async function fetchPRPList() {
  try {
    const { data, error } = await sb.from('production_prp').select('*').order('created_date', { ascending: false });
    if (error) throw new Error(error.message);
    cachePRPList = data || [];
  } catch (e) { console.error('fetchPRPList error:', e); cachePRPList = []; }
}

function renderPRPList() {
  const tbody = document.getElementById('tableBodyPRP');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (cachePRPList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada PRP. Klik "Buat PRP Baru" untuk memulai.</td></tr>`;
    return;
  }

  cachePRPList.forEach(prp => {
    const tr = document.createElement('tr');
    tr.className = 'row-clickable';
    tr.onclick = () => loadPrpDetail(prp.prp_id);

    let statusBadge;
    if (prp.status === 'DRAFT')         statusBadge = `<span class="badge-status" style="background:rgba(148,163,184,0.15);border-color:#94A3B8;color:#CBD5E1;">📝 DRAFT</span>`;
    else if (prp.status === 'ISSUED')    statusBadge = `<span style="color:#FCD34D;font-weight:600;">📋 ISSUED</span>`;
    else if (prp.status === 'IN_PROGRESS') statusBadge = `<span style="color:#3B82F6;font-weight:600;">⚙️ IN PROGRESS</span>`;
    else if (prp.status === 'DONE')      statusBadge = `<span class="status-onschedule"><i class="fas fa-check-circle"></i> DONE</span>`;
    else if (prp.status === 'CANCELLED') statusBadge = `<span class="status-overdue">🚫 CANCELLED</span>`;
    else                                 statusBadge = `<span class="badge-status">${escapeHtml(prp.status)}</span>`;

    let actionBtns = `<button class="btn-primary" onclick="event.stopPropagation(); loadPrpDetail('${prp.prp_id}')" title="Detail"><i class="fas fa-eye"></i></button>`;

    if (prp.status === 'DRAFT') {
      actionBtns += ` <button class="btn-success" onclick="event.stopPropagation(); releasePRP('${prp.prp_id}')" title="Release PRP"><i class="fas fa-paper-plane"></i> Release</button>`;
      actionBtns += ` <button class="btn-danger" onclick="event.stopPropagation(); deletePRP('${prp.prp_id}')" title="Hapus DRAFT"><i class="fas fa-trash"></i></button>`;
    } else {
      actionBtns += ` <button class="btn-success" onclick="event.stopPropagation(); printSuratPerintahPreProduction('${prp.prp_id}')" title="Print"><i class="fas fa-print"></i></button>`;
      if (prp.status !== 'DONE' && prp.status !== 'CANCELLED') {
        actionBtns += ` <button class="btn-warning" onclick="event.stopPropagation(); cancelPRP('${prp.prp_id}')" title="Cancel PRP"><i class="fas fa-ban"></i></button>`;
      }
    }

    tr.innerHTML = `
      <td><strong>${escapeHtml(prp.prp_code || prp.prp_id)}</strong></td>
      <td>${escapeHtml(prp.product_name) || '-'}</td>
      <td>${escapeHtml(prp.model_type) || '-'}</td>
      <td>${prp.target_sets || 0}</td>
      <td>${prp.target_qty || 0}</td>
      <td>${escapeHtml(prp.prp_date) || '-'}</td>
      <td>${escapeHtml(prp.perakit) || '-'}</td>
      <td>${statusBadge}</td>
      <td>${actionBtns}</td>
    `;
    tbody.appendChild(tr);
  });
}

async function generatePrpCode(productId) {
  if (!productId) {
    throw new Error('PRODUCT_ID wajib ada untuk generate kode PRP');
  }
  const year = new Date().getFullYear();
  const pidPadded = String(productId).padStart(3, '0');
  const prefix = `PRP ${pidPadded} ${year}/`;

  const { data, error } = await sb.from('production_prp')
    .select('prp_code')
    .like('prp_code', prefix + '%')
    .order('prp_code', { ascending: false })
    .limit(1);

  if (error) throw error;

  let seq = 1;
  if (data && data.length > 0) {
    const m = data[0].prp_code.match(/\/(\d+)$/);
    if (m) seq = parseInt(m[1], 10) + 1;
  }
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

async function openCreatePRPForm() {
  if (!requireAccess()) return;
  document.getElementById('panelCreatePRP').style.display = 'block';
  document.getElementById('panelDetailPRP').style.display = 'none';
  document.getElementById('materialPreviewArea').style.display = 'none';

  await fetchMasterBOMData();

  document.getElementById('prpCode').value = '(Pilih Product dulu)';
  document.getElementById('prpDate').value = new Date().toISOString().split('T')[0];

  document.getElementById('prpProduct').value = '';
  document.getElementById('prpReqId').value = '';
  document.getElementById('prpTargetSets').value = 30;
  document.getElementById('prpPerakit').value = '';
  document.getElementById('prpManager').value = '';
  document.getElementById('prpNotes').value = '';
  ['prpProduct','prpReqId','prpTargetSets'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = false; });
  await fetchProductionMaterialRequest();
  populatePrpLv1GroupSelect();

  const elPacking = document.getElementById('prpPackingListNo');
  if (elPacking) elPacking.value = '';
  const elArrival = document.getElementById('prpArrivalDate');
  if (elArrival) elArrival.value = '';

  document.getElementById('bomTreeContainer').innerHTML = `<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu untuk memuat BOM</div>`;
  document.getElementById('materialPreviewBody').innerHTML = '';

  const uniqueProducts = [...new Set(cacheMasterBOM.map(b => b.PRODUCT_NAME).filter(Boolean))].sort();
  const prodSel = document.getElementById('prpProduct');
  prodSel.innerHTML = '<option value="">-- Pilih Product --</option>';
  uniqueProducts.forEach(p => prodSel.appendChild(new Option(p, p)));

  const selReq = document.getElementById('prpReqId');
  selReq.innerHTML = '<option value="">-- Tanpa REQ (Stock Based) --</option>';
  productionRequests.forEach(r => {
    selReq.appendChild(new Option(`${r.REQ_ID} - ${r.PROJECT_NAME}`, r.REQ_ID));
  });
}

function closeCreatePRPForm() { document.getElementById('panelCreatePRP').style.display = 'none'; }

function onPrpReqChange() {
  const reqId = document.getElementById('prpReqId').value;
  if (!reqId) return;

  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(reqId).trim());
  if (!req) return;

  const qty = parseInt(req.QTY) || 0;
  if (qty > 0) {
    document.getElementById('prpTargetSets').value = qty;
    renderMaterialPreview();
    showMessage(`Target Sets otomatis di-set ke ${qty} (mengikuti QTY dari REQ ${reqId}). Masih bisa di-edit manual.`, 'success');
  }
}

async function onPrpProductChange() {
  const product = document.getElementById('prpProduct').value;
  renderBomSelection(product);
  renderMaterialPreview();

  if (product) {
    const productId = getProductIdByName(product);
    if (productId) {
      try {
        const code = await generatePrpCode(productId);
        document.getElementById('prpCode').value = code;
      } catch (e) {
        document.getElementById('prpCode').value = '(error: ' + e.message + ')';
        showMessage('Gagal generate kode PRP: ' + e.message, 'error');
      }
    } else {
      document.getElementById('prpCode').value = '(product_id tidak ditemukan di master_product)';
      showMessage(`Product "${product}" tidak ditemukan di master_product — tidak bisa generate kode PRP.`, 'error');
    }
  } else {
    document.getElementById('prpCode').value = '(Pilih Product dulu)';
  }
}

function renderBomSelection(productName) {
  const container = document.getElementById('bomTreeContainer');
  if (!container) return;
  container.innerHTML = '';
  if (!productName) { container.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu untuk memuat BOM</div>'; return; }

  const matchedBOMs = cacheMasterBOM.filter(b => b.PRODUCT_NAME === productName);
  if (matchedBOMs.length === 0) { container.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Tidak ada BOM untuk produk ini</div>'; return; }

  let html = '';
  matchedBOMs.forEach(bom => {
    const komponen = getRealComponents(bom.BOM_ID);
    const hasComponents = komponen.length > 0;
    if (hasComponents) {
      html += `
        <div class="bom-tree-item">
          <div class="bom-tree-header">
            <input type="checkbox" class="bom-check" data-bom="${escapeHtml(bom.BOM_ID)}" checked onchange="renderMaterialPreview()" />
            <span style="color:#3B82F6;font-weight:bold;">🔷</span>
            <strong style="color:#93C5FD;font-family:monospace;font-size:0.8rem;">${escapeHtml(bom.BOM_ID)}</strong>
            <span style="color:#64748B;">·</span>
            <span style="font-family:monospace;color:#FCD34D;font-size:0.75rem;">${escapeHtml(bom.PARENT_ITEM_CODE) || '-'}</span>
            <span style="color:#64748B;">·</span>
            <strong style="color:#F1F5F9;font-size:0.8rem;">${escapeHtml(bom.PARENT_ITEM_NAME) || '-'}</strong>
            <span class="badge-status" style="margin-left:auto;font-size:0.7rem;">${komponen.length} sub-komponen</span>
          </div>
          <div class="bom-tree-children">
            ${komponen.map((k, i) => `
              <div class="bom-tree-child">
                <span style="color:#475569;font-family:monospace;">${i === komponen.length - 1 ? '└─' : '├─'}</span>
                <span class="bom-tree-child-code">${escapeHtml(k.COMPONENT_ITEM_CODE)}</span>
                <span>·</span>
                <span>${escapeHtml(k.COMPONENT_ITEM_NAME)}</span>
                <span style="color:#64748B;">×${k.QTY || 1} ${escapeHtml(k.UNIT) || 'PCS'}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="bom-tree-item single-part">
          <div class="bom-tree-header">
            <input type="checkbox" class="bom-check" data-bom="${escapeHtml(bom.BOM_ID)}" checked onchange="renderMaterialPreview()" />
            <span style="color:#64748B;">🔷</span>
            <strong style="color:#64748B;font-family:monospace;font-size:0.8rem;">${escapeHtml(bom.BOM_ID)}</strong>
            <span style="color:#64748B;">·</span>
            <span style="font-family:monospace;color:#64748B;font-size:0.75rem;">${escapeHtml(bom.PARENT_ITEM_CODE) || '-'}</span>
            <span style="color:#64748B;">·</span>
            <span style="color:#64748B;font-size:0.8rem;">${escapeHtml(bom.PARENT_ITEM_NAME) || '-'}</span>
            <span style="margin-left:auto;color:#A5F3FC;font-size:0.7rem;font-style:italic;">SINGLE PART (Stok dari Inventory)</span>
          </div>
        </div>
      `;
    }
  });
  container.innerHTML = html;
  renderMaterialPreview();
}

function refreshBOMQty() {
  const product = document.getElementById('prpProduct').value;
  if (product) renderBomSelection(product);
  renderMaterialPreview();
}

function renderMaterialPreview() {
  const area = document.getElementById('materialPreviewArea');
  const tbody = document.getElementById('materialPreviewBody');
  if (!area || !tbody) return;
  const sets = parseInt(document.getElementById('prpTargetSets').value) || 0;
  const selectedBOMs = Array.from(document.querySelectorAll('.bom-check:checked')).map(cb => cb.getAttribute('data-bom'));
  if (selectedBOMs.length === 0 || sets < 1) { area.style.display = 'none'; tbody.innerHTML = ''; return; }

  const rows = [];
  selectedBOMs.forEach(bomId => {
    const bom = cacheMasterBOM.find(b => String(b.BOM_ID) === String(bomId));
    if (!bom) return;
    const komponen = getRealComponents(bomId);
    if (komponen.length === 0) {
      rows.push({ BOM_ID: bomId, CODE: bom.PARENT_ITEM_CODE || '-', NAME: (bom.PARENT_ITEM_NAME || '-') + ' (SINGLE PART)', QTY: sets, UNIT: 'PCS', IS_SINGLE_PART: true });
    } else {
      komponen.forEach(k => {
        rows.push({ BOM_ID: bomId, CODE: k.COMPONENT_ITEM_CODE, NAME: k.COMPONENT_ITEM_NAME, QTY: (k.QTY || 1) * sets, UNIT: k.UNIT || 'PCS', IS_SINGLE_PART: false });
      });
    }
  });
  if (rows.length === 0) { area.style.display = 'none'; return; }
  tbody.innerHTML = '';
  rows.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${escapeHtml(r.BOM_ID)}</td><td><strong>${escapeHtml(r.CODE)}</strong></td><td>${escapeHtml(r.NAME)}</td><td style="color:#FCD34D;font-weight:bold;">${r.QTY}</td><td>${escapeHtml(r.UNIT)}</td><td>${r.IS_SINGLE_PART ? '<span style="color:#A5F3FC;font-weight:600;">🔷 SINGLE PART</span>' : '<span style="color:#FCD34D;font-weight:600;">🛠 Lv1 COMPONENT</span>'}</td>`;
    tbody.appendChild(tr);
  });
  area.style.display = 'block';
}

async function saveNewPRP() {
  if (!requireAccess()) return;
  const { groupNo, model } = parsePrpLv1GroupSelection(document.getElementById('prpLv1Group')?.value || '');
  const prpCode = document.getElementById('prpCode').value.trim();
  const productName = document.getElementById('prpProduct').value.trim();
  const targetSets = parseInt(document.getElementById('prpTargetSets').value) || 0;

  if (!groupNo) { showMessage('Pilih dulu Permintaan Part Lv1 yang SUDAH diserahterimakan gudang. PRP baru bisa dibuat setelah gudang menyerahkan part Lv1.', 'error'); return; }
  const reqRows = (cacheProductionMatReq || []).filter(r =>
    r.request_group_no === groupNo &&
    !String(r.prp_id || '').trim() &&
    getPrpLv1RequestModel(r) === model
  );
  if (reqRows.length === 0) { showMessage('Data permintaan Lv1 tidak ditemukan. Klik Refresh di tab Permintaan Part Lv1.', 'error'); return; }
  if (reqRows.some(r => !isLv1RequestHandedOver(r))) { showMessage('Permintaan ini belum diserahterimakan gudang.', 'error'); return; }
  if (!productName) { showMessage('Product belum terisi.', 'error'); return; }
  if (!prpCode || prpCode.startsWith('(')) { showMessage('Kode PRP tidak valid. Pastikan product_id ditemukan di master_product.', 'error'); return; }
  const productId = getProductIdByName(productName);
  if (!productId) { showMessage(`Product "${productName}" tidak ditemukan di master_product.`, 'error'); return; }

  const kurang = reqRows.filter(r => Number(r.qty_sent || 0) < Number(r.qty_requested || 0));
  if (kurang.length && !confirm(`${kurang.length} item part Lv1 diserahkan gudang KURANG dari yang diminta. Tetap buat PRP?`)) return;

  const bomIds = [...new Set(reqRows.map(r => r.bom_id).filter(Boolean))];
  if (bomIds.length === 0) { showMessage('Permintaan ini tidak punya data BOM.', 'error'); return; }
  const prpModels = [...new Set(bomIds
    .map(bomId => String(cacheMasterBOM.find(b => String(b.BOM_ID) === String(bomId))?.MODEL || '').trim())
    .filter(Boolean))];
  if (prpModels.length > 1) {
    showMessage(`BOM pada grup ${groupNo} mencakup beberapa model (${prpModels.join(', ')}). Pisahkan grup sebelum membuat PRP.`, 'error');
    return;
  }
  const prpModel = prpModels[0] || '-';

  showLoading();
  try {
    const { data: existingPrp, error: existingPrpError } = await sb.from('production_prp')
      .select('prp_id').eq('prp_code', prpCode).limit(1).maybeSingle();
    if (existingPrpError) throw new Error(`Gagal memeriksa kode PRP: ${existingPrpError.message}`);
    if (existingPrp) throw new Error(`Kode PRP "${prpCode}" sudah digunakan. Gunakan kode lain.`);

    const prpPayload = {
      prp_code: prpCode, product_id: productId,
      req_id: document.getElementById('prpReqId').value || null,
      product_name: productName,
      model_type: prpModel,
      target_sets: targetSets, target_qty: bomIds.length * targetSets,
      prp_date: document.getElementById('prpDate').value || null,
      perakit: document.getElementById('prpPerakit').value.trim() || '-',
      manager: document.getElementById('prpManager').value.trim() || '-',
      status: 'DRAFT', notes: document.getElementById('prpNotes').value.trim() || '-',
      created_by: currentSession.username || 'PRODUCTION_MANAGER',
      packing_list_no: (document.getElementById('prpPackingListNo')?.value || '').trim() || null,
      arrival_date: (document.getElementById('prpArrivalDate')?.value || '') || null,
      request_group_no: groupNo
    };
    const insPrp = await sb.from('production_prp').insert(prpPayload).select('prp_id').single();
    if (insPrp.error) throw new Error(insPrp.error.message);
    const newPrpId = insPrp.data.prp_id;

    for (const bomId of bomIds) {
      const bom = cacheMasterBOM.find(b => String(b.BOM_ID) === String(bomId));
      if (!bom) continue;
      const insDet = await sb.from('production_prp_detail').insert({
        prp_id: newPrpId, bom_id: bomId, l2_item_code: bom.PARENT_ITEM_CODE, l2_item_name: bom.PARENT_ITEM_NAME,
        qty_target: targetSets, qty_completed: 0, status_l2: 'PENDING', ipc_status: 'PENDING', is_single_part: false
      }).select('detail_id').single();
      if (insDet.error) throw new Error(insDet.error.message);
      const link = await sb.from('production_material_request').update({ prp_id: newPrpId, detail_id: insDet.data.detail_id })
        .eq('request_group_no', groupNo).eq('bom_id', bomId);
      if (link.error) throw new Error(link.error.message);
    }
    showMessage(`PRP ${prpCode} dibuat dari permintaan ${groupNo}.`);
    closeCreatePRPForm();
    await fetchPRPList(); renderPRPList();
    populatePreProdPrpSelect(); populateCatatanPrpSelect();
    await fetchProductionMaterialRequest(); renderStatusMaterial();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function loadPrpDetail(prpId) {
  selectedPrpId = prpId;
  document.getElementById('panelCreatePRP').style.display = 'none';
  document.getElementById('panelDetailPRP').style.display = 'block';
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  if (!prp) return;

  const badgeHtml = (() => {
    if (prp.status === 'DRAFT')     return `<span class="badge-status">📝 DRAFT</span>`;
    if (prp.status === 'ISSUED')    return `<span style="color:#FCD34D;font-weight:700;">📋 ISSUED</span>`;
    if (prp.status === 'IN_PROGRESS') return `<span style="color:#3B82F6;font-weight:700;">⚙️ IN PROGRESS</span>`;
    if (prp.status === 'DONE')      return `<span class="status-onschedule">✅ DONE</span>`;
    if (prp.status === 'CANCELLED') return `<span class="status-overdue">🚫 CANCELLED</span>`;
    return escapeHtml(prp.status);
  })();

  document.getElementById('prpDetailHeader').innerHTML = `<i class="fas fa-info-circle"></i> Detail PRP: ${escapeHtml(prp.prp_code || prp.prp_id)} — ${badgeHtml}`;

  const packingInfo = prp.packing_list_no
    ? `<div class="input-group"><label>NO PACKING LIST</label><input type="text" readonly value="${escapeHtml(prp.packing_list_no)}" /></div>`
    : '';
  const arrivalInfo = prp.arrival_date
    ? `<div class="input-group"><label>TANGGAL KEDATANGAN</label><input type="text" readonly value="${formatDateIndo(prp.arrival_date)}" /></div>`
    : '';

  document.getElementById('prpDetailInfo').innerHTML = `
    <div class="grid-pro">
      <div class="input-group"><label>PRODUK</label><input type="text" readonly value="${escapeHtml(prp.product_name) || '-'}" /></div>
      <div class="input-group"><label>MODEL</label><input type="text" readonly value="${escapeHtml(prp.model_type) || '-'}" /></div>
      <div class="input-group"><label>TARGET SETS</label><input type="text" readonly value="${prp.target_sets || 0}" /></div>
      <div class="input-group"><label>TOTAL LEVEL 2</label><input type="text" readonly value="${prp.target_qty || 0} unit" /></div>
      <div class="input-group"><label>TANGGAL</label><input type="text" readonly value="${escapeHtml(prp.prp_date) || '-'}" /></div>
      ${packingInfo}
      ${arrivalInfo}
      <div class="input-group"><label>PERAKIT</label><input type="text" readonly value="${escapeHtml(prp.perakit) || '-'}" /></div>
      <div class="input-group"><label>MANAGER</label><input type="text" readonly value="${escapeHtml(prp.manager) || '-'}" /></div>
      <div class="input-group"><label>STATUS</label><input type="text" readonly value="${escapeHtml(prp.status) || 'DRAFT'}" /></div>
      ${prp.issued_at ? `<div class="input-group"><label>ISSUED AT</label><input type="text" readonly value="${new Date(prp.issued_at).toLocaleString('id-ID')}" /></div>` : ''}
      ${prp.issued_by ? `<div class="input-group"><label>ISSUED BY</label><input type="text" readonly value="${escapeHtml(prp.issued_by)}" /></div>` : ''}
      ${prp.started_at ? `<div class="input-group"><label>STARTED AT</label><input type="text" readonly value="${new Date(prp.started_at).toLocaleString('id-ID')}" /></div>` : ''}
      ${prp.completed_at ? `<div class="input-group"><label>COMPLETED AT</label><input type="text" readonly value="${new Date(prp.completed_at).toLocaleString('id-ID')}" /></div>` : ''}
      ${prp.cancelled_at ? `<div class="input-group"><label>CANCELLED AT</label><input type="text" readonly value="${new Date(prp.cancelled_at).toLocaleString('id-ID')}" /></div>` : ''}
      ${prp.cancel_reason ? `<div class="input-group" style="grid-column:1/-1;"><label>ALASAN CANCEL</label><input type="text" readonly value="${escapeHtml(prp.cancel_reason)}" /></div>` : ''}
    </div>
  `;
  await fetchPrpDetail(prpId);
  renderPrpDetailTable();
  await loadMatRequestForPrp(prpId);
}

async function fetchPrpDetail(prpId) {
  try {
    const { data, error } = await sb.from('production_prp_detail').select('*').eq('prp_id', prpId).order('created_date', { ascending: true });
    if (error) throw new Error(error.message);
    cachePrpDetail = data || [];
  } catch (e) { console.error('fetchPrpDetail error:', e); cachePrpDetail = []; }
}

function renderPrpDetailTable() {
  const tbody = document.getElementById('tableBodyPrpDetail');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (cachePrpDetail.length === 0) { tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Belum ada target</td></tr>`; return; }
  cachePrpDetail.forEach(d => {
    const tr = document.createElement('tr');
    const isSinglePart = d.is_single_part === true;
    let statusBadge;
    if (isSinglePart) statusBadge = `<span style="color:#A5F3FC;font-weight:600;">🔷 SINGLE PART</span>`;
    else if (d.status_l2 === 'DONE') statusBadge = `<span class="status-onschedule">DONE</span>`;
    else if (d.status_l2 === 'IN_PROGRESS') statusBadge = `<span style="color:#FCD34D;">IN PROGRESS</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(d.status_l2) || 'PENDING'}</span>`;
    tr.innerHTML = `<td>${escapeHtml(d.bom_id) || '-'}</td><td><strong>${escapeHtml(d.l2_item_code) || '-'}</strong></td><td>${escapeHtml(d.l2_item_name) || '-'}</td><td>${d.qty_target || 0}</td><td>${d.qty_completed || 0}</td><td>${statusBadge}</td>`;
    tbody.appendChild(tr);
  });
}

async function loadMatRequestForPrp(prpId) {
  const tbody = document.getElementById('tableBodyMatRequest');
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Memuat...</td></tr>`;
  try {
    const { data, error } = await sb.from('production_material_request').select('*').eq('prp_id', prpId).order('requested_at', { ascending: true });
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) { tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Belum ada request</td></tr>`; return; }
    tbody.innerHTML = '';
    data.forEach(r => {
      let statusBadge = `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>`;
      if (r.status === 'AVAILABLE') statusBadge = `<span style="color:#10B981;font-weight:600;">✅ READY</span>`;
      else if (r.status === 'SHORTAGE') statusBadge = `<span style="color:#EF4444;font-weight:600;">🔴 KOSONG</span>`;
      else if (r.status === 'PARTIAL') statusBadge = `<span style="color:#FCD34D;font-weight:600;">⚠️ PARTIAL</span>`;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${escapeHtml(r.request_id) || '-'}</td><td><strong>${escapeHtml(r.l1_item_code) || '-'}</strong></td><td>${escapeHtml(r.l1_item_name) || '-'}</td><td>${r.qty_requested || 0}</td><td>${r.qty_sent || 0}</td><td>${statusBadge}</td><td>${r.requested_at ? new Date(r.requested_at).toLocaleString('id-ID') : '-'}</td>`;
      tbody.appendChild(tr);
    });
  } catch (e) { tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Error: ${escapeHtml(e.message)}</td></tr>`; }
}

async function deletePRP(prpId) {
  if (!requireAccess()) return;
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  if (!prp) { showMessage('PRP tidak ditemukan.', 'error'); return; }

  if (prp.issued_at) {
    showMessage(`❌ PRP "${prp.prp_code}" sudah di-issue pada ${new Date(prp.issued_at).toLocaleString('id-ID')}. Untuk preserve history, gunakan tombol CANCEL (bukan Delete).`, 'error');
    return;
  }

  if (prp.status !== 'DRAFT') {
    showMessage(`❌ Hanya PRP berstatus DRAFT yang bisa dihapus. Status sekarang: ${prp.status}.`, 'error');
    return;
  }

  if (!confirm(`Hapus PRP DRAFT ${prp.prp_code}? Semua detail & request akan terhapus. Data tidak bisa dikembalikan.`)) return;

  showLoading();
  try {
    await sb.from('production_l1_return').delete().eq('prp_id', prpId);
    await sb.from('production_purchase_request').delete().eq('prp_id', prpId);
    await sb.from('production_material_request').delete().eq('prp_id', prpId);
    await sb.from('production_prp_detail').delete().eq('prp_id', prpId);
    const del = await sb.from('production_prp').delete().eq('prp_id', prpId);
    if (del.error) throw new Error(del.error.message);

    showMessage('PRP DRAFT terhapus!');
    if (selectedPrpId === prpId) { document.getElementById('panelDetailPRP').style.display = 'none'; selectedPrpId = null; }
    await fetchPRPList();
    renderPRPList();
    populatePreProdPrpSelect();
    populateCatatanPrpSelect();
    await fetchProductionMaterialRequest();
    renderStatusMaterial();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function releasePRP(prpId) {
  if (!requireAccess()) return;
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  if (!prp) { showMessage('PRP tidak ditemukan.', 'error'); return; }
  if (prp.issued_at) { showMessage('PRP sudah di-issue sebelumnya.', 'warning'); return; }
  if (prp.status !== 'DRAFT') { showMessage(`Hanya PRP DRAFT yang bisa di-release. Status sekarang: ${prp.status}.`, 'error'); return; }

  const readiness = await checkPrpMaterialReadiness(prpId);
  if (!readiness.ready) {
    const ok = confirm(`Material belum fully ready (${readiness.readyCount}/${readiness.totalCount} item siap). Tetap release PRP ${prp.prp_code}?`);
    if (!ok) return;
  }
  if (!confirm(`Release PRP ${prp.prp_code}? Setelah di-issue, PRP tidak bisa dihapus (hanya bisa CANCEL).`)) return;

  showLoading();
  try {
    const upd = await sb.from('production_prp').update({
      status: 'ISSUED',
      issued_at: nowIso(),
      issued_by: currentSession.username || 'SYSTEM'
    }).eq('prp_id', prpId);
    if (upd.error) throw upd.error;

    showMessage(`✅ PRP ${prp.prp_code} berhasil di-release (ISSUED).`);
    await fetchPRPList();
    renderPRPList();
    populatePreProdPrpSelect();
    populateCatatanPrpSelect();
    await loadSuratPerintahPRPList();
    updateGroupBadges();
  } catch (e) { showMessage('Gagal release: ' + e.message, 'error'); } finally { hideLoading(); }
}

async function checkPrpMaterialReadiness(prpId) {
  try {
    const { data } = await sb.from('production_material_request').select('status').eq('prp_id', prpId);
    const total = (data || []).length;
    const ready = (data || []).filter(r => r.status === 'AVAILABLE' || r.status === 'PARTIAL').length;
    return { ready: total > 0 && ready === total, readyCount: ready, totalCount: total };
  } catch (e) { return { ready: false, readyCount: 0, totalCount: 0 }; }
}

async function cancelPRP(prpId) {
  if (!requireAccess()) return;
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  if (!prp) { showMessage('PRP tidak ditemukan.', 'error'); return; }

  if (!prp.issued_at) { showMessage('PRP belum di-issue. Gunakan Delete untuk menghapus DRAFT.', 'warning'); return; }
  if (prp.status === 'DONE') { showMessage('PRP sudah DONE, tidak bisa di-cancel.', 'error'); return; }
  if (prp.status === 'CANCELLED') { showMessage('PRP sudah berstatus CANCELLED.', 'warning'); return; }

  const reason = prompt(`Batalkan PRP ${prp.prp_code}?\n\nAlasan pembatalan (wajib diisi):`);
  if (!reason || !reason.trim()) return;

  showLoading();
  try {
    const { error } = await sb.from('production_prp').update({
      status: 'CANCELLED',
      cancelled_at: nowIso(),
      cancelled_by: currentSession.username || 'SYSTEM',
      cancel_reason: reason.trim()
    }).eq('prp_id', prpId);
    if (error) throw error;

    showMessage(`✅ PRP ${prp.prp_code} dibatalkan. Data tetap tersimpan sebagai history.`);
    await fetchPRPList();
    renderPRPList();
    await loadSuratPerintahPRPList();
  } catch (e) { showMessage('Gagal cancel: ' + e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// SPP-PRP LIST
// ================================================================
async function loadSuratPerintahPRPList() {
  if (userAccessLevel === 'NONE') return;
  try {
    await fetchPRPList();
    const allPrps = cachePRPList;
    const readinessMap = {};
    if (allPrps.length > 0) {
      const prpIds = allPrps.map(p => p.prp_id);
      const { data } = await sb.from('production_material_request').select('prp_id, status').in('prp_id', prpIds);
      (data || []).forEach(r => {
        if (!readinessMap[r.prp_id]) readinessMap[r.prp_id] = { total: 0, ready: 0 };
        readinessMap[r.prp_id].total++;
        if (r.status === 'AVAILABLE' || r.status === 'PARTIAL') readinessMap[r.prp_id].ready++;
      });
    }
    cacheSprReadiness = readinessMap;
    renderSuratPerintahPRPList();
  } catch (e) {
    console.error('loadSuratPerintahPRPList error:', e);
    showMessage('Gagal memuat list SPP-PRP: ' + e.message, 'error');
  }
}

function renderSuratPerintahPRPList() {
  const tbody = document.getElementById('tableBodySuratPerintahPRP');
  if (!tbody) return;
  tbody.innerHTML = '';

  const active = cachePRPList.filter(p => ['DRAFT','ISSUED','IN_PROGRESS'].includes(p.status));
  const readyToIssue = active.filter(p => {
    if (p.status !== 'DRAFT') return false;
    const r = cacheSprReadiness[p.prp_id];
    return r && r.total > 0 && r.ready === r.total;
  }).length;
  const issuedCount = cachePRPList.filter(p => p.status === 'ISSUED' || p.status === 'IN_PROGRESS').length;

  const elTotal = document.getElementById('spStatTotal');
  const elReady = document.getElementById('spStatReadyToIssue');
  const elIssued = document.getElementById('spStatIssued');
  if (elTotal) elTotal.textContent = active.length;
  if (elReady) elReady.textContent = readyToIssue;
  if (elIssued) elIssued.textContent = issuedCount;

  const filterStatus = (document.getElementById('spPrpFilterStatus') || {}).value || 'ALL';
  const search = ((document.getElementById('spPrpSearch') || {}).value || '').trim().toUpperCase();

  let list = cachePRPList.slice();
  if (filterStatus !== 'ALL') {
    list = list.filter(p => String(p.status || '').toUpperCase() === filterStatus);
  }
  if (search) {
    list = list.filter(p =>
      String(p.prp_code || '').toUpperCase().includes(search) ||
      String(p.product_name || '').toUpperCase().includes(search)
    );
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Tidak ada PRP sesuai filter.</td></tr>`;
    return;
  }

  list.forEach(prp => {
    const r = cacheSprReadiness[prp.prp_id] || { total: 0, ready: 0 };
    const pct = r.total > 0 ? Math.round((r.ready / r.total) * 100) : 0;
    let readinessBadge;
    if (r.total === 0) readinessBadge = `<span style="color:#64748B;">-</span>`;
    else if (pct === 100) readinessBadge = `<span style="color:#10B981;font-weight:600;">✅ READY</span>`;
    else if (pct >= 50) readinessBadge = `<span style="color:#FCD34D;font-weight:600;">⚠️ PARTIAL (${r.ready}/${r.total})</span>`;
    else readinessBadge = `<span style="color:#EF4444;font-weight:600;">🔴 ${r.ready}/${r.total}</span>`;

    let statusBadge;
    if (prp.status === 'DRAFT')         statusBadge = `<span class="badge-status">📝 DRAFT</span>`;
    else if (prp.status === 'ISSUED')    statusBadge = `<span style="color:#FCD34D;font-weight:600;">📋 ISSUED</span>`;
    else if (prp.status === 'IN_PROGRESS') statusBadge = `<span style="color:#3B82F6;font-weight:600;">⚙️ IN PROGRESS</span>`;
    else if (prp.status === 'DONE')      statusBadge = `<span class="status-onschedule">✅ DONE</span>`;
    else if (prp.status === 'CANCELLED') statusBadge = `<span class="status-overdue">🚫 CANCELLED</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(prp.status)}</span>`;

    let actionBtn = '';
    if (prp.status === 'DRAFT') {
      actionBtn = `<button class="btn-success" onclick="releasePRP('${prp.prp_id}')"><i class="fas fa-paper-plane"></i> Release</button>`;
    } else if (prp.status === 'CANCELLED') {
      actionBtn = `<span style="color:#64748B;font-size:0.7rem;font-style:italic;">—</span>`;
    } else {
      actionBtn = `<button class="btn-primary" onclick="printSuratPerintahPreProduction('${prp.prp_id}')"><i class="fas fa-print"></i> Print</button>`;
      if (prp.status !== 'DONE') {
        actionBtn += ` <button class="btn-warning" onclick="cancelPRP('${prp.prp_id}')"><i class="fas fa-ban"></i> Cancel</button>`;
      }
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(prp.prp_code || prp.prp_id)}</strong></td>
      <td>${escapeHtml(prp.product_name) || '-'}</td>
      <td>${escapeHtml(prp.model_type) || '-'}</td>
      <td>${prp.target_sets || 0} unit / ${prp.target_qty || 0} part</td>
      <td>${escapeHtml(prp.prp_date) || '-'}</td>
      <td>${readinessBadge}</td>
      <td>${statusBadge}</td>
      <td>${actionBtn}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ================================================================
// PRINT SPP-PRP
// ================================================================
async function printSuratPerintahPreProduction(prpId) {
  if (!prpId) {
    const fallback = selectedPrpId || (cachePRPList[0] && cachePRPList[0].prp_id);
    if (!fallback) { showMessage('Pilih PRP dulu sebelum print.', 'error'); return; }
    prpId = fallback;
  }

  showLoading();
  try {
    const { data: prp, error: prpErr } = await sb.from('production_prp').select('*').eq('prp_id', prpId).single();
    if (prpErr) throw prpErr;
    if (!prp) throw new Error('PRP tidak ditemukan.');

    const { data: details } = await sb.from('production_prp_detail')
      .select('*').eq('prp_id', prpId).order('created_date', { ascending: true });

    const bomIds = (details || []).map(d => d.bom_id).filter(Boolean);
    let components = [];
    if (bomIds.length > 0) {
      const { data: comps } = await sb.from('master_bom_detail')
        .select('*').in('bom_id', bomIds).order('bom_id', { ascending: true });
      components = comps || [];
    }

    const componentsByBom = {};
    components.forEach(c => {
      if (!componentsByBom[c.bom_id]) componentsByBom[c.bom_id] = [];
      componentsByBom[c.bom_id].push(c);
    });

    const targetSets = Number(prp.target_sets || 0);
    let noUrut = 0;
    let rowsHtml = '';

    (details || []).forEach(d => {
      const komponen = (componentsByBom[d.bom_id] || []).filter(c => {
        const code = String(c.component_item_code || '').trim();
        return code && code !== '-';
      });

      noUrut++;
      rowsHtml += `
        <tr class="l2-header">
          <td style="text-align:center;">${noUrut}</td>
          <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(d.l2_item_code) || '-'}</td>
          <td style="font-weight:bold;">${escapeHtml(d.l2_item_name) || '-'}</td>
          <td></td>
          <td></td>
          <td></td>
        </tr>
      `;

      komponen.forEach(c => {
        const qty = Number(c.qty || 1);
        const total = qty * targetSets;
        noUrut++;
        rowsHtml += `
          <tr>
            <td style="text-align:center;">${noUrut}</td>
            <td style="font-family:'Courier New',monospace;padding-left:18px;">${escapeHtml(c.component_item_code)}</td>
            <td style="padding-left:18px;">+ ${escapeHtml(c.component_item_name) || '-'}</td>
            <td style="text-align:center;">${qty}</td>
            <td style="text-align:center;">${total}</td>
            <td></td>
          </tr>
        `;
      });
    });

    if (!rowsHtml) {
      rowsHtml = `<tr><td colspan="6" style="text-align:center;color:#777;padding:8px;">Belum ada item target di PRP ini</td></tr>`;
    }

    const totalPreproduction = prp.target_qty || 0;

    const packingListDisplay = prp.packing_list_no
      ? escapeHtml(prp.packing_list_no)
      : '____________________________';

    const formatDocumentDate = (value) => {
      if (!value) return '____________________________';
      const date = new Date(String(value).slice(0, 10) + 'T00:00:00');
      if (Number.isNaN(date.getTime())) return escapeHtml(value);
      return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    };
    const formatNabName = (value, suffix = '') => {
      let name = String(value || '').trim();
      if (!name) return '-';
      name = name.replace(/^NAB\s+/i, '').replace(/\s+Components$/i, '');
      return `NAB ${name}${suffix}`;
    };

    const arrivalDateDisplay = formatDocumentDate(prp.arrival_date);
    const prpDateDisplay = formatDocumentDate(prp.prp_date);
    const productDisplay = formatNabName(prp.product_name);
    const modelDisplay = formatNabName(prp.model_type, ' Components');

    const html = `
      <!DOCTYPE html>
      <html><head><meta charset="UTF-8">
      <title>${escapeHtml(prp.prp_code || prp.prp_id)}</title>
      <style>
        @page { size: A4 portrait; margin: 10mm 12mm; }
        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; font-size: 10px; color: #000; margin: 0; }
        .kop { position: relative; text-align: center; border-bottom: 2px solid #1a3a6e; padding: 0 0 6px 0; margin-bottom: 8px; min-height: 60px; }
        .kop-logo { position: absolute; left: 0; top: 0; bottom: 6px; display: flex; align-items: center; }
        .kop-logo img { height: 55px; width: auto; max-width: 80px; display: block; }
        .kop-text { padding: 0 85px; }
        .kop h1 { font-size: 13px; margin: 0 0 2px 0; color: #1a3a6e; }
        .kop p { font-size: 8.5px; margin: 1px 0; line-height: 1.3; }
        .judul { text-align: center; font-size: 14px; font-weight: bold; text-decoration: underline; margin: 8px 0 10px 0; letter-spacing: 1px; }
        .info { display: grid; grid-template-columns: max-content 10px 1fr; gap: 2px 4px; font-size: 10px; margin-bottom: 10px; }
        .info .lbl { font-weight: bold; }
        table.data { width: 100%; border-collapse: collapse; }
        table.data th, table.data td { border: 1px solid #333; padding: 3px 5px; font-size: 9px; vertical-align: top; }
        table.data th { background: #dbe4f0; font-weight: bold; text-align: center; }
        tr.l2-header td { background: #f3f6fa; }
        .ttd { display: flex; justify-content: space-around; margin-top: 24px; font-size: 10px; gap: 20px; }
        .ttd-box { text-align: center; flex: 1; }
        .ttd-title { margin-bottom: 55px; }
        .ttd-role { font-size: 8.5px; color: #333; font-style: italic; margin-bottom: 3px; }
        .ttd-line { display: inline-block; width: 140px; border-top: 1px solid #000; padding-top: 3px; min-height: 14px; }
      </style></head><body>
        <div class="kop">
          <div class="kop-logo">
            <img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" />
          </div>
          <div class="kop-text">
            <h1>PT. NUSANTARA ALKESINDO BERDIKARI</h1>
            <p>Komplek Pergudangan Daan Mogot Arcadia Blok G22 No.11</p>
            <p>Jl. Daan Mogot Raya KM. 21, Kel. Batu Ceper, Kec. Batu Ceper, Kota Tangerang, Provinsi Banten - 15122, INDONESIA</p>
            <p>Cust. Service: 0812 1999 3301; Training Center: 0812 1999 3302</p>
            <p>Telp: (021) 3895 9090; E-mail Address: nabcsc@gmail.com</p>
          </div>
        </div>
        <div class="judul">PERINTAH PREPRODUKSI</div>
        <div class="info">
          <span class="lbl">Nomor Packing List</span><span>:</span><span>${packingListDisplay}</span>
          <span class="lbl">Tanggal Kedatangan</span><span>:</span><span>${arrivalDateDisplay}</span>
          <span class="lbl">Kode Preproduksi</span><span>:</span><span style="color:#b8860b;font-weight:bold;">${escapeHtml(prp.prp_code || prp.prp_id)}</span>
          <span class="lbl">Nama Produk</span><span>:</span><span>${escapeHtml(productDisplay)}</span>
          <span class="lbl">Model/ Type</span><span>:</span><span>${escapeHtml(modelDisplay)}</span>
          <span class="lbl">Jumlah Preproduksi</span><span>:</span><span>${totalPreproduction} Components</span>
          <span class="lbl">Tanggal Preproduksi</span><span>:</span><span>${escapeHtml(prpDateDisplay)}</span>
        </div>

        <table class="data">
          <thead>
            <tr>
              <th style="width:30px;">NO</th>
              <th style="width:110px;">KODE STOK</th>
              <th>NAMA KOMPONEN</th>
              <th style="width:75px;">JUMLAH PER KOMPONEN</th>
              <th style="width:80px;">TOTAL KOMPONEN</th>
              <th style="width:45px;">PARAF</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="ttd">
          <div class="ttd-box"><div class="ttd-title">Mengetahui</div><div class="ttd-role">Penanggung Jawab Teknis</div><div class="ttd-line">&nbsp;</div></div>
          <div class="ttd-box"><div class="ttd-title">Disetujui Oleh</div><div class="ttd-role">Operasional Manager</div><div class="ttd-line">&nbsp;</div></div>
          <div class="ttd-box"><div class="ttd-title">Dibuat Oleh</div><div class="ttd-role">Manager Produksi</div><div class="ttd-line">&nbsp;</div></div>
        </div>

        <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
      </body></html>
    `;

    const w = window.open('', '_blank', 'width=1000,height=850');
    w.document.open();
    w.document.write(html);
    w.document.close();
  } catch (e) {
    console.error('[printSuratPerintahPreProduction] Error:', e);
    showMessage('Gagal mencetak PRP: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printPRP(prpId) {
  return printSuratPerintahPreProduction(prpId);
}

// ================================================================
// RENDER ALL — [V20-4] populate doc selects
// ================================================================
async function loadAllProductionData() {
  if (userAccessLevel === 'NONE') return;
  showLoading();
  try {
    await fetchMasterDataForPJT();
    await fetchMasterBOMData();
    productionRequests = await sbGetProductionRequests();
    await fetchPRPList();
    await fetchProductionMaterialRequest();
    await fetchProductionOrders();
    renderAllTables();
    renderPRPList();
    renderStatusMaterial();
    renderPerintahProduksiList();
    populatePreProdPrpSelect();
    populateCatatanPrpSelect();
    populateL1FinalAsmReqSelect();
    populateIpcReqSelect();
    populateDocPreProdSelect();      // [V20-4]
    populateDocProductionSelect();   // [V20-4]
    await loadFinishGoodList();
    updateGroupBadges();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

function renderAllTables() {
  const tbDash = document.getElementById('tableBodyDashboard');
  tbDash.innerHTML = "";
  productionRequests.forEach(r => {
    const tr = document.createElement('tr');
    tr.className = "row-clickable";
    tr.onclick = function () { loadDashboardDetailBox(r.REQ_ID); };
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.REQ_ID) || '-'}</strong></td><td>${escapeHtml(r.PRP_CODE) || '-'}</td><td>${escapeHtml(r.PROJECT_NAME) || '-'}</td><td>${escapeHtml(r.COMPANY_NAME) || '-'}</td>
      <td>${escapeHtml(r.PRODUCT_NAME) || '-'}</td><td>${r.QTY || 0}</td><td>${escapeHtml(r.DELIVERY_TARGET) || '-'}</td>
      <td><span class="badge-status">${escapeHtml(r.STATUS) || 'Pending'}</span></td>
      <td>
        <button class="btn-warning" onclick="event.stopPropagation(); openEditRequestModal('${r.REQ_ID}')"><i class="fas fa-edit"></i> Edit Target</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteProductionRequest('${r.REQ_ID}')"><i class="fas fa-trash"></i> Delete</button>
      </td>
    `;
    tbDash.appendChild(tr);
  });
  if (productionRequests.length > 0 && !selectedDashboardReqId) loadDashboardDetailBox(productionRequests[0].REQ_ID);

  const tbMgr = document.getElementById('tableBodyManagerEst');
  tbMgr.innerHTML = "";
  productionRequests.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.REQ_ID)}</strong></td><td>${escapeHtml(r.PROJECT_NAME)}</td><td>${escapeHtml(r.PRODUCT_NAME)}</td><td>${r.QTY}</td><td>${escapeHtml(r.DELIVERY_TARGET)}</td>
      <td><button class="btn-primary" onclick="openEstimationPanel('${r.REQ_ID}')"><i class="fas fa-calculator"></i> Estimasi Produksi</button></td>
      <td><button class="btn-warning" onclick="editProductionRequestCode('${r.REQ_ID}')"><i class="fas fa-edit"></i> Edit PRD Code</button> <button class="btn-warning" onclick="openEstimationPanel('${r.REQ_ID}')"><i class="fas fa-calculator"></i> Edit Estimasi</button> <button class="btn-danger" onclick="deleteProductionRequest('${r.REQ_ID}')"><i class="fas fa-trash"></i> Hapus</button></td>
    `;
    tbMgr.appendChild(tr);
  });

  const tbTime = document.getElementById('tableBodyTimelineReport');
  tbTime.innerHTML = "";
  productionRequests.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><strong>${escapeHtml(r.REQ_ID)}</strong></td><td>${escapeHtml(r.PROJECT_NAME)}</td><td>${escapeHtml(r.IMPORT_ESTIMATED_DATE) || '-'}</td><td>${escapeHtml(r.REAL_IMPORT_ARRIVAL) || '-'}</td><td>${r.TOTAL_DURATION_HOURS ? r.TOTAL_DURATION_HOURS + ' Jam' : '-'}</td><td>${r.ESTIMATED_WORKING_DAYS ? r.ESTIMATED_WORKING_DAYS + ' Hari' : '-'}</td><td>${formatEstimationDate(r.ESTIMATED_FINISH_DATE)}</td><td>${r.MATERIAL_STATUS === 'SHORTAGE' ? '<span style="color:#FCA5A5;">Bottleneck: Logistik</span>' : '<span style="color:#6EE7B7;">Smooth</span>'}</td>`;
    tbTime.appendChild(tr);
  });

  const selImp = document.getElementById('importReqSelect');
  const selMat = document.getElementById('matStatusReqSelect');
  const selExec = document.getElementById('execReqSelect');
  const selQc = document.getElementById('qcReqSelect');
  const selFin = document.getElementById('finalReqSelect');
  [selImp, selMat, selExec, selQc, selFin].forEach(s => { if (s) s.innerHTML = '<option value="">-- Pilih Request --</option>'; });
  productionRequests.forEach(r => {
    const opt = new Option(`${r.REQ_ID} - ${r.PROJECT_NAME}`, r.REQ_ID);
    if (selImp) selImp.appendChild(opt.cloneNode(true));
    if (selMat) selMat.appendChild(opt.cloneNode(true));
    if (selExec) {
      const productLabel = r.PRODUCT_NAME || '-';
      const modelLabel = r.MODEL ? ` (${r.MODEL})` : '';
      selExec.appendChild(new Option(`${r.REQ_ID} - ${r.PROJECT_NAME} · ${productLabel}${modelLabel}`, r.REQ_ID));
    }
    if (selQc) selQc.appendChild(opt.cloneNode(true));
    if (selFin) selFin.appendChild(opt.cloneNode(true));
  });
}

function populatePreProdPrpSelect() {
  const sel = document.getElementById('preProdPrpSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">-- Pilih PRP --</option>';
  cachePRPList
    .filter(prp => ['ISSUED', 'IN_PROGRESS', 'DONE'].includes(String(prp.status || '').toUpperCase()))
    .forEach(prp => {
      const label = `${prp.prp_code || prp.prp_id} · ${prp.product_name || '-'} · ${prp.target_sets || 0} sets`;
      sel.appendChild(new Option(label, prp.prp_id));
    });
  if (prev && [...sel.options].some(option => option.value === prev)) sel.value = prev;
}

async function loadPreProdExecList() {
  const prpId = document.getElementById('preProdPrpSelect').value;
  const tbody = document.getElementById('tableBodyPreProdExec');
  if (!prpId) { tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Pilih PRP untuk memuat daftar item Lv2...</td></tr>`; return; }
  showLoading();
  try {
    const { data, error } = await sb.from('production_prp_detail').select('*').eq('prp_id', prpId).eq('is_single_part', false).order('created_date', { ascending: true });
    throwIf(error);
    cachePreProdDetail = data || [];
    await renderPreProdExecTable(cachePreProdDetail);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// RENDER TABLE PRE-PROD EXEC — dengan kolom ACC
// ================================================================
async function renderPreProdExecTable(details) {
  const tbody = document.getElementById('tableBodyPreProdExec');
  tbody.innerHTML = '';
  if (!details || details.length === 0) { tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Tidak ada item Assembly untuk PRP ini (semua single-part)</td></tr>`; return; }

  const prpId = document.getElementById('preProdPrpSelect')?.value;
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  const reqId = prp ? prp.req_id : null;

  let accMap = {};
  if (reqId) {
    try {
      const { data: matData } = await sb.from('production_material')
        .select('item_code, remaining_stock')
        .eq('req_id', reqId)
        .eq('bom_level', 'Level 1');
      (matData || []).forEach(m => {
        accMap[String(m.item_code)] = Number(m.remaining_stock || 0);
      });
    } catch (e) {
      console.warn('[ACC] fetch production_material error:', e);
    }
  }

  details.forEach(d => {
    const qtyTarget = Number(d.qty_target || 0);
    const qtyDone   = Number(d.qty_completed || 0);
    const statusL2  = d.status_l2 || 'PENDING';
    const isDone    = statusL2 === 'DONE';
    const acc = accMap[String(d.l2_item_code)] || 0;

    let statusBadge = `<span class="badge-status">${escapeHtml(statusL2)}</span>`;
    if (isDone) statusBadge = `<span class="status-onschedule">DONE</span>`;
    else if (statusL2 === 'IN_PROGRESS') statusBadge = `<span style="color:#FCD34D;font-weight:600;">IN PROGRESS</span>`;

    let accBadge;
    if (qtyTarget > 0 && acc >= qtyTarget) {
      accBadge = `<span style="color:#10B981;font-weight:600;">✅ ${acc}/${qtyTarget}</span>`;
    } else if (acc > 0) {
      accBadge = `<span style="color:#FCD34D;font-weight:600;">⏳ ${acc}/${qtyTarget}</span>`;
    } else {
      accBadge = `<span style="color:#64748B;">— 0/${qtyTarget}</span>`;
    }

    let actionBtn;
    if (isDone) {
      actionBtn = `<span style="color:#64748B;font-size:0.7rem;font-style:italic;">✓ Sudah dikirim</span>
        <button class="btn-primary" style="margin-left:6px;padding:6px 10px;font-size:0.7rem;" onclick="openPreProdChecklistModal('${d.detail_id}')" title="Lihat Checklist"><i class="fas fa-eye"></i></button>
        <button class="btn-warning" style="margin-left:4px;padding:6px 10px;font-size:0.7rem;" onclick="openIpcSerialModal('${d.detail_id}')"><i class="fas fa-barcode"></i> Input SN IPC</button>
        <button class="btn-success" style="margin-left:4px;padding:6px 10px;font-size:0.7rem;" onclick="printBeritaLv2ByDetail('${d.detail_id}')" title="Cetak Berita Serah Terima ke Gudang"><i class="fas fa-print"></i></button>`;
    } else {
      actionBtn = `
        <button class="btn-primary" style="padding:6px 10px;font-size:0.72rem;" onclick="openPreProdChecklistModal('${d.detail_id}')">
          <i class="fas fa-clipboard-check"></i> Checklist SOP
        </button>
        <button class="btn-success" style="padding:6px 10px;font-size:0.72rem;margin-left:4px;" onclick="openInputRakitModal('${d.detail_id}')">
          <i class="fas fa-hammer"></i> Input Hasil Rakit
        </button>
        <button class="btn-warning" style="padding:6px 10px;font-size:0.72rem;margin-left:4px;" onclick="openIpcSerialModal('${d.detail_id}')">
          <i class="fas fa-barcode"></i> Input SN IPC
        </button>
      `;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(d.bom_id) || '-'}</td>
      <td><strong style="color:#93C5FD;">${escapeHtml(d.l2_item_code) || '-'}</strong></td>
      <td>${escapeHtml(d.l2_item_name) || '-'}</td>
      <td style="color:#FCD34D;font-weight:600;">${qtyTarget}</td>
      <td>${qtyDone}</td>
      <td>${statusBadge}</td>
      <td style="text-align:center;">${accBadge}</td>
      <td>${actionBtn}</td>`;
    tbody.appendChild(tr);
  });
}

function openIpcSerialModal(detailId) {
  if (!requireAccess()) return;
  const detail = cachePreProdDetail.find(d => String(d.detail_id) === String(detailId));
  if (!detail) {
    showMessage('Detail PRP tidak ditemukan.', 'error');
    return;
  }
  const modal = document.getElementById('ipcSerialModal');
  if (!modal) {
    showMessage('Popup Input SN IPC tidak ditemukan.', 'error');
    return;
  }
  currentIpcSerialDetailId = String(detail.detail_id);
  document.getElementById('ipcSerialDetailId').value = currentIpcSerialDetailId;
  document.getElementById('ipcSerialItemName').textContent = detail.l2_item_name || '-';
  document.getElementById('ipcSerialItemCode').textContent = detail.l2_item_code || '-';
  document.getElementById('ipcSerialQtyTarget').textContent = String(detail.qty_target || 0);
  const serials = parseIpcComponentSerialList(detail.l1_sn_list);
  document.getElementById('ipcSerialListInput').value = serials.join('\n');
  document.getElementById('ipcSerialListHint').textContent =
    `Masukkan ${detail.qty_target || 0} serial sesuai Qty Target. Saat ini: ${serials.length} serial.`;
  modal.style.display = 'flex';
  document.getElementById('ipcSerialListInput').focus();
}

function closeIpcSerialModal() {
  const modal = document.getElementById('ipcSerialModal');
  if (modal) modal.style.display = 'none';
  currentIpcSerialDetailId = null;
}

async function saveIpcSerialList() {
  if (!requireAccess()) return;
  const detailId = currentIpcSerialDetailId || document.getElementById('ipcSerialDetailId')?.value;
  const detail = cachePreProdDetail.find(d => String(d.detail_id) === String(detailId));
  if (!detail) {
    showMessage('Detail PRP tidak ditemukan.', 'error');
    return;
  }
  const serials = String(document.getElementById('ipcSerialListInput')?.value || '')
    .split(/\r?\n/)
    .map(value => value.trim())
    .filter(Boolean);
  const qtyTarget = Number(detail.qty_target || 0);
  if (qtyTarget > 0 && serials.length !== qtyTarget) {
    showMessage(`Jumlah serial harus sama dengan Qty Target (${qtyTarget}). Saat ini ${serials.length}.`, 'error');
    return;
  }
  const uniqueSerials = new Set(serials.map(value => value.toUpperCase()));
  if (uniqueSerials.size !== serials.length) {
    showMessage('Ada Serial Number duplikat. Periksa kembali daftar serial.', 'error');
    return;
  }
  const saveButton = document.getElementById('btnSaveIpcSerialList');
  if (saveButton) saveButton.disabled = true;
  showLoading();
  try {
    const { error } = await sb.from('production_prp_detail')
      .update({ l1_sn_list: serials, updated_date: nowIso() })
      .eq('detail_id', detail.detail_id);
    if (error) throw error;
    detail.l1_sn_list = serials;
    showMessage(`✅ ${serials.length} Serial Number IPC disimpan untuk ${detail.l2_item_code}.`, 'success');
    closeIpcSerialModal();
  } catch (e) {
    console.error('[IPC Serial] save error:', e);
    showMessage('Gagal menyimpan Serial Number IPC: ' + e.message, 'error');
  } finally {
    if (saveButton) saveButton.disabled = false;
    hideLoading();
  }
}

function openInputRakitModal(detailId) {
  if (!requireAccess()) return;
  const detail = cachePreProdDetail.find(d => String(d.detail_id) === String(detailId));
  if (!detail) { showMessage('Data detail tidak ditemukan. Refresh halaman.', 'error'); return; }
  const qtyTarget = Number(detail.qty_target || 0);
  document.getElementById('inputRakitDetailId').value = detail.detail_id || '';
  document.getElementById('inputRakitPrpId').value = detail.prp_id || '';
  document.getElementById('inputRakitItemName').textContent = detail.l2_item_name || '-';
  document.getElementById('inputRakitItemCode').value = detail.l2_item_code || '-';
  document.getElementById('inputRakitQtyTarget').value = qtyTarget;
  document.getElementById('inputRakitQty').value = qtyTarget;
  document.getElementById('inputRakitQty').max = qtyTarget;
  document.getElementById('inputRakitOperator').value = '';
  document.getElementById('inputRakitNotes').value = '';
  document.getElementById('inputRakitModal').style.display = 'flex';
}

function closeInputRakitModal() { document.getElementById('inputRakitModal').style.display = 'none'; }

async function submitInputHasilRakit() {
  if (!requireAccess()) return;

  const detailId = document.getElementById('inputRakitDetailId').value;
  const prpId = document.getElementById('inputRakitPrpId').value;
  const itemCode = document.getElementById('inputRakitItemCode').value;
  const itemName = document.getElementById('inputRakitItemName').textContent;
  const qtyTarget = parseInt(document.getElementById('inputRakitQtyTarget').value) || 0;
  const qtyRakit = parseInt(document.getElementById('inputRakitQty').value) || 0;
  const operator = document.getElementById('inputRakitOperator').value.trim();
  const notes = document.getElementById('inputRakitNotes').value.trim();

  if (!operator) { showMessage('Nama operator wajib diisi!', 'error'); return; }
  if (qtyRakit !== qtyTarget) {
    showMessage(`Qty dirakit harus sama dengan Qty Target (${qtyTarget}). Belum bisa kirim partial.`, 'error');
    return;
  }

  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId));
  const reqId = prp ? (prp.req_id || null) : null;

  showLoading();
  try {
    const _bstNo = genDocNo('BST-PG');
    const ins = await sb.from('production_l1_return').insert({
      handover_no: _bstNo,
      prp_id: prpId, detail_id: detailId, req_id: reqId,
      l1_item_code: itemCode, l1_item_name: itemName,
      qty_assembled: qtyRakit, qty_accepted: 0,
      assembler_name: operator, assembly_finished_at: nowIso(),
      status: 'PENDING_INVENTORY', notes: notes || '-'
    });
    throwIf(ins.error);

    const upd = await sb.from('production_prp_detail').update({
      qty_completed: qtyRakit, status_l2: 'DONE', updated_date: nowIso()
    }).eq('detail_id', detailId);
    throwIf(upd.error);

    if (prp) {
      const updates = {};
      if (!prp.started_at && (prp.status === 'ISSUED' || prp.status === 'DRAFT')) {
        updates.status = 'IN_PROGRESS';
        updates.started_at = nowIso();
      }
      const { data: allDetails } = await sb.from('production_prp_detail').select('status_l2, is_single_part').eq('prp_id', prpId);
      const assemblyItems = (allDetails || []).filter(d => d.is_single_part !== true);
      const allDone = assemblyItems.length > 0 && assemblyItems.every(d => d.status_l2 === 'DONE');
      if (allDone && prp.status !== 'DONE') {
        updates.status = 'DONE';
        updates.completed_at = nowIso();
      }
      if (Object.keys(updates).length > 0) {
        await sb.from('production_prp').update(updates).eq('prp_id', prpId);
      }
    }

    showMessage(`Hasil rakit ${itemName} (${qtyRakit} unit) dikirim ke Gudang. No. Berita Serah Terima: ${_bstNo}`);
    printBeritaLv2({ no: _bstNo, prp: prp ? (prp.prp_code || prp.prp_id) : '-', itemCode, itemName, qty: qtyRakit, operator, notes });
    closeInputRakitModal();
    await loadPreProdExecList();
    await fetchPRPList();
    renderPRPList();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ================================================================
// CHECKLIST PRE-PRODUCTION (per L2 item) — Fuzzy SOP Match
// ================================================================
async function openPreProdChecklistModal(detailId) {
  if (!requireAccess()) return;
  currentPreProdDetailId = detailId;
  currentPreProdSopItems = [];
  currentPreProdChecklistState = {};

  const detail = cachePreProdDetail.find(d => String(d.detail_id) === String(detailId));
  if (!detail) { showMessage('Detail PRP tidak ditemukan.', 'error'); return; }

  document.getElementById('preProdChecklistItemLabel').textContent = detail.l2_item_name || '-';
  document.getElementById('preProdChecklistItems').innerHTML = `<div class="text-center text-muted" style="padding:1rem;"><i class="fas fa-spinner fa-spin"></i> Memuat SOP...</div>`;
  document.getElementById('preProdChecklistProgressBar').style.width = '0%';
  document.getElementById('preProdChecklistProgressText').textContent = '0/0';
  document.getElementById('preProdChecklistModal').style.display = 'flex';

  showLoading();
  try {
    const { data: prp } = await sb.from('production_prp').select('*').eq('prp_id', detail.prp_id).single();

    const { data: allSop, error: sopErr } = await sb.from('master_preproduction_sop')
      .select('*').eq('is_active', true).order('step_no', { ascending: true });
    if (sopErr) throw sopErr;

    const detailNormCode = normalizeItemCode(detail.l2_item_code);
    const sop = (allSop || []).filter(s => normalizeItemCode(s.item_code) === detailNormCode);

    if (!sop || sop.length === 0) {
      document.getElementById('preProdChecklistItems').innerHTML = `
        <div class="text-center" style="padding:1.5rem;color:#FCA5A5;">
          <i class="fas fa-exclamation-circle" style="font-size:2.5rem;margin-bottom:0.8rem;color:#FCD34D;"></i>
          <div style="font-weight:600;margin-bottom:0.5rem;">SOP belum tersedia untuk item ini</div>
          <div style="font-size:0.75rem;color:#94A3B8;">Kode (dari PRP): <code>${escapeHtml(detail.l2_item_code)}</code></div>
          <div style="font-size:0.75rem;color:#94A3B8;">Kode (normalized): <code>${escapeHtml(detailNormCode)}</code></div>
          <div style="font-size:0.72rem;color:#64748B;margin-top:0.8rem;">Admin perlu menambahkan SOP ke tabel <code>master_preproduction_sop</code> dengan <code>item_code</code> = <code>${escapeHtml(detailNormCode)}</code> atau <code>N-${escapeHtml(detailNormCode)}</code>.</div>
        </div>`;
      hideLoading(); return;
    }
    currentPreProdSopItems = sop;

    const { data: existing } = await sb.from('production_preproduction_checklist')
      .select('*').eq('prp_id', detail.prp_id).eq('detail_id', detailId).eq('set_no', 0).maybeSingle();

    const existingItems = (existing && Array.isArray(existing.items)) ? existing.items : [];
    sop.forEach(s => {
      const prev = existingItems.find(x => String(x.step_no) === String(s.step_no));
      currentPreProdChecklistState[s.step_no] = {
        is_checked: prev ? prev.is_checked === true : false,
        notes: prev ? (prev.notes || '') : ''
      };
    });

    document.getElementById('preProdChecklistInfo').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:0.6rem;color:#E2E8F0;">
        <div><strong>PRP:</strong> ${escapeHtml(prp?.prp_code || '-')}</div>
        <div><strong>Produk:</strong> ${escapeHtml(prp?.product_name || '-')}</div>
        <div><strong>Perakit:</strong> ${escapeHtml(prp?.perakit || '-')}</div>
        <div><strong>Target Sets:</strong> ${detail.qty_target || 0} unit</div>
        <div><strong>Total Step:</strong> ${sop.length} langkah</div>
        <div><strong>Status:</strong> ${existing ? `<span style="color:${existing.status === 'DONE' ? '#10B981' : '#FCD34D'};font-weight:600;">${existing.status}</span>` : '<span style="color:#94A3B8;">Belum diisi</span>'}</div>
      </div>`;

    renderPreProdChecklistItems();
  } catch (e) {
    console.error('openPreProdChecklistModal error:', e);
    document.getElementById('preProdChecklistItems').innerHTML = `<div style="color:#FCA5A5;padding:1rem;text-align:center;">Error: ${escapeHtml(e.message)}</div>`;
  } finally {
    hideLoading();
  }
}

function renderPreProdChecklistItems() {
  const container = document.getElementById('preProdChecklistItems');
  container.innerHTML = '';

  const legend = document.createElement('div');
  legend.style.cssText = `display:flex;gap:16px;font-size:0.72rem;color:#94A3B8;margin-bottom:0.7rem;padding:0.4rem 0.7rem;background:rgba(15,23,42,0.6);border-radius:8px;border:1px solid #1E293B;`;
  legend.innerHTML = `<span><strong style="color:#10B981;">✓</strong> = Sudah dikerjakan</span><span><strong style="color:#94A3B8;">○</strong> = Belum</span><span style="margin-left:auto;font-style:italic;">Klik tombol nomor untuk menandai selesai</span>`;
  container.appendChild(legend);

  currentPreProdSopItems.forEach((step) => {
    const state = currentPreProdChecklistState[step.step_no] || { is_checked: false, notes: '' };
    const isChecked = state.is_checked;

    const itemDiv = document.createElement('div');
    itemDiv.style.cssText = `background:${isChecked ? 'rgba(16,185,129,0.15)' : 'rgba(30,58,138,0.08)'};border:1px solid ${isChecked ? '#10B981' : '#334155'};border-radius:8px;padding:0.7rem 0.85rem;margin-bottom:0.5rem;`;
    itemDiv.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <button type="button" onclick="togglePreProdStep(${step.step_no})" style="width:42px;height:42px;border-radius:8px;border:2px solid ${isChecked ? '#10B981' : '#334155'};background:${isChecked ? '#10B981' : 'rgba(15,23,42,0.9)'};color:${isChecked ? '#fff' : '#94A3B8'};font-size:1.2rem;font-weight:bold;cursor:pointer;flex-shrink:0;">${isChecked ? '✓' : step.step_no}</button>
        <div style="flex:1;min-width:0;">
          <div style="font-size:0.85rem;font-weight:600;color:#F1F5F9;line-height:1.4;">
            <span style="color:#FCD34D;">Langkah ${step.step_no}.</span> ${escapeHtml(step.step_description)}
          </div>
          ${step.tools_required ? `<div style="font-size:0.7rem;color:#93C5FD;margin-top:3px;"><i class="fas fa-tools"></i> ${escapeHtml(step.tools_required)}</div>` : ''}
          <input type="text" placeholder="Catatan (opsional)..." value="${escapeHtml(state.notes)}" oninput="onPreProdStepNote(${step.step_no}, this.value)" style="width:100%;padding:5px 8px;font-size:0.72rem;background:#020617;border:1px solid #1E293B;border-radius:6px;margin-top:6px;color:#F1F5F9;" />
        </div>
      </div>`;
    container.appendChild(itemDiv);
  });

  updatePreProdChecklistProgress();
}

function togglePreProdStep(stepNo) {
  if (!currentPreProdChecklistState[stepNo]) currentPreProdChecklistState[stepNo] = { is_checked: false, notes: '' };
  currentPreProdChecklistState[stepNo].is_checked = !currentPreProdChecklistState[stepNo].is_checked;
  renderPreProdChecklistItems();
}

function onPreProdStepNote(stepNo, val) {
  if (!currentPreProdChecklistState[stepNo]) return;
  currentPreProdChecklistState[stepNo].notes = val || '';
}

function updatePreProdChecklistProgress() {
  const total = currentPreProdSopItems.length;
  const done = Object.values(currentPreProdChecklistState).filter(x => x.is_checked).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  document.getElementById('preProdChecklistProgressBar').style.width = pct + '%';
  document.getElementById('preProdChecklistProgressText').textContent = `${done}/${total}`;
}

function closePreProdChecklistModal() {
  document.getElementById('preProdChecklistModal').style.display = 'none';
  currentPreProdDetailId = null;
  currentPreProdSopItems = [];
  currentPreProdChecklistState = {};
}

async function submitPreProdChecklist() {
  if (!requireAccess()) return;
  if (!currentPreProdDetailId) return;

  const detail = cachePreProdDetail.find(d => String(d.detail_id) === String(currentPreProdDetailId));
  if (!detail) { showMessage('Detail PRP tidak ditemukan.', 'error'); return; }

  const total = currentPreProdSopItems.length;
  const done = Object.values(currentPreProdChecklistState).filter(x => x.is_checked).length;
  if (done < total) {
    if (!confirm(`Checklist baru ${done}/${total} step yang dicentang. Simpan sekarang?`)) return;
  }

  const items = currentPreProdSopItems.map(s => ({
    step_no: s.step_no,
    step_description: s.step_description,
    tools_required: s.tools_required || null,
    is_checked: !!(currentPreProdChecklistState[s.step_no]?.is_checked),
    checked_at: currentPreProdChecklistState[s.step_no]?.is_checked ? new Date().toISOString() : null,
    notes: currentPreProdChecklistState[s.step_no]?.notes || ''
  }));

  const checkedBy = currentSession.full_name || currentSession.username || 'Perakit';

  showLoading();
  try {
    const payload = {
      prp_id: detail.prp_id,
      detail_id: detail.detail_id,
      item_code: detail.l2_item_code,
      item_name: detail.l2_item_name,
      set_no: 0,
      items: items,
      total_steps: total,
      total_checked: done,
      checked_by: checkedBy,
      checked_at: new Date().toISOString(),
      status: done === total ? 'DONE' : 'IN_PROGRESS',
      notes: null
    };

    const { error } = await sb.from('production_preproduction_checklist')
      .upsert(payload, { onConflict: 'prp_id,detail_id,set_no' });
    if (error) throw error;

    showMessage(`✅ Checklist tersimpan! (${done}/${total} step)`);
    closePreProdChecklistModal();

    const preProdSel = document.getElementById('preProdPrpSelect');
    if (preProdSel && preProdSel.value) await loadPreProdExecList();
    const catatanSel = document.getElementById('catatanPrpSelect');
    if (catatanSel && catatanSel.value) await loadCatatanPreProdList();
  } catch (e) {
    console.error('submitPreProdChecklist error:', e);
    showMessage('Gagal simpan checklist: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// PRINT CATATAN PRE-PRODUCTION (Sesuai Template DOCX)
// ================================================================
const PM_S12_PREPRODUCTION_TEMPLATE = {
  tools: [
    'Tang Pinset lancip + Pinset Tumpul',
    'Tang lancip',
    'Obeng minus kecil',
    'Obeng plus kecil',
    'Obeng plus besar'
  ],
  bahan: [
    {
      code: 'N-NABS1201',
      name: 'Front shell with LCD and inner boards',
      components: [
        ['N-NABS1201-7.1', 'Front Shell'],
        ['N-NABS1201-7.2', 'LCD'],
        ['N-NABS1201-7.3', 'LCD Mounting Plate'],
        ['N-NABS1201-7.4', 'Mainboard'],
        ['N-NABS1201-7.5', 'Motor NIBP'],
        ['N-NABS1201-7.6', 'NIBP Hose'],
        ['N-NABS1201-7.7', 'Solenoid Valves']
      ]
    },
    {
      code: 'N-NABS1202',
      name: 'Power Supply Board + Connector Cable',
      components: [
        ['N-NABS1202-2.1', 'Power Supply Board'],
        ['N-NABS1202-2.2', 'Power Supply Connector Cable']
      ]
    },
    {
      code: 'N-NABS1206',
      name: 'Recorder + Casing',
      components: [
        ['N-NABS1206-2.1', 'Recorder Casing'],
        ['N-NABS1206-2.2', 'Recorder']
      ]
    },
    {
      code: 'N-NABS1207',
      name: 'Back Shell Assembly',
      components: [
        ['N-NABS1207-5.1', 'Rear Case'],
        ['N-NABS1207-5.2', 'Rear Accessories Slot'],
        ['N-NABS1207-5.3', 'Battery Cover Plate'],
        ['N-NABS1207-5.4', 'AC Connector'],
        ['N-NABS1207-5.5', 'Rubber Pad Front and Rear Case']
      ]
    }
  ],
  alur: [
    {
      name: 'Front shell with LCD and inner boards',
      steps: [
        'Siapkan semua komponen: Front Shell, LCD, LCD Mounting Plate, Mainboard, Motor NIBP, NIBP Hose, dan Solenoid Valves di area kerja.',
        'Pasang LCD ke LCD Mounting Plate, dan kencangkan dengan obeng plus kecil.',
        'Tempelkan LCD Mounting Plate (yang sudah terpasang LCD) ke posisi yang sesuai di Front Shell dan kencangkan dengan sekrup.',
        'Pasang Mainboard ke dudukan di dalam Front Shell, lalu kencangkan dengan obeng plus kecil.',
        'Pasang Motor NIBP ke posisi yang ditentukan di Front Shell dan kunci dengan sekrup.',
        'Sambungkan NIBP Hose ke Motor NIBP sesuai jalurnya.',
        'Pasang Solenoid Valves ke slot yang tersedia dan kencangkan.',
        'Hubungkan kabel dan konektor dari LCD, Mainboard, Motor, Hose, dan Solenoid Valves satu per satu sesuai urutan koneksi.'
      ]
    },
    {
      name: 'Power Supply Board + Connector Cable',
      steps: [
        'Siapkan Power Supply Board dan Power Supply Connector Cable di area kerja.',
        'Arahkan dan masukkan Connector Cable ke port konektor pada Power Supply Board menggunakan pinset lancip untuk presisi.',
        'Tekan kabel hingga terkunci rapat pada konektor menggunakan tang lancip.',
        'Kencangkan pengunci konektor (jika ada) menggunakan obeng plus kecil.',
        'Periksa sambungan untuk memastikan kabel terpasang kuat dan stabil.'
      ]
    },
    {
      name: 'Recorder + Casing',
      steps: [
        'Siapkan Recorder dan Recorder Casing di area kerja.',
        'Hubungkan terlebih dahulu selang NIBP dari front shell kepada konektor outlet NIBP yang mana terhubung pada sensor tekanan pada main board dengan valve udara serta motor pompa udara. Tempatkan Recorder ke dalam posisi dudukan yang sesuai di dalam Recorder Casing.',
        'Sesuaikan lubang sekrup antara Recorder dan Casing menggunakan pinset tumpul.',
        'Kencangkan Recorder ke dalam Casing menggunakan obeng plus kecil.',
        'Periksa hasil perakitan untuk memastikan Recorder terpasang kuat dan casing tertutup rapat.'
      ]
    },
    {
      name: 'Back Shell Assembly',
      steps: [
        'Siapkan Rear Case, Rear Accessories Slot, Battery Cover Plate, AC Connector, dan Rubber Pad (untuk bagian depan dan belakang) di area kerja.',
        'Pasang Rear Accessories Slot ke posisi yang sesuai pada Rear Case, dan kencangkan menggunakan obeng plus kecil.',
        'Tempatkan Battery Cover Plate pada slot baterai di bagian belakang Rear Case, lalu kunci menggunakan sekrup.',
        'Pasang AC Connector ke lubang konektor di Rear Case, dan pastikan konektor masuk sepenuhnya.',
        'Pasang AC Connector ke lubang konektor di Rear Case, dan pastikan konektor masuk sepenuhnya.',
        'Tempelkan Rubber Pad (Rear Case) di titik-titik yang telah ditentukan, tekan hingga menempel kuat.',
        'Pasang Rubber Pad (Front Case) ke bagian yang sesuai di permukaan dalam Rear Case bila diperlukan untuk peredam atau pelindung.',
        'Gunakan pinset tumpul untuk menyesuaikan posisi pad dan komponen kecil agar presisi.',
        'Periksa semua titik sekrup dan pad untuk memastikan pemasangan sudah lengkap dan tidak ada bagian longgar.'
      ]
    }
  ]
};

function isPmS12Preproduction(prp) {
  const product = String(prp?.product_name || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const model = String(prp?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const isS12Model = model === 'S12'
    || model === 'PM S12'
    || model === 'PATIENT MONITOR S12';
  return product === 'PATIENT MONITOR' && isS12Model;
}

function formatPmS12DocumentDate(value) {
  if (!value) return '-';
  const date = new Date(String(value).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return String(value);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

function buildPmS12Header(pageNo) {
  return `
    <div class="pm-header">
      <div class="pm-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="pm-header-center">
        <div>CATATAN PREPRODUKSI</div>
        <div>NAB PATIENT MONITOR</div>
        <div>NAB PM S12</div>
      </div>
      <div class="pm-header-page">Halaman ${pageNo} dari 4</div>
    </div>`;
}

function buildPmS12BahanHtml(targetSets) {
  let html = '';
  let rowNumber = 1;
  PM_S12_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const rowSpan = item.components.length + 1;
    html += `<tr>
      <td style="text-align:center;">${rowNumber}</td>
      <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(item.code)}</td>
      <td style="font-weight:bold;">${escapeHtml(item.name)}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">1 Set</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="vertical-align:middle;"></td>
    </tr>`;
    rowNumber++;
    item.components.forEach((component, componentIndex) => {
      html += `<tr>
        <td style="text-align:center;">${rowNumber}</td>
        <td style="font-family:'Courier New',monospace;padding-left:12px;">${escapeHtml(component[0])}</td>
        <td style="padding-left:12px;">+${escapeHtml(component[1])}</td>
      </tr>`;
      rowNumber++;
    });
  });
  return html;
}

function buildPmS12AlurHtml(items) {
  return items.map(item => `
    <table class="alur-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="alur-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}

function buildPmS12ChecklistHtml(targetSets) {
  let html = '';
  PM_S12_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const stepCount = PM_S12_PREPRODUCTION_TEMPLATE.alur[itemIndex].steps.length;
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      html += '<tr>';
      if (stepIndex === 0) {
        html += `
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${itemIndex + 1}</td>
          <td rowspan="${stepCount}" style="font-family:'Courier New',monospace;font-weight:bold;vertical-align:middle;">${escapeHtml(item.code)}</td>
          <td rowspan="${stepCount}" style="vertical-align:middle;">${escapeHtml(item.name)}</td>
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${targetSets}</td>`;
      }
      html += `
        <td style="text-align:center;">${stepIndex + 1}</td>
        <td style="text-align:center;"></td>
      </tr>`;
    }
  });
  return html;
}

function buildPmS12CatatanHtml(prp) {
  const targetSets = Number(prp.target_sets || 0);
  const prpDate = formatPmS12DocumentDate(prp.prp_date);
  const bahanHtml = buildPmS12BahanHtml(targetSets);
  const alurFirstPage = buildPmS12AlurHtml(PM_S12_PREPRODUCTION_TEMPLATE.alur.slice(0, 3));
  const alurLastPage = buildPmS12AlurHtml(PM_S12_PREPRODUCTION_TEMPLATE.alur.slice(3));
  const checklistHtml = buildPmS12ChecklistHtml(targetSets);
  const toolsHtml = PM_S12_PREPRODUCTION_TEMPLATE.tools.map(tool => `<li>${escapeHtml(tool)}</li>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .print-page:last-child { page-break-after:auto; break-after:auto; }
      .pm-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .pm-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .pm-header-logo img { height:19mm; width:auto; }
      .pm-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .pm-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .pm-header-center div:last-child { border-bottom:none; }
      .pm-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .section-title { font-weight:bold; font-size:10pt; margin:4mm 0 2mm; }
      .info-table { width:100%; border:none; font-size:9.5pt; margin-bottom:4mm; }
      .info-table td { border:none; padding:1mm 0; }
      .info-table .label { width:38mm; }
      .info-table .separator { width:5mm; }
      table.data, table.alur-table, table.checklist-table { width:100%; border-collapse:collapse; }
      table.data th, table.data td, table.alur-table th, table.alur-table td, table.checklist-table th, table.checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      table.data th, table.alur-table th, table.checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      table.data th { font-size:8.5pt; }
      table.data td { font-size:8.5pt; }
      table.alur-table { margin-bottom:3mm; }
      table.alur-table th, table.alur-table td { font-size:8.5pt; }
      table.alur-table .alur-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .tools-list { margin:0; padding-left:5mm; }
      .tools-list li { margin-bottom:1mm; }
      .checklist-table td { height:7mm; font-size:8.5pt; }
      .signatures { display:flex; justify-content:space-between; margin-top:14mm; text-align:center; }
      .signature-box { width:30%; }
      .signature-title { font-weight:bold; margin-bottom:3mm; }
      .signature-space { height:13mm; }
      .signature-line { border-top:1px solid #000; width:85%; margin:0 auto; }
      .signature-role { padding-top:2mm; font-weight:bold; }
      .back-cover { height:245mm; }
    </style>
  </head><body>
    <section class="print-page">
      ${buildPmS12Header(1)}
      <div class="section-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr><td class="label">a. Nomor Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prp.prp_code || prp.prp_id || '-')}</td></tr>
        <tr><td class="label">b. Tanggal Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prpDate)}</td></tr>
        <tr><td class="label">c. Perakit</td><td class="separator">:</td><td>${escapeHtml(prp.perakit || '-')}</td></tr>
      </table>
      <div class="section-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead><tr><th style="width:30px;">NO</th><th style="width:110px;">KODE BAHAN</th><th>NAMA BAHAN</th><th style="width:65px;">JUMLAH PER UNIT</th><th style="width:50px;">TOTAL UNIT</th><th style="width:45px;">TOTAL</th><th style="width:65px;">PARAF PERAKIT</th></tr></thead>
        <tbody>${bahanHtml}</tbody>
      </table>
      <div class="section-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="tools-list">${toolsHtml}</ul>
    </section>
    <section class="print-page">
      ${buildPmS12Header(2)}
      <div class="section-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurFirstPage}
    </section>
    <section class="print-page">
      ${buildPmS12Header(3)}
      ${alurLastPage}
    </section>
    <section class="print-page">
      ${buildPmS12Header(4)}
      <table class="checklist-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:35px;">NO</th>
            <th rowspan="2" style="width:110px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:65px;">JUMLAH</th>
            <th colspan="2" style="width:90px;">STEP</th>
          </tr>
          <tr>
            <th style="width:45px;">No.</th>
            <th style="width:45px;">Checklist</th>
          </tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>
      <div class="signatures">
        <div class="signature-box"><div class="signature-title">Mengetahui</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Penanggung Jawab Teknis</div></div>
        <div class="signature-box"><div class="signature-title">Diperiksa Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Kepala Produksi</div></div>
        <div class="signature-box"><div class="signature-title">Dirakit Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Perakit</div></div>
      </div>
    </section>
    <section class="print-page">
      ${buildPmS12Header(5)}
      <div class="back-cover"></div>
    </section>
    <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
  </body></html>`;
}

const IP_S500_PREPRODUCTION_TEMPLATE = {
  tools: [
    'Tang Pinset lancip + Pinset Tumpul',
    'Tang lancip',
    'Obeng minus kecil',
    'Obeng plus kecil',
    'Obeng plus besar'
  ],
  bahan: [
    {
      code: 'N-NABS50002',
      name: 'Motor Module with LCD',
      components: [
        ['N-NABS50002-4.1', 'Module with LCD'],
        ['N-NABS50002-4.2', 'Motor'],
        ['N-NABS50002-4.3', 'Down Stream and Upstream Sensor'],
        ['N-NABS50002-4.4', 'Air Bubble Sensor (Ultrasound)']
      ]
    },
    {
      code: 'N-NABS50003',
      name: 'Backshell with Mainboard Assembly',
      components: [
        ['N-NABS50003-6.1', 'Backshell with Mainboard'],
        ['N-NABS50003-6.2', 'Connection Board Docking Station'],
        ['N-NABS50003-6.3', 'Speaker'],
        ['N-NABS50003-6.4', 'AC Connector'],
        ['N-NABS50003-6.5', 'Cover Connector AC'],
        ['N-NABS50003-6.6', 'Battery Cover']
      ]
    },
    {
      code: 'N-NABS50004',
      name: 'Power Supply Board + Case',
      components: [
        ['N-NABS50004-2.1', 'Power Supply Board'],
        ['N-NABS50004-2.2', 'Power Supply Case']
      ]
    }
  ],
  alur: [
    {
      name: 'Motor Module with LCD',
      steps: [
        'Siapkan semua komponen: Module with LCD, Motor, Downstream Sensor, Upstream Sensor, dan Air Bubble Sensor (Ultrasound) di area kerja.',
        'Pasang Motor ke dudukan yang telah disediakan pada Module with LCD, lalu kencangkan dengan obeng plus kecil.',
        'Tempatkan Downstream Sensor ke slot sensornya pada module, pastikan posisi sesuai arah aliran.',
        'Kencangkan Downstream Sensor menggunakan sekrup yang tersedia.',
        'Pasang Upstream Sensor ke tempat yang ditentukan, dan kunci dengan obeng plus kecil.',
        'Tempatkan Air Bubble Sensor (Ultrasound) di lokasi sensor yang sesuai, dengan orientasi sensor menghadap saluran cairan.',
        'Gunakan pinset lancip untuk mengatur posisi kabel dan sensor agar tidak terjepit atau melintang.',
        'Hubungkan seluruh konektor sensor dan motor ke slot pada mainboard module sesuai label atau warna kabel.',
        'Periksa ulang semua sambungan dan sekrup untuk memastikan semua komponen terpasang kuat dan tidak longgar.'
      ]
    },
    {
      name: 'Backshell with Mainboard Assembly',
      steps: [
        'Siapkan Backshell with Mainboard, Connection Board Docking Station, Speaker, AC Connector, Cover Connector AC, dan Battery Cover di area kerja.',
        'Pasang Connection Board Docking Station ke posisi yang ditentukan di backshell, lalu kencangkan menggunakan obeng plus kecil.',
        'Tempatkan Speaker di area dudukannya di dalam backshell dan kunci posisinya dengan sekrup.',
        'Pasang AC Connector ke lubang konektor pada bagian belakang backshell.',
        'Kencangkan AC Connector dengan obeng plus kecil, pastikan tidak ada pergerakan.',
        'Pasang Cover Connector AC di atas AC Connector dan kunci dengan sekrup pengunci.',
        'Tempatkan Battery Cover di bagian belakang shell dan pastikan selaras dengan slot-nya.',
        'Kencangkan Battery Cover menggunakan obeng plus kecil.',
        'Pastikan seluruh kabel internal telah terhubung dengan benar antara mainboard dan seluruh komponen tambahan.',
        'Periksa fisik keseluruhan unit untuk memastikan semua komponen terpasang dengan kuat dan tidak ada celah terbuka.'
      ]
    },
    {
      name: 'Power Supply Board + Case',
      steps: [
        'Siapkan Power Supply Board dan Power Supply Case di area kerja.',
        'Tempatkan Power Supply Board ke dalam dudukan yang sesuai di dalam Case dengan posisi konektor menghadap keluar.',
        'Sesuaikan lubang sekrup antara board dan case menggunakan pinset tumpul untuk presisi.',
        'Kencangkan Power Supply Board ke dalam case menggunakan obeng plus kecil dan pastikan tidak ada celah longgar.',
        'Periksa hasil perakitan untuk memastikan board stabil, tidak bergeser, dan konektor mudah diakses.'
      ]
    }
  ]
};

function isIpS500Preproduction(prp) {
  const product = String(prp?.product_name || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const model = String(prp?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const isIpS500Model = model === 'IP S500'
    || model === 'S500'
    || model === 'INFUSION PUMP S500';
  return product === 'INFUSION PUMP' && isIpS500Model;
}

function buildIpS500Header(pageNo) {
  return `
    <div class="ip-header">
      <div class="ip-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="ip-header-center">
        <div>CATATAN PREPRODUKSI</div>
        <div>INFUSION PUMP</div>
        <div>NAB IP S500</div>
      </div>
      <div class="ip-header-page">Halaman ${pageNo} dari 4</div>
    </div>`;
}

function buildIpS500BahanHtml(targetSets) {
  let html = '';
  let rowNumber = 1;
  IP_S500_PREPRODUCTION_TEMPLATE.bahan.forEach(item => {
    const rowSpan = item.components.length + 1;
    html += `<tr>
      <td style="text-align:center;">${rowNumber}</td>
      <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(item.code)}</td>
      <td style="font-weight:bold;">${escapeHtml(item.name)}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${item.code === 'N-NABS50002' ? '1 Pcs' : '1 Set'}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="vertical-align:middle;"></td>
    </tr>`;
    rowNumber++;
    item.components.forEach(component => {
      html += `<tr>
        <td style="text-align:center;">${rowNumber}</td>
        <td style="font-family:'Courier New',monospace;padding-left:12px;">${escapeHtml(component[0])}</td>
        <td style="padding-left:12px;">+${escapeHtml(component[1])}</td>
      </tr>`;
      rowNumber++;
    });
  });
  return html;
}

function buildIpS500AlurHtml(items) {
  return items.map(item => `
    <table class="alur-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="alur-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}

function buildIpS500ChecklistHtml(targetSets, checklistByItem = {}) {
  let html = '';
  IP_S500_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const stepCount = IP_S500_PREPRODUCTION_TEMPLATE.alur[itemIndex].steps.length;
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      html += '<tr>';
      if (stepIndex === 0) {
        html += `
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${itemIndex + 1}</td>
          <td rowspan="${stepCount}" style="font-family:'Courier New',monospace;font-weight:bold;vertical-align:middle;">${escapeHtml(item.code)}</td>
          <td rowspan="${stepCount}" style="vertical-align:middle;">${escapeHtml(item.name)}</td>
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${targetSets}</td>`;
      }
      const checked = checklistByItem[normalizeItemCode(item.code)]?.has(stepIndex + 1) === true;
      html += `
        <td style="text-align:center;">${stepIndex + 1}</td>
        <td style="text-align:center;color:#10B981;font-weight:bold;font-size:12pt;">${checked ? '&#10003;' : ''}</td>
      </tr>`;
    }
  });
  return html;
}

function buildIpS500CatatanHtml(prp, checklistByItem = {}) {
  const targetSets = Number(prp.target_sets || 0);
  const prpDate = formatPmS12DocumentDate(prp.prp_date);
  const bahanHtml = buildIpS500BahanHtml(targetSets);
  const alurPage2 = buildIpS500AlurHtml(IP_S500_PREPRODUCTION_TEMPLATE.alur.slice(0, 2));
  const alurPage3 = buildIpS500AlurHtml(IP_S500_PREPRODUCTION_TEMPLATE.alur.slice(2));
  const checklistHtml = buildIpS500ChecklistHtml(targetSets, checklistByItem);
  const toolsHtml = IP_S500_PREPRODUCTION_TEMPLATE.tools.map(tool => `<li>${escapeHtml(tool)}</li>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .print-page:last-child { page-break-after:auto; break-after:auto; }
      .ip-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .ip-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .ip-header-logo img { height:19mm; width:auto; }
      .ip-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .ip-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .ip-header-center div:last-child { border-bottom:none; }
      .ip-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .section-title { font-weight:bold; font-size:10pt; margin:4mm 0 2mm; }
      .info-table { width:100%; border:none; font-size:9.5pt; margin-bottom:4mm; }
      .info-table td { border:none; padding:1mm 0; }
      .info-table .label { width:38mm; }
      .info-table .separator { width:5mm; }
      table.data, table.alur-table, table.checklist-table { width:100%; border-collapse:collapse; }
      table.data th, table.data td, table.alur-table th, table.alur-table td, table.checklist-table th, table.checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      table.data th, table.alur-table th, table.checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      table.data th { font-size:8.5pt; }
      table.data td { font-size:8.5pt; }
      table.alur-table { margin-bottom:3mm; }
      table.alur-table th, table.alur-table td { font-size:8.5pt; }
      table.alur-table .alur-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .tools-list { margin:0; padding-left:5mm; }
      .tools-list li { margin-bottom:1mm; }
      .checklist-table td { height:7mm; font-size:8.5pt; }
      .signatures { display:flex; justify-content:space-between; margin-top:14mm; text-align:center; }
      .signature-box { width:30%; }
      .signature-title { font-weight:bold; margin-bottom:3mm; }
      .signature-space { height:13mm; }
      .signature-line { border-top:1px solid #000; width:85%; margin:0 auto; }
      .signature-role { padding-top:2mm; font-weight:bold; }
      .back-cover { height:245mm; }
    </style>
  </head><body>
    <section class="print-page">
      ${buildIpS500Header(1)}
      <div class="section-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr><td class="label">a. Nomor Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prp.prp_code || prp.prp_id || '-')}</td></tr>
        <tr><td class="label">b. Tanggal Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prpDate)}</td></tr>
        <tr><td class="label">c. Perakit</td><td class="separator">:</td><td>${escapeHtml(prp.perakit || '-')}</td></tr>
      </table>
      <div class="section-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead><tr><th style="width:30px;">NO</th><th style="width:110px;">KODE BAHAN</th><th>NAMA BAHAN</th><th style="width:65px;">JUMLAH PER UNIT</th><th style="width:50px;">TOTAL UNIT</th><th style="width:45px;">TOTAL</th><th style="width:65px;">PARAF PERAKIT</th></tr></thead>
        <tbody>${bahanHtml}</tbody>
      </table>
      <div class="section-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="tools-list">${toolsHtml}</ul>
    </section>
    <section class="print-page">
      ${buildIpS500Header(2)}
      <div class="section-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurPage2}
    </section>
    <section class="print-page">
      ${buildIpS500Header(3)}
      ${alurPage3}
    </section>
    <section class="print-page">
      ${buildIpS500Header(4)}
      <table class="checklist-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:35px;">NO</th>
            <th rowspan="2" style="width:110px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:65px;">JUMLAH</th>
            <th colspan="2" style="width:90px;">STEP</th>
          </tr>
          <tr>
            <th style="width:45px;">No.</th>
            <th style="width:45px;">Checklist</th>
          </tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>
      <div class="signatures">
        <div class="signature-box"><div class="signature-title">Mengetahui</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Penanggung Jawab Teknis</div></div>
        <div class="signature-box"><div class="signature-title">Diperiksa Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Kepala Produksi</div></div>
        <div class="signature-box"><div class="signature-title">Dirakit Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Perakit</div></div>
      </div>
    </section>
    <section class="print-page">${buildIpS500Header(5)}<div class="back-cover"></div></section>
    <section class="print-page">${buildIpS500Header(6)}<div class="back-cover"></div></section>
    <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
  </body></html>`;
}

const SP_S300_PREPRODUCTION_TEMPLATE = {
  tools: [
    'Tang Pinset lancip + Pinset Tumpul',
    'Tang lancip',
    'Obeng minus kecil',
    'Obeng plus kecil',
    'Obeng plus besar'
  ],
  bahan: [
    {
      code: 'N-NABS30002',
      name: 'Motor Module with LCD',
      components: [
        ['N-NABS30002-2.1', 'Module with LCD'],
        ['N-NABS30002-2.2', 'Motor']
      ]
    },
    {
      code: 'N-NABS30003',
      name: 'Backshell with Mainboard Assembly',
      components: [
        ['N-NABS30003-6.1', 'Backshell with Mainboard'],
        ['N-NABS30003-6.2', 'Connection Board Docking Station'],
        ['N-NABS30003-6.3', 'Speaker'],
        ['N-NABS30003-6.4', 'AC Connector'],
        ['N-NABS30003-6.5', 'Cover Connector AC'],
        ['N-NABS30003-6.6', 'Battery Cover']
      ]
    },
    {
      code: 'N-NABS30004',
      name: 'Power Supply Board + Case',
      components: [
        ['N-NABS30004-2.1', 'Power Supply Board'],
        ['N-NABS30004-2.2', 'Power Supply Case']
      ]
    }
  ],
  alur: [
    {
      name: 'Motor Module with LCD',
      steps: [
        'Siapkan Module with LCD dan Motor di area kerja.',
        'Tempatkan Motor pada dudukan yang tersedia di dalam module dengan posisi yang sesuai.',
        'Kencangkan Motor menggunakan obeng plus kecil hingga terpasang kuat dan tidak bergerak.',
        'Hubungkan kabel Motor ke konektor pada module sesuai arah dan posisi pin.',
        'Pastikan sambungan kuat dan motor stabil dalam posisi yang tepat untuk melanjut ke perakitan berikutnya.'
      ]
    },
    {
      name: 'Backshell with Mainboard Assembly',
      steps: [
        'Siapkan Backshell with Mainboard, Connection Board Docking Station, Speaker, AC Connector, Cover Connector AC, dan Battery Cover di area kerja.',
        'Pasang Connection Board Docking Station ke posisi yang ditentukan di backshell, lalu kencangkan menggunakan obeng plus kecil.',
        'Tempatkan Speaker di area dudukannya di dalam backshell dan kunci posisinya dengan sekrup.',
        'Pasang AC Connector ke lubang konektor pada bagian belakang backshell.',
        'Kencangkan AC Connector dengan obeng plus kecil, pastikan tidak ada pergerakan.',
        'Pasang Cover Connector AC di atas AC Connector dan kunci dengan sekrup pengunci.',
        'Tempatkan Battery Cover di bagian belakang shell dan pastikan selaras dengan slot-nya.',
        'Kencangkan Battery Cover menggunakan obeng plus kecil.',
        'Pastikan seluruh kabel internal telah terhubung dengan benar antara mainboard dan seluruh komponen tambahan.',
        'Periksa fisik keseluruhan unit untuk memastikan semua komponen terpasang dengan kuat dan tidak ada celah terbuka.'
      ]
    },
    {
      name: 'Power Supply Board + Case',
      steps: [
        'Siapkan Power Supply Board dan Power Supply Case di area kerja.',
        'Tempatkan Power Supply Board ke dalam dudukan yang sesuai di dalam Case dengan posisi konektor menghadap keluar.',
        'Sesuaikan lubang sekrup antara board dan case menggunakan pinset tumpul untuk presisi.',
        'Kencangkan Power Supply Board ke dalam case menggunakan obeng plus kecil dan pastikan tidak ada celah longgar.',
        'Periksa hasil perakitan untuk memastikan board stabil, tidak bergeser, dan konektor mudah diakses.'
      ]
    }
  ]
};

function isSpS300Preproduction(prp) {
  const product = String(prp?.product_name || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const model = String(prp?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const isSpS300Model = model === 'SP S300'
    || model === 'S300'
    || model === 'SYRINGE PUMP S300';
  return product === 'SYRINGE PUMP' && isSpS300Model;
}

function buildSpS300Header(pageNo) {
  return `
    <div class="sp-header">
      <div class="sp-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="sp-header-center">
        <div>CATATAN PREPRODUKSI</div>
        <div>SYRINGE PUMP</div>
        <div>NAB SP S300</div>
      </div>
      <div class="sp-header-page">Halaman ${pageNo} dari 3</div>
    </div>`;
}

function buildSpS300BahanHtml(targetSets) {
  let html = '';
  const rowNumbers = [2, 3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  let rowIndex = 0;
  SP_S300_PREPRODUCTION_TEMPLATE.bahan.forEach(item => {
    const rowSpan = item.components.length + 1;
    html += `<tr>
      <td style="text-align:center;">${rowNumbers[rowIndex++]}</td>
      <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(item.code)}</td>
      <td style="font-weight:bold;">${escapeHtml(item.name)}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${item.code === 'N-NABS30002' ? '1 Pcs' : '1 Set'}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="vertical-align:middle;"></td>
    </tr>`;
    item.components.forEach(component => {
      html += `<tr>
        <td style="text-align:center;">${rowNumbers[rowIndex++]}</td>
        <td style="font-family:'Courier New',monospace;padding-left:12px;">${escapeHtml(component[0])}</td>
        <td style="padding-left:12px;">+${escapeHtml(component[1])}</td>
      </tr>`;
    });
  });
  return html;
}

function buildSpS300AlurHtml(items) {
  return items.map(item => `
    <table class="alur-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="alur-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}

function buildSpS300ChecklistHtml(targetSets, checklistByItem = {}) {
  let html = '';
  SP_S300_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const stepCount = SP_S300_PREPRODUCTION_TEMPLATE.alur[itemIndex].steps.length;
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      html += '<tr>';
      if (stepIndex === 0) {
        html += `
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${itemIndex + 1}</td>
          <td rowspan="${stepCount}" style="font-family:'Courier New',monospace;font-weight:bold;vertical-align:middle;">${escapeHtml(item.code)}</td>
          <td rowspan="${stepCount}" style="vertical-align:middle;">${escapeHtml(item.name)}</td>
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${targetSets}</td>`;
      }
      const checked = checklistByItem[normalizeItemCode(item.code)]?.has(stepIndex + 1) === true;
      html += `
        <td style="text-align:center;">${stepIndex + 1}</td>
        <td style="text-align:center;color:#10B981;font-weight:bold;font-size:12pt;">${checked ? '&#10003;' : ''}</td>
      </tr>`;
    }
  });
  return html;
}

function buildSpS300CatatanHtml(prp, checklistByItem = {}) {
  const targetSets = Number(prp.target_sets || 0);
  const prpDate = formatPmS12DocumentDate(prp.prp_date);
  const bahanHtml = buildSpS300BahanHtml(targetSets);
  const alurHtml = buildSpS300AlurHtml(SP_S300_PREPRODUCTION_TEMPLATE.alur);
  const checklistHtml = buildSpS300ChecklistHtml(targetSets, checklistByItem);
  const toolsHtml = SP_S300_PREPRODUCTION_TEMPLATE.tools.map(tool => `<li>${escapeHtml(tool)}</li>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .print-page:last-child { page-break-after:auto; break-after:auto; }
      .sp-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .sp-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .sp-header-logo img { height:19mm; width:auto; }
      .sp-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .sp-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .sp-header-center div:last-child { border-bottom:none; }
      .sp-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .section-title { font-weight:bold; font-size:10pt; margin:4mm 0 2mm; }
      .info-table { width:100%; border:none; font-size:9.5pt; margin-bottom:4mm; }
      .info-table td { border:none; padding:1mm 0; }
      .info-table .label { width:38mm; }
      .info-table .separator { width:5mm; }
      table.data, table.alur-table, table.checklist-table { width:100%; border-collapse:collapse; }
      table.data th, table.data td, table.alur-table th, table.alur-table td, table.checklist-table th, table.checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      table.data th, table.alur-table th, table.checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      table.data th { font-size:8.5pt; }
      table.data td { font-size:8.5pt; }
      table.alur-table { margin-bottom:3mm; }
      table.alur-table th, table.alur-table td { font-size:8.5pt; }
      table.alur-table .alur-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .tools-list { margin:0; padding-left:5mm; }
      .tools-list li { margin-bottom:1mm; }
      .checklist-table td { height:7mm; font-size:8.5pt; }
      .signatures { display:flex; justify-content:space-between; margin-top:14mm; text-align:center; }
      .signature-box { width:30%; }
      .signature-title { font-weight:bold; margin-bottom:3mm; }
      .signature-space { height:13mm; }
      .signature-line { border-top:1px solid #000; width:85%; margin:0 auto; }
      .signature-role { padding-top:2mm; font-weight:bold; }
      .back-cover { height:245mm; }
    </style>
  </head><body>
    <section class="print-page">
      ${buildSpS300Header(1)}
      <div class="section-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr><td class="label">a. Nomor Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prp.prp_code || prp.prp_id || '-')}</td></tr>
        <tr><td class="label">b. Tanggal Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prpDate)}</td></tr>
        <tr><td class="label">c. Perakit</td><td class="separator">:</td><td>${escapeHtml(prp.perakit || '-')}</td></tr>
      </table>
      <div class="section-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead><tr><th style="width:30px;">NO</th><th style="width:110px;">KODE BAHAN</th><th>NAMA BAHAN</th><th style="width:65px;">JUMLAH PER UNIT</th><th style="width:50px;">TOTAL UNIT</th><th style="width:45px;">TOTAL</th><th style="width:65px;">PARAF PERAKIT</th></tr></thead>
        <tbody>${bahanHtml}</tbody>
      </table>
      <div class="section-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="tools-list">${toolsHtml}</ul>
    </section>
    <section class="print-page">
      ${buildSpS300Header(2)}
      <div class="section-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurHtml}
    </section>
    <section class="print-page">
      ${buildSpS300Header(3)}
      <table class="checklist-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:35px;">NO</th>
            <th rowspan="2" style="width:110px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:65px;">JUMLAH</th>
            <th colspan="2" style="width:90px;">STEP</th>
          </tr>
          <tr><th style="width:45px;">No.</th><th style="width:45px;">Checklist</th></tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>
      <div class="signatures">
        <div class="signature-box"><div class="signature-title">Mengetahui</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Penanggung Jawab Teknis</div></div>
        <div class="signature-box"><div class="signature-title">Diperiksa Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Kepala Produksi</div></div>
        <div class="signature-box"><div class="signature-title">Dirakit Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Perakit</div></div>
      </div>
    </section>
    <section class="print-page">${buildSpS300Header(4)}<div class="back-cover"></div></section>
    <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
  </body></html>`;
}

const PM_P15_PREPRODUCTION_TEMPLATE = {
  tools: [
    'Tang Pinset lancip + Pinset Tumpul',
    'Tang lancip',
    'Obeng minus kecil',
    'Obeng plus kecil',
    'Obeng plus besar'
  ],
  bahan: [
    {
      code: 'N-NABP1502',
      name: 'Mainboard with Structure',
      components: [
        ['N-NABP1502-2.1', 'P15 Motherboard'],
        ['N-NABP1502-2.2', 'Metal Plate Set']
      ]
    },
    {
      code: 'N-NABP1503',
      name: 'Power Supply Board + Cable Connector',
      components: [
        ['N-NABP1503-2.1', 'Power Supply Board'],
        ['N-NABP1503-2.2', 'Power Supply Cable']
      ]
    },
    {
      code: 'N-NABP1505',
      name: 'Back Shell',
      components: [
        ['N-NABP1505-2.1', 'Backshell'],
        ['N-NABP1505-2.2', 'Speaker']
      ]
    },
    {
      code: 'N-NABP1506',
      name: 'Modular Rack Assembly',
      components: [
        ['N-NABP1506-3.1', 'Modular Rack'],
        ['N-NABP1506-3.2', 'Battery Tray & Battery Tray Cover'],
        ['N-NABP1506-3.3', 'Parameter Docking Cable']
      ]
    },
    {
      code: 'N-NABP1507',
      name: 'Machine Base Assembly',
      components: [
        ['N-NABP1507-2.1', 'Machine Base'],
        ['N-NABP1507-2.2', 'Rubber Pad']
      ]
    },
    {
      code: 'N-NABP1509',
      name: 'Recorder with Cable',
      components: [
        ['N-NABP1509-2.1', 'Printer'],
        ['N-NABP1509-2.2', 'Printer Connector']
      ]
    },
    {
      code: 'N-BATTRYP15',
      name: 'Battery with Connector',
      components: [
        ['N-BATTRYP15-2.1', 'Battery'],
        ['N-BATTRYP15-2.2', 'Battery Connector']
      ]
    }
  ],
  alur: [
    {
      name: 'Mainboard with Structure',
      steps: [
        'Siapkan P15 Motherboard dan Metal Plate Set di meja kerja.',
        'Tempatkan P15 Motherboard pada posisi dudukan yang sesuai di atas Metal Plate Set.',
        'Gunakan pinset tumpul untuk menyesuaikan posisi lubang sekrup antara P15 Motherboard dan dudukan.',
        'Kencangkan P15 Motherboard ke Metal Plate Set menggunakan obeng plus kecil dan sekrup yang telah disediakan.',
        'Pastikan seluruh titik pengunci terpasang kuat dan struktur menyatu dengan kokoh.'
      ]
    },
    {
      name: 'Power Supply Board + Cable Connector',
      steps: [
        'Siapkan Power Supply Board dan Power Supply Cable di area kerja.',
        'Gunakan pinset lancip untuk memegang dan mengarahkan kabel ke konektor board dengan presisi.',
        'Gunakan tang lancip untuk menekan kabel agar masuk sepenuhnya ke konektor.',
        'Kencangkan sekrup pengunci pada konektor menggunakan obeng plus kecil.',
        'Periksa sambungan secara fisik untuk memastikan kabel terpasang kuat dan tidak bergerak.'
      ]
    },
    {
      name: 'Back Shell',
      steps: [
        'Siapkan Backshell dan Speaker di area kerja.',
        'Posisikan Speaker pada dudukan yang telah tersedia di dalam Backshell.',
        'Gunakan pinset lancip untuk memastikan posisi Speaker presisi di tempatnya.',
        'Kencangkan Speaker ke dudukan dengan menggunakan obeng plus kecil dan sekrup.',
        'Pastikan Speaker terpasang kuat dan tidak bergeser di dalam Backshell.'
      ]
    },
    {
      name: 'Modular Rack Assembly',
      steps: [
        'Siapkan Modular Rack, Battery Tray, Battery Tray Cover, dan Parameter Docking Cable di area kerja.',
        'Tempatkan Battery Tray ke dalam posisi yang sesuai di dalam Modular Rack.',
        'Pasang Battery Tray Cover di atas Battery Tray dan kencangkan dengan obeng plus kecil.',
        'Sambungkan Parameter Docking Cable ke konektor yang sesuai pada Modular Rack.',
        'Periksa kekuatan dan kestabilan sambungan untuk memastikan semuanya terpasang dengan kuat dan aman.'
      ]
    },
    {
      name: 'Machine Base Assembly',
      steps: [
        'Siapkan Machine Base dan Rubber Pad di area kerja.',
        'Tempatkan Rubber Pad pada posisi yang sesuai di bagian bawah Machine Base.',
        'Gunakan pinset tumpul untuk menyesuaikan posisi Rubber Pad agar pas dan rata pada Machine Base.',
        'Tekan Rubber Pad dengan kuat untuk memastikan pad menempel dengan baik pada permukaan Machine Base.',
        'Periksa hasil perakitan untuk memastikan Rubber Pad terpasang dengan rapat dan tidak ada bagian yang terlepas.'
      ]
    },
    {
      name: 'Recorder with Cable',
      steps: [
        'Siapkan Printer dan Printer Connector di area kerja.',
        'Sambungkan Printer Connector ke port yang sesuai pada Printer dengan presisi.',
        'Gunakan obeng plus kecil untuk mengencangkan sambungan.',
        'Periksa kabel dan sambungan untuk memastikan Printer Connector terpasang kuat dan tidak longgar.'
      ]
    },
    {
      name: 'Battery with Connector',
      steps: [
        'Siapkan Battery dan Battery Connector di area kerja.',
        'Sambungkan Battery Connector ke terminal yang sesuai pada Battery.',
        'Pastikan konektor terpasang dengan presisi, dan gunakan tang lancip untuk menekan kabel.',
        'Kencangkan sambungan dengan hati-hati dan pastikan tidak ada kabel yang longgar.',
        'Periksa kekuatan sambungan untuk memastikan Battery with Connector terpasang dengan aman dan stabil.'
      ]
    }
  ]
};

function isPmP15Preproduction(prp) {
  const product = String(prp?.product_name || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const model = String(prp?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const isPmP15Model = model === 'PM P15'
    || model === 'P15'
    || model === 'PM 15'
    || model === 'PATIENT MONITOR P15';
  return product === 'PATIENT MONITOR' && isPmP15Model;
}

function buildPmP15Header(pageNo) {
  return `
    <div class="p15-header">
      <div class="p15-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="p15-header-center">
        <div>CATATAN PREPRODUKSI</div>
        <div>NAB PATIENT MONITOR</div>
        <div>NAB PM P15</div>
      </div>
      <div class="p15-header-page">Halaman ${pageNo} dari 4</div>
    </div>`;
}

function buildPmP15BahanHtml(targetSets) {
  let html = '';
  const rowNumbers = [2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25];
  let rowIndex = 0;
  PM_P15_PREPRODUCTION_TEMPLATE.bahan.forEach(item => {
    const rowSpan = item.components.length + 1;
    html += `<tr>
      <td style="text-align:center;">${rowNumbers[rowIndex++]}</td>
      <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(item.code)}</td>
      <td style="font-weight:bold;">${escapeHtml(item.name)}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">1 Set</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="vertical-align:middle;"></td>
    </tr>`;
    item.components.forEach(component => {
      html += `<tr>
        <td style="text-align:center;">${rowNumbers[rowIndex++]}</td>
        <td style="font-family:'Courier New',monospace;padding-left:12px;">${escapeHtml(component[0])}</td>
        <td style="padding-left:12px;">+${escapeHtml(component[1])}</td>
      </tr>`;
    });
  });
  return html;
}

function buildPmP15AlurHtml(items) {
  return items.map(item => `
    <table class="alur-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="alur-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}

function buildPmP15ChecklistHtml(targetSets, checklistByItem = {}) {
  let html = '';
  PM_P15_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const stepCount = PM_P15_PREPRODUCTION_TEMPLATE.alur[itemIndex].steps.length;
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      html += '<tr>';
      if (stepIndex === 0) {
        html += `
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${itemIndex + 1}</td>
          <td rowspan="${stepCount}" style="font-family:'Courier New',monospace;font-weight:bold;vertical-align:middle;">${escapeHtml(item.code)}</td>
          <td rowspan="${stepCount}" style="vertical-align:middle;">${escapeHtml(item.name)}</td>
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${targetSets}</td>`;
      }
      const checked = checklistByItem[normalizeItemCode(item.code)]?.has(stepIndex + 1) === true;
      html += `
        <td style="text-align:center;">${stepIndex + 1}</td>
        <td style="text-align:center;color:#10B981;font-weight:bold;font-size:12pt;">${checked ? '&#10003;' : ''}</td>
      </tr>`;
    }
  });
  return html;
}

function buildPmP15CatatanHtml(prp, checklistByItem = {}) {
  const targetSets = Number(prp.target_sets || 0);
  const prpDate = formatPmS12DocumentDate(prp.prp_date);
  const bahanHtml = buildPmP15BahanHtml(targetSets);
  const alurPage2 = buildPmP15AlurHtml(PM_P15_PREPRODUCTION_TEMPLATE.alur.slice(0, 3));
  const alurPage3 = buildPmP15AlurHtml(PM_P15_PREPRODUCTION_TEMPLATE.alur.slice(3));
  const checklistHtml = buildPmP15ChecklistHtml(targetSets, checklistByItem);
  const toolsHtml = PM_P15_PREPRODUCTION_TEMPLATE.tools.map(tool => `<li>${escapeHtml(tool)}</li>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .print-page:last-child { page-break-after:auto; break-after:auto; }
      .p15-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .p15-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .p15-header-logo img { height:19mm; width:auto; }
      .p15-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .p15-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .p15-header-center div:last-child { border-bottom:none; }
      .p15-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .section-title { font-weight:bold; font-size:10pt; margin:4mm 0 2mm; }
      .info-table { width:100%; border:none; font-size:9.5pt; margin-bottom:4mm; }
      .info-table td { border:none; padding:1mm 0; }
      .info-table .label { width:38mm; }
      .info-table .separator { width:5mm; }
      table.data, table.alur-table, table.checklist-table { width:100%; border-collapse:collapse; }
      table.data th, table.data td, table.alur-table th, table.alur-table td, table.checklist-table th, table.checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      table.data th, table.alur-table th, table.checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      table.data th { font-size:8.5pt; }
      table.data td { font-size:8.5pt; }
      table.alur-table { margin-bottom:3mm; }
      table.alur-table th, table.alur-table td { font-size:8.5pt; }
      table.alur-table .alur-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .tools-list { margin:0; padding-left:5mm; }
      .tools-list li { margin-bottom:1mm; }
      .checklist-table td { height:7mm; font-size:8.5pt; }
      .signatures { display:flex; justify-content:space-between; margin-top:14mm; text-align:center; }
      .signature-box { width:30%; }
      .signature-title { font-weight:bold; margin-bottom:3mm; }
      .signature-space { height:13mm; }
      .signature-line { border-top:1px solid #000; width:85%; margin:0 auto; }
      .signature-role { padding-top:2mm; font-weight:bold; }
      .back-cover { height:245mm; }
    </style>
  </head><body>
    <section class="print-page">
      ${buildPmP15Header(1)}
      <div class="section-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr><td class="label">a. Nomor Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prp.prp_code || prp.prp_id || '-')}</td></tr>
        <tr><td class="label">b. Tanggal Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prpDate)}</td></tr>
        <tr><td class="label">c. Perakit</td><td class="separator">:</td><td>${escapeHtml(prp.perakit || '-')}</td></tr>
      </table>
      <div class="section-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead><tr><th style="width:30px;">NO</th><th style="width:110px;">KODE BAHAN</th><th>NAMA BAHAN</th><th style="width:65px;">JUMLAH PER UNIT</th><th style="width:50px;">TOTAL UNIT</th><th style="width:45px;">TOTAL</th><th style="width:65px;">PARAF PERAKIT</th></tr></thead>
        <tbody>${bahanHtml}</tbody>
      </table>
    </section>
    <section class="print-page">
      ${buildPmP15Header(2)}
      <div class="section-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="tools-list">${toolsHtml}</ul>
      <div class="section-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurPage2}
    </section>
    <section class="print-page">
      ${buildPmP15Header(3)}
      ${alurPage3}
    </section>
    <section class="print-page">
      ${buildPmP15Header(4)}
      <table class="checklist-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:35px;">NO</th>
            <th rowspan="2" style="width:110px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:65px;">JUMLAH</th>
            <th colspan="2" style="width:90px;">STEP</th>
          </tr>
          <tr><th style="width:45px;">No.</th><th style="width:45px;">Checklist</th></tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>
      <div class="signatures">
        <div class="signature-box"><div class="signature-title">Mengetahui</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Penanggung Jawab Teknis</div></div>
        <div class="signature-box"><div class="signature-title">Diperiksa Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Kepala Produksi</div></div>
        <div class="signature-box"><div class="signature-title">Dirakit Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Perakit</div></div>
      </div>
    </section>
    <section class="print-page">${buildPmP15Header(5)}<div class="back-cover"></div></section>
    <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
  </body></html>`;
}

const UM_100_PREPRODUCTION_TEMPLATE = {
  tools: [
    'Tang Pinset lancip + Pinset Tumpul',
    'Tang lancip',
    'Obeng minus kecil',
    'Obeng plus kecil',
    'Obeng plus besar'
  ],
  bahan: [
    {
      code: 'N-NABUM10001',
      name: 'Top Shell with Inner Structure',
      components: [
        ['N-NABUM10001-3.1', 'Top Shell'],
        ['N-NABUM10001-3.2', 'Cover LCD'],
        ['N-NABUM10001-3.3', 'Metal Plate']
      ]
    },
    {
      code: 'N-NABUM10002',
      name: 'Power Supply Board + Case',
      components: [
        ['N-NABUM10002-3.1', 'Power Supply Board'],
        ['N-NABUM10002-3.2', 'Power Supply Case'],
        ['N-NABUM10002-3.3', 'Connector Cable 2 Pin']
      ]
    },
    {
      code: 'N-NABUM10005',
      name: 'Back Shell with Mainboard + Load Cell',
      components: [
        ['N-NABUM10005-2.1', 'Back Shell with Mainboard'],
        ['N-NABUM10005-2.2', 'Load Cell']
      ]
    }
  ],
  alur: [
    {
      name: 'Top Shell with Inner Structure',
      steps: [
        'Siapkan Top Shell, Cover LCD, dan Metal Plate di area kerja.',
        'Pasang Metal Plate ke posisi dudukan dalam Top Shell, dan kencangkan menggunakan obeng plus kecil.',
        'Tempatkan Cover LCD ke bukaan pada bagian depan Top Shell, pastikan sejajar dan presisi.',
        'Kencangkan Cover LCD pada Top Shell dengan sekrup yang sesuai.',
        'Periksa kembali seluruh sambungan untuk memastikan Metal Plate dan Cover LCD terpasang kokoh dalam Top Shell.'
      ]
    },
    {
      name: 'Power Supply Board + Case',
      steps: [
        'Siapkan Power Supply Board, Power Supply Case, dan Connector Cable 2 Pin di area kerja.',
        'Pasang Connector Cable 2 Pin ke port konektor pada Power Supply Board dengan posisi yang tepat.',
        'Tempatkan Power Supply Board ke dalam Power Supply Case, sesuaikan posisi lubang sekrup.',
        'Kencangkan Power Supply Board ke dalam case menggunakan obeng plus kecil hingga terpasang kuat.',
        'Periksa sambungan kabel dan pastikan konektor serta board tidak longgar dan posisi komponen stabil di dalam case.'
      ]
    },
    {
      name: 'Back Shell with Mainboard + Load Cell',
      steps: [
        'Siapkan Back Shell with Mainboard dan Load Cell di area kerja.',
        'Tempatkan Load Cell pada dudukan yang tersedia di dalam Back Shell, pastikan posisi dan orientasi sesuai.',
        'Kencangkan Load Cell menggunakan obeng plus kecil hingga terpasang kuat dan stabil.',
        'Hubungkan kabel Load Cell ke konektor yang sesuai pada Mainboard.',
        'Periksa kembali kekuatan pemasangan dan koneksi untuk memastikan tidak ada bagian yang longgar.'
      ]
    }
  ]
};

function isUm100Preproduction(prp) {
  const product = String(prp?.product_name || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const model = String(prp?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/i, '');
  const isUm100Model = model === 'UM 100'
    || model === 'UM100'
    || model === 'URINE MONITOR UM 100';
  return product === 'URINE MONITOR' && isUm100Model;
}

function buildUm100Header(pageNo) {
  return `
    <div class="um-header">
      <div class="um-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="um-header-center">
        <div>CATATAN PREPRODUKSI</div>
        <div>URINE MONITOR</div>
        <div>NAB UM 100</div>
      </div>
      <div class="um-header-page">Halaman ${pageNo} dari 3</div>
    </div>`;
}

function buildUm100BahanHtml(targetSets) {
  let html = '';
  let rowNumber = 1;
  UM_100_PREPRODUCTION_TEMPLATE.bahan.forEach(item => {
    const rowSpan = item.components.length + 1;
    html += `<tr>
      <td style="text-align:center;">${rowNumber}</td>
      <td style="font-family:'Courier New',monospace;font-weight:bold;">${escapeHtml(item.code)}</td>
      <td style="font-weight:bold;">${escapeHtml(item.name)}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">1 Set</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="text-align:center;vertical-align:middle;">${targetSets}</td>
      <td rowspan="${rowSpan}" style="vertical-align:middle;"></td>
    </tr>`;
    rowNumber++;
    item.components.forEach(component => {
      html += `<tr>
        <td style="text-align:center;">${rowNumber}</td>
        <td style="font-family:'Courier New',monospace;padding-left:12px;">${escapeHtml(component[0])}</td>
        <td style="padding-left:12px;">+${escapeHtml(component[1])}</td>
      </tr>`;
      rowNumber++;
    });
  });
  return html;
}

function buildUm100AlurHtml(items) {
  return items.map(item => `
    <table class="alur-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="alur-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
}

function buildUm100ChecklistHtml(targetSets, checklistByItem = {}) {
  let html = '';
  UM_100_PREPRODUCTION_TEMPLATE.bahan.forEach((item, itemIndex) => {
    const stepCount = UM_100_PREPRODUCTION_TEMPLATE.alur[itemIndex].steps.length;
    for (let stepIndex = 0; stepIndex < stepCount; stepIndex++) {
      html += '<tr>';
      if (stepIndex === 0) {
        html += `
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${itemIndex + 1}</td>
          <td rowspan="${stepCount}" style="font-family:'Courier New',monospace;font-weight:bold;vertical-align:middle;">${escapeHtml(item.code)}</td>
          <td rowspan="${stepCount}" style="vertical-align:middle;">${escapeHtml(item.name)}</td>
          <td rowspan="${stepCount}" style="text-align:center;vertical-align:middle;">${targetSets}</td>`;
      }
      const checked = checklistByItem[normalizeItemCode(item.code)]?.has(stepIndex + 1) === true;
      html += `
        <td style="text-align:center;">${stepIndex + 1}</td>
        <td style="text-align:center;color:#10B981;font-weight:bold;font-size:12pt;">${checked ? '&#10003;' : ''}</td>
      </tr>`;
    }
  });
  return html;
}

function buildUm100CatatanHtml(prp, checklistByItem = {}) {
  const targetSets = Number(prp.target_sets || 0);
  const prpDate = formatPmS12DocumentDate(prp.prp_date);
  const bahanHtml = buildUm100BahanHtml(targetSets);
  const alurHtml = buildUm100AlurHtml(UM_100_PREPRODUCTION_TEMPLATE.alur);
  const checklistHtml = buildUm100ChecklistHtml(targetSets, checklistByItem);
  const toolsHtml = UM_100_PREPRODUCTION_TEMPLATE.tools.map(tool => `<li>${escapeHtml(tool)}</li>`).join('');

  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .print-page:last-child { page-break-after:auto; break-after:auto; }
      .um-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .um-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .um-header-logo img { height:19mm; width:auto; }
      .um-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .um-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .um-header-center div:last-child { border-bottom:none; }
      .um-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .section-title { font-weight:bold; font-size:10pt; margin:4mm 0 2mm; }
      .info-table { width:100%; border:none; font-size:9.5pt; margin-bottom:4mm; }
      .info-table td { border:none; padding:1mm 0; }
      .info-table .label { width:38mm; }
      .info-table .separator { width:5mm; }
      table.data, table.alur-table, table.checklist-table { width:100%; border-collapse:collapse; }
      table.data th, table.data td, table.alur-table th, table.alur-table td, table.checklist-table th, table.checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      table.data th, table.alur-table th, table.checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      table.data th { font-size:8.5pt; }
      table.data td { font-size:8.5pt; }
      table.alur-table { margin-bottom:3mm; }
      table.alur-table th, table.alur-table td { font-size:8.5pt; }
      table.alur-table .alur-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .tools-list { margin:0; padding-left:5mm; }
      .tools-list li { margin-bottom:1mm; }
      .checklist-table td { height:7mm; font-size:8.5pt; }
      .signatures { display:flex; justify-content:space-between; margin-top:14mm; text-align:center; }
      .signature-box { width:30%; }
      .signature-title { font-weight:bold; margin-bottom:3mm; }
      .signature-space { height:13mm; }
      .signature-line { border-top:1px solid #000; width:85%; margin:0 auto; }
      .signature-role { padding-top:2mm; font-weight:bold; }
      .back-cover { height:245mm; }
    </style>
  </head><body>
    <section class="print-page">
      ${buildUm100Header(1)}
      <div class="section-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr><td class="label">a. Nomor Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prp.prp_code || prp.prp_id || '-')}</td></tr>
        <tr><td class="label">b. Tanggal Preproduksi</td><td class="separator">:</td><td>${escapeHtml(prpDate)}</td></tr>
        <tr><td class="label">c. Perakit</td><td class="separator">:</td><td>${escapeHtml(prp.perakit || '-')}</td></tr>
      </table>
      <div class="section-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead><tr><th style="width:30px;">NO</th><th style="width:110px;">KODE BAHAN</th><th>NAMA BAHAN</th><th style="width:65px;">JUMLAH PER UNIT</th><th style="width:50px;">TOTAL UNIT</th><th style="width:45px;">TOTAL</th><th style="width:65px;">PARAF PERAKIT</th></tr></thead>
        <tbody>${bahanHtml}</tbody>
      </table>
      <div class="section-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="tools-list">${toolsHtml}</ul>
    </section>
    <section class="print-page">
      ${buildUm100Header(2)}
      <div class="section-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurHtml}
    </section>
    <section class="print-page">
      ${buildUm100Header(3)}
      <table class="checklist-table">
        <thead>
          <tr>
            <th rowspan="2" style="width:35px;">NO</th>
            <th rowspan="2" style="width:110px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:65px;">JUMLAH</th>
            <th colspan="2" style="width:90px;">STEP</th>
          </tr>
          <tr><th style="width:45px;">No.</th><th style="width:45px;">Checklist</th></tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>
      <div class="signatures">
        <div class="signature-box"><div class="signature-title">Mengetahui</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Penanggung Jawab Teknis</div></div>
        <div class="signature-box"><div class="signature-title">Diperiksa Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Kepala Produksi</div></div>
        <div class="signature-box"><div class="signature-title">Dirakit Oleh</div><div class="signature-space"></div><div class="signature-line"></div><div class="signature-role">Perakit</div></div>
      </div>
    </section>
    <section class="print-page">${buildUm100Header(4)}<div class="back-cover"></div></section>
    <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
  </body></html>`;
}

async function printCatatanPreProduction(prpIdOverride = null) {
  const prpId = prpIdOverride
    || (document.getElementById('preProdPrpSelect')?.value || '')
    || (document.getElementById('catatanPrpSelect')?.value || '');
  if (!prpId) { showMessage('Pilih PRP terlebih dahulu!', 'error'); return; }

  showLoading();
  try {
    const { data: prp, error: prpErr } = await sb.from('production_prp').select('*').eq('prp_id', prpId).single();
    if (prpErr) throw prpErr;

    if (isUm100Preproduction(prp)) {
      const { data: checklistRows, error: checklistError } = await sb.from('production_preproduction_checklist')
        .select('item_code, items, status')
        .eq('prp_id', prp.prp_id)
        .eq('set_no', 0);
      if (checklistError) throw checklistError;

      const checklistByItem = {};
      (checklistRows || []).forEach(row => {
        const itemCode = normalizeItemCode(row.item_code);
        const checkedSteps = new Set();
        (Array.isArray(row.items) ? row.items : []).forEach(item => {
          if (item.is_checked === true) checkedSteps.add(Number(item.step_no));
        });
        checklistByItem[itemCode] = checkedSteps;
      });

      const html = buildUm100CatatanHtml(prp, checklistByItem);
      const w = window.open('', '_blank', 'width=1000,height=850');
      if (!w) throw new Error('Popup print diblokir browser.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }

    if (isPmP15Preproduction(prp)) {
      const { data: checklistRows, error: checklistError } = await sb.from('production_preproduction_checklist')
        .select('item_code, items, status')
        .eq('prp_id', prp.prp_id)
        .eq('set_no', 0);
      if (checklistError) throw checklistError;

      const checklistByItem = {};
      (checklistRows || []).forEach(row => {
        const itemCode = normalizeItemCode(row.item_code);
        const checkedSteps = new Set();
        (Array.isArray(row.items) ? row.items : []).forEach(item => {
          if (item.is_checked === true) checkedSteps.add(Number(item.step_no));
        });
        checklistByItem[itemCode] = checkedSteps;
      });

      const html = buildPmP15CatatanHtml(prp, checklistByItem);
      const w = window.open('', '_blank', 'width=1000,height=850');
      if (!w) throw new Error('Popup print diblokir browser.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }

    if (isSpS300Preproduction(prp)) {
      const { data: checklistRows, error: checklistError } = await sb.from('production_preproduction_checklist')
        .select('item_code, items, status')
        .eq('prp_id', prp.prp_id)
        .eq('set_no', 0);
      if (checklistError) throw checklistError;

      const checklistByItem = {};
      (checklistRows || []).forEach(row => {
        const itemCode = normalizeItemCode(row.item_code);
        const checkedSteps = new Set();
        (Array.isArray(row.items) ? row.items : []).forEach(item => {
          if (item.is_checked === true) checkedSteps.add(Number(item.step_no));
        });
        checklistByItem[itemCode] = checkedSteps;
      });

      const html = buildSpS300CatatanHtml(prp, checklistByItem);
      const w = window.open('', '_blank', 'width=1000,height=850');
      if (!w) throw new Error('Popup print diblokir browser.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }

    if (isIpS500Preproduction(prp)) {
      const { data: checklistRows, error: checklistError } = await sb.from('production_preproduction_checklist')
        .select('item_code, items, status')
        .eq('prp_id', prp.prp_id)
        .eq('set_no', 0);
      if (checklistError) throw checklistError;

      const checklistByItem = {};
      (checklistRows || []).forEach(row => {
        const itemCode = normalizeItemCode(row.item_code);
        const checkedSteps = new Set();
        (Array.isArray(row.items) ? row.items : []).forEach(item => {
          if (item.is_checked === true) checkedSteps.add(Number(item.step_no));
        });
        checklistByItem[itemCode] = checkedSteps;
      });

      const html = buildIpS500CatatanHtml(prp, checklistByItem);
      const w = window.open('', '_blank', 'width=1000,height=850');
      if (!w) throw new Error('Popup print diblokir browser.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }

    if (isPmS12Preproduction(prp)) {
      const html = buildPmS12CatatanHtml(prp);
      const w = window.open('', '_blank', 'width=1000,height=850');
      if (!w) throw new Error('Popup print diblokir browser.');
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }

    const { data: details } = await sb.from('production_prp_detail').select('*').eq('prp_id', prpId).order('created_date', { ascending: true });
    const l2Details = (details || []).filter(d => d.is_single_part !== true);
    if (l2Details.length === 0) { showMessage('Tidak ada Lv2 assembly di PRP ini.', 'error'); return; }

    // SOP aktif
    const { data: allSopList } = await sb.from('master_preproduction_sop').select('*').eq('is_active', true).order('item_code').order('step_no');
    const sopByItem = {};
    (allSopList || []).forEach(s => {
      const key = normalizeItemCode(s.item_code);
      if (!sopByItem[key]) sopByItem[key] = [];
      sopByItem[key].push(s);
    });

    // BOM details
    const bomIds = l2Details.map(d => d.bom_id).filter(Boolean);
    let components = [];
    if (bomIds.length > 0) {
      const { data: comps } = await sb.from('master_bom_detail').select('*').in('bom_id', bomIds).order('bom_id');
      components = comps || [];
    }
    const componentsByBom = {};
    components.forEach(c => {
      if (!componentsByBom[c.bom_id]) componentsByBom[c.bom_id] = [];
      componentsByBom[c.bom_id].push(c);
    });

    const targetSets = Number(prp.target_sets || 0);

    // ==== 1. BAHAN BAKU ====
    let bahanBakuHtml = '';
    let no = 1;
    l2Details.forEach((d) => {
      const komponen = (componentsByBom[d.bom_id] || []).filter(c => {
        const code = String(c.component_item_code || '').trim();
        return code && code !== '-';
      });
      const rowspan = komponen.length + 1;

      // L2 Header Row (Merge untuk kolom JUMLAH, TOTAL UNIT, TOTAL, PARAF)
      bahanBakuHtml += `<tr>
        <td style="text-align:center;">${no}</td>
        <td style="font-family:'Courier New',monospace; font-weight:bold;">${escapeHtml(d.l2_item_code)}</td>
        <td style="font-weight:bold;">${escapeHtml(d.l2_item_name)}</td>
        <td rowspan="${rowspan}" style="text-align:center; vertical-align:middle;">1 Set</td>
        <td rowspan="${rowspan}" style="text-align:center; vertical-align:middle;">${targetSets}</td>
        <td rowspan="${rowspan}" style="text-align:center; vertical-align:middle;">${targetSets}</td>
        <td rowspan="${rowspan}" style="vertical-align:middle;"></td>
      </tr>`;
      no++;

      // Sub-component Rows
      komponen.forEach(k => {
        bahanBakuHtml += `<tr>
          <td style="text-align:center;">${no}</td>
          <td style="font-family:'Courier New',monospace; padding-left:15px;">${escapeHtml(k.component_item_code)}</td>
          <td style="padding-left:15px;">+ ${escapeHtml(k.component_item_name)}</td>
        </tr>`;
        no++;
      });
    });

    // ==== 2. ALUR PREPRODUKSI ====
    let alurHtml = '';
    l2Details.forEach(d => {
      const normKey = normalizeItemCode(d.l2_item_code);
      const steps = sopByItem[normKey] || [];
      alurHtml += `<table class="alur-table">
        <thead>
          <tr>
            <th style="width:30px; text-align:center;">NO</th>
            <th>TAHAPAN</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colspan="2" style="background:#dbe4f0; font-weight:bold; text-align:center;">${escapeHtml(d.l2_item_name)}</td>
          </tr>
          ${steps.length === 0
            ? `<tr><td colspan="2" style="text-align:center;color:#777;font-style:italic;padding:6px;">SOP belum tersedia untuk item ini</td></tr>`
            : steps.map((s, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>${escapeHtml(s.step_description)}</td>
              </tr>
            `).join('')
          }
        </tbody>
      </table>`;
    });

    // ==== 3. CHECKLIST MATRIX ====
    let checklistHtml = '';
    l2Details.forEach((d, idx) => {
      const normKey = normalizeItemCode(d.l2_item_code);
      const steps = sopByItem[normKey] || [];
      const totalSteps = steps.length;

      if (totalSteps > 0) {
        steps.forEach((s, stepIdx) => {
          checklistHtml += `<tr>`;
          if (stepIdx === 0) {
            checklistHtml += `
              <td rowspan="${totalSteps}" style="text-align:center; vertical-align:middle;">${idx + 1}</td>
              <td rowspan="${totalSteps}" style="font-family:'Courier New',monospace; vertical-align:middle; font-weight:bold;">${escapeHtml(d.l2_item_code)}</td>
              <td rowspan="${totalSteps}" style="vertical-align:middle;">${escapeHtml(d.l2_item_name)}</td>
              <td rowspan="${totalSteps}" style="text-align:center; vertical-align:middle;">${targetSets}</td>
            `;
          }
          // Nomor step + tanda checklist otomatis
          checklistHtml += `
            <td style="text-align:center; font-weight:bold; color:#555;">${stepIdx + 1}</td>
            <td style="text-align:center; color:#10B981; font-weight:bold; font-size:12pt;">&#10003;</td>
          </tr>`;
        });
      } else {
        checklistHtml += `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td style="font-family:'Courier New',monospace; font-weight:bold;">${escapeHtml(d.l2_item_code)}</td>
            <td>${escapeHtml(d.l2_item_name)}</td>
            <td style="text-align:center;">${targetSets}</td>
            <td colspan="2" style="text-align:center; font-style:italic; color:#777;">SOP belum ada</td>
          </tr>`;
      }
    });

    // ==== 4. TOOLS ====
    const allTools = new Set();
    Object.values(sopByItem).forEach(steps => steps.forEach(s => {
      if (s.tools_required) s.tools_required.split(',').forEach(t => allTools.add(t.trim()));
    }));
    const toolsHtml = allTools.size > 0
      ? Array.from(allTools).map(t => `<li>${escapeHtml(t)}</li>`).join('')
      : '<li>Tang Pinset lancip + Pinset Tumpul</li><li>Tang lancip</li><li>Obeng minus kecil</li><li>Obeng plus kecil</li><li>Obeng plus besar</li>';

    // ==== 5. HEADER RUNNING ==== 
    const formatNabHeaderName = (value) => {
      const name = String(value || '').trim().replace(/^NAB\s+/i, '');
      return name ? `NAB ${name}` : '-';
    };
    const formatDocumentDate = (value) => {
      if (!value) return '-';
      const date = new Date(String(value).slice(0, 10) + 'T00:00:00');
      if (Number.isNaN(date.getTime())) return String(value);
      return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    };
    const productLabel = formatNabHeaderName(prp.product_name || 'PATIENT MONITOR');
    const modelLabel = formatNabHeaderName(prp.model_type || 'PM S12');
    const prpDateDisplay = formatDocumentDate(prp.prp_date);

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
      <title>Catatan Pre-Production — ${escapeHtml(prp.prp_code || prp.prp_id)}</title>
      <style>
        /* ===== RUNNING HEADER (Setiap Halaman) ===== */
        @page {
          size: A4 portrait;
          margin: 20mm 15mm 20mm 15mm;
        }

        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; font-size: 9pt; color: #000; margin: 0; padding: 0; }

        .running-header {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          height: 12mm;
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          align-items: end;
          padding: 0 15mm 2mm 15mm;
          border-bottom: 0.25mm solid #000;
          background: #fff;
          font-size: 8pt;
          line-height: 1.15;
          z-index: 1000;
        }
        .running-header .header-title { text-align: left; font-weight: bold; }
        .running-header .header-page { text-align: center; }
        .running-header .header-page::before { content: "Halaman " counter(page) " dari " counter(pages); }
        .running-header .header-product { text-align: right; }
        .running-header .header-product span { display: block; }

        .page-break { page-break-before: always; break-before: page; }

        /* ---- Section title ---- */
        .sec-title { font-weight: bold; font-size: 10pt; margin: 15px 0 8px 0; text-transform: uppercase; color: #000; }

        /* ---- Info produk (Tabel tanpa border) ---- */
        .info-table { width: 100%; border: none; font-size: 9.5pt; margin-bottom: 15px; }
        .info-table td { border: none; padding: 3px 0; vertical-align: top; }
        .info-table .lbl { width: 150px; }
        .info-table .sep { width: 10px; }

        /* ---- Tabel Data (Bahan Baku & Checklist) ---- */
        table.data { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        table.data th, table.data td { border: 1px solid #000; padding: 5px 6px; font-size: 9pt; vertical-align: middle; }
        table.data th { background: #dbe4f0; font-weight: bold; text-align: center; }

        /* ---- Tabel Alur ---- */
        table.alur-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; page-break-inside: avoid; }
        table.alur-table th, table.alur-table td { border: 1px solid #000; padding: 4px 6px; font-size: 9pt; vertical-align: top; }
        table.alur-table th { background: #dbe4f0; font-weight: bold; text-align: center; }

        /* ---- Alat ---- */
        ul.alat { margin: 0; padding-left: 20px; font-size: 9pt; }
        ul.alat li { margin-bottom: 4px; }

        /* ---- Tanda tangan ---- */
        .ttd { display: flex; justify-content: space-between; margin-top: 40px; text-align: center; page-break-inside: avoid; }
        .ttd-box { width: 30%; }
        .ttd-title { font-weight: bold; margin-bottom: 3mm; }
        .ttd-space { height: 13mm; }
        .ttd-line { border-top: 1px solid #000; width: 85%; margin: 0 auto; }
        .ttd-role { padding-top: 2mm; font-weight: bold; font-size: 9pt; }

        /* ---- Back cover ---- */
        .back-cover { page-break-before: always; text-align: center; padding-top: 70mm; }
        .back-cover img { max-height: 45mm; width: auto; }
      </style>
    </head>
    <body>

      <div class="running-header">
        <div class="header-title">CATATAN PREPRODUKSI</div>
        <div class="header-page"></div>
        <div class="header-product">
          <span>${escapeHtml(productLabel)}</span>
          <span>${escapeHtml(modelLabel)}</span>
        </div>
      </div>

      <!-- ============ HALAMAN 1: INFO + BAHAN BAKU + ALAT ============ -->
      <div class="sec-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr>
          <td class="lbl">a. Nomor Preproduksi</td>
          <td class="sep">:</td>
          <td>${escapeHtml(prp.prp_code || '-')}</td>
        </tr>
        <tr>
          <td class="lbl">b. Tanggal Preproduksi</td>
          <td class="sep">:</td>
          <td>${escapeHtml(prpDateDisplay)}</td>
        </tr>
        <tr>
          <td class="lbl">c. Perakit</td>
          <td class="sep">:</td>
          <td>${escapeHtml(prp.perakit || '-')}</td>
        </tr>
      </table>

      <div class="sec-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead>
          <tr>
            <th style="width:30px;">NO</th>
            <th style="width:120px;">KODE BAHAN</th>
            <th>NAMA BAHAN</th>
            <th style="width:70px;">JUMLAH PER UNIT</th>
            <th style="width:50px;">TOTAL UNIT</th>
            <th style="width:50px;">TOTAL</th>
            <th style="width:70px;">PARAF PERAKIT</th>
          </tr>
        </thead>
        <tbody>${bahanBakuHtml}</tbody>
      </table>

      <div class="sec-title">3. PERALATAN PREPRODUKSI</div>
      <ul class="alat">${toolsHtml}</ul>

      <!-- ============ HALAMAN 2+: ALUR PREPRODUKSI ============ -->
      <div class="page-break"></div>
      <div class="sec-title">4. ALUR PREPRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      ${alurHtml}

      <!-- ============ HALAMAN 3+: CHECKLIST + TTD ============ -->
      <div class="page-break"></div>
      <div class="sec-title">5. LEMBAR CHECKLIST PRE-PRODUCTION</div>
      <table class="data" style="font-size:9pt;">
        <thead>
          <tr>
            <th rowspan="2" style="width:30px;">NO</th>
            <th rowspan="2" style="width:120px;">KODE BAHAN</th>
            <th rowspan="2">NAMA BAHAN</th>
            <th rowspan="2" style="width:60px;">JUMLAH</th>
            <th colspan="2">STEP</th>
          </tr>
          <tr>
            <th style="width:40px; font-size:8pt; font-weight:normal;">No.</th>
            <th style="width:80px; font-size:8pt; font-weight:normal;">Checklist</th>
          </tr>
        </thead>
        <tbody>${checklistHtml}</tbody>
      </table>

      <div class="ttd">
        <div class="ttd-box">
          <div class="ttd-title">Mengetahui</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Penanggung Jawab Teknis</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Diperiksa Oleh</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Kepala Produksi</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Dirakit Oleh</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Perakit</div>
        </div>
      </div>

      <!-- ============ BACK COVER ============ -->
      <div class="back-cover">
        <img src="logo-nab.png" alt="NAB Logo" onerror="this.style.display='none'"/>
      </div>

      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 500); };<\/script>
    </body></html>`;

    const w = window.open('', '_blank', 'width=1000,height=850');
    w.document.open(); w.document.write(html); w.document.close();
  } catch (e) {
    console.error('[printCatatanPreProduction] Error:', e);
    showMessage('Gagal mencetak dokumen: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// [V21-2] PRINT CATATAN PRODUCTION (Sesuai Template DOCX)
// ================================================================
async function printCatatanProduction(reqIdOverride = null) {
  const reqId = reqIdOverride || (document.getElementById('execReqSelect')?.value || '');
  if (!reqId) { showMessage('Pilih Request Production terlebih dahulu!', 'error'); return; }

  showLoading();
  try {
    const req = productionRequests.find(r => String(r.REQ_ID) === String(reqId));
    if (!req) throw new Error('Request tidak ditemukan.');

    // Ambil Production Order (Nomor Produksi)
    const { data: orders } = await sb.from('production_order').select('*').eq('req_id', reqId).order('created_at', { ascending: false }).limit(1);
    const order = orders && orders.length > 0 ? orders[0] : null;
    const orderNumber = order ? order.order_number : `PRD ${req.PRODUCT_NAME} ${new Date().getFullYear()}/-`;

    // Ambil SN List
    const { data: snList } = await sb.from('production_serial_number').select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    const sns = snList || [];
    const snRange = sns.length > 0 ? sns.map(s => s.sn_produksi).join('; ') : '-';
    const totalUnit = sns.length > 0 ? sns.length : req.QTY;
    const tglProduksi = new Date().toLocaleDateString('id-ID');
    const perakit = sns.length > 0 && sns[0].assembler_name ? sns[0].assembler_name : '-';

    // Ambil BOM
    const bomHeader = cacheMasterBOM.find(b => b.PRODUCT_NAME === req.PRODUCT_NAME && (b.MODEL === req.MODEL || !req.MODEL));
    let bomDetails = [];
    if (bomHeader) {
      bomDetails = cacheMasterBomDetail.filter(d => d.BOM_ID === bomHeader.BOM_ID);
    }

    // Ambil SOP (Checklist & Alur)
    const { data: chkList } = await sb.from('master_checklist').select('*').eq('status', 'Aktif').eq('product_name', req.PRODUCT_NAME).order('step_no', { ascending: true });
    const checks = chkList || [];

    // ==== 1. BAHAN BAKU ====
    let bahanBakuHtml = '';
    let no = 1;
    if (bomDetails.length > 0) {
      bomDetails.forEach((d, idx) => {
        const rowspan = 1; // Simplified
        bahanBakuHtml += `<tr>
          <td style="text-align:center;">${no}</td>
          <td style="font-family:'Courier New',monospace;">${escapeHtml(d.COMPONENT_ITEM_CODE)}</td>
          <td>${escapeHtml(d.COMPONENT_ITEM_NAME)}</td>
          <td style="text-align:center;">MRS</td>
          <td style="text-align:center;">${d.QTY || 1} Set</td>
          <td style="text-align:center;">${totalUnit}</td>
          <td style="text-align:center;">${(d.QTY || 1) * totalUnit}</td>
          <td></td>
        </tr>`;
        no++;
      });
    } else {
      bahanBakuHtml = `<tr><td colspan="8" style="text-align:center;">BOM belum tersedia</td></tr>`;
    }

    // ==== 2. ALUR PRODUKSI ====
    let alurHtml = '';
    if (checks.length > 0) {
      let currentGroup = '';
      checks.forEach((c) => {
        if (c.group_name !== currentGroup) {
          currentGroup = c.group_name;
          alurHtml += `<tr><td colspan="2" style="background:#dbe4f0; font-weight:bold; text-align:center;">${escapeHtml(currentGroup)}</td></tr>`;
        }
        alurHtml += `<tr><td style="text-align:center; width:30px;">${c.step_no}</td><td>${escapeHtml(c.step_description || c.step_name)}</td></tr>`;
      });
    } else {
      alurHtml = `<tr><td colspan="2" style="text-align:center;">SOP belum tersedia</td></tr>`;
    }

    // ==== 3. CHECKLIST MATRIX ====
    let matrixHtml = '';
    if (sns.length > 0 && checks.length > 0) {
      // Header SN
      matrixHtml += `<thead><tr><th rowspan="2" style="width:30px;">NO</th><th rowspan="2">SN PRODUK</th>`;
      // Bagi step ke dalam 4 grup (seperti DOCX)
      let currentGroup = '';
      let stepCount = 0;
      let headerRow2 = '';
      
      // Untuk simplifikasi cetak, kita bagi step rata atau ikuti group_no
      const groups = [...new Set(checks.map(c => c.group_no || 1))].sort((a,b)=>a-b);
      
      groups.forEach(g => {
        const count = checks.filter(c => Number(c.group_no||1) === Number(g)).length;
        matrixHtml += `<th colspan="${count}">${g}</th>`;
        const stepsInGroup = checks.filter(c => Number(c.group_no||1) === Number(g));
        stepsInGroup.forEach(s => {
          headerRow2 += `<th style="font-size:8pt;">${s.step_no}</th>`;
        });
      });
      matrixHtml += `</tr><tr>${headerRow2}</tr></thead>`;

      // Body
      matrixHtml += `<tbody>`;
      sns.forEach((sn, idx) => {
        matrixHtml += `<tr><td style="text-align:center;">${idx+1}</td><td style="text-align:center; font-family:monospace;">${escapeHtml(sn.sn_produksi)}</td>`;
        checks.forEach(c => {
          matrixHtml += `<td style="text-align:center; font-size:10pt;">&#10003;</td>`;
        });
        matrixHtml += `</tr>`;
      });
      matrixHtml += `</tbody>`;
    } else {
      matrixHtml = `<tbody><tr><td colspan="10" style="text-align:center;">Data SN atau SOP belum lengkap</td></tr></tbody>`;
    }

    // ==== 4. HEADER RUNNING ====
    const productLabel = `${req.PRODUCT_NAME} · ${req.MODEL}`.replace(/"/g, '\\"');

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
      <title>Catatan Produksi — ${escapeHtml(orderNumber)}</title>
      <style>
        /* ===== RUNNING HEADER (Halaman 2 ke atas) ===== */
        @page {
          size: A4 portrait;
          margin: 20mm 15mm 20mm 15mm;
          @top-left {
            content: "CATATAN PRODUKSI";
            font-family: Arial, sans-serif; font-size: 8pt; font-weight: bold; color: #000;
            vertical-align: bottom; padding-bottom: 3mm;
          }
          @top-center {
            content: "Halaman " counter(page) " dari " counter(pages);
            font-family: Arial, sans-serif; font-size: 8pt; color: #000;
            vertical-align: bottom; padding-bottom: 3mm;
          }
          @top-right {
            content: "${productLabel}";
            font-family: Arial, sans-serif; font-size: 8pt; color: #000;
            vertical-align: bottom; padding-bottom: 3mm;
          }
        }
        @page :first {
          @top-left { content: ""; }
          @top-center { content: ""; }
          @top-right { content: ""; }
        }

        * { box-sizing: border-box; }
        body { font-family: Arial, sans-serif; font-size: 9pt; color: #000; margin: 0; padding: 0; }

        .page-break { page-break-before: always; break-before: page; }

        /* ---- Kop PT ---- */
        .kop { position: relative; text-align: center; border-bottom: 2px solid #1a3a6e; padding: 0 0 6px 0; margin-bottom: 15px; min-height: 55px; }
        .kop-logo { position: absolute; left: 0; top: 0; bottom: 6px; display: flex; align-items: center; }
        .kop-logo img { height: 50px; width: auto; max-width: 75px; display: block; }
        .kop-text { padding: 0 80px; }
        .kop h1 { font-size: 12pt; margin: 0 0 2px 0; color: #1a3a6e; text-transform: uppercase; }
        .kop p { font-size: 7.5pt; margin: 1px 0; line-height: 1.3; }
        .kop h2 { font-size: 11pt; margin: 5px 0 0 0; font-weight: bold; text-transform: uppercase;}

        /* ---- Section title ---- */
        .sec-title { font-weight: bold; font-size: 10pt; margin: 15px 0 8px 0; text-transform: uppercase; color: #000; }

        /* ---- Info produk (Tabel tanpa border) ---- */
        .info-table { width: 100%; border: none; font-size: 9.5pt; margin-bottom: 15px; }
        .info-table td { border: none; padding: 3px 0; vertical-align: top; }
        .info-table .lbl { width: 150px; }
        .info-table .sep { width: 10px; }

        /* ---- Tabel Data ---- */
        table.data { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
        table.data th, table.data td { border: 1px solid #000; padding: 5px 6px; font-size: 9pt; vertical-align: middle; }
        table.data th { background: #dbe4f0; font-weight: bold; text-align: center; }

        /* ---- Tabel Alur ---- */
        table.alur-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; page-break-inside: avoid; }
        table.alur-table th, table.alur-table td { border: 1px solid #000; padding: 4px 6px; font-size: 9pt; vertical-align: top; }
        table.alur-table th { background: #dbe4f0; font-weight: bold; text-align: center; }

        /* ---- Alat ---- */
        ul.alat { margin: 0; padding-left: 20px; font-size: 9pt; }
        ul.alat li { margin-bottom: 4px; }

        /* ---- Tanda tangan ---- */
        .ttd { display: flex; justify-content: space-between; margin-top: 40px; text-align: center; page-break-inside: avoid; }
        .ttd-box { width: 30%; }
        .ttd-title { font-weight: bold; margin-bottom: 3mm; }
        .ttd-space { height: 13mm; }
        .ttd-line { border-top: 1px solid #000; width: 85%; margin: 0 auto; }
        .ttd-role { padding-top: 2mm; font-weight: bold; font-size: 9pt; }

        /* ---- Back cover ---- */
        .back-cover { page-break-before: always; text-align: center; padding-top: 70mm; }
        .back-cover img { max-height: 45mm; width: auto; }
      </style>
    </head>
    <body>

      <!-- ============ HALAMAN 1: INFO + BAHAN BAKU + ALAT ============ -->
      <div class="kop">
        <div class="kop-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'"/></div>
        <div class="kop-text">
          <h1>CATATAN PRODUKSI</h1>
          <h2>${escapeHtml(req.PRODUCT_NAME)}</h2>
          <p style="font-size:10pt; font-weight:bold;">${escapeHtml(req.MODEL)}</p>
        </div>
      </div>

      <div class="sec-title">1. INFORMASI PRODUK</div>
      <table class="info-table">
        <tr>
          <td class="lbl">a. Nomor Produksi</td>
          <td class="sep">:</td>
          <td>${escapeHtml(orderNumber)}</td>
        </tr>
        <tr>
          <td class="lbl">b. Serial Number</td>
          <td class="sep">:</td>
          <td>${escapeHtml(snRange)}</td>
        </tr>
        <tr>
          <td class="lbl">c. Tanggal Produksi</td>
          <td class="sep">:</td>
          <td>${tglProduksi}</td>
        </tr>
        <tr>
          <td class="lbl">d. Total Unit</td>
          <td class="sep">:</td>
          <td>${totalUnit} Unit</td>
        </tr>
        <tr>
          <td class="lbl">e. Perakit</td>
          <td class="sep">:</td>
          <td>${escapeHtml(perakit)}</td>
        </tr>
      </table>

      <div class="sec-title">2. BAHAN BAKU</div>
      <table class="data">
        <thead>
          <tr>
            <th style="width:30px;">No.</th>
            <th style="width:120px;">KODE BAHAN</th>
            <th>NAMA BAHAN</th>
            <th style="width:50px;">SN BB</th>
            <th style="width:50px;">JUMLAH PER UNIT</th>
            <th style="width:50px;">TOTAL UNIT</th>
            <th style="width:50px;">TOTAL</th>
            <th style="width:70px;">PARAF PERAKIT</th>
          </tr>
        </thead>
        <tbody>${bahanBakuHtml}</tbody>
      </table>

      <div class="sec-title">3. PERALATAN PRODUKSI</div>
      <ul class="alat">
        <li>Tang Pinset lancip + Pinset Tumpul</li>
        <li>Tang lancip</li>
        <li>Obeng minus kecil</li>
        <li>Obeng plus kecil</li>
        <li>Obeng plus besar</li>
      </ul>

      <!-- ============ HALAMAN 2+: ALUR PRODUKSI ============ -->
      <div class="page-break"></div>
      <div class="sec-title">4. ALUR PRODUKSI &amp; TAHAPAN PENGOLAHAN</div>
      <table class="alur-table">
        <thead>
          <tr>
            <th style="width:30px; text-align:center;">NO</th>
            <th>TAHAPAN</th>
          </tr>
        </thead>
        <tbody>${alurHtml}</tbody>
      </table>

      <!-- ============ HALAMAN 3: CHECKLIST MATRIX + TTD ============ -->
      <div class="page-break"></div>
      <div class="sec-title">5. LEMBAR CHECKLIST PRODUKSI</div>
      <table class="data" style="font-size:8pt;">
        ${matrixHtml}
      </table>

      <div class="ttd">
        <div class="ttd-box">
          <div class="ttd-title">Mengetahui</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Penanggung Jawab Teknis</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Diperiksa Oleh</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Kepala Produksi</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Dirakit Oleh</div>
          <div class="ttd-space"></div>
          <div class="ttd-line"></div>
          <div class="ttd-role">Perakit</div>
        </div>
      </div>

      <!-- ============ HALAMAN 4: PENGEMASAN & QA ============ -->
      <div class="page-break"></div>
      <div class="sec-title">6. TAHAPAN PENGEMASAN</div>
      <table class="alur-table">
        <thead>
          <tr>
            <th style="width:30px; text-align:center;">NO</th>
            <th>TAHAPAN</th>
            <th style="width:50px;">HASIL</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="text-align:center;">1</td><td>Pastikan Unit dalam kondisi Power Off.</td><td></td></tr>
          <tr><td style="text-align:center;">2</td><td>Masukkan Unit ke dalam plastik pembungkus</td><td></td></tr>
          <tr><td style="text-align:center;">3</td><td>Masukkan Unit yang telah dipacking plastik pada packing styrofoam</td><td></td></tr>
          <tr><td style="text-align:center;">4</td><td>Masukkan Unit yang telah dipacking styrofoam ke dalam packaging karton</td><td></td></tr>
          <tr>
            <td style="text-align:center;">5</td>
            <td>
              Masukan ke dalam packaging karton bersama dengan unit:<br/>
              1. Kartu garansi<br/>
              2. Brosur<br/>
              3. Manual book<br/>
              4. Final Inspection Report
            </td>
            <td></td>
          </tr>
          <tr><td style="text-align:center;">6</td><td>Lakban packaging dengan rapi dan kuat</td><td></td></tr>
        </tbody>
      </table>

      <div class="ttd" style="margin-top: 20px;">
        <div class="ttd-box">
          <div class="ttd-title">Mengetahui</div>
          <div class="ttd-line">Penanggung Jawab Teknis</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Diperiksa Oleh</div>
          <div class="ttd-line">Kepala Produksi</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Dikemas Oleh</div>
          <div class="ttd-line">Pengemas</div>
        </div>
      </div>

      <div class="sec-title" style="margin-top: 30px;">7. EVALUASI QA</div>
      <table class="alur-table">
        <thead>
          <tr>
            <th style="width:30px; text-align:center;">NO.</th>
            <th>PARAMETER</th>
            <th style="width:50px;">EVALUASI</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="text-align:center;">1</td><td>Apakah komposisi produk sudah sesuai?</td><td></td></tr>
          <tr><td style="text-align:center;">2</td><td>Apakah terjadi penyimpangan pada proses produksi?</td><td></td></tr>
          <!-- Page break manual untuk QA -->
          <tr style="page-break-before: always;"><td style="text-align:center;">3</td><td>Apakah hasil QC memenuhi persyaratan?</td><td></td></tr>
          <tr><td style="text-align:center;">4</td><td>Apakah bahan - bahan pengemas cetak pada sampel sesuai dengan contoh produk jadi serta dengan yang terlampir pada dokumen izin edar?</td><td></td></tr>
          <tr><td style="text-align:center;">5</td><td>Keputusan produk (LULUS / DITOLAK)</td><td></td></tr>
        </tbody>
      </table>
      
      <div class="ttd" style="margin-top: 40px;">
        <div class="ttd-box" style="width: 100%; text-align: right; padding-right: 50px;">
          <div class="ttd-title">Diperiksa Oleh</div>
          <div class="ttd-line" style="display:inline-block; width: 200px;">Quality Assurance</div>
        </div>
      </div>

      <!-- ============ BACK COVER ============ -->
      <div class="back-cover">
        <img src="logo-nab.png" alt="NAB Logo" onerror="this.style.display='none'"/>
      </div>

      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 500); };<\/script>
    </body></html>`;

    const w = window.open('', '_blank', 'width=1000,height=850');
    w.document.open(); w.document.write(html); w.document.close();
  } catch (e) {
    console.error('[printCatatanProduction] Error:', e);
    showMessage('Gagal mencetak dokumen: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}


// ================================================================
// TAB CATATAN PRE-PRODUCTION
// ================================================================
function populateCatatanPrpSelect() {
  const sel = document.getElementById('catatanPrpSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">-- Pilih PRP --</option>';
  cachePRPList
    .filter(prp => ['ISSUED', 'IN_PROGRESS', 'DONE'].includes(prp.status))
    .forEach(prp => {
      const label = `${prp.prp_code || prp.prp_id} · ${prp.product_name || '-'} · ${prp.target_sets || 0} sets`;
      sel.appendChild(new Option(label, prp.prp_id));
    });
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
}

async function loadCatatanPreProdList() {
  const prpId = document.getElementById('catatanPrpSelect')?.value;
  const tbody = document.getElementById('tableBodyCatatanPreProd');
  const summaryContainer = document.getElementById('catatanSummaryCards');
  if (!tbody) return;

  if (!prpId) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Pilih PRP untuk memuat daftar checklist...</td></tr>`;
    if (summaryContainer) summaryContainer.innerHTML = '';
    return;
  }

  showLoading();
  try {
    const [detailsRes, checklistsRes, sopRes] = await Promise.all([
      sb.from('production_prp_detail').select('*').eq('prp_id', prpId)
        .eq('is_single_part', false).order('created_date', { ascending: true }),
      sb.from('production_preproduction_checklist').select('*')
        .eq('prp_id', prpId).eq('set_no', 0),
      sb.from('master_preproduction_sop').select('*').eq('is_active', true)
    ]);
    if (detailsRes.error) throw detailsRes.error;

    const details = detailsRes.data || [];
    const checklists = checklistsRes.data || [];
    const allSop = sopRes.data || [];

    cachePreProdDetail = details;

    const checklistByDetail = {};
    checklists.forEach(c => { checklistByDetail[c.detail_id] = c; });

    const sopByNorm = {};
    allSop.forEach(s => {
      const key = normalizeItemCode(s.item_code);
      if (!sopByNorm[key]) sopByNorm[key] = [];
      sopByNorm[key].push(s);
    });

    const totalL2 = details.length;
    const doneCount = details.filter(d => checklistByDetail[d.detail_id]?.status === 'DONE').length;
    const inProgressCount = details.filter(d => checklistByDetail[d.detail_id]?.status === 'IN_PROGRESS').length;
    const notStarted = totalL2 - doneCount - inProgressCount;

    if (summaryContainer) {
      const cardStyle = 'background:rgba(15,23,42,0.7); border-radius:12px; padding:0.8rem 1rem;';
      summaryContainer.innerHTML = `
        <div style="${cardStyle} border:1px solid rgba(59,130,246,0.3);">
          <div style="font-size:0.65rem; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;"><i class="fas fa-cubes"></i> Total Lv2 Item</div>
          <div style="font-size:1.5rem; font-weight:700; color:#60A5FA;">${totalL2}</div>
          <div style="font-size:0.7rem; color:#64748B; margin-top:2px;">item assembly</div>
        </div>
        <div style="${cardStyle} border:1px solid rgba(16,185,129,0.4);">
          <div style="font-size:0.65rem; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;"><i class="fas fa-check-circle" style="color:#10B981;"></i> Selesai</div>
          <div style="font-size:1.5rem; font-weight:700; color:#10B981;">${doneCount}</div>
          <div style="font-size:0.7rem; color:#64748B; margin-top:2px;">checklist DONE</div>
        </div>
        <div style="${cardStyle} border:1px solid rgba(252,211,77,0.4);">
          <div style="font-size:0.65rem; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;"><i class="fas fa-hourglass-half" style="color:#FCD34D;"></i> Sedang Proses</div>
          <div style="font-size:1.5rem; font-weight:700; color:#FCD34D;">${inProgressCount}</div>
          <div style="font-size:0.7rem; color:#64748B; margin-top:2px;">checklist berjalan</div>
        </div>
        <div style="${cardStyle} border:1px solid rgba(148,163,184,0.4);">
          <div style="font-size:0.65rem; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;"><i class="fas fa-circle" style="color:#94A3B8;"></i> Belum Mulai</div>
          <div style="font-size:1.5rem; font-weight:700; color:#94A3B8;">${notStarted}</div>
          <div style="font-size:0.7rem; color:#64748B; margin-top:2px;">belum di-checklist</div>
        </div>`;
    }

    tbody.innerHTML = '';
    if (details.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">PRP ini tidak punya item Lv2 (assembly).</td></tr>`;
      return;
    }

    details.forEach((d, idx) => {
      const normKey = normalizeItemCode(d.l2_item_code);
      const sopSteps = sopByNorm[normKey] || [];
      const totalSteps = sopSteps.length;
      const checklist = checklistByDetail[d.detail_id];
      const checkedCount = checklist ? Number(checklist.total_checked || 0) : 0;
      const pct = totalSteps > 0 ? Math.round((checkedCount / totalSteps) * 100) : 0;

      let statusBadge;
      if (!checklist) statusBadge = `<span style="color:#64748B;font-weight:600;">○ BELUM</span>`;
      else if (checklist.status === 'DONE') statusBadge = `<span style="color:#10B981;font-weight:600;">✅ DONE</span>`;
      else statusBadge = `<span style="color:#FCD34D;font-weight:600;">⏳ IN PROGRESS</span>`;

      let progressColor = '#EF4444';
      if (pct === 100) progressColor = '#10B981';
      else if (pct >= 50) progressColor = '#FCD34D';
      else if (pct > 0) progressColor = '#F59E0B';

      const actionHtml = d.status_l2 === 'DONE'
        ? `<button class="btn-primary" style="padding:6px 10px;font-size:0.72rem;" onclick="openPreProdChecklistModal('${d.detail_id}')" title="Lihat Checklist"><i class="fas fa-eye"></i> Lihat</button>`
        : `<button class="btn-success" style="padding:6px 10px;font-size:0.72rem;" onclick="openPreProdChecklistModal('${d.detail_id}')"><i class="fas fa-clipboard-check"></i> Checklist</button>`;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="text-align:center;font-weight:bold;">${idx + 1}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(d.l2_item_code) || '-'}</strong></td>
        <td>${escapeHtml(d.l2_item_name) || '-'}</td>
        <td style="text-align:center;color:#FCD34D;font-weight:600;">${d.qty_target || 0}</td>
        <td style="text-align:center;">${totalSteps}</td>
        <td>
          <div style="display:flex;align-items:center;gap:8px;">
            <div style="flex:1;height:6px;background:#1E293B;border-radius:3px;overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:${progressColor};"></div>
            </div>
            <span style="font-size:0.72rem;color:${progressColor};font-weight:600;min-width:36px;text-align:right;">${checkedCount}/${totalSteps}</span>
          </div>
        </td>
        <td style="text-align:center;">${statusBadge}</td>
        <td style="font-size:0.72rem;color:#94A3B8;">${checklist ? escapeHtml(checklist.checked_by || '-') : '-'}</td>
        <td style="text-align:center;">${actionHtml}</td>`;
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error('[CatatanPreProd] Error:', e);
    tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally {
    hideLoading();
  }
}

async function printCatatanPreProductionFromTab() {
  const prpId = document.getElementById('catatanPrpSelect')?.value;
  if (!prpId) { showMessage('Pilih PRP terlebih dahulu!', 'error'); return; }
  await printCatatanPreProduction(prpId);
}

// ================================================================
// CEK KIRIMAN LV2 (Penerimaan Bahan Baku Lv2 dari Gudang)
// ================================================================
function populateL1FinalAsmReqSelect() {
  const sel = document.getElementById('l1FinalAsmReqSelect');
  if (!sel) return;
  const keep = sel.value;
  sel.innerHTML = '<option value="">-- Pilih Perintah Produksi atau Permintaan Lv2 --</option>';
  (cacheProductionOrders || []).forEach(o => {
    const v = o.variant_name ? ` [${o.variant_name}]` : '';
    sel.appendChild(new Option(`${o.order_number} · PO ${o.po_number || '-'} · ${o.product_name || '-'}${v}`, o.order_id));
  });
  const directGroups = {};
  (cacheProductionMatReq || [])
    .filter(row => String(row.req_type || '').toUpperCase() === 'LV2' && !row.order_id && row.request_group_no)
    .forEach(row => { (directGroups[row.request_group_no] = directGroups[row.request_group_no] || []).push(row); });
  Object.keys(directGroups).forEach(groupNo => {
    const rows = directGroups[groupNo];
    const first = rows[0];
    const reqLabel = first.req_id ? `REQ ${first.req_id}` : 'Stock Based';
    sel.appendChild(new Option(
      `${groupNo} · ${first.product_name || '-'} · ${first.target_sets || 0} sets · ${reqLabel}`,
      `LV2_GROUP:${groupNo}`
    ));
  });
  if (keep) sel.value = keep;
}

async function loadL1FinalAsmList() {
  const selectedRequest = document.getElementById('l1FinalAsmReqSelect').value;
  const tbody = document.getElementById('tableBodyL1FinalAsm');
  const summaryBox = document.getElementById('l1SummaryBox');
  if (!selectedRequest) { tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Pilih Perintah Produksi atau Permintaan Bahan Baku untuk melihat bahan Lv2...</td></tr>`; if (summaryBox) summaryBox.style.display = 'none'; return; }
  showLoading();
  try {
    const groupPrefix = 'LV2_GROUP:';
    const directGroup = selectedRequest.indexOf(groupPrefix) === 0 ? selectedRequest.slice(groupPrefix.length) : null;
    let query = sb.from('production_material_request').select('*').eq('req_type', 'LV2');
    query = directGroup
      ? query.eq('request_group_no', directGroup)
      : query.eq('order_id', String(selectedRequest));
    const { data, error } = await query.order('request_id', { ascending: true });
    throwIf(error);
    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada permintaan bahan Lv2 untuk pilihan ini.</td></tr>`;
      if (summaryBox) summaryBox.style.display = 'none';
      return;
    }
    let ready = 0;
    tbody.innerHTML = '';
    data.forEach(r => {
      const need = Number(r.qty_requested || 0), sent = r.handover_no ? Number(r.qty_sent || 0) : 0;
      let badge, ket;
      if (r.handover_no) {
        const full = sent >= need;
        if (full) ready++;
        badge = full ? `<span style="color:#10B981;font-weight:600;">✅ DITERIMA</span>` : `<span style="color:#FCD34D;font-weight:600;">⚠️ DITERIMA SEBAGIAN</span>`;
        ket = full
          ? 'Sudah diserahterimakan gudang, siap Final Assembly'
          : `Terkirim ${sent}/${need}; sisa ${need - sent} perlu permintaan Lv2 tambahan setelah stok tersedia`;
      } else if (r.status === 'SHORTAGE') { badge = `<span style="color:#EF4444;font-weight:600;">🔴 STOK KOSONG</span>`; ket = 'Stok Lv2 di gudang kosong'; }
      else if (r.status === 'AVAILABLE' || r.status === 'PARTIAL') { badge = `<span style="color:#93C5FD;font-weight:600;">📦 STOK SIAP</span>`; ket = 'Menunggu gudang membuat dokumen serah terima'; }
      else { badge = `<span style="color:#F59E0B;font-weight:600;">⏳ MENUNGGU GUDANG</span>`; ket = 'Gudang belum cek stok'; }
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><strong style="color:#93C5FD;">${escapeHtml(r.l1_item_code) || '-'}</strong></td><td>${escapeHtml(r.l1_item_name) || '-'}</td>
        <td style="color:#FCD34D;font-weight:600;">${need}</td><td style="color:#6EE7B7;font-weight:600;">${sent}</td><td>${badge}</td>
        <td>${escapeHtml(r.handover_no) || '-'}</td><td>${r.handover_at ? new Date(r.handover_at).toLocaleString('id-ID') : '-'}</td>
        <td style="font-size:0.72rem;color:#94A3B8;">${ket}</td>`;
      tbody.appendChild(tr);
    });
    if (summaryBox) {
      summaryBox.style.display = 'block';
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set('l1StatReady', ready); set('l1StatPending', data.length - ready);
      const el = document.getElementById('l1ProgressText');
      if (el) { const ok = ready === data.length; el.textContent = `Bahan Lv2 lengkap: ${ready}/${data.length}${ok ? ' ✅' : ''}`; el.style.color = ok ? '#10B981' : '#FCD34D'; }
    }
  } catch (e) { console.error('loadL1FinalAsmList error:', e); showMessage(e.message, 'error'); } finally { hideLoading(); }
}

function renderL1FinalAsmTable(rows) {
  const tbody = document.getElementById('tableBodyL1FinalAsm');
  tbody.innerHTML = '';
  if (!rows || rows.length === 0) { tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada Lv2 target untuk request ini</td></tr>`; return; }
  rows.forEach(r => {
    let jenisBadge = r.jenis === 'ASSEMBLY' ? `<span style="color:#FCD34D;font-weight:600;">🛠 ASSEMBLY</span>` : `<span style="color:#A5F3FC;font-weight:600;">🔷 SINGLE PART</span>`;
    let stageBadge;
    if (r.stage_status === 'READY') stageBadge = `<span style="color:#10B981;font-weight:600;">✅ READY</span>`;
    else if (r.stage_status === 'PENDING_INVENTORY') stageBadge = `<span style="color:#FCD34D;font-weight:600;">⏳ MENUNGGU ACC</span>`;
    else if (r.stage_status === 'SHORTAGE') stageBadge = `<span style="color:#EF4444;font-weight:600;">🔴 STOK KURANG</span>`;
    else if (r.stage_status === 'PARTIAL') stageBadge = `<span style="color:#FCD34D;font-weight:600;">⚠️ PARTIAL</span>`;
    else if (r.stage_status === 'PENDING') stageBadge = `<span style="color:#64748B;font-weight:600;">○ BELUM DIRAKIT</span>`;
    else stageBadge = `<span class="badge-status">${escapeHtml(r.stage_status)}</span>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><strong style="color:#93C5FD;">${escapeHtml(r.item_code) || '-'}</strong></td><td>${escapeHtml(r.item_name) || '-'}</td><td>${jenisBadge}</td><td style="color:#FCD34D;font-weight:600;">${r.qty_target}</td><td>${r.qty_assembled}</td><td style="color:#6EE7B7;font-weight:600;">${r.qty_accepted}</td><td>${stageBadge}</td><td style="font-size:0.7rem;color:#94A3B8;">${escapeHtml(r.keterangan)}</td>`;
    tbody.appendChild(tr);
  });
}

async function refreshL1FinalAsm() { showLoading(); try { await loadL1FinalAsmList(); showMessage('Data Lv2 di-refresh.'); } finally { hideLoading(); } }

// ================================================================
// IPC
// ================================================================
function populateIpcReqSelect() {
  const sel = document.getElementById('ipcReqSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">-- Pilih Request --</option>';
  productionRequests.forEach(r => { sel.appendChild(new Option(`${r.REQ_ID} - ${r.PROJECT_NAME}`, r.REQ_ID)); });
  if (prev) sel.value = prev;
}

async function loadIpcReport() {
  const reqId = document.getElementById('ipcReqSelect').value;
  const previewArea = document.getElementById('ipcPreviewArea');
  const emptyMsg = document.getElementById('ipcEmptyMsg');
  const summaryBox = document.getElementById('ipcSummaryBox');

  if (!reqId) { previewArea.style.display = 'none'; if (summaryBox) summaryBox.style.display = 'none'; emptyMsg.style.display = 'block'; emptyMsg.textContent = 'Pilih Request Production lalu klik "Load / Refresh".'; return; }

  showLoading();
  try {
    const { data: prpList, error: prpErr } = await sb.from('production_prp').select('*').eq('req_id', reqId).order('created_date', { ascending: true });
    throwIf(prpErr);
    if (!prpList || prpList.length === 0) { previewArea.style.display = 'none'; if (summaryBox) summaryBox.style.display = 'none'; emptyMsg.style.display = 'block'; emptyMsg.textContent = 'Belum ada PRP untuk REQ ini.'; return; }
    const { data: snList, error: snErr } = await sb.from('production_serial_number').select('*').eq('req_id', reqId).order('unit_no', { ascending: true });
    throwIf(snErr);
    if (!snList || snList.length === 0) { previewArea.style.display = 'none'; if (summaryBox) summaryBox.style.display = 'none'; emptyMsg.style.display = 'block'; emptyMsg.textContent = 'Belum ada Serial Number untuk REQ ini.'; return; }
    const reqInfo = productionRequests.find(r => String(r.REQ_ID) === String(reqId));
    const productName = reqInfo ? reqInfo.PRODUCT_NAME : (prpList[0].product_name || null);
    if (isPmS12Preproduction(prpList[0])) {
      const chkList = [];
      PM_S12_PREPRODUCTION_TEMPLATE.alur.forEach((item, groupIndex) => {
        item.steps.forEach((step, stepIndex) => {
          chkList.push({
            step_no: chkList.length + 1,
            group_no: groupIndex + 1,
            group_name: item.name,
            step_description: step,
            status: 'Aktif'
          });
        });
      });
      const matrix = {};
      snList.forEach(sn => {
        matrix[sn.sn_id] = {};
        chkList.forEach(step => { matrix[sn.sn_id][step.step_no] = null; });
      });
      cachedIpcData = {
        reqId,
        reqInfo,
        prpList,
        snList: snList.map(toUpper),
        chkList,
        matrix,
        productName: 'PATIENT MONITOR',
        totalSubmitted: 0
      };
      const totalAll = snList.length;
      document.getElementById('ipcStatDone').textContent = '0';
      document.getElementById('ipcStatPending').textContent = totalAll;
      document.getElementById('ipcStatTotal').textContent = totalAll;
      document.getElementById('ipcProgressText').textContent = 'Progress: 0%';
      renderIpcHeaderInfo(cachedIpcData);
      renderIpcMatrix(cachedIpcData);
      previewArea.style.display = 'block';
      if (summaryBox) summaryBox.style.display = 'block';
      emptyMsg.style.display = 'none';
      showMessage(`Laporan IPC Components PM S12 siap dicetak (${totalAll} unit).`, 'success');
      return;
    }
    let chkQuery = sb.from('master_checklist').select('*').eq('status', 'Aktif').order('step_no', { ascending: true });
    if (productName) chkQuery = chkQuery.eq('product_name', String(productName).trim());
    let { data: chkList, error: chkErr } = await chkQuery;
    if (!chkList || chkList.length === 0) {
      const fb = await sb.from('master_checklist').select('*').eq('status', 'Aktif').eq('product_name', 'DEFAULT').order('step_no', { ascending: true });
      chkList = fb.data || [];
    }
    throwIf(chkErr);
    if (!chkList || chkList.length === 0) { previewArea.style.display = 'none'; if (summaryBox) summaryBox.style.display = 'none'; emptyMsg.style.display = 'block'; emptyMsg.textContent = `Belum ada master checklist untuk produk "${productName}".`; return; }
    const { data: logs, error: logErr } = await sb.from('production_checklist_log').select('sn_id, items, submitted_at').eq('req_id', reqId).order('submitted_at', { ascending: false });
    if (logErr) console.warn('production_checklist_log error:', logErr.message);
    const latestLogBySn = {};
    (logs || []).forEach(log => { if (!latestLogBySn[log.sn_id]) latestLogBySn[log.sn_id] = log; });
    const snDataFull = snList.map(s => toUpper(s));
    const matrix = {};
    let totalSubmitted = 0;
    const parseItemsField = (val) => {
      if (!val) return null;
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') { try { const parsed = JSON.parse(val); if (Array.isArray(parsed)) return parsed; } catch (e) { return null; } }
      if (typeof val === 'object' && Array.isArray(val.items)) return val.items;
      return null;
    };
    snList.forEach(sn => {
      matrix[sn.sn_id] = {};
      let items = null;
      const log = latestLogBySn[sn.sn_id];
      if (log) { const parsed = parseItemsField(log.items); if (parsed) { items = parsed; totalSubmitted++; } }
      if (!items) {
        const snFull = snDataFull.find(x => String(x.SN_ID) === String(sn.sn_id));
        if (snFull && snFull.CHECKLIST_RESULT) {
          const parsed = parseItemsField(snFull.CHECKLIST_RESULT.items) || parseItemsField(snFull.CHECKLIST_RESULT);
          if (parsed) { items = parsed; totalSubmitted++; }
        }
      }
      chkList.forEach(step => {
        if (!items) { matrix[sn.sn_id][step.step_no] = null; return; }
        const it = items.find(x => String(x.step_no) === String(step.step_no));
        if (!it) matrix[sn.sn_id][step.step_no] = null;
        else if (it.result === 'SESUAI' || it.is_checked === true) matrix[sn.sn_id][step.step_no] = 'SESUAI';
        else if (it.result === 'TIDAK_SESUAI' || (it.is_checked === false && it.touched === true)) matrix[sn.sn_id][step.step_no] = 'TIDAK_SESUAI';
        else matrix[sn.sn_id][step.step_no] = null;
      });
    });
    cachedIpcData = { reqId, reqInfo, prpList, snList: snList.map(toUpper), chkList, matrix, productName, totalSubmitted };
    const totalAll = snList.length, doneAll = totalSubmitted, pendingAll = totalAll - doneAll;
    const pct = totalAll > 0 ? Math.round((doneAll / totalAll) * 100) : 0;
    document.getElementById('ipcStatDone').textContent = doneAll;
    document.getElementById('ipcStatPending').textContent = pendingAll;
    document.getElementById('ipcStatTotal').textContent = totalAll;
    document.getElementById('ipcProgressText').textContent = `Progress: ${pct}%`;
    renderIpcHeaderInfo(cachedIpcData);
    renderIpcMatrix(cachedIpcData);
    previewArea.style.display = 'block';
    if (summaryBox) summaryBox.style.display = 'block';
    emptyMsg.style.display = 'none';
    showMessage(`Berhasil! ${doneAll} dari ${totalAll} SN sudah di-checklist.`, 'success');
  } catch (e) {
    console.error('loadIpcReport error:', e);
    previewArea.style.display = 'none';
    if (summaryBox) summaryBox.style.display = 'none';
    emptyMsg.style.display = 'block';
    emptyMsg.innerHTML = `<span style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</span>`;
  } finally { hideLoading(); }
}

function renderIpcHeaderInfo(data) {
  const box = document.getElementById('ipcHeaderInfo');
  const prp = data.prpList[0] || {};
  const total = data.snList.length;
  const firstSn = data.snList[0] ? (data.snList[0].SN_PRODUKSI || '-') : '-';
  const lastSn = data.snList[data.snList.length - 1] ? (data.snList[data.snList.length - 1].SN_PRODUKSI || '-') : '-';
  box.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.8rem;">
      <div><span style="color:#94A3B8;">Kode Produksi:</span><br/><strong style="color:#FCD34D;">${escapeHtml(prp.prp_code || prp.prp_id || '-')}</strong></div>
      <div><span style="color:#94A3B8;">Tanggal:</span><br/><strong>${escapeHtml(prp.prp_date || '-')}</strong></div>
      <div><span style="color:#94A3B8;">Produk:</span><br/><strong>${escapeHtml(data.productName || '-')}</strong></div>
      <div><span style="color:#94A3B8;">Total Unit:</span><br/><strong style="color:#6EE7B7;">${total} Unit</strong></div>
      <div><span style="color:#94A3B8;">Total Step IPC:</span><br/><strong>${data.chkList.length} step</strong></div>
      <div><span style="color:#94A3B8;">SN Range:</span><br/><strong style="font-size:0.75rem;">${escapeHtml(firstSn)}<br/>s/d ${escapeHtml(lastSn)}</strong></div>
    </div>
  `;
}

function renderIpcMatrix(data) {
  if (!data) return;
  const thead = document.getElementById('ipcMatrixThead');
  const tbody = document.getElementById('ipcMatrixTbody');
  const groups = [];
  data.chkList.forEach(step => {
    const g = Number(step.group_no || 1);
    let found = groups.find(x => x.group_no === g);
    if (!found) { found = { group_no: g, group_name: step.group_name || ('Langkah ' + g), steps: [] }; groups.push(found); }
    found.steps.push(step);
  });
  groups.sort((a, b) => a.group_no - b.group_no);

  let row1 = `<tr><th rowspan="2" style="text-align:center;width:48px;min-width:48px;max-width:48px;background:#1E40AF;color:#fff;">No</th><th rowspan="2" style="text-align:left;min-width:160px;background:#1E40AF;color:#fff;">Serial Number Produk</th>`;
  groups.forEach(g => {
    let shortName = g.group_name;
    const m = shortName.match(/Langkah (\w+)/i);
    if (m) shortName = 'Langkah ' + m[1];
    row1 += `<th colspan="${g.steps.length}" style="text-align:center;background:#1E40AF;color:#fff;font-size:0.65rem;padding:3px 2px;" title="${escapeHtml(g.group_name)}">${escapeHtml(shortName)}</th>`;
  });
  row1 += `</tr>`;
  let row2 = `<tr>`;
  data.chkList.forEach(s => { row2 += `<th style="text-align:center;width:26px;min-width:26px;padding:4px 2px;background:#1E3A8A;color:#FCD34D;font-size:0.68rem;">${s.step_no}</th>`; });
  row2 += `</tr>`;
  thead.innerHTML = row1 + row2;

  const filterStatus = (document.getElementById('ipcViewFilter') || {}).value || 'ALL';
  const searchSn = ((document.getElementById('ipcSearchSn') || {}).value || '').trim().toUpperCase();
  let filtered = data.snList.map((sn, idx) => ({ sn, idx }));
  if (filterStatus === 'SUDAH') filtered = filtered.filter(({ sn }) => { const stepStatuses = Object.values(data.matrix[sn.SN_ID] || {}); return stepStatuses.some(v => v === 'SESUAI' || v === 'TIDAK_SESUAI'); });
  else if (filterStatus === 'BELUM') filtered = filtered.filter(({ sn }) => { const stepStatuses = Object.values(data.matrix[sn.SN_ID] || {}); return !stepStatuses.some(v => v === 'SESUAI' || v === 'TIDAK_SESUAI'); });
  if (searchSn) filtered = filtered.filter(({ sn }) => String(sn.SN_PRODUKSI || '').toUpperCase().includes(searchSn));

  tbody.innerHTML = '';
  if (filtered.length === 0) { tbody.innerHTML = `<tr><td colspan="${2 + data.chkList.length}" class="text-center text-muted" style="padding:1rem;">Tidak ada SN sesuai filter</td></tr>`; return; }
  filtered.forEach(({ sn, idx }) => {
    const tr = document.createElement('tr');
    let cells = `<td style="text-align:center;font-weight:bold;">${idx + 1}</td><td style="font-family:monospace;color:#6EE7B7;font-weight:600;font-size:0.72rem;">${escapeHtml(sn.SN_PRODUKSI) || '-'}</td>`;
    data.chkList.forEach(step => {
      const val = data.matrix[sn.SN_ID] ? data.matrix[sn.SN_ID][step.step_no] : null;
      let cell;
      if (val === 'SESUAI') cell = `<span style="color:#10B981;font-weight:bold;">✓</span>`;
      else if (val === 'TIDAK_SESUAI') cell = `<span style="color:#EF4444;font-weight:bold;">✗</span>`;
      else cell = `<span style="color:#475569;">–</span>`;
      cells += `<td style="text-align:center;padding:3px 2px;font-size:0.78rem;">${cell}</td>`;
    });
    tr.innerHTML = cells;
    tbody.appendChild(tr);
  });
}

function parseIpcComponentSerialList(value) {
  if (Array.isArray(value)) return value.map(item => {
    if (typeof item === 'string') return item;
    if (item && typeof item === 'object') return item.sn || item.serial_number || item.sn_produksi || item.sn_id || '';
    return '';
  }).filter(Boolean);
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parseIpcComponentSerialList(parsed);
    } catch (e) {
      return value.split(/[,\n;]/).map(v => v.trim()).filter(Boolean);
    }
  }
  return [];
}

function buildIpcSerialRows(value, qtyTarget) {
  const serials = parseIpcComponentSerialList(value);
  const qty = Math.max(0, Number(qtyTarget || 0));
  const rowCount = qty > 0 ? qty : serials.length;
  return Array.from({ length: rowCount }, (_, index) => serials[index] || '');
}

function buildHasilPreProductionPmS12Header(pageNo, totalPages) {
  return `
    <div class="hasil-header">
      <div class="hasil-header-title">HASIL PREPRODUKSI</div>
      <div class="hasil-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
    </div>`;
}

function buildHasilPreProductionPmS12Page(pageNo, totalPages, detail, serials, showInfo = false, footer = false) {
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      <td>${escapeHtml(detail.name)}</td>
      <td style="text-align:center;">S12 Component</td>
      <td style="font-family:'Courier New',monospace;">${escapeHtml(serial || '')}</td>
    </tr>`).join('');
  return `
    <section class="hasil-print-page">
      ${buildHasilPreProductionPmS12Header(pageNo, totalPages)}
      ${showInfo ? `
        <div class="hasil-info">
          <div><strong>Kode Preproduksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
          <div><strong>Jumlah Preproduksi</strong> : ${detail.totalQty || 0} Components</div>
          <div><strong>Tanggal Preproduksi</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
        </div>` : ''}
      <table class="hasil-table">
        <thead><tr><th style="width:45px;">NO</th><th>NAMA BARANG</th><th style="width:130px;">MODEL TYPE</th><th style="width:190px;">SERIAL NUMBER</th></tr></thead>
        <tbody>${serialRows}</tbody>
      </table>
      <div class="hasil-header-page">Halaman ${pageNo} dari ${totalPages}</div>
      ${footer ? `
        <div class="hasil-signatures">
          <div class="hasil-sign-box"><div>Disetujui Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Manager Produksi</div></div>
          <div class="hasil-sign-box"><div>Dibuat Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Perakit</div></div>
        </div>` : ''}
    </section>`;
}

async function printHasilPreProductionPmS12(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = PM_S12_PREPRODUCTION_TEMPLATE.bahan.map(item => {
    const detail = detailByCode[normalizeItemCode(item.code)];
    const qty = Number(detail?.qty_target || 0);
    return {
      code: item.code,
      name: item.name,
      qty,
      serials: buildIpcSerialRows(detail?.l1_sn_list, qty),
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: formatPmS12DocumentDate(prp.prp_date),
      totalQty: Number(prp.target_qty || 0) || (details || []).reduce((sum, d) => sum + Number(d.qty_target || 0), 0)
    };
  });

  const pageSpecs = [];
  templateDetails.forEach(detail => {
    const rowsPerPage = 20;
    const chunks = [];
    for (let i = 0; i < detail.serials.length; i += rowsPerPage) {
      chunks.push(detail.serials.slice(i, i + rowsPerPage));
    }
    if (chunks.length === 0) chunks.push([]);
    chunks.forEach(serialChunk => pageSpecs.push({ detail, serials: serialChunk }));
  });
  const totalPages = pageSpecs.length;
  const pages = pageSpecs.map((spec, index) =>
    buildHasilPreProductionPmS12Page(
      index + 1,
      totalPages,
      spec.detail,
      spec.serials,
      index === 0,
      index === totalPages - 1
    )
  ).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size:A4 portrait; margin:0; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .hasil-print-page { position:relative; height:297mm; padding:10mm 12mm; page-break-after:always; break-after:page; overflow:hidden; }
      .hasil-print-page:last-child { page-break-after:auto; break-after:auto; }
      .hasil-header { position:relative; min-height:22mm; display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; padding-bottom:2mm; margin-bottom:5mm; }
      .hasil-header-title { font-size:14pt; font-weight:bold; text-align:center; }
      .hasil-header-logo { position:absolute; right:0; top:0; display:flex; justify-content:center; align-items:center; }
      .hasil-header-logo img { height:18mm; width:auto; }
      .hasil-header-page { position:absolute; right:12mm; bottom:10mm; font-size:9pt; font-style:italic; }
      .hasil-info { display:grid; gap:1mm; margin-bottom:5mm; }
      .hasil-table { width:100%; border-collapse:collapse; }
      .hasil-table th, .hasil-table td { border:1px solid #000; padding:1.5mm 2mm; vertical-align:middle; }
      .hasil-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .hasil-signatures { display:flex; justify-content:flex-end; gap:25mm; margin-top:18mm; text-align:center; }
      .hasil-sign-box { width:35%; }
      .hasil-sign-space { height:13mm; }
      .hasil-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${pages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function buildHasilPreProductionIpS500Header(pageNo, totalPages) {
  return `
    <div class="hasil-header">
      <div class="hasil-header-title">HASIL PREPRODUKSI</div>
      <div class="hasil-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
    </div>`;
}

function buildHasilPreProductionIpS500Page(pageNo, totalPages, detail, serials, showInfo = false, footer = false) {
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      <td>${escapeHtml(detail.name)}</td>
      <td style="text-align:center;">S500 Component</td>
      <td style="font-family:'Courier New',monospace;">${escapeHtml(serial || '')}</td>
    </tr>`).join('');
  return `
    <section class="hasil-print-page">
      ${buildHasilPreProductionIpS500Header(pageNo, totalPages)}
      ${showInfo ? `
        <div class="hasil-info">
          <div><strong>Kode Preproduksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
          <div><strong>Jumlah Preproduksi</strong> : ${detail.totalQty || 0} Components</div>
          <div><strong>Tanggal Preproduksi</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
        </div>` : ''}
      <table class="hasil-table">
        <thead><tr><th style="width:45px;">NO</th><th>NAMA BARANG</th><th style="width:130px;">MODEL TYPE</th><th style="width:190px;">SERIAL NUMBER</th></tr></thead>
        <tbody>${serialRows}</tbody>
      </table>
      <div class="hasil-header-page">Halaman ${pageNo} dari ${totalPages}</div>
      ${footer ? `
        <div class="hasil-signatures">
          <div class="hasil-sign-box"><div>Disetujui Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Manager Produksi</div></div>
          <div class="hasil-sign-box"><div>Dibuat Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Perakit</div></div>
        </div>` : ''}
    </section>`;
}

async function printHasilPreProductionIpS500(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = IP_S500_PREPRODUCTION_TEMPLATE.bahan.map(item => {
    const detail = detailByCode[normalizeItemCode(item.code)];
    const qty = Number(detail?.qty_target || 0);
    return {
      code: item.code,
      name: item.name,
      qty,
      serials: buildIpcSerialRows(detail?.l1_sn_list, qty),
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: formatPmS12DocumentDate(prp.prp_date),
      totalQty: Number(prp.target_qty || 0) || (details || []).reduce((sum, d) => sum + Number(d.qty_target || 0), 0)
    };
  });

  const pageSpecs = [];
  templateDetails.forEach(detail => {
    const rowsPerPage = 30;
    const chunks = [];
    for (let i = 0; i < detail.serials.length; i += rowsPerPage) {
      chunks.push(detail.serials.slice(i, i + rowsPerPage));
    }
    if (chunks.length === 0) chunks.push([]);
    chunks.forEach(serialChunk => pageSpecs.push({ detail, serials: serialChunk }));
  });
  const totalPages = pageSpecs.length;
  const pages = pageSpecs.map((spec, index) =>
    buildHasilPreProductionIpS500Page(
      index + 1,
      totalPages,
      spec.detail,
      spec.serials,
      index === 0,
      index === totalPages - 1
    )
  ).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size:A4 portrait; margin:0; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .hasil-print-page { position:relative; height:297mm; padding:10mm 12mm; page-break-after:always; break-after:page; overflow:hidden; }
      .hasil-print-page:last-child { page-break-after:auto; break-after:auto; }
      .hasil-header { position:relative; min-height:22mm; display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; padding-bottom:2mm; margin-bottom:5mm; }
      .hasil-header-title { font-size:14pt; font-weight:bold; text-align:center; }
      .hasil-header-logo { position:absolute; right:0; top:0; display:flex; justify-content:center; align-items:center; }
      .hasil-header-logo img { height:18mm; width:auto; }
      .hasil-header-page { position:absolute; right:12mm; bottom:10mm; font-size:9pt; font-style:italic; }
      .hasil-info { display:grid; gap:1mm; margin-bottom:5mm; }
      .hasil-table { width:100%; border-collapse:collapse; }
      .hasil-table th, .hasil-table td { border:1px solid #000; padding:1.5mm 2mm; vertical-align:middle; }
      .hasil-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .hasil-signatures { display:flex; justify-content:flex-end; gap:25mm; margin-top:18mm; text-align:center; }
      .hasil-sign-box { width:35%; }
      .hasil-sign-space { height:13mm; }
      .hasil-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${pages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

async function printHasilPreProductionIpS500FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isIpS500Preproduction(item));
    if (!prp) throw new Error('PRP IP S500 tidak ditemukan untuk Request Production ini.');
    await printHasilPreProductionIpS500(prp, reqId);
  } catch (e) {
    console.error('[Hasil Preproduksi IP S500] print error:', e);
    showMessage('Gagal mencetak Hasil Preproduksi IP S500: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

function buildHasilPreProductionSpS300Header(pageNo, totalPages) {
  return `
    <div class="hasil-header">
      <div class="hasil-header-title">HASIL PREPRODUKSI</div>
      <div class="hasil-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
    </div>`;
}

function buildHasilPreProductionSpS300Page(pageNo, totalPages, detail, serials, showInfo = false, footer = false) {
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td style="text-align:center;">${index + 1}</td>
      <td>${escapeHtml(detail.name)}</td>
      <td style="text-align:center;">S300 Component</td>
      <td style="font-family:'Courier New',monospace;">${escapeHtml(serial || '')}</td>
    </tr>`).join('');
  return `
    <section class="hasil-print-page">
      ${buildHasilPreProductionSpS300Header(pageNo, totalPages)}
      ${showInfo ? `
        <div class="hasil-info">
          <div><strong>Kode Preproduksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
          <div><strong>Jumlah Preproduksi</strong> : ${detail.totalQty || 0} Components</div>
          <div><strong>Tanggal Preproduksi</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
        </div>` : ''}
      <table class="hasil-table">
        <thead><tr><th style="width:45px;">NO</th><th>NAMA BARANG</th><th style="width:130px;">MODEL TYPE</th><th style="width:190px;">SERIAL NUMBER</th></tr></thead>
        <tbody>${serialRows}</tbody>
      </table>
      <div class="hasil-header-page">Halaman ${pageNo} dari ${totalPages}</div>
      ${footer ? `
        <div class="hasil-signatures">
          <div class="hasil-sign-box"><div>Disetujui Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Manager Produksi</div></div>
          <div class="hasil-sign-box"><div>Dibuat Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Perakit</div></div>
        </div>` : ''}
    </section>`;
}

async function printHasilPreProductionSpS300(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = SP_S300_PREPRODUCTION_TEMPLATE.bahan.map(item => {
    const detail = detailByCode[normalizeItemCode(item.code)];
    const qty = Number(detail?.qty_target || 0);
    return {
      code: item.code,
      name: item.name,
      qty,
      serials: buildIpcSerialRows(detail?.l1_sn_list, qty),
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: formatPmS12DocumentDate(prp.prp_date),
      totalQty: Number(prp.target_qty || 0) || (details || []).reduce((sum, d) => sum + Number(d.qty_target || 0), 0)
    };
  });

  const pageSpecs = [];
  templateDetails.forEach(detail => {
    const rowsPerPage = 30;
    const chunks = [];
    for (let i = 0; i < detail.serials.length; i += rowsPerPage) {
      chunks.push(detail.serials.slice(i, i + rowsPerPage));
    }
    if (chunks.length === 0) chunks.push([]);
    chunks.forEach(serialChunk => pageSpecs.push({ detail, serials: serialChunk }));
  });
  const totalPages = pageSpecs.length;
  const pages = pageSpecs.map((spec, index) =>
    buildHasilPreProductionSpS300Page(
      index + 1,
      totalPages,
      spec.detail,
      spec.serials,
      index === 0,
      index === totalPages - 1
    )
  ).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size:A4 portrait; margin:0; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .hasil-print-page { position:relative; height:297mm; padding:10mm 12mm; page-break-after:always; break-after:page; overflow:hidden; }
      .hasil-print-page:last-child { page-break-after:auto; break-after:auto; }
      .hasil-header { position:relative; min-height:22mm; display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; padding-bottom:2mm; margin-bottom:5mm; }
      .hasil-header-title { font-size:14pt; font-weight:bold; text-align:center; }
      .hasil-header-logo { position:absolute; right:0; top:0; display:flex; justify-content:center; align-items:center; }
      .hasil-header-logo img { height:18mm; width:auto; }
      .hasil-header-page { position:absolute; right:12mm; bottom:10mm; font-size:9pt; font-style:italic; }
      .hasil-info { display:grid; gap:1mm; margin-bottom:5mm; }
      .hasil-table { width:100%; border-collapse:collapse; }
      .hasil-table th, .hasil-table td { border:1px solid #000; padding:1.5mm 2mm; vertical-align:middle; }
      .hasil-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .hasil-signatures { display:flex; justify-content:flex-end; gap:25mm; margin-top:18mm; text-align:center; }
      .hasil-sign-box { width:35%; }
      .hasil-sign-space { height:13mm; }
      .hasil-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${pages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

async function printHasilPreProductionSpS300FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isSpS300Preproduction(item));
    if (!prp) throw new Error('PRP SP S300 tidak ditemukan untuk Request Production ini.');
    await printHasilPreProductionSpS300(prp, reqId);
  } catch (e) {
    console.error('[Hasil Preproduksi SP S300] print error:', e);
    showMessage('Gagal mencetak Hasil Preproduksi SP S300: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

function buildHasilPreProductionPmP15Header(pageNo, totalPages) {
  return `
    <div class="hasil-header">
      <div class="hasil-header-title">HASIL PREPRODUKSI</div>
      <div class="hasil-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
    </div>`;
}

function buildHasilPreProductionPmP15Page(pageNo, totalPages, detailGroup, showInfo = false, footer = false) {
  const details = Array.isArray(detailGroup) ? detailGroup : [detailGroup];
  const tables = details.map(detail => {
    const serialRows = detail.serials.map((serial, index) => `
      <tr>
        <td style="text-align:center;">${index + 1}</td>
        <td>${escapeHtml(detail.name)}</td>
        <td style="text-align:center;">P15 Component</td>
        <td style="font-family:'Courier New',monospace;">${escapeHtml(serial || '')}</td>
      </tr>`).join('');
    return `
      <table class="hasil-table">
        <thead><tr><th style="width:45px;">NO</th><th>NAMA BARANG</th><th style="width:130px;">MODEL TYPE</th><th style="width:190px;">SERIAL NUMBER</th></tr></thead>
        <tbody>${serialRows}</tbody>
      </table>`;
  }).join('');
  const firstDetail = details[0] || {};
  return `
    <section class="hasil-print-page">
      ${buildHasilPreProductionPmP15Header(pageNo, totalPages)}
      ${showInfo ? `
        <div class="hasil-info">
          <div><strong>Kode Preproduksi</strong> : ${escapeHtml(firstDetail.prpCode || '-')}</div>
          <div><strong>Jumlah Preproduksi</strong> : ${firstDetail.totalQty || 0} Components</div>
          <div><strong>Tanggal Preproduksi</strong> : ${escapeHtml(firstDetail.prpDate || '-')}</div>
        </div>` : ''}
      ${tables}
      <div class="hasil-header-page">Halaman ${pageNo} dari ${totalPages}</div>
      ${footer ? `
        <div class="hasil-signatures">
          <div class="hasil-sign-box"><div>Disetujui Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Manager Produksi</div></div>
          <div class="hasil-sign-box"><div>Dibuat Oleh</div><div class="hasil-sign-space"></div><div class="hasil-sign-line"></div><div>Perakit</div></div>
        </div>` : ''}
    </section>`;
}

async function printHasilPreProductionPmP15(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = PM_P15_PREPRODUCTION_TEMPLATE.bahan.map(item => {
    const detail = detailByCode[normalizeItemCode(item.code)];
    const qty = Number(detail?.qty_target || 0);
    return {
      code: item.code,
      name: item.name,
      qty,
      serials: buildIpcSerialRows(detail?.l1_sn_list, qty),
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: formatPmS12DocumentDate(prp.prp_date),
      totalQty: Number(prp.target_qty || 0) || (details || []).reduce((sum, d) => sum + Number(d.qty_target || 0), 0)
    };
  });

  const pages = [
    buildHasilPreProductionPmP15Page(1, 3, templateDetails.slice(0, 2), true),
    buildHasilPreProductionPmP15Page(2, 3, templateDetails.slice(2, 5)),
    buildHasilPreProductionPmP15Page(3, 3, templateDetails.slice(5), false, true)
  ].join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size:A4 portrait; margin:0; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .hasil-print-page { position:relative; height:297mm; padding:10mm 12mm; page-break-after:always; break-after:page; overflow:hidden; }
      .hasil-print-page:last-child { page-break-after:auto; break-after:auto; }
      .hasil-header { position:relative; min-height:22mm; display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; padding-bottom:2mm; margin-bottom:5mm; }
      .hasil-header-title { font-size:14pt; font-weight:bold; text-align:center; }
      .hasil-header-logo { position:absolute; right:0; top:0; display:flex; justify-content:center; align-items:center; }
      .hasil-header-logo img { height:18mm; width:auto; }
      .hasil-header-page { position:absolute; right:12mm; bottom:10mm; font-size:9pt; font-style:italic; }
      .hasil-info { display:grid; gap:1mm; margin-bottom:5mm; }
      .hasil-table { width:100%; border-collapse:collapse; margin-bottom:5mm; }
      .hasil-table th, .hasil-table td { border:1px solid #000; padding:1.5mm 2mm; vertical-align:middle; }
      .hasil-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .hasil-signatures { display:flex; justify-content:flex-end; gap:25mm; margin-top:18mm; text-align:center; }
      .hasil-sign-box { width:35%; }
      .hasil-sign-space { height:13mm; }
      .hasil-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${pages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

async function printHasilPreProductionPmP15FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isPmP15Preproduction(item));
    if (!prp) throw new Error('PRP PM P15 tidak ditemukan untuk Request Production ini.');
    await printHasilPreProductionPmP15(prp, reqId);
  } catch (e) {
    console.error('[Hasil Preproduksi PM P15] print error:', e);
    showMessage('Gagal mencetak Hasil Preproduksi PM P15: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printHasilPreProductionPmS12FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isPmS12Preproduction(item));
    if (!prp) throw new Error('PRP PM S12 tidak ditemukan untuk Request Production ini.');
    await printHasilPreProductionPmS12(prp, reqId);
  } catch (e) {
    console.error('[Hasil Preproduksi PM S12] print error:', e);
    showMessage('Gagal mencetak Hasil Preproduksi PM S12: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

function buildIpcComponentsPmS12Header(pageNo, checklistPage = false) {
  return `
    <div class="ipc-header">
      <div class="ipc-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="ipc-header-center">
        <div>${checklistPage ? 'CHECKLIST IN PROCESS CONTROL' : 'INSTRUKSI KERJA IN PROCESS CONTROL'}</div>
        <div>NAB PATIENT MONITOR COMPONENTS</div>
        <div>NAB PM S12</div>
      </div>
      <div class="ipc-header-page">Halaman ${pageNo} dari 6</div>
    </div>`;
}

function buildIpcComponentsPmS12InstructionPage(pageNo, items) {
  const tables = items.map(item => `
    <table class="ipc-instruction-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="ipc-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsPmS12Header(pageNo, false)}
      ${tables}
      ${pageNo === 2 ? '<div class="ipc-note">*Tahapan tersebut diperiksa untuk setiap serial number produk sesuai dengan Checklist IPC terlampir</div>' : ''}
    </section>`;
}

function buildIpcComponentsPmS12ChecklistPage(pageNo, detail, stepCount, serials, petugas) {
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td class="ipc-cell-no">${index + 1}</td>
      <td class="ipc-cell-sn">${escapeHtml(serial || '')}</td>
      ${Array.from({ length: stepCount }, () => '<td class="ipc-cell-step"></td>').join('')}
    </tr>`).join('');
  const stepHeaders = Array.from({ length: stepCount }, (_, index) => `<th>${index + 1}</th>`).join('');
  const lastPage = pageNo === 6;
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsPmS12Header(pageNo, true)}
      <div class="ipc-info">
        <div><strong>Kode Produksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
        <div><strong>Tanggal</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
      </div>
      <div class="ipc-checklist-title">${escapeHtml(detail.name)}</div>
      <table class="ipc-checklist-table">
        <thead>
          <tr>
            <th rowspan="2" class="ipc-col-no">No</th>
            <th rowspan="2" class="ipc-col-sn">Serial Number Produk</th>
            <th colspan="${stepCount}" class="ipc-col-step-title">Langkah Proses</th>
          </tr>
          <tr>${stepHeaders}</tr>
        </thead>
        <tbody>${serialRows}</tbody>
      </table>
      ${lastPage ? `
        <div class="ipc-note"><strong>*Keterangan:</strong> Langkah IPC mengacu Instruksi Kerja IPC COMPONENTS</div>
        <div class="ipc-legend">Cara Pengisian : [√] = Sesuai &nbsp;&nbsp; [X] = Tidak Sesuai</div>
        <div class="ipc-signatures">
          <div class="ipc-sign-box"><div>Diperiksa Oleh</div><div class="ipc-sign-space"></div><div class="ipc-sign-line"></div><div>Petugas IPC</div><div>${escapeHtml(petugas)}</div></div>
        </div>
      ` : ''}
    </section>`;
}

async function printIpcComponentsPmS12(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = PM_S12_PREPRODUCTION_TEMPLATE.alur.map(item => {
    const code = PM_S12_PREPRODUCTION_TEMPLATE.bahan.find(b => b.name === item.name)?.code;
    const detail = detailByCode[normalizeItemCode(code)];
    const qty = Number(detail?.qty_target || 0);
    const serialRows = buildIpcSerialRows(detail?.l1_sn_list, qty);
    return {
      code,
      name: item.name,
      steps: item.steps,
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: prp.prp_date,
      serials: serialRows
    };
  });

  const petugas = (document.getElementById('ipcPetugas')?.value || '').trim() || '_______________';
  const instructionPage1 = buildIpcComponentsPmS12InstructionPage(1, templateDetails.slice(0, 3).map(d => ({ name: d.name, steps: d.steps })));
  const instructionPage2 = buildIpcComponentsPmS12InstructionPage(2, templateDetails.slice(3).map(d => ({ name: d.name, steps: d.steps })));
  const checklistPages = templateDetails.map((detail, index) =>
    buildIpcComponentsPmS12ChecklistPage(index + 3, detail, detail.steps.length, detail.serials, petugas)
  ).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>IPC Components — ${escapeHtml(prp.prp_code || reqId)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .ipc-print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .ipc-print-page:last-child { page-break-after:auto; break-after:auto; }
      .ipc-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .ipc-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .ipc-header-logo img { height:19mm; width:auto; }
      .ipc-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .ipc-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .ipc-header-center div:last-child { border-bottom:none; }
      .ipc-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .ipc-instruction-table, .ipc-checklist-table { width:100%; border-collapse:collapse; margin-bottom:4mm; }
      .ipc-instruction-table th, .ipc-instruction-table td, .ipc-checklist-table th, .ipc-checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      .ipc-instruction-table th, .ipc-checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-note { font-style:italic; margin-top:3mm; }
      .ipc-info { display:flex; gap:15mm; margin-bottom:4mm; }
      .ipc-checklist-title { font-weight:bold; margin-bottom:3mm; }
      .ipc-col-no { width:35px; }
      .ipc-col-sn { width:165px; }
      .ipc-col-step-title { text-align:center; }
      .ipc-cell-no { text-align:center; }
      .ipc-cell-sn { font-family:'Courier New',monospace; }
      .ipc-cell-step { width:18mm; height:7mm; text-align:center; }
      .ipc-legend { margin-top:4mm; }
      .ipc-signatures { display:flex; justify-content:flex-end; margin-top:18mm; }
      .ipc-sign-box { width:45%; text-align:center; }
      .ipc-sign-space { height:13mm; }
      .ipc-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${instructionPage1}${instructionPage2}${checklistPages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function buildIpcComponentsIpS500Header(pageNo, totalPages, checklistPage = false) {
  return `
    <div class="ipc-header">
      <div class="ipc-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="ipc-header-center">
        <div>${checklistPage ? 'CHECKLIST IN PROCESS CONTROL' : 'INSTRUKSI KERJA IN PROCESS CONTROL'}</div>
        <div>NAB INFUSION PUMP COMPONENTS</div>
        <div>NAB IP S500</div>
      </div>
      <div class="ipc-header-page">Halaman ${pageNo} dari ${totalPages}</div>
    </div>`;
}

function buildIpcComponentsIpS500InstructionPage(items, totalPages) {
  const tables = items.map(item => `
    <table class="ipc-instruction-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="ipc-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsIpS500Header(1, totalPages, false)}
      ${tables}
      <div class="ipc-note">*Tahapan tersebut diperiksa untuk setiap serial number produk sesuai dengan Checklist IPC terlampir</div>
    </section>`;
}

function buildIpcComponentsIpS500ChecklistPage(pageNo, totalPages, detail, serials, startIndex = 0) {
  const stepCount = detail.steps.length;
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td class="ipc-cell-no">${startIndex + index + 1}</td>
      <td class="ipc-cell-sn">${escapeHtml(serial || '')}</td>
      ${Array.from({ length: stepCount }, () => '<td class="ipc-cell-step"></td>').join('')}
    </tr>`).join('');
  const stepHeaders = Array.from({ length: stepCount }, (_, index) => `<th>${index + 1}</th>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsIpS500Header(pageNo, totalPages, true)}
      ${pageNo === 2 ? `
        <div class="ipc-info">
          <div><strong>Kode Preproduksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
          <div><strong>Tanggal</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
        </div>` : ''}
      <div class="ipc-checklist-title">${escapeHtml(detail.name)}</div>
      <table class="ipc-checklist-table">
        <thead>
          <tr>
            <th rowspan="2" class="ipc-col-no">No</th>
            <th rowspan="2" class="ipc-col-sn">Serial Number Produk</th>
            <th colspan="${stepCount}" class="ipc-col-step-title">Langkah Proses</th>
          </tr>
          <tr>${stepHeaders}</tr>
        </thead>
        <tbody>${serialRows}</tbody>
      </table>
    </section>`;
}

function buildIpcComponentsIpS500FooterPage(pageNo, totalPages, petugas) {
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsIpS500Header(pageNo, totalPages, true)}
      <div class="ipc-note"><strong>*Keterangan:</strong> Langkah IPC mengacu Instruksi Kerja IPC COMPONENTS</div>
      <div class="ipc-legend">Cara Pengisian : [√] = Sesuai &nbsp;&nbsp; [X] = Tidak Sesuai</div>
      <div class="ipc-signatures">
        <div class="ipc-sign-box"><div>Diperiksa Oleh</div><div class="ipc-sign-space"></div><div class="ipc-sign-line"></div><div>Petugas IPC</div><div>${escapeHtml(petugas)}</div></div>
      </div>
    </section>`;
}

async function printIpcComponentsIpS500(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = IP_S500_PREPRODUCTION_TEMPLATE.alur.map(item => {
    const code = IP_S500_PREPRODUCTION_TEMPLATE.bahan.find(b => b.name === item.name)?.code;
    const detail = detailByCode[normalizeItemCode(code)];
    const qty = Number(detail?.qty_target || 0);
    const serialRows = buildIpcSerialRows(detail?.l1_sn_list, qty);
    return {
      code,
      name: item.name,
      steps: item.steps,
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: prp.prp_date,
      serials: serialRows
    };
  });

  const IPC_ROWS_PER_PAGE = 30;
  const checklistPageSpecs = [];
  templateDetails.forEach(detail => {
    const pageChunks = [];
    for (let i = 0; i < detail.serials.length; i += IPC_ROWS_PER_PAGE) {
      pageChunks.push(detail.serials.slice(i, i + IPC_ROWS_PER_PAGE));
    }
    if (pageChunks.length === 0) pageChunks.push([]);
    pageChunks.forEach((serialChunk, chunkIndex) => {
      checklistPageSpecs.push({
        detail,
        serials: serialChunk,
        startIndex: chunkIndex * IPC_ROWS_PER_PAGE
      });
    });
  });
  const totalPages = 1 + checklistPageSpecs.length + 1;
  const petugas = (document.getElementById('ipcPetugas')?.value || '').trim() || '_______________';
  const instructionPage = buildIpcComponentsIpS500InstructionPage(
    templateDetails.map(d => ({ name: d.name, steps: d.steps })),
    totalPages
  );
  const checklistPages = checklistPageSpecs.map((spec, index) =>
    buildIpcComponentsIpS500ChecklistPage(
      index + 2,
      totalPages,
      spec.detail,
      spec.serials,
      spec.startIndex
    )
  ).join('');
  const footerPage = buildIpcComponentsIpS500FooterPage(
    totalPages,
    totalPages,
    petugas
  );

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>IPC Components — ${escapeHtml(prp.prp_code || reqId)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .ipc-print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .ipc-print-page:last-child { page-break-after:auto; break-after:auto; }
      .ipc-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .ipc-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .ipc-header-logo img { height:19mm; width:auto; }
      .ipc-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .ipc-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .ipc-header-center div:last-child { border-bottom:none; }
      .ipc-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .ipc-instruction-table, .ipc-checklist-table { width:100%; border-collapse:collapse; margin-bottom:4mm; }
      .ipc-instruction-table th, .ipc-instruction-table td, .ipc-checklist-table th, .ipc-checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      .ipc-instruction-table th, .ipc-checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-note { font-style:italic; margin-top:3mm; }
      .ipc-info { display:flex; gap:15mm; margin-bottom:4mm; }
      .ipc-checklist-title { font-weight:bold; margin-bottom:3mm; }
      .ipc-col-no { width:35px; }
      .ipc-col-sn { width:165px; }
      .ipc-col-step-title { text-align:center; }
      .ipc-cell-no { text-align:center; }
      .ipc-cell-sn { font-family:'Courier New',monospace; }
      .ipc-cell-step { width:18mm; height:7mm; text-align:center; }
      .ipc-legend { margin-top:4mm; }
      .ipc-signatures { display:flex; justify-content:flex-end; margin-top:18mm; }
      .ipc-sign-box { width:45%; text-align:center; }
      .ipc-sign-space { height:13mm; }
      .ipc-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${instructionPage}${checklistPages}${footerPage}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function buildIpcComponentsSpS300Header(pageNo, checklistPage = false) {
  return `
    <div class="ipc-header">
      <div class="ipc-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="ipc-header-center">
        <div>${checklistPage ? 'CHECKLIST IN PROCESS CONTROL' : 'INSTRUKSI KERJA IN PROCESS CONTROL'}</div>
        <div>NAB SYRINGE PUMP COMPONENT</div>
        <div>NAB SP S300</div>
      </div>
      <div class="ipc-header-page">Halaman ${pageNo} dari 5</div>
    </div>`;
}

function buildIpcComponentsSpS300InstructionPage(items) {
  const tables = items.map(item => `
    <table class="ipc-instruction-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="ipc-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsSpS300Header(1, false)}
      ${tables}
      <div class="ipc-note">*Tahapan tersebut diperiksa untuk setiap serial number produk sesuai dengan Checklist IPC terlampir</div>
    </section>`;
}

function buildIpcComponentsSpS300ChecklistPage(pageNo, detail, serials) {
  const stepCount = detail.steps.length;
  const serialRows = serials.map((serial, index) => `
    <tr>
      <td class="ipc-cell-no">${index + 1}</td>
      <td class="ipc-cell-sn">${escapeHtml(serial || '')}</td>
      ${Array.from({ length: stepCount }, () => '<td class="ipc-cell-step"></td>').join('')}
    </tr>`).join('');
  const stepHeaders = Array.from({ length: stepCount }, (_, index) => `<th>${index + 1}</th>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsSpS300Header(pageNo, true)}
      <div class="ipc-info">
        <div><strong>Kode Produksi</strong> : ${escapeHtml(detail.prpCode || '-')}</div>
        <div><strong>Tanggal</strong> : ${escapeHtml(detail.prpDate || '-')}</div>
      </div>
      <div class="ipc-checklist-title">${escapeHtml(detail.name)}</div>
      <table class="ipc-checklist-table">
        <thead>
          <tr>
            <th rowspan="2" class="ipc-col-no">No</th>
            <th rowspan="2" class="ipc-col-sn">Serial Number Produk</th>
            <th colspan="${stepCount}" class="ipc-col-step-title">Langkah Proses</th>
          </tr>
          <tr>${stepHeaders}</tr>
        </thead>
        <tbody>${serialRows}</tbody>
      </table>
    </section>`;
}

function buildIpcComponentsSpS300FooterPage(petugas) {
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsSpS300Header(5, true)}
      <div class="ipc-note"><strong>*Keterangan:</strong> Langkah IPC mengacu Instruksi Kerja IPC COMPONENTS</div>
      <div class="ipc-legend">Cara Pengisian : [√] = Sesuai &nbsp;&nbsp; [X] = Tidak Sesuai</div>
      <div class="ipc-signatures">
        <div class="ipc-sign-box"><div>Diperiksa Oleh</div><div class="ipc-sign-space"></div><div class="ipc-sign-line"></div><div>Petugas IPC</div><div>${escapeHtml(petugas)}</div></div>
      </div>
    </section>`;
}

async function printIpcComponentsSpS300(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = SP_S300_PREPRODUCTION_TEMPLATE.alur.map(item => {
    const code = SP_S300_PREPRODUCTION_TEMPLATE.bahan.find(b => b.name === item.name)?.code;
    const detail = detailByCode[normalizeItemCode(code)];
    const serialRows = buildIpcSerialRows(detail?.l1_sn_list, Number(detail?.qty_target || 0));
    return {
      code,
      name: item.name,
      steps: item.steps,
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: prp.prp_date,
      serials: serialRows
    };
  });

  const petugas = (document.getElementById('ipcPetugas')?.value || '').trim() || '_______________';
  const instructionPage = buildIpcComponentsSpS300InstructionPage(templateDetails.map(d => ({ name: d.name, steps: d.steps })));
  const checklistPages = templateDetails.map((detail, index) =>
    buildIpcComponentsSpS300ChecklistPage(index + 2, detail, detail.serials)
  ).join('');
  const footerPage = buildIpcComponentsSpS300FooterPage(petugas);

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>IPC Components — ${escapeHtml(prp.prp_code || reqId)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .ipc-print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .ipc-print-page:last-child { page-break-after:auto; break-after:auto; }
      .ipc-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .ipc-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .ipc-header-logo img { height:19mm; width:auto; }
      .ipc-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .ipc-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .ipc-header-center div:last-child { border-bottom:none; }
      .ipc-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .ipc-instruction-table, .ipc-checklist-table { width:100%; border-collapse:collapse; margin-bottom:4mm; }
      .ipc-instruction-table th, .ipc-instruction-table td, .ipc-checklist-table th, .ipc-checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      .ipc-instruction-table th, .ipc-checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-note { font-style:italic; margin-top:3mm; }
      .ipc-info { display:flex; gap:15mm; margin-bottom:4mm; }
      .ipc-checklist-title { font-weight:bold; margin-bottom:3mm; }
      .ipc-col-no { width:35px; }
      .ipc-col-sn { width:165px; }
      .ipc-col-step-title { text-align:center; }
      .ipc-cell-no { text-align:center; }
      .ipc-cell-sn { font-family:'Courier New',monospace; }
      .ipc-cell-step { width:18mm; height:7mm; text-align:center; }
      .ipc-legend { margin-top:4mm; }
      .ipc-signatures { display:flex; justify-content:flex-end; margin-top:18mm; }
      .ipc-sign-box { width:45%; text-align:center; }
      .ipc-sign-space { height:13mm; }
      .ipc-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${instructionPage}${checklistPages}${footerPage}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function buildIpcComponentsPmP15Header(pageNo, checklistPage = false) {
  return `
    <div class="ipc-header">
      <div class="ipc-header-logo"><img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" /></div>
      <div class="ipc-header-center">
        <div>${checklistPage ? 'CHECKLIST IN PROCESS CONTROL' : 'INSTRUKSI KERJA IN PROCESS CONTROL'}</div>
        <div>NAB PATIENT MONITOR COMPONENTS</div>
        <div>NAB PM P15</div>
      </div>
      <div class="ipc-header-page">Halaman ${pageNo} dari 6</div>
    </div>`;
}

function buildIpcComponentsPmP15InstructionPage(pageNo, items) {
  const tables = items.map(item => `
    <table class="ipc-instruction-table">
      <thead><tr><th style="width:38px;">NO</th><th>TAHAPAN</th></tr></thead>
      <tbody>
        <tr><td colspan="2" class="ipc-item-name">${escapeHtml(item.name)}</td></tr>
        ${item.steps.map((step, index) => `<tr><td style="text-align:center;">${index + 1}</td><td>${escapeHtml(step)}</td></tr>`).join('')}
      </tbody>
    </table>`).join('');
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsPmP15Header(pageNo, false)}
      ${tables}
      ${pageNo === 2 ? '<div class="ipc-note">*Tahapan tersebut diperiksa untuk setiap serial number produk sesuai dengan Checklist IPC terlampir</div>' : ''}
    </section>`;
}

function buildIpcComponentsPmP15ChecklistPage(pageNo, detailGroup, showInfo = false, footer = false, petugas = '') {
  const details = Array.isArray(detailGroup) ? detailGroup : [detailGroup];
  const tables = details.map(detail => {
    const stepCount = detail.steps.length;
    const serialRows = detail.serials.map((serial, index) => `
      <tr>
        <td class="ipc-cell-no">${index + 1}</td>
        <td class="ipc-cell-sn">${escapeHtml(serial || '')}</td>
        ${Array.from({ length: stepCount }, () => '<td class="ipc-cell-step"></td>').join('')}
      </tr>`).join('');
    const stepHeaders = Array.from({ length: stepCount }, (_, index) => `<th>${index + 1}</th>`).join('');
    return `
      <div class="ipc-checklist-title">${escapeHtml(detail.name)}</div>
      <table class="ipc-checklist-table">
        <thead>
          <tr>
            <th rowspan="2" class="ipc-col-no">No</th>
            <th rowspan="2" class="ipc-col-sn">Serial Number Produk</th>
            <th colspan="${stepCount}" class="ipc-col-step-title">Langkah Proses</th>
          </tr>
          <tr>${stepHeaders}</tr>
        </thead>
        <tbody>${serialRows}</tbody>
      </table>`;
  }).join('');
  const firstDetail = details[0] || {};
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsPmP15Header(pageNo, true)}
      ${showInfo ? `
        <div class="ipc-info">
          <div><strong>Kode Produksi</strong> : ${escapeHtml(firstDetail.prpCode || '-')}</div>
          <div><strong>Tanggal</strong> : ${escapeHtml(firstDetail.prpDate || '-')}</div>
        </div>` : ''}
      ${tables}
      ${footer ? `
        <div class="ipc-note"><strong>*Keterangan:</strong> Langkah IPC mengacu Instruksi Kerja IPC COMPONENTS</div>
        <div class="ipc-legend">Cara Pengisian : [√] = Sesuai &nbsp;&nbsp; [X] = Tidak Sesuai</div>
        <div class="ipc-signatures">
          <div class="ipc-sign-box"><div>Diperiksa Oleh</div><div class="ipc-sign-space"></div><div class="ipc-sign-line"></div><div>Petugas IPC</div><div>${escapeHtml(petugas)}</div></div>
        </div>` : ''}
    </section>`;
}

function buildIpcComponentsPmP15FooterPage(petugas) {
  return `
    <section class="ipc-print-page">
      ${buildIpcComponentsPmP15Header(6, true)}
      <div class="ipc-note"><strong>*Keterangan:</strong> Langkah IPC mengacu Instruksi Kerja IPC COMPONENTS</div>
      <div class="ipc-legend">Cara Pengisian : [√] = Sesuai &nbsp;&nbsp; [X] = Tidak Sesuai</div>
      <div class="ipc-signatures">
        <div class="ipc-sign-box"><div>Diperiksa Oleh</div><div class="ipc-sign-space"></div><div class="ipc-sign-line"></div><div>Petugas IPC</div><div>${escapeHtml(petugas)}</div></div>
      </div>
    </section>`;
}

async function printIpcComponentsPmP15(prp, reqId) {
  const { data: details, error: detailError } = await sb.from('production_prp_detail')
    .select('detail_id, l2_item_code, l2_item_name, qty_target, l1_sn_list')
    .eq('prp_id', prp.prp_id)
    .eq('is_single_part', false)
    .order('created_date', { ascending: true });
  if (detailError) throw detailError;

  const detailByCode = {};
  (details || []).forEach(detail => {
    detailByCode[normalizeItemCode(detail.l2_item_code)] = detail;
  });
  const templateDetails = PM_P15_PREPRODUCTION_TEMPLATE.alur.map(item => {
    const code = PM_P15_PREPRODUCTION_TEMPLATE.bahan.find(b => b.name === item.name)?.code;
    const detail = detailByCode[normalizeItemCode(code)];
    const serialRows = buildIpcSerialRows(detail?.l1_sn_list, Number(detail?.qty_target || 0));
    return {
      code,
      name: item.name,
      steps: item.steps,
      prpCode: prp.prp_code || prp.prp_id,
      prpDate: prp.prp_date,
      serials: serialRows
    };
  });

  const petugas = (document.getElementById('ipcPetugas')?.value || '').trim() || '_______________';
  const instructionPage1 = buildIpcComponentsPmP15InstructionPage(1, templateDetails.slice(0, 4).map(d => ({ name: d.name, steps: d.steps })));
  const instructionPage2 = buildIpcComponentsPmP15InstructionPage(2, templateDetails.slice(4).map(d => ({ name: d.name, steps: d.steps })));
  const checklistPage3 = buildIpcComponentsPmP15ChecklistPage(3, templateDetails.slice(0, 2), true);
  const checklistPage4 = buildIpcComponentsPmP15ChecklistPage(4, templateDetails.slice(2, 4));
  const checklistPage5 = buildIpcComponentsPmP15ChecklistPage(5, templateDetails.slice(4, 6));
  const checklistPage6 = buildIpcComponentsPmP15ChecklistPage(6, templateDetails.slice(6), false, true, petugas);
  const checklistPages = checklistPage3 + checklistPage4 + checklistPage5 + checklistPage6;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>IPC Components — ${escapeHtml(prp.prp_code || reqId)}</title>
    <style>
      @page { size:A4 portrait; margin:10mm 12mm; }
      * { box-sizing:border-box; }
      body { margin:0; font-family:Arial,sans-serif; font-size:9pt; color:#000; }
      .ipc-print-page { height:270mm; page-break-after:always; break-after:page; overflow:hidden; }
      .ipc-print-page:last-child { page-break-after:auto; break-after:auto; }
      .ipc-header { height:25mm; display:grid; grid-template-columns:34mm 1fr 34mm; border:1px solid #000; margin-bottom:4mm; }
      .ipc-header-logo { display:flex; align-items:center; justify-content:center; border-right:1px solid #000; }
      .ipc-header-logo img { height:19mm; width:auto; }
      .ipc-header-center { display:grid; grid-template-rows:repeat(3,1fr); text-align:center; font-weight:bold; }
      .ipc-header-center div { display:flex; align-items:center; justify-content:center; border-bottom:1px solid #000; }
      .ipc-header-center div:last-child { border-bottom:none; }
      .ipc-header-page { display:flex; align-items:center; justify-content:center; border-left:1px solid #000; font-style:italic; text-align:center; }
      .ipc-instruction-table, .ipc-checklist-table { width:100%; border-collapse:collapse; margin-bottom:4mm; }
      .ipc-instruction-table th, .ipc-instruction-table td, .ipc-checklist-table th, .ipc-checklist-table td { border:1px solid #000; padding:1.2mm 1.5mm; vertical-align:middle; }
      .ipc-instruction-table th, .ipc-checklist-table th { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-item-name { background:#dbe4f0; text-align:center; font-weight:bold; }
      .ipc-note { font-style:italic; margin-top:3mm; }
      .ipc-info { display:flex; gap:15mm; margin-bottom:4mm; }
      .ipc-checklist-title { font-weight:bold; margin-bottom:3mm; }
      .ipc-col-no { width:35px; }
      .ipc-col-sn { width:165px; }
      .ipc-col-step-title { text-align:center; }
      .ipc-cell-no { text-align:center; }
      .ipc-cell-sn { font-family:'Courier New',monospace; }
      .ipc-cell-step { width:18mm; height:7mm; text-align:center; }
      .ipc-legend { margin-top:4mm; }
      .ipc-signatures { display:flex; justify-content:flex-end; margin-top:18mm; }
      .ipc-sign-box { width:45%; text-align:center; }
      .ipc-sign-space { height:13mm; }
      .ipc-sign-line { border-top:1px solid #000; width:85%; margin:0 auto; }
    </style></head><body>
      ${instructionPage1}${instructionPage2}${checklistPages}
      <script>window.onload=function(){setTimeout(function(){window.print();},500);};<\/script>
    </body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  if (!w) throw new Error('Popup print diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
}

async function printIpcComponentsPmS12FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isPmS12Preproduction(item));
    if (!prp) throw new Error('PRP PM S12 tidak ditemukan untuk Request Production ini.');
    await printIpcComponentsPmS12(prp, reqId);
  } catch (e) {
    console.error('[IPC Components PM S12] print error:', e);
    showMessage('Gagal mencetak IPC Components PM S12: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printIpcComponentsIpS500FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isIpS500Preproduction(item));
    if (!prp) throw new Error('PRP IP S500 tidak ditemukan untuk Request Production ini.');
    await printIpcComponentsIpS500(prp, reqId);
  } catch (e) {
    console.error('[IPC Components IP S500] print error:', e);
    showMessage('Gagal mencetak IPC Components IP S500: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printIpcComponentsSpS300FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isSpS300Preproduction(item));
    if (!prp) throw new Error('PRP SP S300 tidak ditemukan untuk Request Production ini.');
    await printIpcComponentsSpS300(prp, reqId);
  } catch (e) {
    console.error('[IPC Components SP S300] print error:', e);
    showMessage('Gagal mencetak IPC Components SP S300: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printIpcComponentsPmP15FromReq(reqId) {
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', 'error');
    return;
  }
  showLoading();
  try {
    const { data: prps, error } = await sb.from('production_prp')
      .select('*')
      .eq('req_id', reqId)
      .order('created_date', { ascending: true });
    if (error) throw error;
    const prp = (prps || []).find(item => isPmP15Preproduction(item));
    if (!prp) throw new Error('PRP PM P15 tidak ditemukan untuk Request Production ini.');
    await printIpcComponentsPmP15(prp, reqId);
  } catch (e) {
    console.error('[IPC Components PM P15] print error:', e);
    showMessage('Gagal mencetak IPC Components PM P15: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

function printIpcReport() {
  if (!cachedIpcData) { showMessage('Load laporan IPC dulu sebelum print.', 'error'); return; }
  const data = cachedIpcData;
  const prp = data.prpList[0] || {};
  if (isPmP15Preproduction(prp)) {
    showLoading();
    printIpcComponentsPmP15(prp, data.reqId)
      .catch(e => { console.error('printIpcComponentsPmP15 error:', e); showMessage('Gagal mencetak IPC Components PM P15: ' + e.message, 'error'); })
      .finally(() => hideLoading());
    return;
  }
  if (isSpS300Preproduction(prp)) {
    showLoading();
    printIpcComponentsSpS300(prp, data.reqId)
      .catch(e => { console.error('printIpcComponentsSpS300 error:', e); showMessage('Gagal mencetak IPC Components SP S300: ' + e.message, 'error'); })
      .finally(() => hideLoading());
    return;
  }
  if (isIpS500Preproduction(prp)) {
    showLoading();
    printIpcComponentsIpS500(prp, data.reqId)
      .catch(e => { console.error('printIpcComponentsIpS500 error:', e); showMessage('Gagal mencetak IPC Components IP S500: ' + e.message, 'error'); })
      .finally(() => hideLoading());
    return;
  }
  if (isPmS12Preproduction(prp)) {
    showLoading();
    printIpcComponentsPmS12(prp, data.reqId)
      .catch(e => { console.error('printIpcComponentsPmS12 error:', e); showMessage('Gagal mencetak IPC Components: ' + e.message, 'error'); })
      .finally(() => hideLoading());
    return;
  }
  const petugas = (document.getElementById('ipcPetugas')?.value || '').trim() || '_______________';

  const groups = [];
  data.chkList.forEach(step => {
    const g = Number(step.group_no || 1);
    let found = groups.find(x => x.group_no === g);
    if (!found) { found = { group_no: g, group_name: step.group_name || ('Langkah ' + g), steps: [] }; groups.push(found); }
    found.steps.push(step);
  });
  groups.sort((a, b) => a.group_no - b.group_no);

  let row1 = `<tr><th rowspan="2" class="col-no">No</th><th rowspan="2" class="col-sn">Serial Number Produk</th>`;
  groups.forEach(g => { row1 += `<th colspan="${g.steps.length}" class="col-grup">${escapeHtml(g.group_name)}</th>`; });
  row1 += `</tr>`;
  let row2 = `<tr>`;
  data.chkList.forEach(s => { row2 += `<th class="col-step">${s.step_no}</th>`; });
  row2 += `</tr>`;
  const theadHtml = `<thead>${row1}${row2}</thead>`;

  const allRows = data.snList.map((sn, idx) => {
    let cells = `<td class="cell-no">${idx + 1}</td><td class="cell-sn">${escapeHtml(sn.SN_PRODUKSI) || '-'}</td>`;
    data.chkList.forEach(step => {
      const val = data.matrix[sn.SN_ID] ? data.matrix[sn.SN_ID][step.step_no] : null;
      let mark = '–', cls = '';
      if (val === 'SESUAI') { mark = '√'; cls = 'mark-ok'; }
      else if (val === 'TIDAK_SESUAI') { mark = 'X'; cls = 'mark-x'; }
      cells += `<td class="cell-step ${cls}">${mark}</td>`;
    });
    return `<tr>${cells}</tr>`;
  });

  const ROWS_PER_PAGE = 30;
  const pages = [];
  for (let i = 0; i < allRows.length; i += ROWS_PER_PAGE) pages.push(allRows.slice(i, i + ROWS_PER_PAGE));

  const pagesHtml = pages.map((pageRows, pIdx) => `
    <div class="page">
      <div class="doc-header"><h1>CHECKLIST IN PROCESS CONTROL</h1><h2>INFUSION PUMP</h2><h3>IP S500</h3></div>
      <div class="doc-info"><div><strong>Kode Produksi</strong> : ${escapeHtml(prp.prp_code || prp.prp_id || '-')}</div><div><strong>Tanggal</strong> : ${escapeHtml(prp.prp_date || '-')}</div></div>
      <table class="matrix">${theadHtml}<tbody>${pageRows.join('')}</tbody></table>
      ${pIdx === pages.length - 1 ? `
        <div class="legend"><strong>Keterangan :</strong> <span>[ √ ] = Sesuai</span> <span>[ X ] = Tidak Sesuai</span> <span>[ – ] = Belum di-submit</span></div>
        <div class="footer-note">*Langkah IPC mengacu Instruksi Kerja IPC INFUSION PUMP</div>
        <div class="signatures">
          <div class="sign-box"><div class="sign-title">Diperiksa Oleh<br/><br/>Petugas IPC</div><div class="sign-line">${escapeHtml(petugas)}</div></div>
          <div class="sign-box"><div class="sign-title">Mengetahui<br/><br/>Penanggung Jawab Teknis</div><div class="sign-line">_______________________</div></div>
        </div>
      ` : ''}
      <div class="page-number">Halaman ${pIdx + 1} dari ${pages.length}</div>
    </div>
  `).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>Laporan IPC — ${escapeHtml(prp.prp_code || data.reqId)}</title>
    <style>
      @page { size: A4 landscape; margin: 10mm; }
      * { box-sizing: border-box; }
      body { font-family: Arial, sans-serif; color: #000; font-size: 10px; padding: 0; margin: 0; }
      .page { page-break-after: always; padding: 0; position: relative; min-height: 190mm; }
      .page:last-child { page-break-after: auto; }
      .doc-header { text-align: center; margin-bottom: 8px; }
      .doc-header h1 { font-size: 13px; margin: 0 0 2px 0; text-transform: uppercase; }
      .doc-header h2 { font-size: 12px; margin: 0 0 1px 0; font-weight: bold; }
      .doc-header h3 { font-size: 12px; margin: 0; font-weight: bold; }
      .doc-info { display: flex; gap: 40px; margin-bottom: 8px; font-size: 10px; }
      table.matrix { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
      table.matrix th, table.matrix td { border: 1px solid #000; padding: 2px 3px; vertical-align: middle; }
      table.matrix thead th { background: #e5e5e5; text-align: center; font-weight: bold; }
      .col-no { width: 30px; text-align: center; }
      .col-sn { width: 140px; text-align: left; }
      .col-grup { text-align: center; font-size: 9px; }
      .col-step { width: 18px; text-align: center; font-size: 9px; }
      .cell-no { text-align: center; font-size: 9px; }
      .cell-sn { font-family: 'Courier New', monospace; font-size: 9px; }
      .cell-step { text-align: center; width: 18px; font-size: 11px; padding: 2px 1px; }
      .mark-ok { color: #000; font-weight: bold; }
      .mark-x { color: #c00; font-weight: bold; }
      .legend { font-size: 10px; margin-top: 6px; margin-bottom: 10px; }
      .legend span { margin-right: 20px; }
      .footer-note { font-style: italic; font-size: 9px; margin-bottom: 20px; }
      .signatures { display: flex; justify-content: space-around; margin-top: 24px; }
      .sign-box { text-align: center; width: 40%; }
      .sign-title { font-size: 10px; margin-bottom: 45px; }
      .sign-line { border-top: 1px solid #000; padding-top: 3px; font-size: 10px; }
      .page-number { position: absolute; bottom: 0; right: 0; font-size: 9px; color: #555; }
      thead { display: table-header-group; }
      tr { page-break-inside: avoid; }
    </style></head>
    <body>${pagesHtml}<script>window.onload = function() { setTimeout(function(){ window.print(); }, 300); };<\/script></body></html>`;

  const w = window.open('', '_blank', 'width=1200,height=850');
  w.document.open(); w.document.write(html); w.document.close();
}

function exportIpcCsv() {
  if (!cachedIpcData) { showMessage('Load laporan IPC dulu sebelum export.', 'error'); return; }
  const data = cachedIpcData;
  const headers = ['No', 'Serial Number Produk'];
  data.chkList.forEach(s => headers.push(`Step ${s.step_no}`));
  const rows = data.snList.map((sn, idx) => {
    const row = [idx + 1, sn.SN_PRODUKSI || '-'];
    data.chkList.forEach(step => {
      const val = data.matrix[sn.SN_ID] ? data.matrix[sn.SN_ID][step.step_no] : null;
      row.push(val === 'SESUAI' ? '√' : (val === 'TIDAK_SESUAI' ? 'X' : '–'));
    });
    return row;
  });
  const csv = [headers, ...rows].map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `Laporan_IPC_${data.reqId}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  showMessage(`Export CSV berhasil! (${rows.length} unit)`);
}

// ================================================================
// PERINTAH PRODUKSI
// ================================================================
async function fetchProductionOrders() {
  try {
    const [oRes, snRes] = await Promise.all([
      sb.from('production_order').select('*').order('created_at', { ascending: false }),
      sb.from('production_serial_number').select('req_id, calibration_status, start_prod_time')
    ]);
    if (oRes.error) throw oRes.error;
    const orders = oRes.data || [];
    const sns = snRes.data || [];
    const snByReq = {};
    sns.forEach(sn => { const r = String(sn.req_id || '').trim(); if (!r) return; if (!snByReq[r]) snByReq[r] = []; snByReq[r].push(sn); });

    cacheProductionOrders = orders.map(o => {
      const pool = snByReq[String(o.req_id || '').trim()] || [];
      const total = pool.length;
      const passed = pool.filter(s => String(s.calibration_status || '').toUpperCase() === 'PASSED').length;
      const started = pool.filter(s => s.start_prod_time && String(s.start_prod_time) !== '').length;
      let autoStatus = o.status || 'ISSUED';
      if (total > 0 && passed === total) autoStatus = 'DONE';
      else if (started > 0) autoStatus = 'IN_PROGRESS';
      else autoStatus = 'ISSUED';
      if (autoStatus !== o.status) sb.from('production_order').update({ status: autoStatus, updated_at: new Date().toISOString() }).eq('order_id', o.order_id).then(() => {});
      return { ...o, status: autoStatus };
    });
  } catch (e) { console.error('fetchProductionOrders error:', e); cacheProductionOrders = []; }
}

async function generateOrderNumber(productId) {
  const year = new Date().getFullYear();
  const prefix = `PRD ${productId} ${year}/`;
  const { data, error } = await sb.from('production_order').select('order_number').like('order_number', prefix + '%').order('order_number', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  let seq = 1;
  if (data && data.length > 0) {
    const m = data[0].order_number.match(/\/(\d+)$/);
    if (m) seq = parseInt(m[1], 10) + 1;
  }
  return `${prefix}${String(seq).padStart(3, '0')}`;
}

async function getOrderNumberForVariant(productId, isFirstVariant) {
  const customNumber = isFirstVariant ? document.getElementById('poOrderNumber').value.trim() : '';
  if (!customNumber) return generateOrderNumber(productId);

  const { data, error } = await sb.from('production_order')
    .select('order_id').eq('order_number', customNumber).limit(1);
  if (error) throw new Error(error.message);
  if (data && data.length > 0) throw new Error(`Kode produksi "${customNumber}" sudah digunakan.`);
  return customNumber;
}

function _renderPerintahProduksiListOrig() {
  const tbody = document.getElementById('tableBodyPerintahProduksi');
  if (!tbody) return;
  tbody.innerHTML = '';
  if (cacheProductionOrders.length === 0) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada Perintah Produksi. Klik "Terbitkan Perintah Produksi" untuk mulai.</td></tr>`; return; }

  cacheProductionOrders.forEach(o => {
    let badge;
    if (o.status === 'ISSUED') badge = `<span style="color:#FCD34D;font-weight:600;">📋 ISSUED</span>`;
    else if (o.status === 'IN_PROGRESS') badge = `<span style="color:#3B82F6;font-weight:600;">⚙️ IN PROGRESS</span>`;
    else if (o.status === 'DONE') badge = `<span class="status-onschedule">✅ DONE</span>`;
    else badge = `<span class="badge-status">${escapeHtml(o.status)}</span>`;
    const variantLabel = o.variant_name ? ` <span style="color:#FCD34D;">[${escapeHtml(o.variant_name)}]</span>` : '';
    const tr = document.createElement('tr');
    tr.className = 'row-clickable';
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(o.order_number)}</strong></td>
      <td>${escapeHtml(o.po_number) || '-'}</td>
      <td>${escapeHtml(o.product_name) || '-'}${variantLabel}</td>
      <td>${escapeHtml(o.model_type) || '-'}</td>
      <td>${o.qty_production || 0}</td>
      <td>${o.production_date || '-'}</td>
      <td>${escapeHtml(o.prepared_by) || '-'}</td>
      <td>${badge}</td>
      <td>
        <button class="btn-primary" onclick="event.stopPropagation(); viewOrderDetail('${o.order_id}')"><i class="fas fa-eye"></i> Detail</button>
        <button class="btn-success" onclick="event.stopPropagation(); printPerintahProduksi('${o.order_id}')"><i class="fas fa-print"></i> Print</button>
        <button class="btn-primary" onclick="event.stopPropagation(); requestLv2ForOrder('${o.order_id}')" title="Kirim permintaan bahan baku Lv2 ke gudang sesuai No PO"><i class="fas fa-paper-plane"></i> Minta Lv2</button>
        <button class="btn-warning" onclick="event.stopPropagation(); openParafModal('${o.order_id}')"><i class="fas fa-signature"></i> Paraf Gudang</button>
        <button class="btn-danger" onclick="event.stopPropagation(); deleteProductionOrder('${o.order_id}')"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function _openCreatePerintahProduksiOrig() {
  if (!requireAccess()) return;
  const panel = document.getElementById('panelCreatePerintahProduksi');
  if (!panel) return;
  panel.style.display = 'block';
  document.getElementById('panelDetailPerintahProduksi').style.display = 'none';

  ['poOrderPoNumber','poOrderPoDate','poOrderPreparedBy','poOrderApprovedBy','poOrderAcknowledgedBy','poOrderNotes','poOrderProductId','poOrderNumber'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  document.getElementById('poOrderDate').value = new Date().toISOString().split('T')[0];

  orderVariantRows = [{ name: '', qty: 0 }];
  renderVariantRows();

  await fetchPRPList();
  const { data: existing } = await sb.from('production_order').select('prp_id');
  const usedPrpIds = new Set((existing || []).map(x => String(x.prp_id)));

  const sel = document.getElementById('poOrderPrpSelect');
  sel.innerHTML = '<option value="">-- Pilih PRP --</option>';
  cachePRPList.forEach(p => {
    if (usedPrpIds.has(String(p.prp_id))) return;
    if (p.status !== 'ISSUED' && p.status !== 'IN_PROGRESS' && p.status !== 'DONE') return;
    const label = `${p.prp_code || p.prp_id} · ${p.product_name} · ${p.target_sets} sets`;
    sel.appendChild(new Option(label, p.prp_id));
  });
}

function closeCreatePerintahProduksi() { document.getElementById('panelCreatePerintahProduksi').style.display = 'none'; }

function renderVariantRows() {
  const container = document.getElementById('poVariantRows');
  if (!container) return;
  container.innerHTML = '';
  orderVariantRows.forEach((v, idx) => {
    const row = document.createElement('div');
    row.className = 'variant-row';
    row.innerHTML = `
      <div class="input-group" style="margin:0;">
        ${idx === 0 ? '<label>NAMA VARIAN (opsional, mis. CF1/CF2)</label>' : '<label>&nbsp;</label>'}
        <input type="text" value="${escapeHtml(v.name)}" placeholder="mis. CF1 (kosongkan jika tidak ada varian)" oninput="updateVariantRow(${idx}, 'name', this.value)" />
      </div>
      <div class="input-group" style="margin:0;">
        ${idx === 0 ? '<label>QTY</label>' : '<label>&nbsp;</label>'}
        <input type="number" min="1" value="${v.qty || ''}" oninput="updateVariantRow(${idx}, 'qty', parseInt(this.value) || 0)" />
      </div>
      <button type="button" class="btn-danger" style="height:38px;" onclick="removeVariantRow(${idx})" ${orderVariantRows.length <= 1 ? 'disabled' : ''}><i class="fas fa-times"></i></button>
    `;
    container.appendChild(row);
  });
  const total = orderVariantRows.reduce((s, v) => s + (parseInt(v.qty) || 0), 0);
  const totalEl = document.getElementById('poVariantTotal');
  if (totalEl) totalEl.textContent = `${total} unit`;
}

function updateVariantRow(idx, field, val) {
  if (!orderVariantRows[idx]) return;
  orderVariantRows[idx][field] = val;
  if (field === 'qty') {
    const total = orderVariantRows.reduce((s, v) => s + (parseInt(v.qty) || 0), 0);
    const totalEl = document.getElementById('poVariantTotal');
    if (totalEl) totalEl.textContent = `${total} unit`;
  }
}
function addVariantRow() { if (!requireAccess()) return; orderVariantRows.push({ name: '', qty: 0 }); renderVariantRows(); }
function removeVariantRow(idx) { if (!requireAccess()) return; if (orderVariantRows.length <= 1) return; orderVariantRows.splice(idx, 1); renderVariantRows(); }

async function _onPrpSelectedForOrderOrig() {
  const prpId = document.getElementById('poOrderPrpSelect').value;
  if (!prpId) return;
  const prp = cachePRPList.find(p => String(p.prp_id) === String(prpId) || String(p.prp_code) === String(prpId));
  if (!prp) return;

  let productId = prp.product_id;
  if (!productId) {
    const pName = String(prp.product_name || '').trim().toUpperCase();
    const match = (masterProductList || []).find(m => String(m.PRODUCT_NAME || '').trim().toUpperCase() === pName);
    productId = match ? match.PRODUCT_ID : '';
  }
  document.getElementById('poOrderProductId').value = productId;

  orderVariantRows = [{ name: '', qty: prp.target_qty || prp.target_sets || 0 }];
  renderVariantRows();

  if (productId) {
    const num = await generateOrderNumber(productId);
    document.getElementById('poOrderNumber').value = num;
  } else {
    document.getElementById('poOrderNumber').value = '(product_id tidak ditemukan)';
  }
}

function isPrpCode(value) {
  return /^PRP-/i.test(String(value || '').trim());
}

async function resolveProductionPrp(reference) {
  const ref = String(reference || '').trim();
  if (!ref) return null;

  const cached = cachePRPList.find(item =>
    (String(item.prp_id || '').trim() === ref || String(item.prp_code || '').trim() === ref)
  );
  if (cached) return cached;

  const { data: byId, error: idError } = await sb.from('production_prp')
    .select('*').eq('prp_id', ref).limit(1).maybeSingle();
  if (idError) throw new Error(`Gagal mencari PRP ${ref}: ${idError.message}`);
  if (byId) return byId;

  const { data: byCode, error: codeError } = await sb.from('production_prp')
    .select('*').eq('prp_code', ref).limit(1).maybeSingle();
  if (codeError) throw new Error(`Gagal mencari PRP ${ref}: ${codeError.message}`);
  return byCode || null;
}

async function resolvePrpRequestId(prp) {
  const reqId = String(prp.req_id || '').trim();
  if (reqId && !isPrpCode(reqId) && reqId !== String(prp.prp_code || '').trim()) return reqId;

  if (!prp.request_group_no) {
    if (!reqId) return null;
    throw new Error(`REQ pada PRP ${prp.prp_code || prp.prp_id} tidak valid ("${reqId}") dan grup permintaan material tidak tersedia untuk memperbaikinya.`);
  }

  const { data, error } = await sb.from('production_material_request')
    .select('req_id')
    .eq('request_group_no', prp.request_group_no)
    .not('req_id', 'is', null)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Gagal mencari REQ untuk PRP ${prp.prp_code || prp.prp_id}: ${error.message}`);

  const resolvedReqId = String(data?.req_id || '').trim();
  if (!resolvedReqId || isPrpCode(resolvedReqId)) {
    throw new Error(`REQ untuk PRP ${prp.prp_code || prp.prp_id} tidak ditemukan atau masih berisi kode PRP.`);
  }
  return resolvedReqId;
}

async function _saveProductionOrderOrig() {
  if (!requireAccess()) return;
  const prpId = document.getElementById('poOrderPrpSelect').value;
  const productId = document.getElementById('poOrderProductId').value.trim();
  const preparedBy = document.getElementById('poOrderPreparedBy').value.trim();
  const approvedBy = document.getElementById('poOrderApprovedBy').value.trim();
  const ackBy = document.getElementById('poOrderAcknowledgedBy').value.trim();

  if (!prpId) { showMessage('Pilih PRP dulu!', 'error'); return; }
  if (!productId) { showMessage('PRODUCT_ID tidak ditemukan.', 'error'); return; }
  if (!preparedBy) { showMessage('Nama Manager Produksi wajib diisi!', 'error'); return; }
  const variants = orderVariantRows.filter(v => (parseInt(v.qty) || 0) > 0);
  if (variants.length === 0) { showMessage('Minimal 1 varian dengan QTY > 0!', 'error'); return; }

  const poNumber = document.getElementById('poOrderPoNumber').value.trim() || null;
  const poDate = document.getElementById('poOrderPoDate').value || null;
  const prodDate = document.getElementById('poOrderDate').value || null;
  const notes = document.getElementById('poOrderNotes').value.trim() || null;

  showLoading();
  try {
    const prp = await resolveProductionPrp(prpId);
    if (!prp) throw new Error(`PRP ${prpId} tidak ditemukan.`);
    const reqId = await resolvePrpRequestId(prp);
    const createdNumbers = [];
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      const orderNumber = await getOrderNumberForVariant(productId, i === 0);
      const payload = {
        order_number: orderNumber, req_id: reqId, prp_id: prp.prp_id,
        po_number: poNumber, po_date: poDate, product_id: productId,
        product_name: prp.product_name || '-', model_type: prp.model_type || '-',
        variant_name: v.name ? String(v.name).trim().toUpperCase() : null,
        qty_production: parseInt(v.qty), production_date: prodDate,
        prepared_by: preparedBy, approved_by: approvedBy || null,
        acknowledged_by: ackBy || null, status: 'ISSUED', notes: notes,
        created_by: currentSession.username || 'PRODUCTION_MANAGER'
      };
      const ins = await sb.from('production_order').insert(payload).select('order_id').single();
      if (ins.error) throw new Error(ins.error.message);
      await snapshotBOMForOrder(ins.data.order_id, prp.prp_id, payload.qty_production);
      createdNumbers.push(orderNumber);
    }
    showMessage(`✅ ${createdNumbers.length} Perintah Produksi diterbitkan: ${createdNumbers.join(', ')}`);
    closeCreatePerintahProduksi();
    await fetchProductionOrders();
    renderPerintahProduksiList();
    updateGroupBadges();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function snapshotBOMForOrder(orderId, prpId, qtyProduction) {
  const { data: prpDetails, error: pdErr } = await sb.from('production_prp_detail').select('*').eq('prp_id', prpId);
  if (pdErr) throw new Error(pdErr.message);
  const items = [];
  let noUrut = 1;
  for (const d of (prpDetails || [])) {
    items.push({ order_id: orderId, no_urut: noUrut++, kode_stok: d.l2_item_code || '-', nama_komponen: d.l2_item_name || '-', satuan: 'Set', jumlah: qtyProduction, parent_code: null, level: 1, is_sub_item: false });
    const { data: comps } = await sb.from('master_bom_detail').select('*').eq('bom_id', d.bom_id).not('component_item_code', 'is', null).neq('component_item_code', '');
    (comps || []).forEach(c => {
      const code = String(c.component_item_code || '').trim();
      if (!code || code === '-') return;
      items.push({ order_id: orderId, no_urut: noUrut++, kode_stok: c.component_item_code, nama_komponen: '+ ' + (c.component_item_name || ''), satuan: c.unit || 'Pcs', jumlah: null, parent_code: d.l2_item_code || null, level: 2, is_sub_item: true });
    });
  }
  if (items.length === 0) throw new Error('Tidak ada BOM item yang bisa di-snapshot.');
  const ins = await sb.from('production_order_items').insert(items);
  if (ins.error) throw new Error(ins.error.message);
}

async function viewOrderDetail(orderId) {
  currentViewOrderId = orderId;
  document.getElementById('panelCreatePerintahProduksi').style.display = 'none';
  const panel = document.getElementById('panelDetailPerintahProduksi');
  panel.style.display = 'block';
  const o = cacheProductionOrders.find(x => String(x.order_id) === String(orderId));
  if (!o) return;

  const { data: items } = await sb.from('production_order_items').select('*').eq('order_id', orderId).order('no_urut', { ascending: true });
  cacheOrderItems[orderId] = items || [];

  document.getElementById('poDetailHeader').innerHTML = `<i class="fas fa-file-invoice"></i> Perintah Produksi: <span style="color:#FCD34D;">${escapeHtml(o.order_number)}</span>`;
  const variantInfo = o.variant_name ? `<div class="input-group"><label>VARIAN</label><input type="text" readonly value="${escapeHtml(o.variant_name)}" /></div>` : '';

  document.getElementById('poDetailInfo').innerHTML = `
    <div class="grid-pro">
      <div class="input-group"><label>NO PO</label><input type="text" readonly value="${escapeHtml(o.po_number) || '-'}" /></div>
      <div class="input-group"><label>TANGGAL PO</label><input type="text" readonly value="${o.po_date || '-'}" /></div>
      <div class="input-group"><label>NAMA PRODUK</label><input type="text" readonly value="${escapeHtml(o.product_name) || '-'}" /></div>
      <div class="input-group"><label>MODEL / TYPE</label><input type="text" readonly value="${escapeHtml(o.model_type) || '-'}" /></div>
      ${variantInfo}
      <div class="input-group"><label>JUMLAH PRODUKSI</label><input type="text" readonly value="${o.qty_production} Unit" /></div>
      <div class="input-group"><label>TANGGAL PRODUKSI</label><input type="text" readonly value="${o.production_date || '-'}" /></div>
      <div class="input-group"><label>DIBUAT OLEH</label><input type="text" readonly value="${escapeHtml(o.prepared_by) || '-'}" /></div>
      <div class="input-group"><label>DISETUJUI OLEH</label><input type="text" readonly value="${escapeHtml(o.approved_by) || '-'}" /></div>
      <div class="input-group"><label>MENGETAHUI</label><input type="text" readonly value="${escapeHtml(o.acknowledged_by) || '-'}" /></div>
      <div class="input-group"><label>STATUS</label><input type="text" readonly value="${escapeHtml(o.status)}" /></div>
    </div>
  `;
  document.getElementById('poDetailItemsBody').innerHTML = (items || []).map(it => `
    <tr${it.is_sub_item ? ' style="background:rgba(30,58,138,0.08);"' : ''}>
      <td style="text-align:center;">${it.no_urut}</td>
      <td style="font-family:monospace;color:${it.is_sub_item ? '#93C5FD' : '#FCD34D'};${it.is_sub_item ? 'padding-left:24px;' : 'font-weight:bold;'}">${escapeHtml(it.kode_stok) || '-'}</td>
      <td>${escapeHtml(it.nama_komponen) || '-'}</td>
      <td style="text-align:center;">${it.is_sub_item ? '' : (escapeHtml(it.satuan) || '')}</td>
      <td style="text-align:center;">${it.is_sub_item ? '' : (it.jumlah || '')}</td>
      <td style="text-align:center;color:#6EE7B7;font-weight:600;">${escapeHtml(it.received_paraf) || '-'}</td>
    </tr>
  `).join('');
}

async function openParafModal(orderId) {
  if (!requireAccess()) return;
  currentParafOrderId = orderId;
  const o = cacheProductionOrders.find(x => String(x.order_id) === String(orderId));
  const { data: items } = await sb.from('production_order_items').select('*').eq('order_id', orderId).order('no_urut', { ascending: true });
  const topItems = (items || []).filter(i => !i.is_sub_item);
  document.getElementById('parafModalTitle').textContent = `Paraf Gudang — ${o ? o.order_number : ''}`;
  document.getElementById('parafModalBody').innerHTML = topItems.map(it => `
    <tr>
      <td style="text-align:center;">${it.no_urut}</td>
      <td style="font-family:monospace;color:#FCD34D;">${escapeHtml(it.kode_stok)}</td>
      <td>${escapeHtml(it.nama_komponen)}</td>
      <td style="text-align:center;"><input type="text" data-item="${it.item_id}" value="${escapeHtml(it.received_paraf) || ''}" placeholder="Nama/Paraf" style="padding:4px 6px;font-size:0.75rem;width:130px;" /></td>
    </tr>
  `).join('');
  document.getElementById('parafModal').style.display = 'flex';
}

function closeParafModal() { document.getElementById('parafModal').style.display = 'none'; currentParafOrderId = null; }

async function saveParafGudang() {
  if (!requireAccess()) return;
  if (!currentParafOrderId) return;
  const inputs = document.querySelectorAll('#parafModalBody input[data-item]');
  showLoading();
  try {
    const now = new Date().toISOString();
    for (const inp of inputs) {
      const itemId = inp.getAttribute('data-item');
      const paraf = inp.value.trim();
      if (!paraf) continue;
      const upd = await sb.from('production_order_items').update({ received_paraf: paraf, received_by: paraf, received_at: now }).eq('item_id', itemId);
      if (upd.error) throw new Error(upd.error.message);
    }
    showMessage('✅ Paraf gudang tersimpan.');
    closeParafModal();
    if (currentViewOrderId) viewOrderDetail(currentViewOrderId);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function deleteProductionOrder(orderId) {
  if (!requireAccess()) return;
  const order = cacheProductionOrders.find(o => String(o.order_id) === String(orderId));
  if (!order) { showMessage('Perintah Produksi tidak ditemukan.', 'error'); return; }

  try {
    const { data: sns } = await sb.from('production_serial_number').select('sn_id').eq('req_id', order.req_id).limit(1);
    if (sns && sns.length > 0) {
      showMessage(`❌ Work Order ${order.order_number} sudah ada Serial Number yang dirakit. Tidak bisa dihapus. Batalkan (CANCEL) saja untuk preserve history.`, 'error');
      return;
    }
  } catch (e) { console.warn('[deleteProductionOrder] cek SN error:', e); }

  if (order.status !== 'ISSUED') {
    showMessage(`❌ Hanya Work Order berstatus ISSUED yang bisa dihapus. Status sekarang: ${order.status}.`, 'error');
    return;
  }

  if (!confirm(`Hapus Perintah Produksi ${order.order_number}? Data tidak bisa dikembalikan.`)) return;

  showLoading();
  try {
    await sb.from('production_order_items').delete().eq('order_id', orderId);
    const del = await sb.from('production_order').delete().eq('order_id', orderId);
    if (del.error) throw new Error(del.error.message);
    showMessage('Perintah Produksi terhapus!');
    if (currentViewOrderId === orderId) { document.getElementById('panelDetailPerintahProduksi').style.display = 'none'; currentViewOrderId = null; }
    await fetchProductionOrders();
    renderPerintahProduksiList();
    updateGroupBadges();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

async function editProductionRequestCode(reqId) {
  if (!requireAccess()) return;
  const request = productionRequests.find(item => String(item.REQ_ID).trim() === String(reqId).trim());
  if (!request) { showMessage('Request Production tidak ditemukan.', 'error'); return; }

  const nextCodeInput = prompt('Masukkan PRD CODE yang baru:', request.REQ_ID);
  if (nextCodeInput === null) return;
  const nextCode = nextCodeInput.trim();
  if (!/^PRD \d{3} \d{4}\/\d{3}$/.test(nextCode)) {
    showMessage('Format PRD CODE harus seperti PRD 019 2026/002.', 'error');
    return;
  }
  if (nextCode === request.REQ_ID) return;

  showLoading();
  try {
    const { data: duplicate, error: duplicateError } = await sb.from('production_request')
      .select('req_id').eq('req_id', nextCode).limit(1);
    if (duplicateError) throw new Error(duplicateError.message);
    if (duplicate && duplicate.length > 0) {
      throw new Error(`PRD CODE "${nextCode}" sudah digunakan.`);
    }

    if (!confirm(`Ubah PRD CODE "${request.REQ_ID}" menjadi "${nextCode}"?`)) return;

    const { data: updatedRequest, error: updateError } = await sb.from('production_request')
      .update({ req_id: nextCode })
      .eq('req_id', request.REQ_ID)
      .select('req_id')
      .single();
    if (updateError) throw new Error(updateError.message);
    if (!updatedRequest) throw new Error('Request Production tidak berhasil diperbarui.');

    const wasSelected = String(selectedDashboardReqId || '').trim() === String(request.REQ_ID).trim();
    if (wasSelected) selectedDashboardReqId = nextCode;
    showMessage(`PRD CODE berhasil diubah menjadi ${nextCode}.`);
    await loadAllProductionData();
    if (wasSelected) loadDashboardDetailBox(nextCode);
  } catch (e) {
    showMessage(e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function printPerintahProduksi(orderId) {
  const o = cacheProductionOrders.find(x => String(x.order_id) === String(orderId));
  if (!o) return;
  const { data: items } = await sb.from('production_order_items').select('*').eq('order_id', orderId).order('no_urut', { ascending: true });
  const rows = items || [];

  const rowsHtml = rows.map(it => `
    <tr class="${it.is_sub_item ? 'sub' : 'main'}">
      <td class="col-no">${it.no_urut}</td>
      <td class="col-kode">${escapeHtml(it.kode_stok) || ''}</td>
      <td class="col-nama" ${it.is_sub_item ? 'style="padding-left:26px;color:#1a3a6e;"' : ''}>${escapeHtml(it.nama_komponen) || ''}</td>
      <td class="col-sat">${it.is_sub_item ? '' : (escapeHtml(it.satuan) || '')}</td>
      <td class="col-jml">${it.is_sub_item ? '' : (it.jumlah || '')}</td>
      <td class="col-par">${escapeHtml(it.received_paraf) || ''}</td>
    </tr>
  `).join('');

  const qtyDisplay = o.variant_name ? `${o.qty_production} Unit (${escapeHtml(o.variant_name)})` : `${o.qty_production} Unit`;

  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${escapeHtml(o.order_number)}</title>
    <style>
      @page { size: A4 portrait; margin: 10mm 12mm; }
      * { box-sizing: border-box; }
      body { font-family: Arial, sans-serif; font-size: 10px; color: #000; margin: 0; }
      .kop { position: relative; text-align: center; border-bottom: 2px solid #1a3a6e; padding: 0 0 6px 0; margin-bottom: 10px; min-height: 60px; }
      .kop-logo { position: absolute; left: 0; top: 0; bottom: 6px; display: flex; align-items: center; }
      .kop-logo img { height: 55px; width: auto; max-width: 80px; display: block; }
      .kop-text { padding: 0 85px; }
      .kop h1 { font-size: 13px; margin: 0 0 2px 0; color: #1a3a6e; }
      .kop p { font-size: 9px; margin: 1px 0; line-height: 1.3; }
      .judul { text-align: center; font-size: 15px; font-weight: bold; text-decoration: underline; margin: 10px 0; letter-spacing: 1px; }
      .info { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 20px; font-size: 10px; margin-bottom: 10px; }
      .info div { padding: 2px 0; }
      .info strong { display: inline-block; width: 130px; }
      table.bom { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
      table.bom th, table.bom td { border: 1px solid #333; padding: 4px 5px; font-size: 9px; }
      table.bom th { background: #dbe4f0; font-weight: bold; text-align: center; }
      .col-no { width: 28px; text-align: center; } .col-kode { width: 100px; font-family: 'Courier New', monospace; }
      .col-sat { width: 45px; text-align: center; } .col-jml { width: 45px; text-align: center; } .col-par { width: 80px; text-align: center; }
      tr.main td { font-weight: bold; } tr.sub td { font-size: 8.5px; color: #1a3a6e; }
      .ttd { display: flex; justify-content: space-around; margin-top: 30px; font-size: 10px; gap: 20px; }
      .ttd-box { text-align: center; flex: 1; }
      .ttd-title { margin-bottom: 55px; }
      .ttd-role { font-size: 8.5px; color: #333; font-style: italic; margin-bottom: 3px; }
      .ttd-line { display: inline-block; width: 140px; border-top: 1px solid #000; padding-top: 3px; min-height: 14px; }
    </style></head>
    <body>
      <div class="kop">
        <div class="kop-logo">
          <img src="logo-nab.png" alt="NAB" onerror="this.style.display='none'" />
        </div>
        <div class="kop-text">
          <h1>PT. NUSANTARA ALKESINDO BERDIKARI</h1>
          <p>Komplek Pergudangan Daan Mogot Arcadia Blok G22 No.11</p>
          <p>Jl. Daan Mogot Raya KM. 21, Kel. Batu Ceper, Kec. Batu Ceper, Kota Tangerang, Provinsi Banten - 15122, INDONESIA</p>
          <p>Cust. Service: 0812 1999 3301; Training Center: 0812 1999 3302 · Telp: (021) 3895 9090</p>
          <p>E-mail Address: nabcsc@gmail.com</p>
        </div>
      </div>
      <div class="judul">PERINTAH PRODUKSI</div>
      <div class="info">
        <div><strong>No PO</strong>: ${escapeHtml(o.po_number) || '-'}</div>
        <div><strong>Tanggal PO</strong>: ${o.po_date || '-'}</div>
        <div><strong>Kode Produksi</strong>: <span style="color:#b8860b;font-weight:bold;">${escapeHtml(o.order_number)}</span></div>
        <div><strong>Nama Produk</strong>: ${escapeHtml(o.product_name) || '-'}</div>
        <div><strong>Model / Type</strong>: ${escapeHtml(o.model_type) || '-'}</div>
        <div><strong>Jumlah Produksi</strong>: ${qtyDisplay}</div>
        <div><strong>Tanggal Produksi</strong>: ${o.production_date || '-'}</div>
      </div>
      <table class="bom"><thead><tr><th class="col-no">NO</th><th class="col-kode">KODE STOK</th><th class="col-nama">NAMA KOMPONEN</th><th class="col-sat">SATUAN</th><th class="col-jml">JUMLAH</th><th class="col-par">TERIMA (PARAF)</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div class="ttd">
        <div class="ttd-box"><div class="ttd-title">Mengetahui</div><div class="ttd-role">Penanggung Jawab Teknis</div><div class="ttd-line">&nbsp;</div></div>
        <div class="ttd-box"><div class="ttd-title">Disetujui Oleh</div><div class="ttd-role">Operasional Manager</div><div class="ttd-line">&nbsp;</div></div>
        <div class="ttd-box"><div class="ttd-title">Dibuat Oleh</div><div class="ttd-role">Manager Produksi</div><div class="ttd-line">&nbsp;</div></div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;
  const w = window.open('', '_blank', 'width=1000,height=850');
  w.document.open(); w.document.write(html); w.document.close();
}

const PM_S12_DPB_ITEMS = [
  { code: 'N-NABS1201', name: 'Front shell with LCD and inner boards', unit: '1 Set' },
  { code: 'N-NABS1202', name: 'Power Supply Board + Connector Cable', unit: '1 Set' },
  { code: 'N-NABS1203', name: 'Light Indicator', unit: '1 Pcs' },
  { code: 'N-NABS1204', name: 'Speaker', unit: '1 Pcs' },
  { code: 'N-NABS1205', name: 'Multiparameter Connector', unit: '1 Set' },
  { code: 'N-NABS1206', name: 'Recorder + Casing', unit: '1 Set' },
  { code: 'N-NABS1207', name: 'Back Shell Assembly', unit: '1 Set' },
  { code: 'N-BATRYS12', name: 'Battery', unit: '1 Pcs' },
  { code: 'N-PWERCORD', name: 'Power cord', unit: '1 Pcs' },
  { code: 'N-BAUTSTS12', name: 'Baut set', unit: '1 Set' },
  { code: 'N-LABELSS12', name: 'Labeling Set', unit: '1 Set' },
  { code: 'N-BOXS12200', name: 'Box Kemasan', unit: '1 Pcs' },
  { code: 'N-PEFOMS12', name: 'PE Foam', unit: '1 Set' },
  { code: 'N-PLSTKKMAS', name: 'Plastik', unit: '1 Pcs' },
  { code: 'N-251000009', name: 'Recording Paper', unit: '1 Pcs' }
];

const ECG_E65_DPB_ITEMS = [
  { code: 'N-NABE6501', name: 'Front Shell with LCD', unit: '1 Set' },
  { code: 'N-NABE6502', name: 'Power Supply Board', unit: '1 Set' },
  { code: 'N-NABE6503', name: 'Speaker', unit: '1 Pcs' },
  { code: 'N-NABE6504', name: 'Mainboard', unit: '1 Pcs' },
  { code: 'N-NABE6505', name: 'ECG board', unit: '1 Set' },
  { code: 'N-NABE6506', name: 'Backshell', unit: '1 Set' },
  { code: 'N-BATRYE65', name: 'Battery', unit: '1 Pcs' },
  { code: 'N-251000009', name: 'Recording Paper', unit: '1 Pcs' },
  { code: 'N-111000006', name: 'Power Cord', unit: '1 Pcs' },
  { code: 'N-BAUTSTE65', name: 'Baut Set', unit: '1 Set' },
  { code: 'N-LABELSE65', name: 'Labeling Set', unit: '1 Set' },
  { code: 'N-BOXE65200', name: 'Box Kemasan', unit: '1 Set' },
  { code: 'N-PEFOME65', name: 'PE Foam', unit: '1 Set' },
  { code: 'N-PLSTKKMAS', name: 'Plastik', unit: '1 Pcs' }
];

const WBP_302_DPB_ITEMS = [
  { code: 'N-NABWBP30201', name: 'Front Shell', unit: '1 Set' },
  { code: 'N-NABWBP30202', name: 'Back Shell', unit: '1 Set' },
  { code: 'N-NABWBP30203', name: 'Pump with Mainboard', unit: '1 Set' },
  { code: 'N-NABWBP30204', name: 'LCD Screen', unit: '1 Pcs' },
  { code: 'N-NABWBP30205', name: 'Cuff', unit: '1 Pcs' },
  { code: 'N-BAUTSTWBP', name: 'Baut Set', unit: '1 Set' },
  { code: 'N-LABELSWBP', name: 'Labeling Set', unit: '1 Set' },
  { code: 'N-BOXWBP200', name: 'Box Kemasan', unit: '1 Pcs' },
  { code: 'N-PEFOMWBP', name: 'PE Foam', unit: '1 Set' },
  { code: 'N-PLSTKKMAS', name: 'Plastik', unit: '1 Pcs' }
];

const PM_P15_DPB_ITEMS = [
  { code: 'N-NABP1501', name: 'Front shell with LCD', unit: '1 Set' },
  { code: 'N-NABP1502', name: 'Mainboard with Structure', unit: '1 Set' },
  { code: 'N-NABP1503', name: 'Power Supply Board + Cable Connector', unit: '1 Set' },
  { code: 'N-NABP1504', name: 'AC Connector', unit: '1 Pcs' },
  { code: 'N-NABP1505', name: 'Back Shell', unit: '1 Set' },
  { code: 'N-NABP1506', name: 'Modular Rack Assembly', unit: '1 Set' },
  { code: 'N-NABP1507', name: 'Machine Base Assembly', unit: '1 Pcs' },
  { code: 'N-NABP1508', name: 'P1 module (P1-06)', unit: '1 Pcs' },
  { code: 'N-NABP1509', name: 'Recorder with Cable', unit: '1 Pcs' },
  { code: 'N-BATTRYP15', name: 'Battery with Connector', unit: '1 Set' },
  { code: 'N-PWERCORD', name: 'Power cord', unit: '1 Pcs' },
  { code: 'N-BAUTSTP15', name: 'Baut Set', unit: '1 Set' },
  { code: 'N-LABELSP15', name: 'Labeling Set', unit: '1 Set' },
  { code: 'N-BOXP15200', name: 'Box Kemasan', unit: '1 Set' },
  { code: 'N-PEFOMP15', name: 'PE Foam', unit: '1 Set' },
  { code: 'N-PLSTKKMAS', name: 'Plastik', unit: '1 Set' }
];

const IP_S500_DPB_ITEMS = [
  { code: 'N-NABS50001', name: 'Top Casing', unit: '1 Pcs' },
  { code: 'N-NABS50002', name: 'Motor Module with LCD', unit: '1 Pcs' },
  { code: 'N-NABS50003', name: 'Backshell with Mainboard Assembly', unit: '1 Set' },
  { code: 'N-NABS50004', name: 'Power Supply Board + Case', unit: '1 Set' },
  { code: 'N-NABS50005', name: 'Battery', unit: '1 Pcs' },
  { code: 'N-NABS50007', name: 'Fixer', unit: '1 Pcs' },
  { code: 'N-PWERCORD', name: 'Power Cord', unit: '1 Pcs' },
  { code: 'N-BAUTSS500', name: 'Baut Set', unit: '1 Set' },
  { code: 'N-LABELS500', name: 'Labeling Set', unit: '1 Pcs' },
  { code: 'N-PEFMS300', name: 'PE Foam', unit: '1 Pcs' },
  { code: 'N-PLSTKKMAS', name: 'Plastik', unit: '1 Pcs' },
  { code: 'N-BXS500200', name: 'Box Kemas', unit: '1 Pcs' },
  { code: 'N-NABS50006', name: 'Handle', unit: '1 Pcs' }
];

function isPmS12ProductionOrder(order) {
  const model = String(order?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return model === 'PM S12' || model === 'S12';
}

function isEcgE65ProductionOrder(order) {
  const model = String(order?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return model === 'ECG E65' || model === 'E65';
}

function isWbp302ProductionOrder(order) {
  const model = String(order?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return model === 'WBP 302' || model === 'WBP302';
}

function isPmP15ProductionOrder(order) {
  const model = String(order?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return model === 'PM P15' || model === 'P15' || model === 'PM 15';
}

function isIpS500ProductionOrder(order) {
  const model = String(order?.model_type || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return model === 'IP S500' || model === 'S500' || model === 'IP S500 ADT' || model === 'S500 ADT';
}

async function printDaftarPermintaanBarangProduksiPmS12(orderId, targetWindow = null) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (!isPmS12ProductionOrder(order)) return false;

  const { data: requests, error } = await sb.from('production_material_request')
    .select('l1_item_code, qty_requested')
    .eq('req_type', 'LV2')
    .eq('order_id', String(orderId));
  if (error) throw new Error(error.message);

  const requestQtyByCode = new Map();
  (requests || []).forEach(r => {
    const code = String(r.l1_item_code || '').trim().toUpperCase();
    const qty = Number(r.qty_requested) || 0;
    if (!code || qty <= 0) return;
    requestQtyByCode.set(code, (requestQtyByCode.get(code) || 0) + qty);
  });

  const productionQty = Number(order.qty_production) || 0;
  const rowsHtml = PM_S12_DPB_ITEMS.map((item, index) => {
    const qty = requestQtyByCode.get(item.code) || productionQty;
    return `<tr>
      <td class="col-no">${index + 1}</td>
      <td class="col-code">${escapeHtml(item.code)}</td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td class="col-unit">${escapeHtml(item.unit)}</td>
      <td class="col-qty">${qty}</td>
      <td class="col-received"></td>
    </tr>`;
  }).join('');

  const logoUrl = new URL('logo-nab.png', window.location.href).href;
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Arial, sans-serif; font-size: 10pt; color: #000; }
      .sheet { width: 210mm; min-height: 297mm; padding: 14mm 15mm 12mm 15mm; position: relative; }
      .nab-logo { position: absolute; top: 12mm; right: 15mm; width: 19mm; height: auto; }
      .title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 7mm 0; }
      .info { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
      .info td { padding: 2px 0; font-size: 10pt; }
      .info td:first-child { width: 38mm; font-weight: bold; }
      table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.items th, table.items td { border: 1px solid #000; padding: 4px 5px; vertical-align: middle; }
      table.items th { text-align: center; font-weight: bold; }
      table.items td { height: 7mm; }
      .col-no { width: 15mm; text-align: center; }
      .col-code { width: 48mm; font-family: 'Courier New', monospace; }
      .col-name { width: 56mm; }
      .col-unit { width: 20mm; text-align: center; }
      .col-qty { width: 20mm; text-align: center; }
      .col-received { width: 18mm; }
      .signature { position: relative; height: 40mm; margin-top: 18mm; text-align: center; }
      .signature-box { position: absolute; top: 0; width: 65mm; }
      .signature-left { left: 55mm; }
      .signature-right { left: 127mm; }
      .signature-title { margin-bottom: 24mm; }
      .signature-role { margin-bottom: 3mm; }
      .signature-line { border-top: 1px solid #000; padding-top: 2px; }
      .footer-code { position: absolute; left: 15mm; bottom: 8mm; font-size: 8pt; }
      @media print {
        body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }
    </style></head>
    <body>
      <div class="sheet">
        <img class="nab-logo" src="${logoUrl}" alt="NAB" onerror="this.style.display='none'" />
        <div class="title">DAFTAR PERMINTAAN BARANG PRODUKSI</div>
        <table class="info">
          <tr><td>Nama Produk</td><td>: NAB PATIENT MONITOR</td></tr>
          <tr><td>Model/Type</td><td>: NAB PM S12</td></tr>
          <tr><td>Kode Produksi</td><td>: ${escapeHtml(order.order_number || '-')}</td></tr>
          <tr><td>Jumlah Produksi</td><td>: ${productionQty} Unit</td></tr>
        </table>
        <table class="items">
          <thead><tr>
            <th class="col-no">NO</th>
            <th class="col-code">KODE STOK</th>
            <th class="col-name">NAMA KOMPONEN</th>
            <th class="col-unit">SATUAN</th>
            <th class="col-qty">JUMLAH</th>
            <th class="col-received">TERIMA<br>(PARAF)</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="signature">
          <div class="signature-box signature-left">
            <div class="signature-title">Disetujui Oleh</div>
            <div class="signature-role">Operasional Manager</div>
            <div class="signature-line">&nbsp;</div>
          </div>
          <div class="signature-box signature-right">
            <div class="signature-title">Dibuat Oleh</div>
            <div class="signature-role">Manager Produksi</div>
            <div class="signature-line">&nbsp;</div>
          </div>
        </div>
        <div class="footer-code">NAB/PRD/FR/PBP.00</div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;

  const w = targetWindow || window.open('', '_blank', 'width=1000,height=850');
  if (!w) throw new Error('Popup cetak diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

async function printDaftarPermintaanBarangProduksiEcgE65(orderId, targetWindow = null) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (!isEcgE65ProductionOrder(order)) return false;

  const { data: requests, error } = await sb.from('production_material_request')
    .select('l1_item_code, qty_requested')
    .eq('req_type', 'LV2')
    .eq('order_id', String(orderId));
  if (error) throw new Error(error.message);

  const requestQtyByCode = new Map();
  (requests || []).forEach(r => {
    const code = String(r.l1_item_code || '').trim().toUpperCase();
    const qty = Number(r.qty_requested) || 0;
    if (!code || qty <= 0) return;
    requestQtyByCode.set(code, (requestQtyByCode.get(code) || 0) + qty);
  });

  const productionQty = Number(order.qty_production) || 0;
  const rowsHtml = ECG_E65_DPB_ITEMS.map((item, index) => {
    const qty = requestQtyByCode.get(item.code) || productionQty;
    return `<tr>
      <td class="col-no">${index + 1}</td>
      <td class="col-code">${escapeHtml(item.code)}</td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td class="col-unit">${escapeHtml(item.unit)}</td>
      <td class="col-qty">${qty}</td>
      <td class="col-received"></td>
    </tr>`;
  }).join('');

  const logoUrl = new URL('logo-nab.png', window.location.href).href;
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Arial, sans-serif; font-size: 10pt; color: #000; }
      .sheet { width: 210mm; min-height: 297mm; padding: 14mm 15mm 12mm 15mm; position: relative; }
      .nab-logo { position: absolute; top: 12mm; right: 15mm; width: 19mm; height: auto; }
      .title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 7mm 0; }
      .info { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
      .info td { padding: 2px 0; font-size: 10pt; }
      .info td:first-child { width: 38mm; font-weight: bold; }
      table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.items thead { display: table-header-group; }
      table.items th, table.items td { border: 1px solid #000; padding: 4px 5px; vertical-align: middle; }
      table.items th { text-align: center; font-weight: bold; }
      table.items tr { break-inside: avoid; page-break-inside: avoid; }
      table.items td { height: 7mm; }
      .col-no { width: 15mm; text-align: center; }
      .col-code { width: 48mm; font-family: 'Courier New', monospace; }
      .col-name { width: 56mm; }
      .col-unit { width: 20mm; text-align: center; }
      .col-qty { width: 20mm; text-align: center; }
      .col-received { width: 18mm; }
      .signature { position: relative; height: 40mm; margin-top: 18mm; text-align: center; }
      .signature-box { position: absolute; top: 0; width: 65mm; }
      .signature-left { left: 55mm; }
      .signature-right { left: 127mm; }
      .signature-title { margin-bottom: 24mm; }
      .signature-role { margin-bottom: 3mm; }
      .signature-line { border-top: 1px solid #000; padding-top: 2px; }
      .footer-code { position: absolute; left: 15mm; bottom: 8mm; font-size: 8pt; }
      @media print {
        body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }
    </style></head>
    <body>
      <div class="sheet">
        <img class="nab-logo" src="${logoUrl}" alt="NAB" onerror="this.style.display='none'" />
        <div class="title">DAFTAR PERMINTAAN BARANG PRODUKSI</div>
        <table class="info">
          <tr><td>Nama Produk</td><td>: NAB ELECTROCARDIOGRAPH</td></tr>
          <tr><td>Model/Type</td><td>: NAB ECG E65</td></tr>
          <tr><td>Kode Produksi</td><td>: ${escapeHtml(order.order_number || '-')}</td></tr>
          <tr><td>Jumlah Produksi</td><td>: ${productionQty} Unit</td></tr>
        </table>
        <table class="items">
          <thead><tr>
            <th class="col-no">NO</th>
            <th class="col-code">KODE STOK</th>
            <th class="col-name">NAMA KOMPONEN</th>
            <th class="col-unit">SATUAN</th>
            <th class="col-qty">JUMLAH</th>
            <th class="col-received">TERIMA<br>(PARAF)</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="signature">
          <div class="signature-box signature-left">
            <div class="signature-title">Disetujui Oleh</div>
            <div class="signature-role">Operasional Manager</div>
            <div class="signature-line">&nbsp;</div>
          </div>
          <div class="signature-box signature-right">
            <div class="signature-title">Dibuat Oleh</div>
            <div class="signature-role">Manager Produksi</div>
            <div class="signature-line">&nbsp;</div>
          </div>
        </div>
        <div class="footer-code">NAB/PRD/FR/PBP.00</div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;

  const w = targetWindow || window.open('', '_blank', 'width=1000,height=850');
  if (!w) throw new Error('Popup cetak diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

async function printDaftarPermintaanBarangProduksiWbp302(orderId, targetWindow = null) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (!isWbp302ProductionOrder(order)) return false;

  const { data: requests, error } = await sb.from('production_material_request')
    .select('l1_item_code, qty_requested')
    .eq('req_type', 'LV2')
    .eq('order_id', String(orderId));
  if (error) throw new Error(error.message);

  const requestQtyByCode = new Map();
  (requests || []).forEach(r => {
    const code = String(r.l1_item_code || '').trim().toUpperCase();
    const qty = Number(r.qty_requested) || 0;
    if (!code || qty <= 0) return;
    requestQtyByCode.set(code, (requestQtyByCode.get(code) || 0) + qty);
  });

  const productionQty = Number(order.qty_production) || 0;
  const rowsHtml = WBP_302_DPB_ITEMS.map((item, index) => {
    const qty = requestQtyByCode.get(item.code) || productionQty;
    return `<tr>
      <td class="col-no">${index + 1}</td>
      <td class="col-code">${escapeHtml(item.code)}</td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td class="col-unit">${escapeHtml(item.unit)}</td>
      <td class="col-qty">${qty}</td>
      <td class="col-received"></td>
    </tr>`;
  }).join('');

  const logoUrl = new URL('logo-nab.png', window.location.href).href;
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Arial, sans-serif; font-size: 10pt; color: #000; }
      .sheet { width: 210mm; min-height: 297mm; padding: 14mm 15mm 12mm 15mm; position: relative; }
      .nab-logo { position: absolute; top: 12mm; right: 15mm; width: 19mm; height: auto; }
      .title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 7mm 0; }
      .info { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
      .info td { padding: 2px 0; font-size: 10pt; }
      .info td:first-child { width: 38mm; font-weight: bold; }
      table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.items thead { display: table-header-group; }
      table.items th, table.items td { border: 1px solid #000; padding: 4px 5px; vertical-align: middle; }
      table.items th { text-align: center; font-weight: bold; }
      table.items tr { break-inside: avoid; page-break-inside: avoid; }
      table.items td { height: 7mm; }
      .col-no { width: 15mm; text-align: center; }
      .col-code { width: 48mm; font-family: 'Courier New', monospace; }
      .col-name { width: 56mm; }
      .col-unit { width: 20mm; text-align: center; }
      .col-qty { width: 20mm; text-align: center; }
      .col-received { width: 18mm; }
      .signature { position: relative; height: 40mm; margin-top: 18mm; text-align: center; }
      .signature-box { position: absolute; top: 0; width: 65mm; }
      .signature-left { left: 55mm; }
      .signature-right { left: 127mm; }
      .signature-title { margin-bottom: 24mm; }
      .signature-role { margin-bottom: 3mm; }
      .signature-line { border-top: 1px solid #000; padding-top: 2px; }
      .footer-code { position: absolute; left: 15mm; bottom: 8mm; font-size: 8pt; }
      @media print {
        body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }
    </style></head>
    <body>
      <div class="sheet">
        <img class="nab-logo" src="${logoUrl}" alt="NAB" onerror="this.style.display='none'" />
        <div class="title">DAFTAR PERMINTAAN BARANG PRODUKSI</div>
        <table class="info">
          <tr><td>Nama Produk</td><td>: NAB BLOOD PRESSURE MONITOR</td></tr>
          <tr><td>Model/Type</td><td>: NAB WBP 302</td></tr>
          <tr><td>Kode Produksi</td><td>: ${escapeHtml(order.order_number || '-')}</td></tr>
          <tr><td>Jumlah Produksi</td><td>: ${productionQty} Unit</td></tr>
        </table>
        <table class="items">
          <thead><tr>
            <th class="col-no">NO</th>
            <th class="col-code">KODE STOK</th>
            <th class="col-name">NAMA KOMPONEN</th>
            <th class="col-unit">SATUAN</th>
            <th class="col-qty">JUMLAH</th>
            <th class="col-received">TERIMA<br>(PARAF)</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="signature">
          <div class="signature-box signature-left">
            <div class="signature-title">Disetujui Oleh</div>
            <div class="signature-role">Operasional Manager</div>
            <div class="signature-line">&nbsp;</div>
          </div>
          <div class="signature-box signature-right">
            <div class="signature-title">Dibuat Oleh</div>
            <div class="signature-role">Manager Produksi</div>
            <div class="signature-line">&nbsp;</div>
          </div>
        </div>
        <div class="footer-code">NAB/PRD/FR/PBP.00</div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;

  const w = targetWindow || window.open('', '_blank', 'width=1000,height=850');
  if (!w) throw new Error('Popup cetak diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

async function printDaftarPermintaanBarangProduksiPmP15(orderId, targetWindow = null) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (!isPmP15ProductionOrder(order)) return false;

  const { data: requests, error } = await sb.from('production_material_request')
    .select('l1_item_code, qty_requested')
    .eq('req_type', 'LV2')
    .eq('order_id', String(orderId));
  if (error) throw new Error(error.message);

  const requestQtyByCode = new Map();
  (requests || []).forEach(r => {
    const code = String(r.l1_item_code || '').trim().toUpperCase();
    const qty = Number(r.qty_requested) || 0;
    if (!code || qty <= 0) return;
    requestQtyByCode.set(code, (requestQtyByCode.get(code) || 0) + qty);
  });

  const productionQty = Number(order.qty_production) || 0;
  const rowsHtml = PM_P15_DPB_ITEMS.map((item, index) => {
    const qty = requestQtyByCode.get(item.code) || productionQty;
    return `<tr>
      <td class="col-no">${index + 1}</td>
      <td class="col-code">${escapeHtml(item.code)}</td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td class="col-unit">${escapeHtml(item.unit)}</td>
      <td class="col-qty">${qty}</td>
      <td class="col-received"></td>
    </tr>`;
  }).join('');

  const logoUrl = new URL('logo-nab.png', window.location.href).href;
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Arial, sans-serif; font-size: 10pt; color: #000; }
      .sheet { width: 210mm; min-height: 297mm; padding: 14mm 15mm 12mm 15mm; position: relative; }
      .nab-logo { position: absolute; top: 12mm; right: 15mm; width: 19mm; height: auto; }
      .title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 7mm 0; }
      .info { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
      .info td { padding: 2px 0; font-size: 10pt; }
      .info td:first-child { width: 38mm; font-weight: bold; }
      table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.items thead { display: table-header-group; }
      table.items th, table.items td { border: 1px solid #000; padding: 4px 5px; vertical-align: middle; }
      table.items th { text-align: center; font-weight: bold; }
      table.items tr { break-inside: avoid; page-break-inside: avoid; }
      table.items td { height: 7mm; }
      .col-no { width: 15mm; text-align: center; }
      .col-code { width: 48mm; font-family: 'Courier New', monospace; }
      .col-name { width: 56mm; }
      .col-unit { width: 20mm; text-align: center; }
      .col-qty { width: 20mm; text-align: center; }
      .col-received { width: 18mm; }
      .signature { position: relative; height: 40mm; margin-top: 18mm; text-align: center; }
      .signature-box { position: absolute; top: 0; width: 65mm; }
      .signature-left { left: 55mm; }
      .signature-right { left: 127mm; }
      .signature-title { margin-bottom: 24mm; }
      .signature-role { margin-bottom: 3mm; }
      .signature-line { border-top: 1px solid #000; padding-top: 2px; }
      .footer-code { position: absolute; left: 15mm; bottom: 8mm; font-size: 8pt; }
      @media print {
        body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }
    </style></head>
    <body>
      <div class="sheet">
        <img class="nab-logo" src="${logoUrl}" alt="NAB" onerror="this.style.display='none'" />
        <div class="title">DAFTAR PERMINTAAN BARANG PRODUKSI</div>
        <table class="info">
          <tr><td>Nama Produk</td><td>: NAB PATIENT MONITOR</td></tr>
          <tr><td>Model/Type</td><td>: NAB PM P15</td></tr>
          <tr><td>Kode Produksi</td><td>: ${escapeHtml(order.order_number || '-')}</td></tr>
          <tr><td>Jumlah Produksi</td><td>: ${productionQty} Unit</td></tr>
        </table>
        <table class="items">
          <thead><tr>
            <th class="col-no">NO</th>
            <th class="col-code">KODE STOK</th>
            <th class="col-name">NAMA KOMPONEN</th>
            <th class="col-unit">SATUAN</th>
            <th class="col-qty">JUMLAH</th>
            <th class="col-received">TERIMA<br>(PARAF)</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="signature">
          <div class="signature-box signature-left">
            <div class="signature-title">Disetujui Oleh</div>
            <div class="signature-role">Operasional Manager</div>
            <div class="signature-line">&nbsp;</div>
          </div>
          <div class="signature-box signature-right">
            <div class="signature-title">Dibuat Oleh</div>
            <div class="signature-role">Manager Produksi</div>
            <div class="signature-line">&nbsp;</div>
          </div>
        </div>
        <div class="footer-code">NAB/PRD/FR/PBP.00</div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;

  const w = targetWindow || window.open('', '_blank', 'width=1000,height=850');
  if (!w) throw new Error('Popup cetak diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

async function printDaftarPermintaanBarangProduksiIpS500(orderId, targetWindow = null) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (!isIpS500ProductionOrder(order)) return false;

  const { data: requests, error } = await sb.from('production_material_request')
    .select('l1_item_code, qty_requested')
    .eq('req_type', 'LV2')
    .eq('order_id', String(orderId));
  if (error) throw new Error(error.message);

  const requestQtyByCode = new Map();
  (requests || []).forEach(r => {
    const code = String(r.l1_item_code || '').trim().toUpperCase();
    const qty = Number(r.qty_requested) || 0;
    if (!code || qty <= 0) return;
    requestQtyByCode.set(code, (requestQtyByCode.get(code) || 0) + qty);
  });

  const productionQty = Number(order.qty_production) || 0;
  const rowsHtml = IP_S500_DPB_ITEMS.map((item, index) => {
    const qty = requestQtyByCode.get(item.code) || productionQty;
    return `<tr>
      <td class="col-no">${index + 1}</td>
      <td class="col-code">${escapeHtml(item.code)}</td>
      <td class="col-name">${escapeHtml(item.name)}</td>
      <td class="col-unit">${escapeHtml(item.unit)}</td>
      <td class="col-qty">${qty}</td>
      <td class="col-received"></td>
    </tr>`;
  }).join('');

  const logoUrl = new URL('logo-nab.png', window.location.href).href;
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title></title>
    <style>
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: Arial, sans-serif; font-size: 10pt; color: #000; }
      .sheet { width: 210mm; min-height: 297mm; padding: 14mm 15mm 12mm 15mm; position: relative; }
      .nab-logo { position: absolute; top: 12mm; right: 15mm; width: 19mm; height: auto; }
      .title { text-align: center; font-size: 14pt; font-weight: bold; margin: 0 0 7mm 0; }
      .info { width: 100%; border-collapse: collapse; margin-bottom: 7mm; }
      .info td { padding: 2px 0; font-size: 10pt; }
      .info td:first-child { width: 38mm; font-weight: bold; }
      table.items { width: 100%; border-collapse: collapse; table-layout: fixed; }
      table.items thead { display: table-header-group; }
      table.items th, table.items td { border: 1px solid #000; padding: 4px 5px; vertical-align: middle; }
      table.items th { text-align: center; font-weight: bold; }
      table.items tr { break-inside: avoid; page-break-inside: avoid; }
      table.items td { height: 7mm; }
      .col-no { width: 15mm; text-align: center; }
      .col-code { width: 48mm; font-family: 'Courier New', monospace; }
      .col-name { width: 56mm; }
      .col-unit { width: 20mm; text-align: center; }
      .col-qty { width: 20mm; text-align: center; }
      .col-received { width: 18mm; }
      .signature { position: relative; height: 40mm; margin-top: 18mm; text-align: center; }
      .signature-box { position: absolute; top: 0; width: 65mm; }
      .signature-left { left: 55mm; }
      .signature-right { left: 127mm; }
      .signature-title { margin-bottom: 24mm; }
      .signature-role { margin-bottom: 3mm; }
      .signature-line { border-top: 1px solid #000; padding-top: 2px; }
      .footer-code { position: absolute; left: 15mm; bottom: 8mm; font-size: 8pt; }
      @media print {
        body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      }
    </style></head>
    <body>
      <div class="sheet">
        <img class="nab-logo" src="${logoUrl}" alt="NAB" onerror="this.style.display='none'" />
        <div class="title">DAFTAR PERMINTAAN BARANG PRODUKSI</div>
        <table class="info">
          <tr><td>Nama Produk</td><td>: NAB INFUSION PUMP</td></tr>
          <tr><td>Model/Type</td><td>: NAB IP S500</td></tr>
          <tr><td>Kode Produksi</td><td>: ${escapeHtml(order.order_number || '-')}</td></tr>
          <tr><td>Jumlah Produksi</td><td>: ${productionQty} Unit</td></tr>
        </table>
        <table class="items">
          <thead><tr>
            <th class="col-no">NO</th>
            <th class="col-code">KODE STOK</th>
            <th class="col-name">NAMA KOMPONEN</th>
            <th class="col-unit">SATUAN</th>
            <th class="col-qty">JUMLAH</th>
            <th class="col-received">TERIMA<br>(PARAF)</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="signature">
          <div class="signature-box signature-left">
            <div class="signature-title">Disetujui Oleh</div>
            <div class="signature-role">Operasional Manager</div>
            <div class="signature-line">&nbsp;</div>
          </div>
          <div class="signature-box signature-right">
            <div class="signature-title">Dibuat Oleh</div>
            <div class="signature-role">Manager Produksi</div>
            <div class="signature-line">&nbsp;</div>
          </div>
        </div>
        <div class="footer-code">NAB/PRD/FR/PBP.00</div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>`;

  const w = targetWindow || window.open('', '_blank', 'width=1000,height=850');
  if (!w) throw new Error('Popup cetak diblokir browser.');
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}

async function printDaftarPermintaanBarangProduksi(orderId) {
  let order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) {
    const { data, error } = await sb.from('production_order').select('*').eq('order_id', orderId).maybeSingle();
    if (error) throw new Error(error.message);
    order = data;
  }
  if (!order) throw new Error('Perintah produksi tidak ditemukan.');
  if (isPmS12ProductionOrder(order)) return printDaftarPermintaanBarangProduksiPmS12(orderId);
  if (isEcgE65ProductionOrder(order)) return printDaftarPermintaanBarangProduksiEcgE65(orderId);
  if (isWbp302ProductionOrder(order)) return printDaftarPermintaanBarangProduksiWbp302(orderId);
  if (isPmP15ProductionOrder(order)) return printDaftarPermintaanBarangProduksiPmP15(orderId);
  if (isIpS500ProductionOrder(order)) return printDaftarPermintaanBarangProduksiIpS500(orderId);
  throw new Error(`Template DPB untuk model ${order.model_type || '-'} belum tersedia.`);
}

// ================================================================
// KPI PRODUCTION
// ================================================================
function computeKpiProdPeriod() {
  const mode = document.getElementById('kpiProdPeriodFilter')?.value || '3_months';
  const today = new Date(); today.setHours(23, 59, 59, 999);
  let start = new Date();
  const end = new Date(today);
  if (mode === 'this_month') start = new Date(today.getFullYear(), today.getMonth(), 1);
  else if (mode === '3_months') { start = new Date(today); start.setMonth(start.getMonth() - 3); start.setDate(1); }
  else if (mode === '6_months') { start = new Date(today); start.setMonth(start.getMonth() - 6); start.setDate(1); }
  else if (mode === '1_year') { start = new Date(today); start.setFullYear(start.getFullYear() - 1); start.setDate(1); }
  start.setHours(0, 0, 0, 0);
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}
function formatDate(dateStr) { if (!dateStr) return '-'; const d = new Date(dateStr); if (isNaN(d.getTime())) return dateStr; return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }); }
function scorePctProd(pct) { if (pct === null || pct === undefined || isNaN(pct)) return null; if (pct >= 95) return 100; if (pct >= 90) return 95; if (pct >= 80) return 85; if (pct >= 70) return 75; if (pct >= 50) return 60; return 30; }
function gradePctScoreProd(score) {
  if (score === null || score === undefined) return { grade: '—', label: 'Belum Dinilai', desc: 'Data KPI belum cukup' };
  if (score >= 90) return { grade: 'A', label: 'Excellent', desc: 'Sistem produksi sehat' };
  if (score >= 80) return { grade: 'B', label: 'Good', desc: 'Baik, ada 1 area lemah' };
  if (score >= 70) return { grade: 'C', label: 'Fair', desc: 'Perlu perbaikan' };
  return { grade: 'D', label: 'Needs Improvement', desc: 'Ada bottleneck serius' };
}

async function loadKpiProduction() {
  const { start, end } = computeKpiProdPeriod();
  const infoEl = document.getElementById('kpiProdPeriodText');
  if (infoEl) infoEl.innerHTML = `Periode analisis: <b>${formatDate(start)}</b> s/d <b>${formatDate(end)}</b>`;
  const lbBody = document.getElementById('kpiProdLeaderboardBody');
  if (lbBody) lbBody.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;"><i class="fas fa-spinner fa-spin"></i> Memuat data...</div>';
  const cardsEl = document.getElementById('kpiProdTechCards');
  if (cardsEl) cardsEl.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;"><i class="fas fa-spinner fa-spin"></i> Menghitung KPI...</div>';
  showLoading();
  try {
    const { data: snList, error: snErr } = await sb.from('production_serial_number').select('sn_id, req_id, unit_no, assembler_name, start_prod_time, end_prod_time, prod_duration_min, total_paused_sec, checklist_result, sn_produksi').gte('start_prod_time', start).lte('start_prod_time', end + 'T23:59:59');
    if (snErr) throw snErr;
    const snIds = (snList || []).map(s => String(s.sn_id)).filter(Boolean);
    let qcReqs = [];
    if (snIds.length > 0) { const { data } = await sb.from('qc_requests').select('sn_id, status, qc_count, request_date').in('sn_id', snIds); qcReqs = data || []; }
    const { data: prpDetail } = await sb.from('production_prp_detail').select('detail_id, qty_target, qty_completed, status_l2, is_single_part, created_date');
    const prpList = (prpDetail || []).filter(d => d.created_date && d.created_date >= start && d.created_date <= end + 'T23:59:59');
    const { data: fgList } = await sb.from('production_finish_good').select('finish_good_id, status, sn_id, sent_at').gte('qc_confirmed_at', start).lte('qc_confirmed_at', end + 'T23:59:59');
    const fgListFiltered = fgList || [];
    const managerial = computeKpiProdManagerial(snList || [], qcReqs, prpList, fgListFiltered);
    _kpiProdCache.managerial = managerial;
    renderKpiProdManagerial(managerial);
    const operators = computeKpiProdOperators(snList || [], qcReqs);
    _kpiProdCache.operators = operators;
    populateKpiProdOperatorFilter(operators.map(o => o.name));
    renderKpiProductionOperator();
  } catch (e) {
    console.error('[KPI Prod] Error:', e);
    if (lbBody) lbBody.innerHTML = `<div style="padding:2rem;text-align:center;color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
    if (cardsEl) cardsEl.innerHTML = `<div style="padding:2rem;text-align:center;color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally { hideLoading(); }
}

function computeKpiProdManagerial(snList, qcReqs, prpList, fgList) {
  const l2Total = prpList.length;
  const l2Done = prpList.filter(d => d.status_l2 === 'DONE').length;
  const l2Rate = l2Total === 0 ? null : Math.round((l2Done / l2Total) * 100);
  const totalSN = snList.length;
  const snDone = snList.filter(s => s.end_prod_time && s.end_prod_time !== null).length;
  const outputRatio = totalSN === 0 ? null : Math.round((snDone / totalSN) * 100);
  let firstPassCount = 0, reworkCount = 0, pendingCount = 0;
  const processedSn = new Set();
  qcReqs.forEach(q => {
    const key = String(q.sn_id);
    if (processedSn.has(key)) return;
    processedSn.add(key);
    const status = String(q.status || '').toLowerCase();
    const count = Number(q.qc_count || 1);
    if (status === 'pending' || status === 'scheduled' || status === 'in_progress') pendingCount++;
    else if (status === 'pass' && count === 1) firstPassCount++;
    else if (status === 'pass' && count > 1) reworkCount++;
    else if (status === 'fail' || status === 'rework') reworkCount++;
    else if (status === 'closed') {}
    else pendingCount++;
  });
  const testedSn = firstPassCount + reworkCount;
  const fpQCRate = testedSn === 0 ? null : Math.round((firstPassCount / testedSn) * 100);
  let totalItems = 0, totalDev = 0;
  snList.forEach(s => {
    const cr = s.checklist_result;
    if (!cr || typeof cr !== 'object') return;
    const items = Array.isArray(cr.items) ? cr.items : [];
    totalItems += items.length;
    totalDev += items.filter(x => x.result === 'TIDAK_SESUAI').length;
  });
  const devRate = totalItems === 0 ? null : Math.round((totalDev / totalItems) * 100);
  const fgTotal = fgList.length;
  const fgHanded = fgList.filter(f => f.status === 'SENT' || f.status === 'RECEIVED').length;
  const fgRate = fgTotal === 0 ? null : Math.round((fgHanded / fgTotal) * 100);
  const validDurations = snList.filter(s => Number(s.prod_duration_min) > 0).map(s => Number(s.prod_duration_min));
  const avgCycle = validDurations.length === 0 ? null : Math.round(validDurations.reduce((a, b) => a + b, 0) / validDurations.length);
  const scoreL2 = scorePctProd(l2Rate);
  const scoreOutput = scorePctProd(outputRatio);
  const scoreFPQC = scorePctProd(fpQCRate);
  let scoreDev = null;
  if (devRate !== null) { if (devRate > 15) scoreDev = 30; else if (devRate > 10) scoreDev = 60; else if (devRate > 5) scoreDev = 80; else scoreDev = 100; }
  let scoreCycle = null;
  if (avgCycle !== null) { if (avgCycle <= 20) scoreCycle = 100; else if (avgCycle <= 30) scoreCycle = 90; else if (avgCycle <= 45) scoreCycle = 75; else if (avgCycle <= 60) scoreCycle = 60; else scoreCycle = 30; }
  const scoreFG = scorePctProd(fgRate);
  const totalScore = computeWeightedScore([
    { score: scoreL2, weight: 20 }, { score: scoreOutput, weight: 15 }, { score: scoreFPQC, weight: 25 },
    { score: scoreDev, weight: 15 }, { score: scoreFG, weight: 15 }, { score: scoreCycle, weight: 10 }
  ]);
  return {
    l1Rate: l2Rate, outputRatio, fpQCRate, devRate, fgRate, avgCycle, l1Total: l2Total, l1Done: l2Done, totalSN, snDone,
    fpPassCount: firstPassCount, fpReworkCount: reworkCount, fpPendingCount: pendingCount,
    fpTestedCount: testedSn, fpTotal: processedSn.size, devTotal: totalDev, itemTotal: totalItems,
    fgTotal, fgHanded,
    scores: { l1: scoreL2, output: scoreOutput, fpQC: scoreFPQC, dev: scoreDev, fg: scoreFG, cycle: scoreCycle },
    totalScore, grade: gradePctScoreProd(totalScore)
  };
}

function renderKpiProdManagerial(m) {
  const setKpi = (id, val, suffix = '%') => {
    const el = document.getElementById(id);
    if (!el) return;
    if (val === null || val === undefined) { el.textContent = 'N/A'; el.style.color = '#64748B'; el.style.fontStyle = 'italic'; }
    else { el.textContent = val + suffix; el.style.color = ''; el.style.fontStyle = ''; }
  };
  setKpi('kpiPM_L1', m.l1Rate); setKpi('kpiPM_Output', m.outputRatio); setKpi('kpiPM_FPQ', m.fpQCRate);
  setKpi('kpiPM_Dev', m.devRate); setKpi('kpiPM_FG', m.fgRate); setKpi('kpiPM_Cycle', m.avgCycle, ' mnt');
  const circle = document.getElementById('gradePM_Circle');
  const scoreEl = document.getElementById('gradePM_Score');
  const descEl = document.getElementById('gradePM_Desc');
  const g = m.grade;
  const isNa = m.totalScore === null;
  if (circle) { circle.textContent = isNa ? '?' : g.grade; circle.className = 'grade-circle-prod ' + (isNa ? 'grade-A-prod' : 'grade-' + g.grade + '-prod'); circle.style.background = isNa ? 'rgba(148,163,184,0.15)' : ''; }
  if (scoreEl) { scoreEl.textContent = isNa ? 'N/A' : m.totalScore; scoreEl.style.color = isNa ? '#94A3B8' : '#F8FAFC'; scoreEl.style.fontStyle = isNa ? 'italic' : 'normal'; }
  if (descEl) descEl.textContent = isNa ? 'Belum ada data valid untuk dihitung' : (g.label + ' — ' + g.desc);
}

function computeKpiProdOperators(snList, qcReqs) {
  const grouped = {};
  snList.forEach(s => {
    const op = String(s.assembler_name || '').trim();
    if (!op || op === '-' || !s.end_prod_time) return;
    if (!grouped[op]) grouped[op] = { name: op, units: [], durations: [], pauses: [] };
    grouped[op].units.push(s); grouped[op].durations.push(Number(s.prod_duration_min || 0)); grouped[op].pauses.push(Math.round(Number(s.total_paused_sec || 0) / 60));
  });
  const qcBySn = {};
  qcReqs.forEach(q => { const key = String(q.sn_id); if (!qcBySn[key]) qcBySn[key] = []; qcBySn[key].push(q); });

  const ops = [];
  Object.values(grouped).forEach(g => {
    const totalUnits = g.units.length;
    if (totalUnits === 0) return;
    const totalDur = g.durations.reduce((a, b) => a + b, 0);
    const totalPause = g.pauses.reduce((a, b) => a + b, 0);
    const validDurs = g.durations.filter(d => d > 0);
    const avgDur = validDurs.length > 0 ? validDurs.reduce((a, b) => a + b, 0) / validDurs.length : null;
    const efficiency = (totalDur + totalPause) > 0 && totalDur > 0 ? Math.round((totalDur / (totalDur + totalPause)) * 100) : null;
    let fpCount = 0, fpTested = 0, fpPending = 0;
    g.units.forEach(u => {
      const qcs = qcBySn[String(u.sn_id)] || [];
      if (qcs.length === 0) return;
      const first = qcs.slice().sort((a, b) => (a.qc_count || 1) - (b.qc_count || 1))[0];
      const status = String(first.status || '').toLowerCase();
      const count = Number(first.qc_count || 1);
      if (status === 'pending' || status === 'scheduled' || status === 'in_progress') fpPending++;
      else { fpTested++; if (count === 1 && status === 'pass') fpCount++; }
    });
    const fpRate = fpTested === 0 ? null : Math.round((fpCount / fpTested) * 100);
    let cv = null;
    if (totalUnits > 1 && avgDur !== null && avgDur > 0) {
      const variance = validDurs.reduce((s, d) => s + Math.pow(d - avgDur, 2), 0) / validDurs.length;
      cv = (Math.sqrt(variance) / avgDur) * 100;
    }
    const scoreVolume = scoreVolumeProd(totalUnits);
    const scoreSpeed = scoreSpeedProd(avgDur);
    const scoreEfisiensi = scoreEfisiensiProd(efficiency);
    const scoreFP = scorePctProd(fpRate);
    const scoreKonsistensi = scoreKonsistensiProd(cv);
    const totalScore = computeWeightedScore([
      { score: scoreVolume, weight: 20 }, { score: scoreSpeed, weight: 25 }, { score: scoreEfisiensi, weight: 20 },
      { score: scoreFP, weight: 25 }, { score: scoreKonsistensi, weight: 10 }
    ]);
    ops.push({
      name: g.name, totalUnits, avgDur: avgDur === null ? null : Number(avgDur.toFixed(1)),
      totalDur, totalPause, efficiency, fpRate, fpCount, fpTested, fpPending, fpTotal: totalUnits,
      cv: cv === null ? null : Number(cv.toFixed(1)),
      scores: { volume: scoreVolume, speed: scoreSpeed, efisiensi: scoreEfisiensi, fp: scoreFP, konsistensi: scoreKonsistensi },
      totalScore, grade: gradePctScoreProd(totalScore)
    });
  });
  ops.sort((a, b) => {
    if (a.totalScore === null && b.totalScore === null) return b.totalUnits - a.totalUnits;
    if (a.totalScore === null) return 1; if (b.totalScore === null) return -1;
    return b.totalScore - a.totalScore;
  });
  return ops;
}

function scoreVolumeProd(units) { if (units === 0) return 0; if (units >= 50) return 100; if (units >= 30) return 90; if (units >= 20) return 80; if (units >= 10) return 65; if (units >= 5) return 50; return 30; }
function scoreSpeedProd(avgMin) { if (avgMin === null || avgMin === undefined || avgMin <= 0) return null; if (avgMin <= 20) return 100; if (avgMin <= 30) return 90; if (avgMin <= 45) return 75; if (avgMin <= 60) return 60; if (avgMin <= 90) return 45; return 30; }
function scoreEfisiensiProd(pct) { if (pct === null || pct === undefined) return null; if (pct >= 95) return 100; if (pct >= 90) return 95; if (pct >= 80) return 85; if (pct >= 70) return 75; if (pct >= 60) return 60; return 30; }
function scoreKonsistensiProd(cv) { if (cv === null || cv === undefined) return null; if (cv === 0) return 100; if (cv <= 10) return 100; if (cv <= 20) return 90; if (cv <= 30) return 75; if (cv <= 40) return 60; return 30; }

function populateKpiProdOperatorFilter(list) {
  const sel = document.getElementById('kpiProdOperatorFilter');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">Semua Operator</option>';
  [...new Set(list)].sort().forEach(op => sel.appendChild(new Option(op, op)));
  if (prev && list.includes(prev)) sel.value = prev;
}

function renderKpiProductionOperator() {
  const ops = _kpiProdCache.operators || [];
  const filter = document.getElementById('kpiProdOperatorFilter')?.value || '';
  const filtered = filter ? ops.filter(o => o.name === filter) : ops;
  renderKpiProdLeaderboard(filtered);
  renderKpiProdCards(filtered);
}

function renderKpiProdLeaderboard(list) {
  const container = document.getElementById('kpiProdLeaderboardBody');
  if (!container) return;
  if (!list || list.length === 0) { container.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada operator pada periode ini.</div>'; return; }
  let html = '';
  list.forEach((o, idx) => {
    const rank = idx + 1;
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
    const rowClass = rank === 1 ? 'rank-1-prod' : rank === 2 ? 'rank-2-prod' : rank === 3 ? 'rank-3-prod' : '';
    const g = o.grade;
    const isNa = o.totalScore === null;
    const scoreColor = isNa ? '#94A3B8' : g.grade === 'A' ? '#22c55e' : g.grade === 'B' ? '#60A5FA' : g.grade === 'C' ? '#F59E0B' : '#ef4444';
    html += `<div class="leaderboard-prod ${rowClass}">
      <div style="font-size:1.2rem;text-align:center;">${medal}</div>
      <div><strong style="color:#E9EDF2;">${escapeHtml(o.name)}</strong><div style="font-size:0.65rem;color:#94A3B8;margin-top:2px;">${isNa ? 'Grade —' : 'Grade ' + g.grade} · ${g.label}</div></div>
      <div class="leaderboard-value-prod">${o.totalUnits}</div>
      <div class="leaderboard-value-prod">${o.avgDur === null ? 'N/A' : o.avgDur}</div>
      <div class="leaderboard-value-prod">${o.efficiency === null ? 'N/A' : o.efficiency + '%'}</div>
      <div class="leaderboard-value-prod">${o.fpRate === null ? 'N/A' : o.fpRate + '%'}</div>
      <div class="leaderboard-value-prod">${o.cv === null ? 'N/A' : o.cv + '%'}</div>
      <div class="leaderboard-score-prod" style="color:${scoreColor};">${isNa ? 'N/A' : o.totalScore}</div>
    </div>`;
  });
  container.innerHTML = html;
}

function renderKpiProdCards(list) {
  const container = document.getElementById('kpiProdTechCards');
  if (!container) return;
  if (!list || list.length === 0) { container.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada data operator.</div>'; return; }
  const labels = {
    volume: { label: '📦 Volume Unit', fmt: (v, o) => o.totalUnits + ' unit' },
    speed: { label: '⏱️ Avg Durasi', fmt: (v, o) => o.avgDur === null ? 'N/A' : o.avgDur + ' mnt' },
    efisiensi: { label: '⚡ Efisiensi', fmt: (v, o) => o.efficiency === null ? 'N/A' : o.efficiency + '%' },
    fp: { label: '✅ First-Pass QC', fmt: (v, o) => o.fpRate === null ? 'N/A' : o.fpRate + '%' },
    konsistensi: { label: '🎯 Konsistensi (CV)', fmt: (v, o) => o.cv === null ? 'N/A' : o.cv + '%' }
  };
  let html = '';
  list.forEach(o => {
    const g = o.grade;
    const isNa = o.totalScore === null;
    const scoreColor = isNa ? '#94A3B8' : g.grade === 'A' ? '#22c55e' : g.grade === 'B' ? '#60A5FA' : g.grade === 'C' ? '#F59E0B' : '#ef4444';
    html += `
      <div class="tech-card-prod">
        <div class="tech-card-header-prod">
          <div class="tech-card-name-prod">
            <div class="tech-avatar-prod">${escapeHtml(o.name.charAt(0).toUpperCase())}</div>
            <div><div class="tech-name-prod">${escapeHtml(o.name)}</div><div class="tech-sub-prod">${o.totalUnits} unit · ${isNa ? 'Grade —' : `Grade ${g.grade} (${g.label})`}</div></div>
          </div>
          <div class="grade-badge-prod ${isNa ? '' : 'grade-badge-' + g.grade + '-prod'}" style="${isNa ? 'background:linear-gradient(135deg,#CBD5E1,#94A3B8);' : ''}">${isNa ? '?' : g.grade}</div>
        </div>
        <div class="tech-metrics-prod">
          ${Object.entries(labels).map(([key, meta]) => {
            const score = o.scores[key];
            const cls = scoreCls(score);
            const widthPct = (score === null || score === undefined) ? 100 : score;
            return `<div class="tech-metric-prod"><div class="tech-metric-label-prod">${meta.label}</div><div class="tech-metric-value-prod ${cls === 'na' ? '' : cls}" style="${cls === 'na' ? 'color:#94A3B8;font-style:italic;' : ''}">${meta.fmt(0, o)}</div><div class="kpi-progress-prod"><div class="kpi-progress-fill-prod ${cls === 'na' ? '' : cls}" style="width:${widthPct}%;${cls === 'na' ? 'background:repeating-linear-gradient(45deg,#CBD5E1,#CBD5E1 4px,#E2E8F0 4px,#E2E8F0 8px);' : ''}"></div></div></div>`;
          }).join('')}
        </div>
        <div style="margin-top:1rem;text-align:right;"><span style="font-size:0.8rem;color:#94A3B8;">Total Score:</span><span style="font-size:1.4rem;font-weight:700;margin-left:8px;color:${scoreColor};">${isNa ? 'N/A' : o.totalScore}</span></div>
      </div>`;
  });
  container.innerHTML = html;
}

function getCurrentProdKpiPeriod() {
  const mode = document.getElementById('kpiProdPeriodFilter')?.value || '3_months';
  const today = new Date(); today.setHours(23, 59, 59, 999);
  let start = new Date(); const end = new Date(today);
  if (mode === 'this_month') start = new Date(today.getFullYear(), today.getMonth(), 1);
  else if (mode === '3_months') { start = new Date(today); start.setMonth(start.getMonth() - 3); start.setDate(1); }
  else if (mode === '6_months') { start = new Date(today); start.setMonth(start.getMonth() - 6); start.setDate(1); }
  else if (mode === '1_year') { start = new Date(today); start.setFullYear(start.getFullYear() - 1); start.setDate(1); }
  start.setHours(0, 0, 0, 0);
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { start: fmt(start), end: fmt(end) };
}
function printProductionTeamReport() { const { start, end } = getCurrentProdKpiPeriod(); window.open(`kpireport-production.html?mode=team&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, '_blank'); }
function printProductionOperatorReport(operatorName) {
  let op = operatorName;
  if (!op) {
    const sel = document.getElementById('kpiProdOperatorFilter');
    const val = sel ? sel.value : '';
    if (!val) { if (sel && sel.options.length > 1) op = sel.options[1].value; else { alert('Pilih operator terlebih dahulu di filter, atau pastikan ada data operator pada periode ini.'); return; } }
    else op = val;
  }
  const { start, end } = getCurrentProdKpiPeriod();
  window.open(`kpireport-production.html?mode=single&operator=${encodeURIComponent(op)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, '_blank');
}

// ================================================================
// EXPOSE ke window
// ================================================================
window.loadKpiProduction = loadKpiProduction;
window.renderKpiProductionOperator = renderKpiProductionOperator;
window.loadOperatorSummary = loadOperatorSummary;
window.renderOperatorSummary = renderOperatorSummary;
window.loadLiveAssemblyUnits = loadLiveAssemblyUnits;
window.startUnitProduction = startUnitProduction;
window.finishUnitProduction = finishUnitProduction;
window.togglePauseUnit = togglePauseUnit;
window.openChecklistModal = openChecklistModal;
window.closeChecklistModal = closeChecklistModal;
window.onChecklistResult = onChecklistResult;
window.onChecklistNote = onChecklistNote;
window.submitChecklist = submitChecklist;
window.requestQcForUnit = requestQcForUnit;
window.openProductionServiceRequest = openProductionServiceRequest;
window.requestProductionServiceFromSetting = requestProductionServiceFromSetting;
window.requestProductionServiceFromPostProductionQc = requestProductionServiceFromPostProductionQc;
window.closeProductionServiceRequestModal = closeProductionServiceRequestModal;
window.submitProductionServiceRequest = submitProductionServiceRequest;
window.loadProductionErrors = loadProductionErrors;
window.confirmQcToFinishGood = confirmQcToFinishGood;
window.sendFinishGoodToInventory = sendFinishGoodToInventory;
window.loadFinishGoodList = loadFinishGoodList;
window.viewOrderDetail = viewOrderDetail;
window.openParafModal = openParafModal;
window.closeParafModal = closeParafModal;
window.saveParafGudang = saveParafGudang;
window.deleteProductionOrder = deleteProductionOrder;
window.printPerintahProduksi = printPerintahProduksi;
window.printDaftarPermintaanBarangProduksiPmS12 = printDaftarPermintaanBarangProduksiPmS12;
window.printDaftarPermintaanBarangProduksiEcgE65 = printDaftarPermintaanBarangProduksiEcgE65;
window.printDaftarPermintaanBarangProduksiWbp302 = printDaftarPermintaanBarangProduksiWbp302;
window.printDaftarPermintaanBarangProduksiPmP15 = printDaftarPermintaanBarangProduksiPmP15;
window.printDaftarPermintaanBarangProduksiIpS500 = printDaftarPermintaanBarangProduksiIpS500;
window.printDaftarPermintaanBarangProduksi = printDaftarPermintaanBarangProduksi;
window.openCreatePerintahProduksi = openCreatePerintahProduksi;
window.closeCreatePerintahProduksi = closeCreatePerintahProduksi;
window.onPrpSelectedForOrder = onPrpSelectedForOrder;
window.saveProductionOrder = saveProductionOrder;
window.addVariantRow = addVariantRow;
window.removeVariantRow = removeVariantRow;
window.updateVariantRow = updateVariantRow;
window.openCreatePRPForm = openCreatePRPForm;
window.closeCreatePRPForm = closeCreatePRPForm;
window.onPrpProductChange = onPrpProductChange;
window.onPrpReqChange = onPrpReqChange;
window.refreshBOMQty = refreshBOMQty;
window.renderMaterialPreview = renderMaterialPreview;
window.saveNewPRP = saveNewPRP;
window.loadPrpDetail = loadPrpDetail;
window.deletePRP = deletePRP;
window.releasePRP = releasePRP;
window.cancelPRP = cancelPRP;
window.loadSuratPerintahPRPList = loadSuratPerintahPRPList;
window.renderSuratPerintahPRPList = renderSuratPerintahPRPList;
window.printSuratPerintahPreProduction = printSuratPerintahPreProduction;
window.printPRP = printPRP;
window.loadPreProdExecList = loadPreProdExecList;
window.openInputRakitModal = openInputRakitModal;
window.closeInputRakitModal = closeInputRakitModal;
window.submitInputHasilRakit = submitInputHasilRakit;
window.openIpcSerialModal = openIpcSerialModal;
window.closeIpcSerialModal = closeIpcSerialModal;
window.saveIpcSerialList = saveIpcSerialList;
window.refreshL1FinalAsm = refreshL1FinalAsm;
window.loadL1FinalAsmList = loadL1FinalAsmList;
window.loadIpcReport = loadIpcReport;
window.printIpcReport = printIpcReport;
window.printIpcComponentsPmS12FromReq = printIpcComponentsPmS12FromReq;
window.printIpcComponentsIpS500FromReq = printIpcComponentsIpS500FromReq;
window.printIpcComponentsSpS300FromReq = printIpcComponentsSpS300FromReq;
window.printIpcComponentsPmP15FromReq = printIpcComponentsPmP15FromReq;
window.printHasilPreProductionPmS12FromReq = printHasilPreProductionPmS12FromReq;
window.printHasilPreProductionIpS500FromReq = printHasilPreProductionIpS500FromReq;
window.printHasilPreProductionSpS300FromReq = printHasilPreProductionSpS300FromReq;
window.printHasilPreProductionPmP15FromReq = printHasilPreProductionPmP15FromReq;
window.isPmS12Preproduction = isPmS12Preproduction;
window.isIpS500Preproduction = isIpS500Preproduction;
window.isSpS300Preproduction = isSpS300Preproduction;
window.isPmP15Preproduction = isPmP15Preproduction;
window.isIpS500Preproduction = isIpS500Preproduction;
window.isSpS300Preproduction = isSpS300Preproduction;
window.isPmP15Preproduction = isPmP15Preproduction;
window.exportIpcCsv = exportIpcCsv;
window.renderIpcMatrix = renderIpcMatrix;
window.loadProductionQcTab = loadProductionQcTab;
window.loadMaterialDataForReq = loadMaterialDataForReq;
window.loadExistingSerialNumbersForReq = loadExistingSerialNumbersForReq;
window.toggleEditSn = toggleEditSn;
window.saveBatchSerialNumbersToDatabase = saveBatchSerialNumbersToDatabase;
window.handleSnFileUpload = handleSnFileUpload;
window.autoGenerateSnForBatch = autoGenerateSnForBatch; // [V21-1]
window.openEstimationPanel = openEstimationPanel;
window.calcTotal7StageDurations = calcTotal7StageDurations;
window.saveManager7StageEstimations = saveManager7StageEstimations;
window.openEditRequestModal = openEditRequestModal;
window.closeEditModal = closeEditModal;
window.submitEditRequestTarget = submitEditRequestTarget;
window.deleteProductionRequest = deleteProductionRequest;
window.editProductionRequestCode = editProductionRequestCode;
window.refreshStatusMaterial = refreshStatusMaterial;
window.saveImportMaterialEstimation = saveImportMaterialEstimation;
window.fetchProductionOrders = fetchProductionOrders;
window.renderPerintahProduksiList = renderPerintahProduksiList;
window.getCurrentProdKpiPeriod = getCurrentProdKpiPeriod;
window.printProductionTeamReport = printProductionTeamReport;
window.printProductionOperatorReport = printProductionOperatorReport;
window.loadUserSession = loadUserSession;
window.renderUserWidget = renderUserWidget;
window.setupReadOnlyMode = setupReadOnlyMode;
window.blockEntirePage = blockEntirePage;
window.requireAccess = requireAccess;

// Pre-Production Checklist
window.openPreProdChecklistModal = openPreProdChecklistModal;
window.closePreProdChecklistModal = closePreProdChecklistModal;
window.togglePreProdStep = togglePreProdStep;
window.onPreProdStepNote = onPreProdStepNote;
window.submitPreProdChecklist = submitPreProdChecklist;
window.printCatatanPreProduction = printCatatanPreProduction;

// [V21-2] Print Catatan Production
window.printCatatanProduction = printCatatanProduction;

// Tab Catatan Pre-Production
window.populateCatatanPrpSelect = populateCatatanPrpSelect;
window.loadCatatanPreProdList = loadCatatanPreProdList;
window.printCatatanPreProductionFromTab = printCatatanPreProductionFromTab;

// Sidebar group toggle + state
window.toggleTabGroup = toggleTabGroup;
window.restoreSidebarState = restoreSidebarState;
window.updateGroupBadges = updateGroupBadges;

// Stock Production
window.loadStockProduction = loadStockProduction;
window.renderStockProductionTable = renderStockProductionTable;

// [V20] Dokumentasi Preproduction & Production
window.populateDocPreProdSelect = populateDocPreProdSelect;
window.populateDocProductionSelect = populateDocProductionSelect;
window.switchDocPreProd = switchDocPreProd;
window.switchDocProduction = switchDocProduction;
window.renderDocPreProd = renderDocPreProd;
window.renderDocProduction = renderDocProduction;
window.docLoadIpcFromContext = docLoadIpcFromContext;
window.renderProductionUnitSettingForm = renderProductionUnitSettingForm;
window.saveProductionUnitSetting = saveProductionUnitSetting;
window.openProductionUnitSettingForSn = openProductionUnitSettingForSn;
window.closeProductionUnitSettingModal = closeProductionUnitSettingModal;
window.openInfusionPumpSettingForSn = openInfusionPumpSettingForSn;
window.saveInfusionPumpSetting = saveInfusionPumpSetting;
window.closeInfusionPumpSettingModal = closeInfusionPumpSettingModal;
window.openInfusionPumpPostProductionQcForSn = openInfusionPumpPostProductionQcForSn;
window.saveInfusionPumpPostProductionQc = saveInfusionPumpPostProductionQc;
window.closeInfusionPumpPostProductionQcModal = closeInfusionPumpPostProductionQcModal;
window.openSpS300PostProductionQcForSn = openSpS300PostProductionQcForSn;
window.saveSpS300PostProductionQc = saveSpS300PostProductionQc;
window.closeSpS300PostProductionQcModal = closeSpS300PostProductionQcModal;
window.openSpS300SettingForSn = openSpS300SettingForSn;
window.saveSpS300Setting = saveSpS300Setting;
window.closeSpS300SettingModal = closeSpS300SettingModal;
window.openProductionUnitQcCheckForSn = openProductionUnitQcCheckForSn;
window.saveProductionUnitQcCheck = saveProductionUnitQcCheck;
window.closeProductionUnitQcCheckModal = closeProductionUnitQcCheckModal;

// ================================================================
// WINDOW ONLOAD — BOOTSTRAP
// ================================================================
window.onload = async function() {
  loadUserSession();
  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    setupReadOnlyMode();
    console.warn('[Bootstrap] Akses ditolak — data & polling TIDAK dijalankan.');
    return;
  }
  renderUserWidget();
  setupReadOnlyMode();
  setupSidebarNavigation();
  restoreSidebarState();
  await loadAllProductionData();
  startPolling();

  const activeTabId = document.querySelector('.tab-item.active')?.getAttribute('data-tab');
  if (activeTabId === 'tabStockProduction') {
    setTimeout(loadStockProduction, 300);
  }
  if (activeTabId === 'tabDocPreProd') {
    setTimeout(() => { populateDocPreProdSelect(); renderDocPreProd(); }, 300);
  }
  if (activeTabId === 'tabDocProduction') {
    setTimeout(() => { populateDocProductionSelect(); renderDocProduction(); }, 300);
  }

  setInterval(updateGroupBadges, 20000);
};

// ================================================================
// ALUR BARU — Helper, Permintaan Lv1, Permintaan Lv2, Dokumen Serah Terima
// ================================================================
// Saran produk yang biasanya memakai Pre-Production (hanya saran; Produksi tetap bisa memilih sendiri per permintaan)
const PREPROD_SUGGEST_KEYWORDS = ['infusion', 'syringe', 'patient monitor'];
function isPreprodSuggested(name) {
  const n = String(name || '').toLowerCase();
  return PREPROD_SUGGEST_KEYWORDS.some(k => n.includes(k));
}
function genDocNo(prefix) {
  const d = new Date(); const p = n => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function printHandoverDoc({ title, no, fromTo, meta, head, rows, signs }) {
  const w = window.open('', '_blank');
  if (!w) { showMessage('Pop-up diblokir browser. Izinkan pop-up lalu coba cetak ulang.', 'error'); return; }
  const tgl = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
  const metaHtml = (meta || []).map(([k, v]) => `<tr><td style="width:160px;color:#444;">${escapeHtml(k)}</td><td>: ${escapeHtml(v)}</td></tr>`).join('');
  const headHtml = head.map(h => `<th>${escapeHtml(h)}</th>`).join('');
  const rowHtml = rows.map((r, i) => `<tr><td style="text-align:center;">${i + 1}</td>${r.map(c => `<td>${escapeHtml(String(c ?? '-'))}</td>`).join('')}</tr>`).join('');
  const signHtml = signs.map(s => `<td style="text-align:center;width:${Math.floor(100 / signs.length)}%;"><div>${escapeHtml(s)}</div><div style="height:70px;"></div><div>( ........................ )</div></td>`).join('');
  w.document.open();
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)} ${escapeHtml(no)}</title>
  <style>body{font-family:Arial,sans-serif;font-size:12px;color:#111;margin:24px;} h2{text-align:center;margin:0 0 4px;} .sub{text-align:center;margin-bottom:14px;color:#444;}
  table{border-collapse:collapse;width:100%;} .grid th,.grid td{border:1px solid #333;padding:6px 8px;} .grid th{background:#eee;} .meta td{padding:2px 4px;}
  @media print{button{display:none;}}</style></head><body>
  <h2>${escapeHtml(title)}</h2><div class="sub">No. ${escapeHtml(no)} · ${escapeHtml(fromTo)}</div>
  <table class="meta">${metaHtml}<tr><td style="color:#444;">Tanggal cetak</td><td>: ${tgl}</td></tr></table><br/>
  <table class="grid"><thead><tr><th style="width:36px;">No</th>${headHtml}</tr></thead><tbody>${rowHtml}</tbody></table><br/><br/>
  <table><tr>${signHtml}</tr></table><br/><button onclick="window.print()">Cetak</button></body></html>`);
  w.document.close();
  setTimeout(() => { try { w.print(); } catch (e) {} }, 500);
}

function printBeritaLv2({ no, prp, itemCode, itemName, qty, operator, notes }) {
  printHandoverDoc({
    title: 'BERITA SERAH TERIMA BAHAN BAKU Lv2 (HASIL PRE-PRODUCTION)', no, fromTo: 'Dari: Produksi → Ke: Gudang',
    meta: [['No. PRP', prp], ['Perakit', operator || '-'], ['Catatan', notes || '-']],
    head: ['Kode Item Lv2', 'Nama Item Lv2', 'Qty'], rows: [[itemCode, itemName, qty]],
    signs: ['Diserahkan (Produksi)', 'Diterima (Gudang)', 'Mengetahui']
  });
}
async function printBeritaLv2ByDetail(detailId) {
  try {
    const { data, error } = await sb.from('production_l1_return').select('*').eq('detail_id', detailId).order('created_date', { ascending: false }).limit(1);
    throwIf(error);
    const r = (data || [])[0];
    if (!r) { showMessage('Data serah terima belum ada.', 'error'); return; }
    const prp = cachePRPList.find(p => String(p.prp_id) === String(r.prp_id));
    printBeritaLv2({ no: r.handover_no || `(lama) RET-${r.return_id}`, prp: prp ? (prp.prp_code || prp.prp_id) : (r.prp_id || '-'),
      itemCode: r.l1_item_code, itemName: r.l1_item_name, qty: r.qty_assembled, operator: r.assembler_name, notes: r.notes });
  } catch (e) { showMessage(e.message, 'error'); }
}
function printSuratUnitProduksiKeGudang({ no, sentBy, units }) {
  printHandoverDoc({
    title: 'SURAT SERAH TERIMA UNIT PRODUKSI KE GUDANG', no, fromTo: 'Dari: Produksi → Ke: Gudang',
    meta: [['Pengirim (Produksi)', sentBy], ['Jumlah unit', `${units.length} unit`]],
    head: ['REQ', 'SN Produksi', 'SN Customer', 'Produk', 'Model'],
    rows: units.map(u => [u.req_id, u.sn_produksi, u.sn_customer, u.product_name, u.model]),
    signs: ['Diserahkan (Produksi)', 'Diterima (Gudang)', 'QC / Mengetahui']
  });
}

// ---------- Permintaan Part Lv1 ke Gudang ----------
async function openLv1RequestPanel() {
  if (!requireAccess()) return;
  await fetchMasterBOMData();
  document.getElementById('panelLv1Request').style.display = 'block';
  const prod = document.getElementById('lv1Product');
  prod.innerHTML = '<option value="">-- Pilih Product --</option>';
  [...new Set(cacheMasterBOM.map(b => b.PRODUCT_NAME).filter(Boolean))].sort().forEach(p => prod.appendChild(new Option(p + (isPreprodSuggested(p) ? '  ★ Pre-Production' : ''), p)));
  const rq = document.getElementById('lv1ReqId');
  rq.innerHTML = '<option value="">-- Tanpa REQ (Stock Based) --</option>';
  productionRequests.forEach(r => rq.appendChild(new Option(`${r.REQ_ID} - ${r.PROJECT_NAME}`, r.REQ_ID)));
  document.getElementById('lv1TargetSets').value = 30;
  document.getElementById('lv1UsePreprod').checked = true;
  document.getElementById('lv1BomContainer').innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu</div>';
  document.getElementById('lv1PreviewBody').innerHTML = '';
}
function closeLv1RequestPanel() { document.getElementById('panelLv1Request').style.display = 'none'; }

function onLv1ReqChange() {
  const rid = document.getElementById('lv1ReqId').value;
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(rid).trim());
  if (req && parseInt(req.QTY) > 0) { document.getElementById('lv1TargetSets').value = parseInt(req.QTY); renderLv1Preview(); }
}
function onLv1ProductChange() {
  const product = document.getElementById('lv1Product').value;
  const box = document.getElementById('lv1BomContainer');
  document.getElementById('lv1UsePreprod').checked = isPreprodSuggested(product);
  if (!product) { box.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu</div>'; renderLv1Preview(); return; }
  const boms = cacheMasterBOM.filter(b => b.PRODUCT_NAME === product && getRealComponents(b.BOM_ID).length > 0);
  if (boms.length === 0) { box.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Produk ini tidak punya BOM yang perlu dirakit (Lv1 → Lv2).</div>'; renderLv1Preview(); return; }
  box.innerHTML = boms.map(b => {
    const k = getRealComponents(b.BOM_ID);
    return `<div class="bom-tree-item"><div class="bom-tree-header">
      <input type="checkbox" class="lv1-bom-check" data-bom="${escapeHtml(b.BOM_ID)}" checked onchange="renderLv1Preview()" />
      <strong style="color:#93C5FD;font-family:monospace;font-size:0.8rem;">${escapeHtml(b.BOM_ID)}</strong>
      <span style="color:#FCD34D;font-family:monospace;font-size:0.75rem;">${escapeHtml(b.PARENT_ITEM_CODE) || '-'}</span>
      <strong style="font-size:0.8rem;">${escapeHtml(b.PARENT_ITEM_NAME) || '-'}</strong>
      <span class="badge-status" style="margin-left:auto;font-size:0.7rem;">${k.length} part Lv1</span></div></div>`;
  }).join('');
  renderLv1Preview();
}
function lv1SelectedItems() {
  const sets = parseInt(document.getElementById('lv1TargetSets').value) || 0;
  const items = [];
  document.querySelectorAll('.lv1-bom-check:checked').forEach(cb => {
    const bomId = cb.getAttribute('data-bom');
    getRealComponents(bomId).forEach(k => items.push({ bomId, code: k.COMPONENT_ITEM_CODE, name: k.COMPONENT_ITEM_NAME, qty: (k.QTY || 1) * sets, unit: k.UNIT || 'PCS' }));
  });
  return items;
}
function renderLv1Preview() {
  const tb = document.getElementById('lv1PreviewBody'); if (!tb) return;
  tb.innerHTML = lv1SelectedItems().map(i => `<tr><td>${escapeHtml(i.bomId)}</td><td><strong>${escapeHtml(i.code)}</strong></td><td>${escapeHtml(i.name)}</td><td style="color:#FCD34D;font-weight:bold;">${i.qty}</td><td>${escapeHtml(i.unit)}</td></tr>`).join('');
}
async function submitLv1Request() {
  if (!requireAccess()) return;
  const product = document.getElementById('lv1Product').value;
  const sets = parseInt(document.getElementById('lv1TargetSets').value) || 0;
  if (!product) { showMessage('Pilih Product dulu!', 'error'); return; }
  if (!document.getElementById('lv1UsePreprod').checked) {
    showMessage('Unit ini TANPA Pre-Production, jadi tidak perlu minta part Lv1. Langsung buat Perintah Produksi, lalu klik "Minta Lv2".', 'warning'); return;
  }
  if (sets < 1) { showMessage('Target sets minimal 1!', 'error'); return; }
  const items = lv1SelectedItems();
  if (items.length === 0) { showMessage('Pilih minimal 1 BOM!', 'error'); return; }
  const reqId = document.getElementById('lv1ReqId').value || null;
  const groupNo = genDocNo('RQ-LV1');
  showLoading();
  try {
    const rows = items.map(i => ({
      prp_id: null, detail_id: null, req_id: reqId, l1_item_code: i.code, l1_item_name: i.name,
      qty_requested: i.qty, qty_sent: 0, status: 'PENDING', requested_by: currentSession.username || 'PRODUCTION_MANAGER',
      req_type: 'LV1', request_group_no: groupNo, product_name: product, target_sets: sets, bom_id: i.bomId
    }));
    const ins = await sb.from('production_material_request').insert(rows);
    if (ins.error) throw new Error(ins.error.message);
    showMessage(`✅ Permintaan ${groupNo} (${rows.length} item part Lv1) terkirim ke Gudang.`);
    closeLv1RequestPanel();
    await fetchProductionMaterialRequest(); renderStatusMaterial();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}

// ---------- Permintaan bahan baku Lv2 langsung ke Gudang ----------
async function openLv2RequestPanel() {
  if (!requireAccess()) return;
  await fetchMasterBOMData();
  document.getElementById('panelLv2Request').style.display = 'block';
  const productSelect = document.getElementById('lv2Product');
  productSelect.innerHTML = '<option value="">-- Pilih Product --</option>';
  [...new Set(cacheMasterBOM.map(b => b.PRODUCT_NAME).filter(Boolean))].sort().forEach(product => {
    productSelect.appendChild(new Option(`${product}${isPreprodSuggested(product) ? '  ★ Pre-Production' : ''}`, product));
  });
  const reqSelect = document.getElementById('lv2ReqId');
  reqSelect.innerHTML = '<option value="">-- Tanpa REQ (Stock Based) --</option>';
  productionRequests.forEach(req => reqSelect.appendChild(new Option(`${req.REQ_ID} - ${req.PROJECT_NAME}`, req.REQ_ID)));
  document.getElementById('lv2TargetSets').value = 30;
  document.getElementById('lv2BomContainer').innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu</div>';
  document.getElementById('lv2PreviewBody').innerHTML = '';
}

function closeLv2RequestPanel() {
  document.getElementById('panelLv2Request').style.display = 'none';
}

function onLv2ReqChange() {
  const reqId = document.getElementById('lv2ReqId').value;
  const req = productionRequests.find(row => String(row.REQ_ID).trim() === String(reqId).trim());
  if (!req) return;
  const productSelect = document.getElementById('lv2Product');
  if ([...productSelect.options].some(option => option.value === req.PRODUCT_NAME)) {
    productSelect.value = req.PRODUCT_NAME;
    onLv2ProductChange();
  }
  if (parseInt(req.QTY) > 0) document.getElementById('lv2TargetSets').value = parseInt(req.QTY);
  renderLv2Preview();
}

function onLv2ProductChange() {
  const product = document.getElementById('lv2Product').value;
  const container = document.getElementById('lv2BomContainer');
  if (!product) {
    container.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Pilih Product dulu</div>';
    renderLv2Preview();
    return;
  }
  const boms = cacheMasterBOM.filter(bom => bom.PRODUCT_NAME === product);
  if (boms.length === 0) {
    container.innerHTML = '<div class="text-center text-muted" style="padding:1rem;">Tidak ada BOM bahan baku Lv2 untuk produk ini.</div>';
    renderLv2Preview();
    return;
  }
  container.innerHTML = boms.map(bom => `
    <div class="bom-tree-item">
      <div class="bom-tree-header">
        <input type="checkbox" class="lv2-bom-check" data-bom="${escapeHtml(bom.BOM_ID)}" checked onchange="renderLv2Preview()" />
        <strong style="color:#93C5FD;font-family:monospace;font-size:0.8rem;">${escapeHtml(bom.BOM_ID)}</strong>
        <span style="color:#FCD34D;font-family:monospace;font-size:0.75rem;">${escapeHtml(bom.PARENT_ITEM_CODE) || '-'}</span>
        <strong style="font-size:0.8rem;">${escapeHtml(bom.PARENT_ITEM_NAME) || '-'}</strong>
        <span class="badge-status" style="margin-left:auto;font-size:0.7rem;">PART Lv2</span>
      </div>
    </div>`).join('');
  renderLv2Preview();
}

function lv2SelectedItems() {
  const sets = parseInt(document.getElementById('lv2TargetSets').value) || 0;
  return [...document.querySelectorAll('.lv2-bom-check:checked')].map(checkbox => {
    const bom = cacheMasterBOM.find(item => String(item.BOM_ID) === String(checkbox.getAttribute('data-bom')));
    if (!bom) return null;
    return {
      bomId: bom.BOM_ID,
      code: bom.PARENT_ITEM_CODE || '-',
      name: bom.PARENT_ITEM_NAME || '-',
      qty: sets,
      unit: 'Set'
    };
  }).filter(Boolean);
}

function renderLv2Preview() {
  const tbody = document.getElementById('lv2PreviewBody');
  if (!tbody) return;
  tbody.innerHTML = lv2SelectedItems().map(item =>
    `<tr><td>${escapeHtml(item.bomId)}</td><td><strong>${escapeHtml(item.code)}</strong></td><td>${escapeHtml(item.name)}</td><td style="color:#FCD34D;font-weight:bold;">${item.qty}</td><td>${item.unit}</td></tr>`
  ).join('');
}

async function submitLv2Request() {
  if (!requireAccess()) return;
  const product = document.getElementById('lv2Product').value;
  const reqId = document.getElementById('lv2ReqId').value || null;
  const sets = parseInt(document.getElementById('lv2TargetSets').value) || 0;
  if (!product) { showMessage('Pilih Product dulu!', 'error'); return; }
  if (sets < 1) { showMessage('Target sets minimal 1!', 'error'); return; }
  const req = reqId ? productionRequests.find(row => String(row.REQ_ID).trim() === String(reqId).trim()) : null;
  if (reqId && (!req || req.PRODUCT_NAME !== product)) {
    showMessage('Product harus sesuai dengan Product pada REQ yang dipilih.', 'error');
    return;
  }
  const items = lv2SelectedItems();
  if (items.length === 0) { showMessage('Pilih minimal 1 bahan baku Lv2!', 'error'); return; }

  const groupNo = genDocNo('RQ-LV2');
  showLoading();
  try {
    const rows = items.map(item => ({
      prp_id: null, detail_id: null, req_id: reqId,
      l1_item_code: item.code, l1_item_name: item.name, qty_requested: item.qty, qty_sent: 0,
      status: 'PENDING', requested_by: currentSession.username || 'PRODUCTION_MANAGER',
      req_type: 'LV2', request_group_no: groupNo, product_name: product, target_sets: sets,
      bom_id: item.bomId, order_id: null, po_number: null
    }));
    const { error } = await sb.from('production_material_request').insert(rows);
    if (error) throw new Error(error.message);
    showMessage(`✅ Permintaan bahan baku Lv2 ${groupNo} (${rows.length} item) terkirim ke Gudang.`);
    closeLv2RequestPanel();
    await fetchProductionMaterialRequest();
    populateL1FinalAsmReqSelect();
    const receiptSelect = document.getElementById('l1FinalAsmReqSelect');
    if (receiptSelect) receiptSelect.value = `LV2_GROUP:${groupNo}`;
    await loadL1FinalAsmList();
  } catch (e) {
    showMessage(e.message, 'error');
  } finally { hideLoading(); }
}

// ---------- PRP: pilih permintaan Lv1 yang sudah diserahterimakan ----------
function isLv1RequestHandedOver(row) {
  return Boolean(row?.handover_no);
}

function getPrpLv1RequestModel(row) {
  const bom = cacheMasterBOM.find(item => String(item.BOM_ID) === String(row.bom_id));
  return String(bom?.MODEL || '').trim();
}

function parsePrpLv1GroupSelection(value) {
  if (!value) return { groupNo: '', model: '' };
  const [groupNo, model] = JSON.parse(value);
  return { groupNo, model };
}

function populatePrpLv1GroupSelect() {
  const sel = document.getElementById('prpLv1Group'); if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Permintaan Lv1 (sudah serah terima gudang) --</option>';
  const groups = new Map();
  (cacheProductionMatReq || []).filter(r => r.request_group_no && String(r.req_type || 'LV1').toUpperCase() === 'LV1')
    .filter(r => !String(r.prp_id || '').trim())
    .forEach(r => {
      if (!groups.has(r.request_group_no)) groups.set(r.request_group_no, new Map());
      const modelGroups = groups.get(r.request_group_no);
      const model = getPrpLv1RequestModel(r);
      if (!modelGroups.has(model)) modelGroups.set(model, []);
      modelGroups.get(model).push(r);
    });
  groups.forEach((modelGroups, groupNo) => {
    modelGroups.forEach((rows, model) => {
      if (!rows.every(isLv1RequestHandedOver)) return;
      const handoverNo = rows.find(r => r.handover_no)?.handover_no;
      const sentQty = rows.reduce((total, row) => total + Number(row.qty_sent || 0), 0);
      const handoverLabel = handoverNo ? `No. Serah Terima ${handoverNo}` : `Terkirim ${sentQty} unit`;
      const modelLabel = model || 'Model tidak diketahui';
      const label = `${groupNo} · ${modelLabel} · ${rows[0].product_name || '-'} · ${rows[0].target_sets || 0} sets · ${handoverLabel}`;
      sel.appendChild(new Option(label, JSON.stringify([groupNo, model])));
    });
  });
  if (sel.options.length === 1) {
    sel.appendChild(new Option('Belum ada permintaan Lv1 yang sudah diserahterimakan', ''));
  }
}
async function onPrpGroupChange() {
  const { groupNo, model } = parsePrpLv1GroupSelection(document.getElementById('prpLv1Group').value);
  const lock = v => ['prpProduct', 'prpReqId', 'prpTargetSets'].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = v; });
  if (!groupNo) { lock(false); return; }
  const rows = (cacheProductionMatReq || []).filter(r =>
    r.request_group_no === groupNo &&
    !String(r.prp_id || '').trim() &&
    getPrpLv1RequestModel(r) === model
  );
  if (!rows.length) return;
  lock(false);
  document.getElementById('prpProduct').value = rows[0].product_name || '';
  await onPrpProductChange();
  document.getElementById('prpReqId').value = rows[0].req_id || '';
  document.getElementById('prpTargetSets').value = rows[0].target_sets || 1;
  const boms = new Set(rows.map(r => String(r.bom_id)));
  document.querySelectorAll('.bom-check').forEach(cb => { cb.checked = boms.has(cb.getAttribute('data-bom')); cb.disabled = true; });
  renderMaterialPreview();
  lock(true);
}

// ---------- Perintah Produksi: boleh TANPA PRP (tanpa Pre-Production) ----------
async function openCreatePerintahProduksi() {
  await _openCreatePerintahProduksiOrig();
  await fetchMasterBOMData();
  const sel = document.getElementById('poOrderReqSelect');
  if (sel) {
    sel.innerHTML = '<option value="">-- Pilih REQ --</option>';
    productionRequests.forEach(r => sel.appendChild(new Option(`${r.REQ_ID} - ${r.PROJECT_NAME} (${r.PRODUCT_NAME}, ${r.QTY} unit)`, r.REQ_ID)));
  }
}
async function onPrpSelectedForOrder() {
  const sel = document.getElementById('poOrderReqSelect'); if (sel) sel.value = '';
  await _onPrpSelectedForOrderOrig();
}
async function onReqSelectedForOrder() {
  const rid = document.getElementById('poOrderReqSelect').value;
  if (!rid) return;
  document.getElementById('poOrderPrpSelect').value = '';
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === String(rid).trim());
  if (!req) return;
  const pid = getProductIdByName(req.PRODUCT_NAME) || '';
  document.getElementById('poOrderProductId').value = pid;
  orderVariantRows = [{ name: '', qty: parseInt(req.QTY) || 0 }]; renderVariantRows();
  document.getElementById('poOrderNumber').value = pid ? await generateOrderNumber(pid) : '(product_id tidak ditemukan)';
}
async function saveProductionOrder() {
  const prpId = document.getElementById('poOrderPrpSelect').value;
  if (prpId) return _saveProductionOrderOrig();
  if (!requireAccess()) return;
  const reqId = (document.getElementById('poOrderReqSelect')?.value || '').trim();
  const productId = document.getElementById('poOrderProductId').value.trim();
  const preparedBy = document.getElementById('poOrderPreparedBy').value.trim();
  if (!reqId) { showMessage('Pilih PRP (kalau memakai Pre-Production) ATAU pilih REQ (kalau tanpa Pre-Production).', 'error'); return; }
  if (!productId) { showMessage('PRODUCT_ID tidak ditemukan.', 'error'); return; }
  if (!preparedBy) { showMessage('Nama Manager Produksi wajib diisi!', 'error'); return; }
  const variants = orderVariantRows.filter(v => (parseInt(v.qty) || 0) > 0);
  if (variants.length === 0) { showMessage('Minimal 1 varian dengan QTY > 0!', 'error'); return; }
  const req = productionRequests.find(r => String(r.REQ_ID).trim() === reqId);
  if (!req) { showMessage(`REQ "${reqId}" tidak ditemukan.`, 'error'); return; }
  const productName = req ? req.PRODUCT_NAME : '-';
  let selectedBoms;
  try {
    selectedBoms = getProductionBomsForProductModel(productName, req.MODEL);
  } catch (e) {
    showMessage(e.message, 'error');
    return;
  }
  const model = String(req.MODEL || selectedBoms[0]?.MODEL || '-').trim();
  showLoading();
  try {
    const created = [];
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      const orderNumber = await getOrderNumberForVariant(productId, i === 0);
      const payload = {
        order_number: orderNumber, req_id: reqId, prp_id: null,
        po_number: document.getElementById('poOrderPoNumber').value.trim() || null,
        po_date: document.getElementById('poOrderPoDate').value || null, product_id: productId,
        product_name: productName, model_type: model,
        variant_name: v.name ? String(v.name).trim().toUpperCase() : null,
        qty_production: parseInt(v.qty), production_date: document.getElementById('poOrderDate').value || null,
        prepared_by: preparedBy, approved_by: document.getElementById('poOrderApprovedBy').value.trim() || null,
        acknowledged_by: document.getElementById('poOrderAcknowledgedBy').value.trim() || null, status: 'ISSUED',
        notes: document.getElementById('poOrderNotes').value.trim() || null, created_by: currentSession.username || 'PRODUCTION_MANAGER'
      };
      const ins = await sb.from('production_order').insert(payload).select('order_id').single();
      if (ins.error) throw new Error(ins.error.message);
      await snapshotBOMForProduct(ins.data.order_id, selectedBoms, payload.qty_production);
      created.push(orderNumber);
    }
    showMessage(`✅ ${created.length} Perintah Produksi (tanpa Pre-Production) diterbitkan: ${created.join(', ')}. Lanjut klik "Minta Lv2".`);
    closeCreatePerintahProduksi();
    await fetchProductionOrders(); renderPerintahProduksiList(); updateGroupBadges();
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}
function normalizeProductionBomModel(value) {
  const model = String(value || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  if (model === '-') return '';
  return ['P15', 'PM P15', 'PATIENT MONITOR P15'].includes(model) ? 'PM 15' : model;
}
function getProductionBomsForProductModel(productName, modelType) {
  const normalizeProduct = value => String(value || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  const product = normalizeProduct(productName);
  const productBoms = cacheMasterBOM.filter(b => normalizeProduct(b.PRODUCT_NAME) === product);
  if (productBoms.length === 0) throw new Error(`BOM untuk produk "${productName}" tidak ditemukan.`);

  const model = normalizeProductionBomModel(modelType);
  if (!model) {
    const modelKeys = new Set(productBoms.map(b => normalizeProductionBomModel(b.MODEL) || '(TANPA MODEL)'));
    if (modelKeys.size > 1) {
      throw new Error(`Model untuk produk "${productName}" wajib ditentukan karena terdapat beberapa BOM model.`);
    }
    return productBoms;
  }

  const matchingBoms = productBoms.filter(b => normalizeProductionBomModel(b.MODEL) === model);
  if (matchingBoms.length === 0) {
    throw new Error(`BOM untuk produk "${productName}" model "${modelType}" tidak ditemukan.`);
  }
  return matchingBoms;
}
async function snapshotBOMForProduct(orderId, boms, qtyProduction) {
  const items = []; let no = 1;
  for (const b of boms) {
    items.push({ order_id: orderId, no_urut: no++, kode_stok: b.PARENT_ITEM_CODE || '-', nama_komponen: b.PARENT_ITEM_NAME || '-', satuan: 'Set', jumlah: qtyProduction, parent_code: null, level: 1, is_sub_item: false });
    const { data: comps, error } = await sb.from('master_bom_detail').select('*').eq('bom_id', b.BOM_ID).not('component_item_code', 'is', null).neq('component_item_code', '');
    if (error) throw new Error(`Gagal memuat detail BOM ${b.BOM_ID}: ${error.message}`);
    (comps || []).forEach(c => {
      const code = String(c.component_item_code || '').trim(); if (!code || code === '-') return;
      items.push({ order_id: orderId, no_urut: no++, kode_stok: c.component_item_code, nama_komponen: '+ ' + (c.component_item_name || ''), satuan: c.unit || 'Pcs', jumlah: null, parent_code: b.PARENT_ITEM_CODE || null, level: 2, is_sub_item: true });
    });
  }
  if (items.length === 0) throw new Error('BOM terpilih tidak memiliki item.');
  const ins = await sb.from('production_order_items').insert(items);
  if (ins.error) throw new Error(ins.error.message);
}
function renderPerintahProduksiList() { _renderPerintahProduksiListOrig(); populateL1FinalAsmReqSelect(); }

// ---------- Permintaan bahan baku Lv2 ke Gudang (per No PO / Perintah Produksi) ----------
async function requestLv2ForOrder(orderId) {
  if (!requireAccess()) return;
  const order = (cacheProductionOrders || []).find(o => String(o.order_id) === String(orderId));
  if (!order) { showMessage('Perintah produksi tidak ditemukan.', 'error'); return; }
  showLoading();
  try {
    const ex = await sb.from('production_material_request').select('request_id').eq('req_type', 'LV2').eq('order_id', String(orderId)).limit(1);
    if (ex.error) throw new Error(ex.error.message);
    if ((ex.data || []).length > 0) { showMessage(`Permintaan Lv2 untuk ${order.order_number} sudah pernah dikirim ke gudang.`, 'warning'); return; }
    const { data: items, error } = await sb.from('production_order_items').select('*').eq('order_id', orderId).eq('is_sub_item', false).order('no_urut', { ascending: true });
    if (error) throw new Error(error.message);
    const prp = order.prp_id ? await resolveProductionPrp(order.prp_id) : null;
    if (order.prp_id && !prp) throw new Error(`PRP ${order.prp_id} tidak ditemukan.`);
    const resolvedReqId = prp
      ? (await resolvePrpRequestId(prp)) || (isPrpCode(order.req_id) ? null : order.req_id || null)
      : (isPrpCode(order.req_id) ? null : order.req_id || null);
    if (isPrpCode(order.req_id) && !resolvedReqId) {
      throw new Error(`REQ pada WO ${order.order_number} berisi kode PRP "${order.req_id}" dan tidak dapat dipulihkan dari grup PRP.`);
    }
    const rows = (items || []).filter(i => (Number(i.jumlah) || 0) > 0).map(i => ({
      prp_id: prp ? prp.prp_id : null, detail_id: null, req_id: resolvedReqId,
      l1_item_code: i.kode_stok, l1_item_name: i.nama_komponen, qty_requested: Number(i.jumlah), qty_sent: 0, status: 'PENDING',
      requested_by: currentSession.username || 'PRODUCTION_MANAGER', req_type: 'LV2', request_group_no: `LV2-${order.order_number}`,
      product_name: order.product_name, target_sets: order.qty_production, po_number: order.po_number || null, order_id: String(orderId)
    }));
    if (rows.length === 0) { showMessage('Tidak ada item Lv2 pada perintah produksi ini.', 'error'); return; }
    const ins = await sb.from('production_material_request').insert(rows);
    if (ins.error) throw new Error(ins.error.message);
    showMessage(`✅ Permintaan bahan Lv2 (${rows.length} item) untuk PO ${order.po_number || order.order_number} terkirim ke Gudang.`);
  } catch (e) { showMessage(e.message, 'error'); } finally { hideLoading(); }
}
async function requestLv2ForSelectedOrder() {
  const id = document.getElementById('l1FinalAsmReqSelect').value;
  if (!id) { showMessage('Pilih Perintah Produksi dulu.', 'error'); return; }
  await requestLv2ForOrder(id);
  await loadL1FinalAsmList();
}
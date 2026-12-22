// ================================================================
// INVENTORY MANAGEMENT SYSTEM — v5.2.0
// Changelog v5.2.0:
//   - ✅ FIX: Validasi WAJIB SN pada confirmFinishGoodReceive().
//      Inventory TIDAK BOLEH ACC unit FG jika sn_produksi kosong.
// Changelog v5.1.0:
//   - ✅ GAP-A FIX: submitCekStok() sekarang insert ke
//      inventory_purchase_request (bukan production_purchase_request
//      yang orphaned). PR otomatis muncul di tab Pengajuan Pembelian
//      dan bisa diproses Owner → Finance → Purchasing.
//   - ✅ GAP-A FIX: Auto PR untuk PARTIAL shortfall juga
//      (bukan hanya SHORTAGE full).
//   - ✅ GAP-A FIX: Duplicate guard — kalau item sudah punya PR aktif,
//      tidak dibuat PR baru (hanya notify user PR mana yang aktif).
//   - ✅ GAP-A FIX: Badge "PR: xxx" di kolom AKSI Material Request
//      untuk traceability.
//   - ✅ GAP-A FIX: Auto-refresh PR cache + stat bar + sidebar badge
//      setelah PR dibuat.
// Changelog v5.0.0:
//   - ✅ P0-A: Balance/Audit indicator di Master Stok (BAHAN BAKU)
//   - ✅ P0-B: Cross-Mutation extended 6 tipe (Demo↔FG, RND↔FG, RND→Demo, FG→Demo, FG→RND)
//   - ✅ P1-A: RND→Demo mutation button
//   - ✅ P1-B: Tab Harvest pindah dari Production ke Demo & RND
//   - ✅ P2: Batch traceability (production_batch_no → inventory_in.linked_batch_no)
//   - ✅ P3: Allocation dropdown di penerimaan FG (Commercial/Demo/RND)
//   - ✅ Q3: Mutasi tidak buat inventory_out baru (hanya audit log)
//   - ✅ Q3b: saveDemoUnit/saveRndUnit tidak buat inventory_out (fix double-count)
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ================================================================
// USER SESSION & ACCESS CONTROL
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
  const invPerm = perms.find(p => p.menu === 'inventory');
  userAccessLevel = invPerm ? String(invPerm.access).toUpperCase() : 'NONE';
  console.log('[Access] User:', currentSession.username, '| Inventory Access:', userAccessLevel);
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

function getCurrentUserName() {
  return currentSession.username || currentSession.full_name || 'ADMIN_GUDANG';
}

function blockEntirePage() {
  document.body.innerHTML = `
    <div style="min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(145deg, #0B1120, #0F172A); font-family: 'Inter', sans-serif; color: #E9EDF2; padding: 2rem;">
      <div style="max-width: 540px; width: 100%; text-align: center; padding: 3rem 2rem; background: rgba(17, 24, 39, 0.9); border: 2px solid rgba(239, 68, 68, 0.5); border-radius: 24px; box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.7);">
        <div style="width: 100px; height: 100px; margin: 0 auto 1.5rem; border-radius: 50%; background: rgba(239, 68, 68, 0.15); border: 2px solid rgba(239, 68, 68, 0.4); display: flex; align-items: center; justify-content: center;">
          <i class="fas fa-ban" style="font-size: 3rem; color: #EF4444;"></i>
        </div>
        <h1 style="font-size: 1.8rem; margin-bottom: 0.8rem; color: #FCA5A5;">🚫 AKSES DITOLAK</h1>
        <p style="font-size: 1rem; color: #94A3B8; line-height: 1.6; margin-bottom: 0.5rem;">
          Akun <strong style="color: #FCD34D;">${escapeHtml(currentSession.username || 'GUEST')}</strong>
          tidak memiliki izin untuk mengakses modul <strong style="color: #93C5FD;">Inventory</strong>.
        </p>
        <div style="margin-top: 2rem; display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
          <button onclick="window.location.href='Mainmenu.html'" style="padding: 10px 24px; border-radius: 40px; background: rgba(59, 130, 246, 0.2); border: 1px solid #3B82F6; color: #93C5FD; font-weight: 600; cursor: pointer; font-family: inherit;">Kembali ke Menu Utama</button>
          <button onclick="localStorage.removeItem('currentUser');window.location.href='index.html';" style="padding: 10px 24px; border-radius: 40px; background: rgba(239, 68, 68, 0.15); border: 1px solid #EF4444; color: #FCA5A5; font-weight: 600; cursor: pointer; font-family: inherit;">Logout</button>
        </div>
      </div>
    </div>
  `;
}

function setupReadOnlyMode() {
  if (userAccessLevel === 'NONE') {
    console.warn('[Access] Blocking page — user:', currentSession.username || 'GUEST');
    blockEntirePage();
    return;
  }
  if (userAccessLevel !== 'READ') return;

  isReadOnlyMode = true;
  document.body.classList.add('readonly-mode');
  insertReadOnlyBanner();

  document.addEventListener('click', function(e) {
    if (!isReadOnlyMode) return;
    if (e.target.closest('#tabHeaders')) return;
    if (e.target.closest('[data-allow-readonly="true"]')) return;
    const inBody = e.target.closest('.card-elegant');
    if (!inBody) return;
    const interactive = e.target.closest('input, button, select, textarea');
    if (!interactive) return;
    if (interactive.tagName === 'INPUT' && interactive.hasAttribute('readonly')) return;
    if (interactive.classList.contains('pjt-subtab')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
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
    e.preventDefault();
    showReadOnlyToast();
  }, true);

  document.addEventListener('mousedown', function(e) {
    if (!isReadOnlyMode) return;
    const el = e.target;
    if ((el.tagName || '').toUpperCase() !== 'SELECT') return;
    if (!el.closest('.card-elegant')) return;
    if (el.hasAttribute('data-allow-readonly')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showReadOnlyToast();
    return false;
  }, true);

  document.addEventListener('submit', function(e) {
    if (!isReadOnlyMode) return;
    if (!e.target.closest('.card-elegant')) return;
    e.preventDefault();
    showReadOnlyToast();
  }, true);

  document.addEventListener('change', function(e) {
    if (!isReadOnlyMode) return;
    const el = e.target;
    if (el.tagName !== 'INPUT' || el.type !== 'checkbox') return;
    if (!el.closest('.card-elegant')) return;
    el.checked = !el.checked;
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
// STATE CACHE
// ================================================================
let cacheMasterItems = [];
let cacheMasterBom = [];
let cacheBomDetail = [];
let cacheManufacturers = [];
let cacheProducts = [];
let cacheInventoryIn = [];
let cacheInventoryOut = [];
let cacheTotalStock = [];
let cacheProductionMaterialReq = [];
let cacheProductionOrderModels = [];
let cacheProductionPrpModels = [];
let cacheProductionRequestModels = [];
let cachePurchaseRequests = [];
let cacheL1Returns = [];

let cacheInventoryFinishGood = [];
let cacheInvFgSelection = new Set();

let currentBomBreakdownList = [];
let currentOutBomBreakdownList = [];

let cachePjtMarketing = [];
let cachePjtMarketingTracking = [];
let cacheFgAvailable = [];

let cachePjtDemo = [];
let cachePjtDemoTracking = [];
let cacheDemoUnits = [];
let currentDemoSub = 'units';
let currentCsvFile = null;
let pjtRealtimeChannel = null;

// Batch A
let cacheRndUnits = [];

// Batch B
let cacheDemoLoans = [];
let cacheRndLoans = [];
let currentLoanSub = 'new';
let currentRndSub = 'units';

// Batch C + E
let cacheOpnameSessions = [];
let cacheOpnameItems = [];
let currentOpnameSessionId = null;

// Mutation v5.0 — supports 6 types
let currentMutationType = null;
let currentMutationUnitId = null;

const MUTATION_MATRIX = {
  'DEMO_TO_FG':  { from:'DEMO', to:'FG',   title:'Kembalikan Demo → Finish Good', desc:'Unit demo dikembalikan ke pool FG siap jual.', targetGudang:'Gudang Utama',      needsSn:false },
  'RND_TO_FG':   { from:'RND',  to:'FG',   title:'Mutasi RND → Finish Good',       desc:'Unit RND dijadikan FG komersial.',            targetGudang:'Gudang Utama',      needsSn:false },
  'FG_TO_DEMO':  { from:'FG',   to:'DEMO', title:'Kirim FG → Pool Demo',           desc:'FG dialihkan jadi unit demo (pameran, dsb).', targetGudang:'Gudang Demo',       needsSn:true, snLabel:'SN DEMO *', snPh:'SN DEMO-XXX' },
  'FG_TO_RND':   { from:'FG',   to:'RND',  title:'Kirim FG → Pool RND',            desc:'FG dialihkan jadi unit RND / sampel TKDN.',   targetGudang:'Gudang RND',        needsSn:true, snLabel:'SN RND *',  snPh:'SN RND-XXX'  },
  'RND_TO_DEMO': { from:'RND',  to:'DEMO', title:'Mutasi RND → Demo',              desc:'Unit RND dialihkan jadi unit demo.',          targetGudang:'Gudang Demo',       needsSn:true, snLabel:'SN DEMO *', snPh:'SN DEMO-XXX' }
};

// FASE 2 — Reorg UI
let currentInvSub = 'in';
let currentDemoRndSub = 'demo';
let cacheManufacturerSerialRows = [];

// BATCH D — Finishing / Packing / Manifest
let currentPoSub = 'list';
let currentFinishingSub = 'request';
let cacheFinishingRequests = [];
let cachePackingRecords = [];
let cacheShippingManifests = [];
let currentPackingFinishing = null;
let cacheFinishingPickPool = [];

let cekTokoAutoQty = 0;

let currentProdSub = 'pjt';
let cacheProdPjtRequest = [];

let cacheInventoryPR = [];
let prSelectedItems = new Set();
let currentPrSub = 'rekomendasi';

let currentWarehouseRevisiItem = null;

let cacheHarvestRequests = [];
let currentHarvestRequest = null;
let harvestDonorUnitsCache = [];

// ================================================================
// BOOTSTRAP
// ================================================================
document.addEventListener("DOMContentLoaded", () => {
  loadUserSession();

  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    setupReadOnlyMode();
    console.warn('[Bootstrap] Akses ditolak — data TIDAK dimuat.');
    return;
  }

  renderUserWidget();
  setupReadOnlyMode();

  setupTabNavigation();
  setDefaultDates();
  loadAllInventoryData();
  setupPjtCsvListener();
});

// ================================================================
// TAB NAVIGATION
// ================================================================
function setupTabNavigation() {
  const tabs = document.querySelectorAll("#tabHeaders .tab-item[data-tab]");
  const panels = document.querySelectorAll(".tab-panel");
  tabs.forEach(tab => {
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      tabs.forEach(t => t.classList.remove("active"));
      panels.forEach(p => p.classList.remove("active-panel"));
      tab.classList.add("active");
      const targetId = tab.getAttribute("data-tab");
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.add("active-panel");

      if (targetId === 'tabProduction') switchProdSub(currentProdSub);
      if (targetId === 'tabRequestPJT') switchPoSub(currentPoSub);
      if (targetId === 'tabDemoRnd') switchDemoRndSub(currentDemoRndSub);
      if (targetId === 'tabPeminjaman') switchLoanSub(currentLoanSub);
      if (targetId === 'tabInventory') switchInvSub(currentInvSub);
      if (targetId === 'tabTotalStok') loadMasterStock();
      if (targetId === 'tabStockOpname') loadStockOpnameSessions();
      if (targetId === 'tabPengajuanPR') loadInventoryPR();
    });
  });
}

function setDefaultDates() {
  const now = new Date();
  const isoString = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
  ["inTransDate", "outTransDate"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = isoString;
  });
}

function confirmExit() {
  if (!window.confirm('Keluar dari halaman Inventory dan kembali ke Menu Utama?')) return;
  window.location.href = 'Mainmenu.html';
}
window.confirmExit = confirmExit;

function openStockCheckDialog(itemCode, qtyReq, requestId) {
  const modal = document.getElementById('stockCheckModal');
  if (!modal) return;
  const codeDisplay = document.getElementById('stockCheckCodeDisplay');
  const qtyDisplay = document.getElementById('stockCheckQtyReq');
  const actualInput = document.getElementById('stockCheckQtyActual');
  const codeInput = document.getElementById('stockCheckItemCode');
  const requestInput = document.getElementById('stockCheckRequestId');
  if (codeDisplay) codeDisplay.value = itemCode || '';
  if (qtyDisplay) qtyDisplay.value = qtyReq || 0;
  if (actualInput) actualInput.value = qtyReq || 0;
  if (codeInput) codeInput.value = itemCode || '';
  if (requestInput) requestInput.value = requestId || '';
  modal.style.display = 'flex';
}

function closeStockCheckDialog() {
  const modal = document.getElementById('stockCheckModal');
  if (modal) modal.style.display = 'none';
}

function resetStockCheckDialog() {
  const qtyReq = document.getElementById('stockCheckQtyReq')?.value || 0;
  const actualInput = document.getElementById('stockCheckQtyActual');
  if (actualInput) actualInput.value = qtyReq;
}

async function confirmStockCheck(status) {
  const requestId = document.getElementById('stockCheckRequestId')?.value;
  const qtyActual = parseFloat(document.getElementById('stockCheckQtyActual')?.value) || 0;
  if (!requestId) {
    alert('Request tidak valid.');
    return;
  }
  const qtyRequested = parseFloat(document.getElementById('stockCheckQtyReq')?.value) || 0;
  const { error } = await _supabase
    .from('production_material_request')
    .update({
      status,
      qty_available: qtyActual,
      checked_at: new Date().toISOString(),
      checked_by: getCurrentUserName()
    })
    .eq('request_id', requestId);
  if (error) {
    console.error('[confirmStockCheck]', error);
    alert('Gagal menyimpan hasil cek stok: ' + error.message);
    return;
  }
  closeStockCheckDialog();
  await loadRequestFromProduction();
  showMessage(status === 'APPROVED'
    ? `Stok tersedia${qtyActual >= qtyRequested ? '' : ' (stok aktual kurang dari permintaan)'}.`
    : 'Permintaan ditandai SHORTAGE.', status === 'APPROVED');
}

window.openStockCheckDialog = openStockCheckDialog;
window.closeStockCheckDialog = closeStockCheckDialog;
window.resetStockCheckDialog = resetStockCheckDialog;
window.confirmStockCheck = confirmStockCheck;

function showLoading(show = true) {
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.style.display = show ? "flex" : "none";
}

function showMessage(msg, isSuccess = true) {
  const container = document.getElementById("msgContainer");
  if (!container) return;
  container.innerHTML = `<div class="${isSuccess ? 'msg-success' : 'msg-error'}">${msg}</div>`;
  setTimeout(() => { container.innerHTML = ""; }, 7000);
}

function upperCaseInput(elem) { if (elem) elem.value = elem.value.toUpperCase(); }

function calculateTotalHarga(prefix) {
  const hargaEl = document.getElementById(prefix + "Harga");
  const pajakEl = document.getElementById(prefix + "Pajak");
  const totalEl = document.getElementById(prefix + "TotalHarga");
  if (!hargaEl || !pajakEl || !totalEl) return;
  const harga = parseFloat(hargaEl.value) || 0;
  const pajakPersen = parseFloat(pajakEl.value) || 0;
  totalEl.value = (harga + (harga * pajakPersen / 100)).toFixed(2);
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatDate(iso, withTime = true) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (withTime) {
      return d.toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
    }
    return d.toLocaleDateString('id-ID', { day:'2-digit', month:'short', year:'numeric' });
  } catch { return '-'; }
}

// ================================================================
// LOAD ALL DATA
// ================================================================
async function loadAllInventoryData() {
  if (userAccessLevel === 'NONE') return;

  showLoading(true);
  try {
    await Promise.all([
      fetchMasterData(),
      fetchInventoryIn(),
      fetchInventoryOut(),
      fetchProductionMaterialReq(),
      fetchPurchaseRequests(),
      fetchL1Returns(),
      fetchInventoryFinishGood(),
      fetchInventoryPR(),
      fetchHarvestRequests(),
      fetchRndUnits(),
      loadLoanRequests()
    ]);

    await triggerRecalculateTotalStock();
    await fetchTotalStock();

    renderDashboard();
    renderInventoryInTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    renderExpiredTable();
    renderProductionRequestTable();
    renderL1ReturnTable();
    renderInventoryFinishGoodTable();
    renderHarvestRequestsTable();

    populateManufacturerDropdowns();
    populateItemDropdowns('IN');
    populateItemDropdowns('OUT');

    filterBomProductDropdown();
    filterOutBomProductDropdown();
    populateDashboardFilterDropdowns();
    populateDashboardProductFilter();
    populateTotalStockFilters();

    populatePrFilterManuf();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrSidebarBadge();
    updatePrStatBar();
    updatePrSayaRevisiBadge();

    const activeTab = document.querySelector('.sidebar-tabs .tab-item.active')?.getAttribute('data-tab');
    if (activeTab === 'tabProduction') {
      if (currentProdSub === 'pjt') loadProdPjtRequest();
    }
    if (activeTab === 'tabInventory' && currentInvSub === 'sn') loadManufacturerSerialRequests();
    if (activeTab === 'tabDemoRnd' && currentDemoRndSub === 'harvest') {
      loadHarvestRequests();
    }
    if (activeTab === 'tabRequestPJT') switchPoSub(currentPoSub);

    showMessage("Data Inventory berhasil disinkronisasi dengan Cloud Database.", true);
  } catch (err) {
    console.error("Error loading inventory data:", err);
    showMessage("Gagal koneksi ke Cloud!", false);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// FETCH MASTER & TABLES
// ================================================================
async function fetchMasterData() {
  try {
    const { data: items } = await _supabase.from("master_item").select("*");
    cacheMasterItems = items || [];
    const { data: mbom } = await _supabase.from("master_bom").select("*");
    cacheMasterBom = mbom || [];
    const { data: dbom } = await _supabase.from("master_bom_detail").select("*");
    cacheBomDetail = dbom || [];
    const { data: manfs } = await _supabase.from("master_manufacturer").select("*");
    cacheManufacturers = manfs || [];
    const { data: prods } = await _supabase.from("master_product").select("*");
    cacheProducts = prods || [];
  } catch (e) { console.error("Fetch master error:", e); }
}

async function fetchInventoryIn() {
  try {
    const { data } = await _supabase.from("inventory_in").select("*").order("created_date", { ascending: false });
    cacheInventoryIn = data || [];
  } catch (e) { cacheInventoryIn = []; }
}

async function fetchInventoryOut() {
  try {
    const { data } = await _supabase.from("inventory_out").select("*").order("created_date", { ascending: false });
    cacheInventoryOut = data || [];
  } catch (e) { cacheInventoryOut = []; }
}

async function fetchTotalStock() {
  try {
    const { data } = await _supabase.from("total_stok").select("*").order("item_code", { ascending: true });
    cacheTotalStock = data || [];
  } catch (e) { cacheTotalStock = []; }
}

async function fetchProductionMaterialReq() {
  try {
    const [requests, orders, prps, productionRequests] = await Promise.all([
      _supabase.from("production_material_request").select("*").order("requested_at", { ascending: false }),
      _supabase.from("production_order").select("order_id,product_name,model_type"),
      _supabase.from("production_prp").select("prp_id,product_name,model_type"),
      _supabase.from("production_request").select("req_id,product_name,model")
    ]);
    if (requests.error) throw requests.error;
    if (orders.error) throw orders.error;
    if (prps.error) throw prps.error;
    if (productionRequests.error) throw productionRequests.error;
    cacheProductionMaterialReq = requests.data || [];
    cacheProductionOrderModels = orders.data || [];
    cacheProductionPrpModels = prps.data || [];
    cacheProductionRequestModels = productionRequests.data || [];
  } catch (e) {
    console.error('fetchProductionMaterialReq error:', e);
    cacheProductionMaterialReq = [];
    cacheProductionOrderModels = [];
    cacheProductionPrpModels = [];
    cacheProductionRequestModels = [];
  }
}

async function fetchPurchaseRequests() {
  try {
    const { data, error } = await _supabase.from("production_purchase_request").select("*").order("created_date", { ascending: false });
    if (error) throw error;
    cachePurchaseRequests = data || [];
  } catch (e) { cachePurchaseRequests = []; }
}

async function fetchL1Returns() {
  try {
    const { data, error } = await _supabase.from('production_l1_return').select('*').order('created_date', { ascending: false });
    if (error) throw error;
    cacheL1Returns = data || [];
  } catch (e) { console.error('fetchL1Returns error:', e); cacheL1Returns = []; }
}

async function resolveL1ReturnReferences(row) {
  const reqId = String(row.req_id || '').trim();
  const prpRef = String(row.prp_id || '').trim();
  const reqIdIsPrpCode = /^PRP-/i.test(reqId);

  if (reqId && !reqIdIsPrpCode && !prpRef) {
    return { reqId, prpId: row.prp_id || null, prpCode: null };
  }
  if (!prpRef) {
    if (!reqIdIsPrpCode) return { reqId: reqId || null, prpId: null, prpCode: null };
    throw new Error(`Referensi request berisi kode PRP "${reqId}", tetapi PRP terkait tidak tersedia.`);
  }

  const { data: byId, error: idError } = await _supabase.from('production_prp')
    .select('prp_id, prp_code, req_id').eq('prp_id', prpRef).limit(1).maybeSingle();
  if (idError) throw new Error(`Gagal mencari referensi PRP ${prpRef}: ${idError.message}`);
  let data = byId;
  if (!data) {
    const { data: byCode, error: codeError } = await _supabase.from('production_prp')
      .select('prp_id, prp_code, req_id').eq('prp_code', prpRef).limit(1).maybeSingle();
    if (codeError) throw new Error(`Gagal mencari referensi PRP ${prpRef}: ${codeError.message}`);
    data = byCode;
  }
  if (!data) {
    if (reqId && !reqIdIsPrpCode) {
      return {
        reqId,
        prpId: row.prp_id || null,
        prpCode: prpRef
      };
    }
    throw new Error(`PRP ${prpRef} tidak ditemukan; penerimaan L1 dibatalkan.`);
  }

  const resolvedReqId = String(data.req_id || '').trim();
  if (/^PRP-/i.test(resolvedReqId)) {
    throw new Error(`REQ pada PRP ${data.prp_code || prpRef} masih berisi kode PRP "${resolvedReqId}". Perbaiki relasi REQ pada data PRP terlebih dahulu.`);
  }
  return {
    reqId: resolvedReqId || null,
    prpId: data.prp_id,
    prpCode: data.prp_code || prpRef
  };
}

async function fetchInventoryFinishGood() {
  try {
    const { data, error } = await _supabase
      .from('production_finish_good').select('*')
      .in('status', ['SENT', 'RECEIVED', 'MUTATED_TO_DEMO', 'MUTATED_TO_RND', 'ON_LOAN'])
      .order('sent_at', { ascending: false });
    if (error) throw error;
    cacheInventoryFinishGood = data || [];
  } catch (e) { console.error('fetchInventoryFinishGood error:', e); cacheInventoryFinishGood = []; }
}

async function fetchInventoryPR() {
  try {
    const { data, error } = await _supabase
      .from('inventory_purchase_request')
      .select('*')
      .order('requested_at', { ascending: false });
    if (error) {
      if (String(error.message || '').includes('does not exist') || String(error.code) === '42P01') {
        cacheInventoryPR = [];
        return;
      }
      throw error;
    }
    cacheInventoryPR = data || [];
  } catch (e) {
    console.error('fetchInventoryPR error:', e);
    cacheInventoryPR = [];
  }
}

async function fetchHarvestRequests() {
  try {
    const { data, error } = await _supabase
      .from('service_part_harvest_request')
      .select('*')
      .order('requested_at', { ascending: false });
    if (error) {
      if (String(error.message || '').includes('does not exist') || String(error.code) === '42P01') {
        cacheHarvestRequests = [];
        return;
      }
      throw error;
    }
    cacheHarvestRequests = data || [];
  } catch (e) {
    console.error('fetchHarvestRequests error:', e);
    cacheHarvestRequests = [];
  }
}

async function fetchRndUnits() {
  try {
    const { data, error } = await _supabase
      .from('rnd_unit')
      .select('*')
      .order('rnd_no', { ascending: true });
    if (error) {
      if (String(error.message || '').includes('does not exist') || String(error.code) === '42P01') {
        cacheRndUnits = [];
        return;
      }
      throw error;
    }
    cacheRndUnits = data || [];
  } catch (e) {
    console.error('fetchRndUnits error:', e);
    cacheRndUnits = [];
  }
}

// ================================================================
// POPULATE DROPDOWNS
// ================================================================
function populateManufacturerDropdowns() {
  let optionsHtml = `<option value="">-- Pilih Manufacturer --</option>`;
  const setManuf = new Set();
  cacheManufacturers.forEach(m => { const name = m.manufacturer_name; if (name) setManuf.add(name); });
  cacheMasterItems.forEach(i => { const name = i.manufacturer_name; if (name && name !== '-') setManuf.add(name); });
  Array.from(setManuf).sort().forEach(m => { optionsHtml += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`; });
  ["inManufacturerName", "outManufacturerName", "inBomManuf", "outBomManuf"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = optionsHtml;
  });
}

function populateDashboardFilterDropdowns() {
  const filterManuf = document.getElementById("filterDashboardManuf");
  const filterCat = document.getElementById("filterDashboardCategory");
  if (!filterManuf || !filterCat) return;
  let manufHtml = `<option value="">-- Semua Manufacture --</option>`;
  let catHtml = `<option value="">-- Semua Category --</option>`;
  const setManuf = new Set();
  const setCat = new Set();
  cacheTotalStock.forEach(s => {
    if (s.manufacturer_name && s.manufacturer_name !== '-') setManuf.add(s.manufacturer_name);
    if (s.category && s.category !== '-') setCat.add(s.category);
  });
  Array.from(setManuf).sort().forEach(m => { manufHtml += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`; });
  Array.from(setCat).sort().forEach(c => { catHtml += `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`; });
  filterManuf.innerHTML = manufHtml;
  filterCat.innerHTML = catHtml;
  applyDashboardFilter();
}

function populateDashboardProductFilter() {
  const sel = document.getElementById('filterDashboardProduct');
  if (!sel) return;
  const prev = sel.value;
  const set = new Set();
  (cacheTotalStock || []).forEach(s => { if (s.product_name) set.add(s.product_name); });
  let html = `<option value="">-- Semua Product --</option>`;
  [...set].sort().forEach(p => html += `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`);
  sel.innerHTML = html;
  if (prev) sel.value = prev;
}

function onDashboardProductChange() {
  const productSel = document.getElementById('filterDashboardProduct');
  const typeSel = document.getElementById('filterDashboardType');
  if (!typeSel) return;
  const product = productSel?.value || '';
  const set = new Set();
  (cacheTotalStock || []).forEach(s => {
    if (!product || s.product_name === product) {
      if (s.model) set.add(s.model);
    }
  });
  let html = `<option value="">-- Semua Type --</option>`;
  [...set].sort().forEach(m => html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`);
  typeSel.innerHTML = html;
  applyDashboardFilter();
}

function populateTotalStockFilters() {
  const manufSel = document.getElementById('tsFilterManuf');
  const prodSel = document.getElementById('tsFilterProduct');
  if (manufSel) {
    const prev = manufSel.value;
    const setM = new Set();
    (cacheTotalStock || []).forEach(s => { if (s.manufacturer_name) setM.add(s.manufacturer_name); });
    let html = `<option value="">-- Semua Manuf --</option>`;
    [...setM].sort().forEach(m => html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`);
    manufSel.innerHTML = html;
    if (prev) manufSel.value = prev;
  }
  if (prodSel) {
    const prev = prodSel.value;
    const setP = new Set();
    (cacheProducts || []).forEach(product => {
      const name = String(product.product_name || '').trim();
      if (name) setP.add(name);
    });
    (cacheMasterBom || []).forEach(bom => {
      const name = String(bom.product_name || '').trim();
      if (name) setP.add(name);
    });
    (cacheTotalStock || []).forEach(stock => {
      const name = String(stock.product_name || '').trim();
      if (name) setP.add(name);
    });
    let html = `<option value="">-- Semua Nama Unit --</option>`;
    [...setP].sort().forEach(p => html += `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`);
    prodSel.innerHTML = html;
    if (setP.has(prev)) prodSel.value = prev;
  }
  onTsProductChange(true);
}

function onTsProductChange(preserveType = false) {
  const productSel = document.getElementById('tsFilterProduct');
  const typeSel = document.getElementById('tsFilterType');
  if (!typeSel) return;
  const product = productSel?.value || '';
  const previousType = typeSel.value;
  const set = new Set();
  const addModel = (model, productName) => {
    const name = String(productName || '').trim();
    const type = String(model || '').trim();
    if (type && (!product || name === product)) set.add(type);
  };
  (cacheProducts || []).forEach(item => addModel(item.model, item.product_name));
  (cacheMasterBom || []).forEach(bom => addModel(bom.model, bom.product_name));
  (cacheTotalStock || []).forEach(stock => addModel(stock.model, stock.product_name));
  let html = `<option value="">-- Semua Tipe Unit --</option>`;
  [...set].sort().forEach(m => html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`);
  typeSel.innerHTML = html;
  if (preserveType && set.has(previousType)) typeSel.value = previousType;
  renderTotalStockTable();
}

function getStockItemCodesForUnitFilters(productName, model) {
  const normalizedProduct = String(productName || '').trim().toUpperCase();
  const normalizedModel = String(model || '').trim().toUpperCase();
  const matchingBoms = (cacheMasterBom || []).filter(bom =>
    (!normalizedProduct || String(bom.product_name || '').trim().toUpperCase() === normalizedProduct) &&
    (!normalizedModel || String(bom.model || '').trim().toUpperCase() === normalizedModel)
  );
  const bomIds = new Set(matchingBoms.map(bom => String(bom.bom_id || '').trim()).filter(Boolean));
  const itemCodes = new Set();

  matchingBoms.forEach(bom => {
    const code = String(bom.parent_item_code || '').trim().toUpperCase();
    if (code) itemCodes.add(code);
  });
  (cacheBomDetail || []).forEach(detail => {
    if (!bomIds.has(String(detail.bom_id || '').trim())) return;
    const code = String(detail.component_item_code || '').trim().toUpperCase();
    if (code && code !== '-') itemCodes.add(code);
  });

  return itemCodes;
}

function applyDashboardFilter() {
  const manuf = document.getElementById("filterDashboardManuf")?.value || "";
  const cat   = document.getElementById("filterDashboardCategory")?.value || "";
  const prod  = document.getElementById("filterDashboardProduct")?.value || "";
  const type  = document.getElementById("filterDashboardType")?.value || "";
  const tbody = document.getElementById("tableBodyDashboardFilter");
  if (!tbody) return;

  const filtered = cacheTotalStock.filter(s => {
    if (manuf && s.manufacturer_name !== manuf) return false;
    if (cat && s.category !== cat) return false;
    if (prod && s.product_name !== prod) return false;
    if (type && s.model !== type) return false;
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">Tidak ada data</td></tr>`;
    return;
  }
  let html = "";
  filtered.forEach(row => {
    html += `<tr><td><strong>${escapeHtml(row.item_code)}</strong></td><td>${escapeHtml(row.item_name)}</td><td>${escapeHtml(row.manufacturer_name) || '-'}</td><td>${escapeHtml(row.category) || '-'}</td><td>${escapeHtml(row.unit) || 'PCS'}</td><td style="color:#10B981;font-weight:bold;">${row.current_stock || 0}</td></tr>`;
  });
  tbody.innerHTML = html;
}

function populateItemDropdowns(type) {
  const selectElem = document.getElementById(type === 'IN' ? 'inItemCode' : 'outItemCode');
  if (!selectElem) return;
  let html = `<option value="">-- Semua Item --</option>`;
  cacheMasterItems.forEach(item => {
    const code = item.item_code;
    const name = item.item_name;
    if (code) html += `<option value="${escapeHtml(code)}">${escapeHtml(code)} - ${escapeHtml(name)}</option>`;
  });
  selectElem.innerHTML = html;
}

function filterItemOptions(type) {
  const categoryElem = document.getElementById(type === 'IN' ? 'inCategory' : 'outCategory');
  const selectElem = document.getElementById(type === 'IN' ? 'inItemCode' : 'outItemCode');
  if (!categoryElem || !selectElem) return;
  const selectedCategory = categoryElem.value.toUpperCase();
  let html = `<option value="">-- Semua Item --</option>`;
  cacheMasterItems.forEach(item => {
    const code = item.item_code;
    const name = item.item_name;
    const itemCat = String(item.category || '').toUpperCase();
    if (!selectedCategory || itemCat.includes(selectedCategory)) {
      if (code) html += `<option value="${escapeHtml(code)}">${escapeHtml(code)} - ${escapeHtml(name)}</option>`;
    }
  });
  selectElem.innerHTML = html;
}

function autoFillItemDetails(type) {
  const itemCode = document.getElementById(type === 'IN' ? 'inItemCode' : 'outItemCode')?.value;
  if (!itemCode) return;
  const item = cacheMasterItems.find(i => String(i.item_code).trim() === String(itemCode).trim());
  if (type === 'IN') {
    document.getElementById("inListCategory").value = item ? (item.list_category || '-') : '-';
    document.getElementById("inUnit").value = item ? (item.unit || 'PCS') : 'PCS';
  } else {
    document.getElementById("outListCategory").value = item ? (item.list_category || '-') : '-';
    document.getElementById("outUnit").value = item ? (item.unit || 'PCS') : 'PCS';
    const stockRecord = cacheTotalStock.find(s => String(s.item_code).trim() === String(itemCode).trim());
    document.getElementById("outCurrentStock").value = stockRecord ? stockRecord.current_stock : 0;
  }
}

// ================================================================
// RENDER DASHBOARD & BASIC TABLES
// ================================================================
function renderDashboard() {
  document.getElementById("totalTransIn").innerText = cacheInventoryIn.length;
  document.getElementById("totalTransOut").innerText = cacheInventoryOut.length;
  document.getElementById("totalUniqueItems").innerText = cacheTotalStock.length;
  const warningCount = cacheTotalStock.filter(s => s.stock_status && (s.stock_status.includes("Warning") || s.stock_status.includes("Habis"))).length;
  document.getElementById("totalWarningStock").innerText = warningCount;
}

// ================================================================
// GAP A FIX: Material Request table — now shows active PR badge
// ================================================================
function getProductionRequestFilterMeta(row) {
  const order = cacheProductionOrderModels.find(item => String(item.order_id) === String(row.order_id));
  const prp = cacheProductionPrpModels.find(item => String(item.prp_id) === String(row.prp_id));
  const bom = cacheMasterBom.find(item => String(item.bom_id) === String(row.bom_id));
  const request = cacheProductionRequestModels.find(item => String(item.req_id).trim() === String(row.req_id || '').trim());
  const model = String(bom?.model || order?.model_type || prp?.model_type || request?.model || '').trim().toUpperCase().replace(/^NAB\s+/, '').replace(/\s+/g, ' ');
  return {
    unit: String(row.product_name || order?.product_name || prp?.product_name || bom?.product_name || request?.product_name || '').trim(),
    model: ['P15', 'PM P15', 'PATIENT MONITOR P15'].includes(model) ? 'PM 15' : model
  };
}

function populateProductionRequestFilters() {
  const unitSelect = document.getElementById('reqProdFilterUnit');
  const modelSelect = document.getElementById('reqProdFilterModel');
  if (!unitSelect || !modelSelect) return;

  const previousUnit = unitSelect.value;
  const previousModel = modelSelect.value;
  const unitValues = new Set();
  (cacheProductionMaterialReq || []).forEach(row => {
    const unit = getProductionRequestFilterMeta(row).unit;
    if (unit) unitValues.add(unit);
  });
  unitSelect.innerHTML = `<option value="">-- Semua Nama Unit --</option>${[...unitValues].sort().map(unit =>
    `<option value="${escapeHtml(unit)}">${escapeHtml(unit)}</option>`
  ).join('')}`;
  if (unitValues.has(previousUnit)) unitSelect.value = previousUnit;

  const selectedUnit = unitSelect.value;
  const modelValues = new Set();
  (cacheProductionMaterialReq || []).forEach(row => {
    const meta = getProductionRequestFilterMeta(row);
    if ((!selectedUnit || meta.unit === selectedUnit) && meta.model) modelValues.add(meta.model);
  });
  modelSelect.innerHTML = `<option value="">-- Semua Model --</option>${[...modelValues].sort().map(model =>
    `<option value="${escapeHtml(model)}">${escapeHtml(model)}</option>`
  ).join('')}`;
  if (modelValues.has(previousModel)) modelSelect.value = previousModel;
}

function renderProductionRequestTable() {
  const tbody = document.getElementById("tableBodyRequestProd");
  if (!tbody) return;
  populateProductionRequestFilters();
  const selectedUnit = document.getElementById('reqProdFilterUnit')?.value || '';
  const selectedModel = document.getElementById('reqProdFilterModel')?.value || '';
  const filteredRows = (cacheProductionMaterialReq || []).filter(row => {
    const meta = getProductionRequestFilterMeta(row);
    return (!selectedUnit || meta.unit === selectedUnit) && (!selectedModel || meta.model === selectedModel);
  });
  const cntPending  = filteredRows.filter(r => r.status === 'PENDING').length;
  const cntAvail    = filteredRows.filter(r => r.status === 'AVAILABLE').length;
  const cntShortage = filteredRows.filter(r => r.status === 'SHORTAGE').length;
  const elPending = document.getElementById("reqProdPending"); if (elPending) elPending.textContent = cntPending;
  const elAvail = document.getElementById("reqProdAvailable"); if (elAvail) elAvail.textContent = cntAvail;
  const elShort = document.getElementById("reqProdShortage"); if (elShort) elShort.textContent = cntShortage;

  if (cacheProductionMaterialReq.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada request dari Production</td></tr>`;
    return;
  }
  if (filteredRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Tidak ada request sesuai filter.</td></tr>`;
    return;
  }

  // GAP A FIX: active PR status list
  const ACTIVE_PR_STATUSES = ['SUBMITTED', 'REVISI', 'APPROVED', 'ORDERED', 'PURCHASED', 'PARTIAL_RECEIVED'];
  const lv2Groups = new Map();
  cacheProductionMaterialReq.forEach(r => {
    const groupNo = String(r.request_group_no || '').trim();
    if (String(r.req_type || '').toUpperCase() !== 'LV2' || !groupNo) return;
    if (!lv2Groups.has(groupNo)) lv2Groups.set(groupNo, []);
    lv2Groups.get(groupNo).push(r);
  });
  const renderedDeleteGroups = new Set();

  let html = "";
  filteredRows.forEach(row => {
    let statusBadge = `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>`;
    let actionBtn = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="openCekTokoModal('${row.request_id}')"><i class="fas fa-search"></i> Cek Stok</button>`;
    if (row.status === 'AVAILABLE') {
      statusBadge = `<span style="color:#10B981;font-weight:600;">✅ STOK TERSEDIA</span>`;
      actionBtn = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="openCekTokoModal('${row.request_id}')"><i class="fas fa-edit"></i> Edit</button>`;
    } else if (row.status === 'PARTIAL') {
      statusBadge = `<span style="color:#FCD34D;font-weight:600;">⚠️ STOK PARTIAL</span>`;
      actionBtn = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="openCekTokoModal('${row.request_id}')"><i class="fas fa-edit"></i> Edit</button>`;
    } else if (row.status === 'SHORTAGE') {
      statusBadge = `<span style="color:#EF4444;font-weight:600;">🔴 KOSONG</span>`;
      actionBtn = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="openCekTokoModal('${row.request_id}')"><i class="fas fa-edit"></i> Edit</button>`;
    }
    if (row.handover_no) {
      const fullySent = Number(row.qty_sent || 0) >= Number(row.qty_requested || 0);
      statusBadge = fullySent
        ? `<span style="color:#10B981;font-weight:600;">✅ DISERAHKAN</span>`
        : `<span style="color:#FCD34D;font-weight:600;">⚠️ DISERAHKAN SEBAGIAN</span>`;
      actionBtn = `<span style="font-size:0.7rem;color:#64748B;">Terkunci setelah serah terima</span>`;
    }

    // GAP A FIX: Show active PR badge if any exists for this item
    const activePr = (cacheInventoryPR || []).find(pr => {
      const st = String(pr.status || '').toUpperCase();
      return String(pr.item_code || '').trim().toUpperCase() === String(row.l1_item_code || '').trim().toUpperCase()
        && ACTIVE_PR_STATUSES.includes(st);
    });
    const prBadgeHtml = activePr
      ? `<div style="margin-top:5px;font-size:0.65rem;color:#93C5FD;line-height:1.3;">
           <i class="fas fa-file-invoice"></i> PR: <strong>${escapeHtml(activePr.pr_no)}</strong>
           <span style="color:#64748B;">(${escapeHtml(activePr.status)})</span>
         </div>`
      : '';

    const handoverAction = row.handover_no
      ? `<div style="margin-top:5px;font-size:0.65rem;color:#6EE7B7;">✓ Serah terima ${escapeHtml(row.handover_no)}</div>`
      : Number(row.qty_sent || 0) > 0
        ? `<button class="btn-secondary" style="padding:4px 10px;font-size:0.7rem;margin-top:5px;background:#0F766E;border-color:#14B8A6;color:white;" onclick="createProductionMaterialHandover('${escapeHtml(row.request_id)}')"><i class="fas fa-file-signature"></i> Buat Serah Terima</button>`
        : '';
    const groupNo = String(row.request_group_no || '').trim();
    let deleteGroupAction = '';
    if (groupNo && lv2Groups.has(groupNo) && !renderedDeleteGroups.has(groupNo)) {
      renderedDeleteGroups.add(groupNo);
      deleteGroupAction = `<button class="btn-danger" style="padding:4px 10px;font-size:0.7rem;margin-top:5px;" onclick="deleteProductionMaterialRequestGroup('${escapeHtml(row.request_id)}')"><i class="fas fa-trash"></i> Hapus Grup Lv2</button>`;
    }

    const checkedByStr = row.checked_by ? `${escapeHtml(row.checked_by)}<br/><small style="color:#64748B;">${row.checked_at ? new Date(row.checked_at).toLocaleString('id-ID') : ''}</small>` : '-';
    html += `
      <tr>
        <td><strong>${escapeHtml(row.request_id) || '-'}</strong><br/>
          <span style="color:#FCD34D;font-size:0.68rem;">${String(row.req_type || 'LV1').toUpperCase() === 'LV2' ? 'Lv2 → FG (langsung)' : 'Lv1 → Pre-Production'}</span><br/>
          <small style="color:#64748B;">${escapeHtml(row.request_group_no || '-')}</small>
        </td>
        <td>${escapeHtml(row.req_id) || '-'}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(row.l1_item_code) || '-'}</strong></td>
        <td>${escapeHtml(row.l1_item_name) || '-'}</td>
        <td style="color:#FCD34D;font-weight:bold;">${row.qty_requested || 0}</td>
        <td>${row.qty_available || 0}</td>
        <td>${row.qty_sent || 0}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem;">${checkedByStr}</td>
        <td>${actionBtn}${handoverAction}${deleteGroupAction}${prBadgeHtml}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
}

async function deleteProductionMaterialRequestGroup(requestId) {
  const selectedRow = cacheProductionMaterialReq.find(r => String(r.request_id) === String(requestId));
  if (!selectedRow || String(selectedRow.req_type || '').toUpperCase() !== 'LV2' || !selectedRow.request_group_no) {
    showMessage('Grup permintaan Lv2 tidak ditemukan.', false);
    return;
  }
  const groupNo = String(selectedRow.request_group_no);
  const visibleRows = cacheProductionMaterialReq.filter(r => r.request_group_no === groupNo);
  if (!confirm(`Hapus seluruh ${visibleRows.length} baris permintaan Lv2 grup ${groupNo} beserta transaksi stok keluarnya? Stok Inventory akan bertambah kembali dan data tidak dapat dipulihkan.`)) return;

  showLoading(true);
  try {
    const { data: groupRows, error: groupError } = await _supabase.from('production_material_request')
      .select('*')
      .eq('request_group_no', groupNo);
    if (groupError) throw groupError;
    if (!groupRows || groupRows.length === 0) throw new Error('Baris permintaan grup tidak ditemukan.');
    if (groupRows.some(r => String(r.req_type || '').toUpperCase() !== 'LV2')) {
      throw new Error('Grup ini memuat tipe permintaan lain; penghapusan dibatalkan.');
    }

    const requestIds = groupRows.map(r => String(r.request_id));
    const transactionIds = requestIds.map(id => `OUT-MTR-${id}`);
    const { data: stockOutRows, error: stockOutError } = await _supabase.from('inventory_out')
      .select('*').in('transaction_id', transactionIds);
    if (stockOutError) throw stockOutError;
    const stockOutById = new Map((stockOutRows || []).map(r => [String(r.transaction_id), r]));
    for (const request of groupRows) {
      const txId = `OUT-MTR-${request.request_id}`;
      const stockOut = stockOutById.get(txId);
      const qtySent = Number(request.qty_sent || 0);
      if (stockOut) {
        if (stockOut.source_of_out !== 'production_material_request' || Number(stockOut.qty_out) !== qtySent) {
          throw new Error(`Transaksi stok keluar untuk ${request.request_id} tidak cocok dengan data request. Tidak ada data yang dihapus.`);
        }
      } else if (request.handover_no) {
        throw new Error(`Serah terima ${request.handover_no} tidak memiliki transaksi stok keluar yang cocok. Tidak ada data yang dihapus.`);
      }
    }

    const linkedPrResults = await Promise.all(requestIds.map(requestId =>
      _supabase.from('inventory_purchase_request')
        .select('pr_no,status,notes')
        .ilike('notes', `%Material Request ${requestId} (%`)
    ));
    const linkedPrs = [];
    linkedPrResults.forEach(result => {
      if (result.error) throw result.error;
      (result.data || []).forEach(pr => linkedPrs.push(pr));
    });
    const blockingPrs = linkedPrs.filter(pr =>
      !['CANCELLED', 'REJECTED'].includes(String(pr.status || '').toUpperCase())
    );
    if (blockingPrs.length > 0) {
      const prList = [...new Set(blockingPrs.map(pr => pr.pr_no))].join(', ');
      throw new Error(`Batalkan PR terkait terlebih dahulu: ${prList}. Setelah statusnya CANCELLED atau REJECTED, refresh lalu hapus grup.`);
    }

    const { data: deletedRequests, error: deleteRequestError } = await _supabase.from('production_material_request')
      .delete().in('request_id', requestIds).select('*');
    if (deleteRequestError) throw deleteRequestError;
    if (!deletedRequests || deletedRequests.length !== groupRows.length) {
      if (deletedRequests && deletedRequests.length > 0) {
        const restoreRequests = await _supabase.from('production_material_request').insert(deletedRequests);
        if (restoreRequests.error) throw new Error(`Penghapusan request tidak lengkap dan pemulihan gagal: ${restoreRequests.error.message}`);
      }
      throw new Error(`Hanya ${deletedRequests ? deletedRequests.length : 0} dari ${groupRows.length} baris request yang terhapus. Request yang terhapus sudah dipulihkan; refresh lalu periksa grup.`);
    }

    if (stockOutRows && stockOutRows.length > 0) {
      const { data: deletedOutRows, error: deleteOutError } = await _supabase.from('inventory_out')
        .delete().in('transaction_id', stockOutRows.map(r => r.transaction_id)).select('*');
      if (deleteOutError || !deletedOutRows || deletedOutRows.length !== stockOutRows.length) {
        const remainingResult = await _supabase.from('inventory_out').select('transaction_id')
          .in('transaction_id', stockOutRows.map(r => r.transaction_id));
        if (remainingResult.error) {
          const restoreRequests = await _supabase.from('production_material_request').insert(deletedRequests);
          if (restoreRequests.error) {
            throw new Error(`Gagal memverifikasi penghapusan transaksi (${remainingResult.error.message}) dan pemulihan request gagal (${restoreRequests.error.message}).`);
          }
          throw new Error(`Gagal memverifikasi penghapusan transaksi stok. Request telah dipulihkan: ${remainingResult.error.message}`);
        }
        const remainingIds = new Set((remainingResult.data || []).map(r => String(r.transaction_id)));
        const removedOutRows = stockOutRows.filter(r => !remainingIds.has(String(r.transaction_id)));
        let restoreOutError = null;
        if (removedOutRows.length > 0) {
          const restoreOut = await _supabase.from('inventory_out').insert(removedOutRows);
          restoreOutError = restoreOut.error;
        }
        const restoreRequests = await _supabase.from('production_material_request').insert(deletedRequests);
        if (restoreRequests.error || restoreOutError) {
          throw new Error(`Penghapusan stok keluar tidak lengkap; pemulihan gagal. Request: ${restoreRequests.error ? restoreRequests.error.message : 'berhasil'}, transaksi OUT: ${restoreOutError ? restoreOutError.message : 'berhasil'}.`);
        }
        if (deleteOutError) throw deleteOutError;
        throw new Error('Jumlah transaksi stok keluar yang terhapus tidak sesuai. Request dan transaksi yang sempat terhapus sudah dipulihkan.');
      }
    }

    await fetchProductionMaterialReq();
    await fetchInventoryOut();
    await triggerRecalculateTotalStock();
    await fetchTotalStock();
    await fetchInventoryPR();
    renderProductionRequestTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    renderDashboard();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    showMessage(`Grup ${groupNo} berhasil dihapus (${groupRows.length} request, ${stockOutRows ? stockOutRows.length : 0} transaksi stok keluar). Stok Inventory telah dihitung ulang.`, true);
  } catch (e) {
    console.error('[Delete Production Material Request Group] error:', e);
    showMessage(`Gagal menghapus grup: ${escapeHtml(e.message)}`, false);
  } finally {
    showLoading(false);
  }
}

async function createProductionMaterialHandover(requestId) {
  const row = cacheProductionMaterialReq.find(r => String(r.request_id) === String(requestId));
  if (!row) { showMessage('Permintaan Production tidak ditemukan.', false); return; }
  if (row.handover_no) {
    showMessage(`Serah terima ${row.handover_no} sudah dibuat.`, true);
    return;
  }

  const groupRows = row.request_group_no
    ? cacheProductionMaterialReq.filter(r => r.request_group_no === row.request_group_no)
    : [row];
  const rowsToHandOver = groupRows.filter(r => !r.handover_no && Number(r.qty_sent || 0) > 0);
  if (rowsToHandOver.length === 0) {
    showMessage('Isi jumlah yang akan dikirim dan simpan cek stok terlebih dahulu.', false);
    return;
  }

  const qtyByItem = {};
  let invalidRow = null;
  rowsToHandOver.forEach(r => {
    const itemCode = String(r.l1_item_code || '').trim();
    const qtyRequested = Number(r.qty_requested) || 0;
    const qtySent = Number(r.qty_sent) || 0;
    if (!itemCode || qtySent <= 0 || qtySent > qtyRequested) {
      invalidRow = r;
      return;
    }
    qtyByItem[itemCode] = (qtyByItem[itemCode] || 0) + qtySent;
  });
  if (invalidRow) {
    showMessage(`Jumlah serah terima tidak valid untuk item ${invalidRow.l1_item_code || invalidRow.request_id}.`, false);
    return;
  }

  const pendingCount = groupRows.filter(r => !r.handover_no && Number(r.qty_sent || 0) <= 0).length;
  const summary = pendingCount
    ? ` ${pendingCount} item lain belum memiliki jumlah terkirim dan tidak akan masuk dokumen ini.`
    : '';
  const requestType = String(row.req_type || 'LV1').toUpperCase();
  const handoverPrefix = requestType === 'LV2' ? 'BST-LV2-' : 'BST-LV1-';
  if (!confirm(`Buat dokumen serah terima ${requestType} untuk ${rowsToHandOver.length} item pada permintaan ${row.request_group_no || row.request_id}?${summary}`)) return;

  showLoading(true);
  try {
    const now = new Date();
    const transactionIds = rowsToHandOver.map(r => `OUT-MTR-${r.request_id}`);
    const [stockResult, existingOutResult] = await Promise.all([
      _supabase.from('total_stok').select('item_code,category,current_stock,raw_qty').in('item_code', Object.keys(qtyByItem)),
      _supabase.from('inventory_out').select('transaction_id,qty_out,source_of_out,reference_no')
        .in('transaction_id', transactionIds)
    ]);
    if (stockResult.error) throw stockResult.error;
    if (existingOutResult.error) throw existingOutResult.error;

    const stockByCode = new Map((stockResult.data || []).map(s => [String(s.item_code || '').trim(), s]));
    const existingOutById = new Map((existingOutResult.data || []).map(o => [String(o.transaction_id), o]));
    const requiredFreshStock = {};
    rowsToHandOver.forEach(r => {
      const txId = `OUT-MTR-${r.request_id}`;
      const existingOut = existingOutById.get(txId);
      if (existingOut) {
        if (existingOut.source_of_out !== 'production_material_request' ||
            Number(existingOut.qty_out) !== Number(r.qty_sent)) {
          throw new Error(`Transaksi stok keluar untuk ${r.request_id} sudah ada tetapi jumlah atau referensinya berbeda.`);
        }
        return;
      }
      const itemCode = String(r.l1_item_code || '').trim();
      requiredFreshStock[itemCode] = (requiredFreshStock[itemCode] || 0) + Number(r.qty_sent || 0);
    });

    Object.keys(requiredFreshStock).forEach(itemCode => {
      const stock = stockByCode.get(itemCode);
      const category = String(stock?.category || '').trim().toUpperCase();
      const available = category === 'BAHAN BAKU'
        ? Number(stock?.raw_qty || 0)
        : Number(stock?.current_stock || 0);
      if (requiredFreshStock[itemCode] > available) {
        throw new Error(`Stok siap pakai ${itemCode} berubah. Tersedia ${available}, akan dikirim ${requiredFreshStock[itemCode]}. Refresh lalu cek stok kembali.`);
      }
    });

    const existingHandoverNo = (existingOutResult.data || []).find(o =>
      o.source_of_out === 'production_material_request' && o.reference_no
    )?.reference_no;
    const handoverNo = existingHandoverNo || `${handoverPrefix}${now.toISOString().replace(/[-:TZ.]/g, '')}`;
    const newOutRows = rowsToHandOver.filter(r => !existingOutById.has(`OUT-MTR-${r.request_id}`)).map(r => {
      const itemCode = String(r.l1_item_code || '').trim();
      const item = cacheMasterItems.find(i => String(i.item_code || '').trim() === itemCode);
      const stock = stockByCode.get(itemCode);
      return {
        transaction_id: `OUT-MTR-${r.request_id}`,
        transaction_date: now.toISOString(),
        manufacturer_name: item?.manufacturer_name || stock?.manufacturer_name || '-',
        category: item?.category || stock?.category || 'BAHAN BAKU',
        list_category: item?.list_category || stock?.list_category || '-',
        item_code: itemCode,
        item_name: r.l1_item_name || item?.item_name || itemCode,
        qty_out: Number(r.qty_sent),
        unit: item?.unit || stock?.unit || 'PCS',
        destination_type: requestType === 'LV2' ? 'Produksi Lv2 → FG' : 'Produksi Lv1 → Pre-Production',
        reference_no: handoverNo,
        notes: `Request ${r.request_id} | Grup ${r.request_group_no || '-'} | REQ ${r.req_id || '-'} | Serah terima ${handoverNo}`,
        created_by: getCurrentUserName(),
        created_date: now.toISOString(),
        source_of_out: 'production_material_request',
        product_name: r.product_name || null
      };
    });
    if (newOutRows.length > 0) {
      const outInsert = await _supabase.from('inventory_out').insert(newOutRows);
      if (outInsert.error) throw outInsert.error;
    }

    const { data, error } = await _supabase.from('production_material_request')
      .update({ handover_no: handoverNo, handover_at: now.toISOString() })
      .in('request_id', rowsToHandOver.map(r => r.request_id))
      .is('handover_no', null)
      .select('request_id');
    if (error) throw error;
    if (!data || data.length !== rowsToHandOver.length) {
      throw new Error('Tidak ada baris yang diperbarui. Refresh data lalu coba lagi.');
    }

    await fetchProductionMaterialReq();
    await fetchInventoryOut();
    await triggerRecalculateTotalStock();
    await fetchTotalStock();
    renderProductionRequestTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    renderDashboard();
    showMessage(`Dokumen serah terima ${handoverNo} dibuat untuk ${data.length} item. Stok Inventory telah dikurangi.`, true);
  } catch (e) {
    console.error('[Production handover] error:', e);
    showMessage(`Gagal membuat dokumen serah terima: ${e.message}`, false);
  } finally {
    showLoading(false);
  }
}

function renderL1ReturnTable() {
  const tbody = document.getElementById('tableBodyL1Receive');
  if (!tbody) return;
  const cntPending  = cacheL1Returns.filter(r => r.status === 'PENDING_INVENTORY').length;
  const cntSentBack = cacheL1Returns.filter(r => r.status === 'SENT_BACK').length;
  const elP = document.getElementById('l1RecvPending');   if (elP) elP.textContent = cntPending;
  const elS = document.getElementById('l1RecvSentBack');  if (elS) elS.textContent = cntSentBack;

  if (cacheL1Returns.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada L1 dari Production</td></tr>`;
    return;
  }
  let html = '';
  cacheL1Returns.forEach(row => {
    let statusBadge, actionBtn;
    if (row.status === 'PENDING_INVENTORY') {
      statusBadge = `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>`;
      actionBtn = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem; background:#059669; border-color:#10B981; color:white;" onclick="openAccL1Modal('${row.return_id}')"><i class="fas fa-check"></i> TERIMA & ACC</button>`;
    } else if (row.status === 'SENT_BACK') {
      statusBadge = `<span style="color:#10B981;font-weight:600;">✅ SENT BACK</span>`;
      actionBtn = `<span style="color:#64748B; font-size:0.7rem; font-style:italic;">✓ Sudah masuk stok L1</span>`;
    } else {
      statusBadge = `<span class="badge-status">${escapeHtml(row.status) || '-'}</span>`;
      actionBtn = '-';
    }
    html += `
      <tr>
        <td><strong>${escapeHtml(row.return_id) || '-'}</strong></td>
        <td>${escapeHtml(row.prp_id) || '-'}</td>
        <td>${escapeHtml(row.req_id) || '-'}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(row.l1_item_code) || '-'}</strong></td>
        <td>${escapeHtml(row.l1_item_name) || '-'}</td>
        <td style="color:#FCD34D;font-weight:bold;">${row.qty_assembled || 0}</td>
        <td>${row.qty_accepted || 0}</td>
        <td>${escapeHtml(row.assembler_name) || '-'}</td>
        <td>${statusBadge}</td>
        <td>${actionBtn}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
}

function openAccL1Modal(returnId) {
  const row = cacheL1Returns.find(r => String(r.return_id) === String(returnId));
  if (!row) { alert('Data tidak ditemukan!'); return; }
  document.getElementById('accL1ReturnId').value       = row.return_id;
  document.getElementById('accL1ItemName').textContent = row.l1_item_name || '-';
  document.getElementById('accL1ItemCode').value       = row.l1_item_code || '-';
  document.getElementById('accL1PrpReq').value         = `${row.prp_id || '-'} / ${row.req_id || '-'}`;
  document.getElementById('accL1QtyAssembled').value   = row.qty_assembled || 0;
  document.getElementById('accL1QtyAccepted').value    = row.qty_assembled || 0;
  document.getElementById('accL1QtyAccepted').max      = row.qty_assembled || 0;
  document.getElementById('accL1Notes').value          = '';
  document.getElementById('accL1Modal').style.display = 'flex';
}

function closeAccL1Modal() {
  document.getElementById('accL1Modal').style.display = 'none';
}

async function submitAccL1() {
  const returnId    = document.getElementById('accL1ReturnId').value;
  const qtyAccepted = parseInt(document.getElementById('accL1QtyAccepted').value) || 0;
  const notes       = document.getElementById('accL1Notes').value.trim();
  const row = cacheL1Returns.find(r => String(r.return_id) === String(returnId));
  if (!row) { alert('Data tidak ditemukan!'); return; }
  const qtyAssembled = Number(row.qty_assembled || 0);
  if (qtyAccepted <= 0)           { alert('Qty diterima harus > 0!'); return; }
  if (qtyAccepted > qtyAssembled) { alert('Qty diterima tidak boleh melebihi qty dirakit!'); return; }

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const references = await resolveL1ReturnReferences(row);
    const upd = await _supabase.from('production_l1_return').update({
      qty_accepted: qtyAccepted, status: 'SENT_BACK',
      received_at: nowStr, received_by: getCurrentUserName(),
      sent_back_at: nowStr, notes: notes || row.notes || '-',
      req_id: references.reqId, prp_id: references.prpId
    }).eq('return_id', returnId);
    if (upd.error) throw new Error(upd.error.message);

    if (references.reqId) {
      const matPayload = {
        req_id: references.reqId, wo_id: `WO-${references.reqId}`,
        manufacturer_name: '-', product_name: '-',
        item_code: row.l1_item_code, item_name: row.l1_item_name,
        bom_level: 'Level 1', category: 'SUB-ASSEMBLY',
        qty_required: qtyAssembled, qty_consumed: 0,
        remaining_stock: qtyAccepted, stage_status: 'READY', updated_date: nowStr
      };
      const { data: existing, error: existingError } = await _supabase.from('production_material')
        .select('material_trans_id').eq('req_id', references.reqId)
        .eq('item_code', row.l1_item_code).eq('bom_level', 'Level 1').maybeSingle();
      if (existingError) throw new Error(existingError.message);
      if (existing) {
        const { error } = await _supabase.from('production_material')
          .update(matPayload).eq('material_trans_id', existing.material_trans_id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await _supabase.from('production_material').insert(matPayload);
        if (error) throw new Error(error.message);
      }
    }

    const l1Payload = {
      transaction_id: `L1-IN-${Date.now().toString().slice(-6)}`,
      transaction_date: nowStr, manufacturer_name: 'NAB',
      category: 'BAHAN BAKU', list_category: 'SUB-ASSEMBLY',
      item_code: row.l1_item_code, item_name: row.l1_item_name,
      qty_in: qtyAccepted, unit: 'PCS', garansi: '-', expired_date: null, sn: '-',
      harga: 0, pajak: 0, total_harga: 0, rak: '-',
      lokasi_gudang: 'Gudang Bahan Baku',
      source_type: 'Pre-Production L2 → L1',
      reference_no: references.reqId || '-',
      notes: `L1 dari Production — PRP ${references.prpCode || row.prp_id || '-'} · Perakit: ${row.assembler_name || '-'}`,
      created_by: getCurrentUserName(), created_date: nowStr
    };
    const insL1 = await _supabase.from('inventory_in').insert([l1Payload]);
    if (insL1.error) console.warn('Gagal insert L1 ke inventory_in:', insL1.error);

    showMessage(`L1 ${row.l1_item_name} (${qtyAccepted} unit) berhasil di-ACC & masuk stok Inventory.`, true);
    closeAccL1Modal();
    await fetchL1Returns();
    await fetchInventoryIn();
    await triggerRecalculateTotalStock();
    await fetchTotalStock();
    renderL1ReturnTable();
    renderInventoryInTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
  } catch (e) {
    alert('Gagal ACC L1: ' + e.message);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// FINISH GOOD
// ================================================================
async function loadInventoryFinishGood() {
  showLoading(true);
  try {
    await fetchInventoryFinishGood();
    renderInventoryFinishGoodTable();
  } catch (e) {
    console.error('loadInventoryFinishGood error:', e);
    const tbody = document.getElementById('tableBodyInventoryFinishGood');
    if (tbody) tbody.innerHTML = `<tr><td colspan="11" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderInventoryFinishGoodTable() {
  const tbody = document.getElementById('tableBodyInventoryFinishGood');
  if (!tbody) return;
  const cntSent = cacheInventoryFinishGood.filter(r => r.status === 'SENT').length;
  const cntRecv = cacheInventoryFinishGood.filter(r => r.status === 'RECEIVED').length;
  const el1 = document.getElementById('invFgStatSent');     if (el1) el1.textContent = cntSent;
  const el2 = document.getElementById('invFgStatReceived'); if (el2) el2.textContent = cntRecv;

  if (cacheInventoryFinishGood.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada Finish Good dari Production.</td></tr>`;
    updateInvFgSelectedCount();
    return;
  }

  let html = '';
  cacheInventoryFinishGood.forEach(r => {
    const isSent = r.status === 'SENT';
    let statusBadge;
    if (isSent) statusBadge = `<span style="color:#93C5FD; font-weight:600;">📤 MENUNGGU ACC</span>`;
    else if (r.status === 'RECEIVED') statusBadge = `<span style="color:#10B981; font-weight:600;">✅ DITERIMA</span>`;
    else if (r.status === 'MUTATED_TO_DEMO') statusBadge = `<span style="color:#A855F7; font-weight:600;">🎭 MUTATED → DEMO</span>`;
    else if (r.status === 'MUTATED_TO_RND') statusBadge = `<span style="color:#EC4899; font-weight:600;">🧪 MUTATED → RND</span>`;
    else if (r.status === 'ON_LOAN') statusBadge = `<span style="color:#F59E0B; font-weight:600;">📤 ON LOAN (HARVEST)</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(r.status)}</span>`;

    const sentAt = r.sent_at ? new Date(r.sent_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    const recvAt = r.received_at ? new Date(r.received_at).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}) : '-';
    const checked = cacheInvFgSelection.has(String(r.finish_good_id));
    const checkboxCell = isSent
      ? `<input type="checkbox" data-invfg="${r.finish_good_id}" ${checked ? 'checked' : ''} onchange="onInvFgCheckboxChange(this)" />`
      : `<span style="color:#64748B;">—</span>`;

    let aksiCell = `<span style="color:#475569;">—</span>`;
    if (r.status === 'RECEIVED') {
      aksiCell = `
        <div style="display:flex; gap:4px; flex-wrap:wrap;">
          <button class="btn-secondary" style="padding:4px 8px; font-size:0.68rem; background:#A855F7; border-color:#C084FC; color:white;" onclick="openMutationModal('FG_TO_DEMO','${r.finish_good_id}')" title="Kirim ke Demo"><i class="fas fa-hand-holding-heart"></i> Demo</button>
          <button class="btn-secondary" style="padding:4px 8px; font-size:0.68rem; background:#EC4899; border-color:#F472B6; color:white;" onclick="openMutationModal('FG_TO_RND','${r.finish_good_id}')" title="Kirim ke RND"><i class="fas fa-flask"></i> RND</button>
        </div>`;
    }

    html += `
      <tr>
        <td style="text-align:center;">${checkboxCell}</td>
        <td><strong>${escapeHtml(r.req_id) || '-'}</strong></td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi) || '-'}</strong></td>
        <td>${escapeHtml(r.sn_customer) || '-'}</td>
        <td>${escapeHtml(r.product_name) || '-'}</td>
        <td>${escapeHtml(r.model) || '-'}</td>
        <td><span style="color:#A5F3FC;">${escapeHtml(r.location) || 'Gudang Produksi'}</span></td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem; color:#94A3B8;">${sentAt}</td>
        <td style="font-size:0.7rem; color:#94A3B8;">${recvAt}</td>
        <td>${aksiCell}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
  updateInvFgSelectedCount();
}

function onInvFgCheckboxChange(cb) {
  const id = cb.getAttribute('data-invfg');
  if (cb.checked) cacheInvFgSelection.add(String(id));
  else cacheInvFgSelection.delete(String(id));
  updateInvFgSelectedCount();
}

function toggleSelectAllInvFg(checked) {
  cacheInvFgSelection.clear();
  document.querySelectorAll('#tableBodyInventoryFinishGood input[type="checkbox"][data-invfg]').forEach(cb => {
    cb.checked = checked;
    if (checked) cacheInvFgSelection.add(String(cb.getAttribute('data-invfg')));
  });
  updateInvFgSelectedCount();
}

function updateInvFgSelectedCount() {
  const el = document.getElementById('invFgSelectedCount');
  if (el) el.textContent = cacheInvFgSelection.size;
}

async function confirmFinishGoodReceive() {
  if (cacheInvFgSelection.size === 0) { alert('Pilih minimal 1 unit untuk dikonfirmasi!'); return; }
  const receivedBy     = (document.getElementById('invFgReceivedBy')?.value || '').trim() || getCurrentUserName();
  const targetGudang   = document.getElementById('invFgGudang')?.value || 'Gudang Produksi';
  const allocationType = (document.getElementById('invFgAllocationType')?.value || 'COMMERCIAL').toUpperCase();
  const batchNo        = (document.getElementById('invFgBatchNo')?.value || '').trim().toUpperCase() || null;

  const selectedIds = [...cacheInvFgSelection];
  
  // [FIX] Validasi WAJIB SN
  const missingSnUnits = [];
  for (const fgId of selectedIds) {
    const row = cacheInventoryFinishGood.find(x => String(x.finish_good_id) === String(fgId));
    if (row && (!row.sn_produksi || String(row.sn_produksi).trim() === '-' || String(row.sn_produksi).trim() === '')) {
      missingSnUnits.push(row);
    }
  }
  
  if (missingSnUnits.length > 0) {
    alert(`❌ GAGAL: ${missingSnUnits.length} unit yang dipilih belum memiliki SN Produksi.\n\nSesuai aturan, Inventory TIDAK BOLEH ACC unit tanpa SN Produksi. Silakan minta tim Produksi untuk melengkapi SN terlebih dahulu.`);
    return;
  }

  const allocLabel = allocationType === 'DEMO' ? '🎭 Pool Demo' : (allocationType === 'RND' ? '🧪 Pool RND' : '🏷️ Stok Commercial');
  if (!confirm(`Konfirmasi penerimaan ${selectedIds.length} unit Finish Good?\n\nAlokasi: ${allocLabel}\nGudang: ${targetGudang}\n${batchNo ? 'Batch: ' + batchNo : ''}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const nowTs = Date.now();
    const inventoryRows = [];
    const demoRows = [];
    const rndRows = [];
    const updatedFgIds = [];

    for (let i = 0; i < selectedIds.length; i++) {
      const fgId = selectedIds[i];
      const row = cacheInventoryFinishGood.find(x => String(x.finish_good_id) === String(fgId));
      if (!row) continue;

      const transId = `FG-IN-${nowTs}-${i + 1}`;
      const productName = row.product_name || 'FINISH GOOD';
      const model = row.model || '';
      const itemCode = `FG-${productName.replace(/\s+/g, '_').toUpperCase()}`;
      const itemName = model ? `${productName} - ${model}` : productName;
      const snProd = row.sn_produksi || '-';

      inventoryRows.push({
        transaction_id: transId, transaction_date: nowStr,
        manufacturer_name: row.manufacturer_name || 'NAB',
        category: allocationType === 'DEMO' ? 'DEMO' : (allocationType === 'RND' ? 'RND' : 'FINISH GOOD'),
        list_category: allocationType === 'DEMO' ? 'DEMO UNIT' : (allocationType === 'RND' ? 'RND UNIT' : 'FINISHED GOODS'),
        item_code: itemCode, item_name: itemName,
        qty_in: 1, unit: 'UNIT', garansi: '-', expired_date: null,
        sn: snProd, harga: 0, pajak: 0, total_harga: 0,
        rak: '-',
        lokasi_gudang: targetGudang,
        source_type: allocationType === 'COMMERCIAL' ? 'Production FG' : (allocationType === 'DEMO' ? 'Production FG → Demo' : 'Production FG → RND'),
        reference_no: row.req_id || '-',
        linked_batch_no: batchNo,
        notes: `FG dari QC Pass — SN ${snProd} — Alokasi ${allocationType}${batchNo ? ' — Batch ' + batchNo : ''}`,
        created_by: receivedBy, created_date: nowStr
      });

      if (allocationType === 'DEMO') {
        const demoNo = `DEMO-${nowTs}-${i + 1}`;
        const snDemo = `SN-DEMO-${snProd}`;
        demoRows.push({
          demo_no: demoNo, sn_demo: snDemo, sn_production: snProd,
          product_name: productName, model: model,
          manufacturer_name: row.manufacturer_name || 'NAB',
          status: 'AVAILABLE', location: targetGudang,
          notes: `Auto dari penerimaan FG${batchNo ? ' batch ' + batchNo : ''}`
        });
      }

      if (allocationType === 'RND') {
        const rndNo = `RND-${nowTs}-${i + 1}`;
        const snRnd = `SN-RND-${snProd}`;
        rndRows.push({
          rnd_no: rndNo, sn_rnd: snRnd, sn_production: snProd,
          product_name: productName, model: model,
          manufacturer_name: row.manufacturer_name || 'NAB',
          status: 'AVAILABLE', location: targetGudang,
          notes: `Auto dari penerimaan FG${batchNo ? ' batch ' + batchNo : ''}`
        });
      }

      const newStatus = allocationType === 'DEMO' ? 'MUTATED_TO_DEMO' : (allocationType === 'RND' ? 'MUTATED_TO_RND' : 'RECEIVED');
      const updPayload = {
        status: newStatus,
        received_at: nowStr,
        received_by: receivedBy,
        inventory_trans_id: transId,
        location: targetGudang
      };
      updPayload.production_batch_no = batchNo;
      const upd = await _supabase.from('production_finish_good').update(updPayload).eq('finish_good_id', fgId);
      if (upd.error) {
        if (String(upd.error.message || '').includes('production_batch_no')) {
          delete updPayload.production_batch_no;
          await _supabase.from('production_finish_good').update(updPayload).eq('finish_good_id', fgId);
        } else {
          console.warn('Update FG error:', upd.error);
        }
      }
      updatedFgIds.push(fgId);
    }

    if (inventoryRows.length > 0) {
      const ins = await _supabase.from('inventory_in').insert(inventoryRows);
      if (ins.error) {
        if (String(ins.error.message || '').includes('linked_batch_no')) {
          const stripped = inventoryRows.map(r => { const c = { ...r }; delete c.linked_batch_no; return c; });
          const ins2 = await _supabase.from('inventory_in').insert(stripped);
          if (ins2.error) throw new Error(ins2.error.message);
        } else {
          throw new Error(ins.error.message);
        }
      }
    }
    if (demoRows.length > 0) {
      const ins = await _supabase.from('demo_unit').insert(demoRows);
      if (ins.error) throw new Error('Demo insert: ' + ins.error.message);
    }
    if (rndRows.length > 0) {
      const ins = await _supabase.from('rnd_unit').insert(rndRows);
      if (ins.error) throw new Error('RND insert: ' + ins.error.message);
    }

    await Promise.all([
      fetchInventoryIn(),
      fetchInventoryFinishGood(),
      fetchRndUnits(),
      loadDemoUnitsAvailable(),
      triggerRecalculateTotalStock(),
      fetchTotalStock()
    ]);

    renderDashboard();
    renderInventoryInTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    renderInventoryFinishGoodTable();
    renderRndUnitsAvailableTable();
    renderDemoUnitsAvailableTable();

    showMessage(`✅ ${updatedFgIds.length} unit diterima → ${allocLabel}${batchNo ? ' · Batch ' + batchNo : ''}`, true);

    cacheInvFgSelection.clear();
    const selAll = document.getElementById('invFgSelectAll');
    if (selAll) selAll.checked = false;
    await loadInventoryFinishGood();
  } catch (e) {
    console.error('confirmFinishGoodReceive error:', e);
    alert('Gagal konfirmasi: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// RENDER TABLES (lanjutan)
// ================================================================
function renderExpiredTable() {
  const tbody = document.getElementById("tableBodyExpired");
  if (!tbody) return;
  const expiredItems = cacheInventoryIn.filter(i => i.expired_date && i.expired_date !== '');
  if (expiredItems.length === 0) { tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Tidak ada data</td></tr>`; return; }
  let html = "";
  expiredItems.forEach(row => {
    html += `<tr><td><strong>${escapeHtml(row.transaction_id) || '-'}</strong></td><td>${escapeHtml(row.item_code) || '-'}</td><td>${escapeHtml(row.item_name) || '-'}</td><td>${escapeHtml(row.manufacturer_name) || '-'}</td><td style="color:#EF4444;font-weight:bold;">${escapeHtml(row.expired_date)}</td><td>${row.qty_in || 0}</td><td>${escapeHtml(row.lokasi_gudang) || '-'}</td><td>${escapeHtml(row.rak) || '-'}</td></tr>`;
  });
  tbody.innerHTML = html;
}

function renderInventoryInTable() {
  const tbody = document.getElementById("tableBodyIn");
  if (!tbody) return;
  if (cacheInventoryIn.length === 0) { tbody.innerHTML = `<tr><td colspan="15" class="text-center text-muted">Belum ada data</td></tr>`; return; }
  let html = "";
  cacheInventoryIn.forEach(row => {
    const tDate = row.transaction_date ? new Date(row.transaction_date).toLocaleString("id-ID") : "-";
    html += `<tr><td><strong>${escapeHtml(row.transaction_id) || '-'}</strong></td><td>${tDate}</td><td>${escapeHtml(row.manufacturer_name) || '-'}</td><td>${escapeHtml(row.item_code) || '-'}</td><td>${escapeHtml(row.item_name) || '-'}</td><td style="color:#10B981;font-weight:bold;">+${row.qty_in || 0}</td><td>${escapeHtml(row.garansi) || '-'}</td><td>${escapeHtml(row.expired_date) || '-'}</td><td>${escapeHtml(row.sn) || '-'}</td><td>Rp ${(row.harga || 0).toLocaleString()}</td><td>${row.pajak || 0}%</td><td style="font-weight:bold;">Rp ${(row.total_harga || 0).toLocaleString()}</td><td>${escapeHtml(row.rak) || '-'}</td><td>${escapeHtml(row.lokasi_gudang) || '-'}</td><td class="text-center"><button class="btn-danger" onclick="deleteInventoryIn('${row.transaction_id}')"><i class="fas fa-trash"></i></button></td></tr>`;
  });
  tbody.innerHTML = html;
}

function renderInventoryOutTable() {
  const tbody = document.getElementById("tableBodyOut");
  if (!tbody) return;
  if (cacheInventoryOut.length === 0) { tbody.innerHTML = `<tr><td colspan="15" class="text-center text-muted">Belum ada data</td></tr>`; return; }
  let html = "";
  cacheInventoryOut.forEach(row => {
    const tDate = row.transaction_date ? new Date(row.transaction_date).toLocaleString("id-ID") : "-";
    html += `<tr><td><strong>${escapeHtml(row.transaction_id) || '-'}</strong></td><td>${tDate}</td><td>${escapeHtml(row.manufacturer_name) || '-'}</td><td>${escapeHtml(row.item_code) || '-'}</td><td>${escapeHtml(row.item_name) || '-'}</td><td style="color:#EF4444;font-weight:bold;">-${row.qty_out || 0}</td><td>${escapeHtml(row.garansi) || '-'}</td><td>${escapeHtml(row.expired_date) || '-'}</td><td>${escapeHtml(row.sn) || '-'}</td><td>Rp ${(row.harga || 0).toLocaleString()}</td><td>${row.pajak || 0}%</td><td style="font-weight:bold;">Rp ${(row.total_harga || 0).toLocaleString()}</td><td>${escapeHtml(row.rak) || '-'}</td><td>${escapeHtml(row.lokasi_gudang) || '-'}</td><td class="text-center"><button class="btn-danger" onclick="deleteInventoryOut('${row.transaction_id}')"><i class="fas fa-trash"></i></button></td></tr>`;
  });
  tbody.innerHTML = html;
}

async function loadMasterStock() {
  const tbody = document.getElementById('tableBodyControlStok') || document.getElementById('tableBodyStock');
  showLoading(true);
  try {
    const { data, error } = await _supabase.from('total_stok')
      .select('*').order('item_code', { ascending: true });
    if (error) throw error;
    cacheTotalStock = data || [];

    const categorySelect = document.getElementById('stockFilterCategory');
    if (categorySelect) {
      const selectedCategory = categorySelect.value;
      const categories = [...new Set(cacheTotalStock.map(row => row.category).filter(Boolean))]
        .sort((a, b) => String(a).localeCompare(String(b)));
      categorySelect.innerHTML = `<option value="">-- Semua Category --</option>` +
        categories.map(category => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
      categorySelect.value = categories.includes(selectedCategory) ? selectedCategory : '';
    }

    populateTotalStockFilters();
  } catch (e) {
    console.error('loadMasterStock error:', e);
    if (tbody) tbody.innerHTML = `<tr><td colspan="17" class="text-center" style="color:#FCA5A5;">Gagal memuat Master Stok: ${escapeHtml(e.message)}</td></tr>`;
    showMessage(`Gagal memuat Master Stok: ${e.message}`, false);
  } finally {
    showLoading(false);
  }
}

function renderControlStokRealtime() {
  renderTotalStockTable();
}

function renderTotalStockTable() {
  const tbody = document.getElementById("tableBodyControlStok") || document.getElementById("tableBodyStock");
  if (!tbody) return;

  const fManuf   = document.getElementById('tsFilterManuf')?.value   || '';
  const fProduct = document.getElementById('tsFilterProduct')?.value || '';
  const fType    = document.getElementById('tsFilterType')?.value    || '';
  const fStatus  = document.getElementById('tsFilterStatus')?.value  || '';
  const fCategory = document.getElementById('stockFilterCategory')?.value || '';
  const fStatusCurrent = document.getElementById('stockFilterStatus')?.value || '';
  const fSearch  = (document.getElementById('stockSearchInput')?.value || document.getElementById('tsSearch')?.value || '').trim().toUpperCase();

  let rows = cacheTotalStock.slice();
  if (fManuf)   rows = rows.filter(r => String(r.manufacturer_name || '') === fManuf);
  if (fProduct || fType) {
    const unitItemCodes = getStockItemCodesForUnitFilters(fProduct, fType);
    rows = rows.filter(row => {
      const code = String(row.item_code || '').trim().toUpperCase();
      const productMatches = !fProduct || String(row.product_name || '').trim().toUpperCase() === fProduct.trim().toUpperCase();
      const typeMatches = !fType || String(row.model || '').trim().toUpperCase() === fType.trim().toUpperCase();
      return unitItemCodes.has(code) || (productMatches && typeMatches);
    });
  }
  if (fCategory) rows = rows.filter(r => String(r.category || '') === fCategory);
  const selectedStatus = fStatusCurrent || fStatus;
  if (selectedStatus) {
    const sLower = selectedStatus.toLowerCase();
    rows = rows.filter(r => {
      const st = String(r.stock_status || '').toLowerCase();
      if (sLower === 'aman') return !st.includes('warning') && !st.includes('habis');
      if (sLower === 'warning') return st.includes('warning');
      if (sLower === 'habis') return st.includes('habis');
      return true;
    });
  }
  if (fSearch) {
    rows = rows.filter(r =>
      String(r.item_code || '').toUpperCase().includes(fSearch) ||
      String(r.item_name || '').toUpperCase().includes(fSearch)
    );
  }

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="17" class="text-center text-muted">${cacheTotalStock.length ? 'Tidak ada data sesuai filter' : 'Belum ada data Master Stok.'}</td></tr>`;
    return;
  }

  let html = "";
  let unbalancedCount = 0;

  rows.forEach(row => {
    let statusBadge = `<span style="color:#10B981;font-weight:600;">${escapeHtml(row.stock_status) || 'Aman'}</span>`;
    if (row.stock_status && row.stock_status.includes("Warning")) statusBadge = `<span style="color:#F59E0B;font-weight:bold;">${escapeHtml(row.stock_status)}</span>`;
    else if (row.stock_status && row.stock_status.includes("Habis")) statusBadge = `<span style="color:#EF4444;font-weight:bold;">${escapeHtml(row.stock_status)}</span>`;

    const isL1 = String(row.category || '').toUpperCase() === 'BAHAN BAKU';
    const demoCell = isL1 ? `<strong style="color:#A855F7;">${row.demo_qty || 0}</strong>` : `<span style="color:#475569;">—</span>`;
    const rndCell  = isL1 ? `<strong style="color:#EC4899;">${row.rnd_qty || 0}</strong>`  : `<span style="color:#475569;">—</span>`;
    const fgCell   = isL1 ? `<strong style="color:#10B981;">${row.fg_qty || 0}</strong>`   : `<span style="color:#475569;">—</span>`;
    const rawCell  = isL1 ? `<strong style="color:#FCD34D;">${row.raw_qty || 0}</strong>`  : `<span style="color:#475569;">—</span>`;

    let balanceCell = `<span style="color:#475569;">—</span>`;
    if (isL1) {
      const totalIn = Number(row.total_in || 0);
      const totalOut = Number(row.total_out || 0);
      const demoQty = Number(row.demo_qty || 0);
      const rndQty = Number(row.rnd_qty || 0);
      const fgQty = Number(row.fg_qty || 0);
      const rawQty = Number(row.raw_qty || 0);
      const sum = totalOut + demoQty + rndQty + fgQty + rawQty;
      const diff = Math.round((totalIn - sum) * 100) / 100;
      if (Math.abs(diff) < 0.01) {
        balanceCell = `<span style="color:#10B981;font-weight:700;" title="total_in = total_out + demo + rnd + fg + raw">✓ Balanced</span>`;
      } else {
        unbalancedCount++;
        balanceCell = `<span style="color:#EF4444;font-weight:700;" title="total_in (${totalIn}) ≠ sum (${sum})">⚠ Δ${diff > 0 ? '+' : ''}${diff}</span>`;
      }
    }

    html += `<tr>
      <td><strong>${escapeHtml(row.item_code)}</strong></td>
      <td>${escapeHtml(row.item_name)}</td>
      <td>${escapeHtml(row.manufacturer_name) || '-'}</td>
      <td>${escapeHtml(row.category) || '-'}</td>
      <td>${escapeHtml(row.list_category) || '-'}</td>
      <td>${escapeHtml(row.unit) || 'PCS'}</td>
      <td style="color:#10B981;">${row.total_in || 0}</td>
      <td style="color:#EF4444;">${row.total_out || 0}</td>
      <td style="font-weight:bold;font-size:0.85rem;">${row.current_stock || 0}</td>
      <td>${demoCell}</td>
      <td>${rndCell}</td>
      <td>${fgCell}</td>
      <td>${rawCell}</td>
      <td style="text-align:center;">${balanceCell}</td>
      <td>${row.min_stock || 5}</td>
      <td>${statusBadge}</td>
      <td>${row.last_updated ? new Date(row.last_updated).toLocaleString("id-ID") : '-'}</td>
    </tr>`;
  });
  tbody.innerHTML = html;

  if (unbalancedCount > 0) {
    console.warn(`[Total Stok] ⚠ ${unbalancedCount} item L1 tidak balanced. Cek audit column.`);
  }
}

// ================================================================
// CEK STOK MODAL
// ================================================================
function openCekTokoModal(requestId) {
  const row = cacheProductionMaterialReq.find(r => String(r.request_id) === String(requestId));
  if (!row) { alert('Request tidak ditemukan!'); return; }

  document.getElementById('cekTokoMtrId').value = row.request_id;
  document.getElementById('cekTokoItemName').textContent = row.l1_item_name || '-';
  const typeEl = document.getElementById('cekTokoRequestType');
  if (typeEl) typeEl.textContent = String(row.req_type || 'LV1').toUpperCase() === 'LV2' ? 'Lv2 → FG (langsung)' : 'Lv1 → Pre-Production';
  document.getElementById('cekTokoItemCode').value = row.l1_item_code || '-';
  document.getElementById('cekTokoQtyReq').value = row.qty_requested || 0;

  const itemCode = String(row.l1_item_code || '').trim();
  const stockRow = cacheTotalStock.find(s => String(s.item_code || '').trim() === itemCode);

  let autoQty = 0;
  let qtySource = '';
  const infoEl = document.getElementById('cekTokoQtyInfo');

  if (stockRow) {
    const rawQty = Number(stockRow.raw_qty || 0);
    const currStock = Number(stockRow.current_stock || 0);

    if (String(row.req_type || 'LV1').toUpperCase() === 'LV2' && String(stockRow.category || '').toUpperCase() === 'BAHAN BAKU') {
      autoQty = rawQty;
      qtySource = 'Stok bahan Lv2 siap pakai';
    } else if (rawQty > 0) {
      autoQty = rawQty;
      qtySource = 'Stok bahan baku siap pakai';
    } else if (currStock > 0) {
      autoQty = currStock;
      qtySource = 'Total Stok (L1 Mentah = 0)';
    } else {
      autoQty = 0;
      qtySource = 'Tidak ada stok';
    }

    if (infoEl) {
      infoEl.innerHTML = `
        <div style="color:#10B981; font-weight:600; margin-bottom:4px;">
          <i class="fas fa-info-circle"></i> Auto dari sistem — ${escapeHtml(qtySource)}
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.65rem;">
          <span>Total: <strong style="color:#93C5FD;">${currStock}</strong></span>
          <span>Demo: <strong style="color:#A855F7;">${Number(stockRow.demo_qty || 0)}</strong></span>
          <span>RND: <strong style="color:#EC4899;">${Number(stockRow.rnd_qty || 0)}</strong></span>
          <span>FG: <strong style="color:#10B981;">${Number(stockRow.fg_qty || 0)}</strong></span>
          <span>Siap pakai: <strong style="color:#FCD34D;">${rawQty}</strong></span>
        </div>`;
      infoEl.style.display = 'block';
    }
  } else {
    if (infoEl) {
      infoEl.innerHTML = `
        <div style="color:#FCA5A5; font-weight:600;">
          <i class="fas fa-exclamation-triangle"></i> Item <strong>${escapeHtml(itemCode)}</strong> tidak ada di Master Stok. Qty = 0.
        </div>`;
      infoEl.style.display = 'block';
    }
    autoQty = 0;
  }

  cekTokoAutoQty = autoQty;
  const inputEl = document.getElementById('cekTokoQtyAvail');
  inputEl.value = autoQty;
  inputEl.style.borderColor = '#10B981';
  inputEl.style.color = '#6EE7B7';
  const qtyReq = Number(row.qty_requested) || 0;
  const sendEl = document.getElementById('cekTokoQtySend');
  if (sendEl) {
    const defaultQtySent = row.checked_at ? Number(row.qty_sent) || 0 : Math.min(autoQty, qtyReq);
    sendEl.value = Math.max(0, Math.min(defaultQtySent, autoQty, qtyReq));
  }

  const warnEl = document.getElementById('cekTokoQtyWarning');
  if (warnEl) warnEl.style.display = 'none';

  document.getElementById('cekTokoNotes').value = row.notes || '';
  document.getElementById('cekTokoModal').style.display = 'flex';
}

function closeCekTokoModal() {
  document.getElementById('cekTokoModal').style.display = 'none';
}

function onCekTokoQtyChange(input) {
  const val = parseInt(input.value) || 0;
  const qtyReq = parseInt(document.getElementById('cekTokoQtyReq').value) || 0;
  const sendEl = document.getElementById('cekTokoQtySend');
  if (sendEl) {
    sendEl.max = Math.min(val, qtyReq);
    if ((parseInt(sendEl.value) || 0) > Number(sendEl.max)) sendEl.value = sendEl.max;
  }
  const warnEl = document.getElementById('cekTokoQtyWarning');
  const warnText = document.getElementById('cekTokoQtyWarningText');

  if (val !== cekTokoAutoQty) {
    input.style.borderColor = '#FCD34D';
    input.style.color = '#FCD34D';
  } else {
    input.style.borderColor = '#10B981';
    input.style.color = '#6EE7B7';
  }

  if (warnEl && warnText) {
    if (val < qtyReq) {
      warnText.textContent = `Qty (${val}) kurang dari Qty Diminta (${qtyReq}). Status akan jadi ${val > 0 ? 'PARTIAL' : 'SHORTAGE'} — akan otomatis buat Purchase Request.`;
      warnEl.style.display = 'block';
    } else {
      warnEl.style.display = 'none';
    }
  }
}

function resetCekTokoQtyToAuto() {
  const input = document.getElementById('cekTokoQtyAvail');
  if (!input) return;
  input.value = cekTokoAutoQty;
  const qtyReq = parseInt(document.getElementById('cekTokoQtyReq').value) || 0;
  const sendEl = document.getElementById('cekTokoQtySend');
  if (sendEl) sendEl.value = Math.min(cekTokoAutoQty, qtyReq);
  onCekTokoQtyChange(input);
}

// ================================================================
// 🎯 GAP A FIX: submitCekStok()
// ================================================================
// Perubahan utama:
// 1. Insert ke inventory_purchase_request (bukan production_purchase_request
//    yang orphaned).
// 2. Auto PR untuk SHORTAGE *dan* PARTIAL shortfall.
// 3. Duplicate guard: kalau ada PR aktif untuk item ini, skip create
//    dan notify user dengan nomor PR existing.
// 4. Traceability: notes PR mereferensikan material_request_id, prp_id, req_id.
// 5. Auto-refresh cache PR + stat bar + sidebar badge setelah PR dibuat.
// ================================================================
async function submitCekStok() {
  const requestId = document.getElementById('cekTokoMtrId').value;
  const qtyAvail = parseInt(document.getElementById('cekTokoQtyAvail').value) || 0;
  const qtySent = parseInt(document.getElementById('cekTokoQtySend').value) || 0;
  const notes = document.getElementById('cekTokoNotes').value.trim();
  const row = cacheProductionMaterialReq.find(r => String(r.request_id) === String(requestId));
  if (!row) { alert('Request tidak ditemukan!'); return; }
  const qtyReq = Number(row.qty_requested) || 0;
  if (qtyAvail < 0) { alert('Qty tidak boleh negatif.'); return; }
  if (qtySent < 0 || qtySent > qtyAvail || qtySent > qtyReq) {
    alert('QTY akan dikirim tidak boleh melebihi stok tersedia atau jumlah yang diminta.');
    return;
  }

  let newStatus = 'PENDING';
  if (qtyAvail <= 0) newStatus = 'SHORTAGE';
  else if (qtyAvail >= qtyReq) newStatus = 'AVAILABLE';
  else newStatus = 'PARTIAL';

  const shortfall = Math.max(0, qtyReq - qtyAvail);
  let createdPrNo = null;
  let activeExistingPrNo = null;

  showLoading(true);
  try {
    // ── Step 1: Update production_material_request ──
    const upd = await _supabase.from('production_material_request').update({
      qty_available: qtyAvail, qty_sent: qtySent, status: newStatus,
      checked_by: getCurrentUserName(), checked_at: new Date().toISOString(),
      notes: notes || '-'
    }).eq('request_id', requestId).select();

    if (upd.error) throw new Error('Update error: ' + upd.error.message);
    if (!upd.data || upd.data.length === 0) {
      const { data: currentRequest, error: lookupError } = await _supabase.from('production_material_request')
        .select('request_id')
        .eq('request_id', requestId)
        .maybeSingle();
      if (lookupError) throw new Error(`Update 0 rows dan status request tidak dapat diperiksa: ${lookupError.message}`);
      if (!currentRequest) {
        await fetchProductionMaterialReq();
        renderProductionRequestTable();
        closeCekTokoModal();
        throw new Error(`Request ${requestId} sudah tidak tersedia atau tidak terlihat oleh akun ini. Daftar request telah disegarkan; perubahan tidak disimpan.`);
      }
      throw new Error(`Update 0 rows untuk ${requestId}, tetapi request masih ada. Periksa izin UPDATE/RLS pada production_material_request.`);
    }

    // ── Step 2: Update production_material (Level 2) kalau ada qty terkirim ──
    if (String(row.req_type || 'LV1').toUpperCase() !== 'LV2' &&
        qtySent > 0 && (newStatus === 'AVAILABLE' || newStatus === 'PARTIAL')) {
      const matPayload = {
        req_id: row.req_id, wo_id: `WO-${row.req_id}`,
        manufacturer_name: '-', product_name: '-',
        item_code: row.l1_item_code, item_name: row.l1_item_name,
        bom_level: 'Level 2', category: 'PART',
        qty_required: qtyReq, qty_consumed: 0,
        remaining_stock: qtySent, stage_status: 'READY',
        updated_date: new Date().toISOString()
      };
      const { data: existing } = await _supabase.from('production_material')
        .select('material_trans_id').eq('req_id', row.req_id)
        .eq('item_code', row.l1_item_code).eq('bom_level', 'Level 2').maybeSingle();
      if (existing) {
        await _supabase.from('production_material').update(matPayload).eq('material_trans_id', existing.material_trans_id);
      } else {
        await _supabase.from('production_material').insert(matPayload);
      }
    }

    // ── Step 3: GAP A FIX — Create inventory_purchase_request for shortfall ──
    if (shortfall > 0) {
      const ACTIVE_PR_STATUSES = ['SUBMITTED', 'REVISI', 'APPROVED', 'ORDERED', 'PURCHASED', 'PARTIAL_RECEIVED'];
      const existingActivePr = (cacheInventoryPR || []).find(pr => {
        const st = String(pr.status || '').toUpperCase();
        return String(pr.item_code || '').trim().toUpperCase() === String(row.l1_item_code || '').trim().toUpperCase()
          && ACTIVE_PR_STATUSES.includes(st);
      });

      if (existingActivePr) {
        // Duplicate guard: PR sudah ada, skip create
        activeExistingPrNo = existingActivePr.pr_no;
        console.log('[submitCekStok] Active PR already exists for this item:', activeExistingPrNo);
      } else {
        // Look up stock context for PR payload
        const stockItem = (cacheTotalStock || []).find(s =>
          String(s.item_code || '').trim().toUpperCase() === String(row.l1_item_code || '').trim().toUpperCase()
        );
        const currStock = stockItem ? Number(stockItem.current_stock || 0) : 0;
        const minStock = stockItem ? Number(stockItem.min_stock || 5) : 5;

        // Generate PR number & group number
        const now = new Date();
        const pad2 = (n) => String(n).padStart(2, '0');
        const groupNo = `GRP-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
        const ts = Date.now();
        const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
        const prNo = `PR-INV-${datePart}-${ts}-01`;

        const prPayload = {
          pr_no: prNo,
          group_no: groupNo,
          item_code: row.l1_item_code,
          item_name: row.l1_item_name || row.l1_item_code,
          manufacturer_name: stockItem?.manufacturer_name || '-',
          category: stockItem?.category || '-',
          list_category: stockItem?.list_category || '-',
          unit: stockItem?.unit || 'PCS',
          stock_at_request: currStock,
          min_stock_at_request: minStock,
          raw_qty_at_request: stockItem ? Number(stockItem.raw_qty || 0) : 0,
          status_stok_at_req: stockItem?.stock_status || '-',
          qty_requested: shortfall,
          status: 'SUBMITTED',
          priority: qtyAvail <= 0 ? 'URGENT' : 'NORMAL',
          reason: qtyAvail <= 0 ? 'Stok habis (Production)' : 'Stok kurang (Production)',
          notes: `Auto PR dari Cek Stok Production — Material Request ${row.request_id} (PRP ${row.prp_id || '-'}, REQ ${row.req_id || '-'}). Kebutuhan ${qtyReq}, tersedia ${qtyAvail}, shortfall ${shortfall}.${notes ? ' Catatan: ' + notes : ''}`,
          requested_by: getCurrentUserName(),
          requested_at: now.toISOString(),
          created_date: now.toISOString(),
          updated_date: now.toISOString(),
          revision_count: 0,
          revision_history: []
        };

        const ins = await _supabase.from('inventory_purchase_request').insert([prPayload]);
        if (ins.error) {
          // Non-fatal — Cek Stok sukses, hanya PR creation gagal
          console.warn('[submitCekStok] Gagal insert inventory_purchase_request:', ins.error);
        } else {
          createdPrNo = prNo;
          console.log('[submitCekStok] ✅ PR created:', createdPrNo, 'for shortfall', shortfall);
        }
      }
    }

    // ── Step 4: Compose result message ──
    let baseMsg;
    if (newStatus === 'AVAILABLE') baseMsg = `✅ Stok tersedia: <strong>${qtyAvail}</strong>/${qtyReq}. Rencana kirim: <strong>${qtySent}</strong>`;
    else if (newStatus === 'PARTIAL') baseMsg = `⚠️ Stok tersedia: <strong>${qtyAvail}</strong>/${qtyReq} (kekurangan <strong>${shortfall}</strong>). Rencana kirim: <strong>${qtySent}</strong>`;
    else baseMsg = `🔴 Stok kosong: 0/${qtyReq} (kekurangan <strong>${shortfall}</strong>)`;

    let prMsg = '';
    if (createdPrNo) {
      prMsg = `<br/>📋 <strong>PR ${createdPrNo}</strong> otomatis dibuat di tab <strong>Pengajuan Pembelian</strong> — menunggu approval Owner → Finance → Purchasing.`;
    } else if (activeExistingPrNo) {
      prMsg = `<br/>ℹ️ PR aktif sudah ada: <strong>${activeExistingPrNo}</strong> (tidak dibuat PR baru — silakan cek tab Pengajuan Pembelian).`;
    }

    showMessage(baseMsg + prMsg, true);

    // ── Step 5: Refresh caches & views ──
    closeCekTokoModal();
    await fetchProductionMaterialReq();
    await fetchPurchaseRequests();      // legacy: production_purchase_request (audit only)
    await fetchInventoryPR();           // GAP A FIX: refresh PR cache
    renderProductionRequestTable();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    updatePrSayaRevisiBadge();
  } catch (e) {
    console.error('[Cek Stok] Error:', e);
    alert('Gagal simpan: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// RECALCULATE TOTAL_STOK
// ================================================================
async function triggerRecalculateTotalStock() {
  console.log('[Total Stok] Recalculate mulai...');
  const mapStock = {};

  cacheMasterItems.forEach(i => {
    const code = i.item_code;
    if (!code) return;
    mapStock[code] = {
      item_code: code, item_name: i.item_name || code,
      manufacturer_name: i.manufacturer_name || '-',
      category: i.category || '-', list_category: i.list_category || '-',
      unit: i.unit || 'PCS', total_in: 0, total_out: 0,
      min_stock: i.min_stock || 5
    };
  });

  cacheInventoryIn.forEach(i => {
    const code = i.item_code;
    if (!code || code === '-') return;
    if (!mapStock[code]) {
      mapStock[code] = {
        item_code: code, item_name: i.item_name || code,
        manufacturer_name: i.manufacturer_name || '-',
        category: i.category || '-', list_category: i.list_category || '-',
        unit: i.unit || 'PCS', total_in: 0, total_out: 0, min_stock: 5
      };
    }
    mapStock[code].total_in += parseFloat(i.qty_in) || 0;
  });

  cacheInventoryOut.forEach(o => {
    const code = o.item_code;
    if (!code || code === '-') return;
    if (!mapStock[code]) {
      mapStock[code] = {
        item_code: code, item_name: o.item_name || code,
        manufacturer_name: o.manufacturer_name || '-',
        category: o.category || '-', list_category: o.list_category || '-',
        unit: o.unit || 'PCS', total_in: 0, total_out: 0, min_stock: 5
      };
    }
    mapStock[code].total_out += parseFloat(o.qty_out) || 0;
  });

  const fgOutList = cacheInventoryOut.filter(o => String(o.category || '').toUpperCase() === 'FINISH GOOD');
  let l1PotongLog = [];

  fgOutList.forEach(fgOut => {
    let fgModel = fgOut.model;
    if (!fgModel && fgOut.item_name && fgOut.item_name.includes(' - ')) {
      fgModel = fgOut.item_name.split(' - ').slice(1).join(' - ').trim();
    }
    if (!fgModel) return;
    const qtyFgOut = parseFloat(fgOut.qty_out) || 0;
    if (qtyFgOut <= 0) return;

    const bomHeader = cacheMasterBom.find(b => {
      const pCode = String(b.parent_item_code || '').trim().toUpperCase();
      const pName = String(b.parent_item_name || '').trim().toUpperCase();
      const target = String(fgModel).trim().toUpperCase();
      return pCode === target || pName === target;
    });
    if (!bomHeader) return;

    const bomDetails = cacheBomDetail.filter(d => String(d.bom_id || '').trim() === String(bomHeader.bom_id || '').trim());
    bomDetails.forEach(d => {
      const l1Code = String(d.component_item_code || '').trim();
      if (!l1Code || l1Code === '-') return;
      const qtyPerFg = parseFloat(d.qty) || 1;
      const totalL1Out = qtyFgOut * qtyPerFg;
      if (!mapStock[l1Code]) {
        mapStock[l1Code] = {
          item_code: l1Code, item_name: d.component_item_name || l1Code,
          manufacturer_name: '-', category: 'BAHAN BAKU',
          list_category: 'SUB-ASSEMBLY', unit: d.unit || 'PCS',
          total_in: 0, total_out: 0, min_stock: 5
        };
      }
      mapStock[l1Code].total_out += totalL1Out;
      l1PotongLog.push({ fg_model: fgModel, fg_qty: qtyFgOut, l1_code: l1Code, l1_qty: totalL1Out });
    });
  });
  if (l1PotongLog.length > 0) console.log('[Total Stok] 📉 L1 dipotong dari FG terjual:', l1PotongLog);

  const demoUnitByModel = {};
  cacheDemoUnits.forEach(u => {
    const m = String(u.model || '').trim().toUpperCase();
    if (!m) return;
    const st = String(u.status || '').toUpperCase();
    if (st === 'MUTATED_TO_FG' || st === 'MUTATED_TO_RND') return;
    demoUnitByModel[m] = (demoUnitByModel[m] || 0) + 1;
  });

  const rndUnitByModel = {};
  (cacheRndUnits || []).forEach(u => {
    const m = String(u.model || '').trim().toUpperCase();
    if (!m) return;
    const st = String(u.status || '').toUpperCase();
    if (st === 'MUTATED_TO_FG' || st === 'MUTATED_TO_DEMO') return;
    rndUnitByModel[m] = (rndUnitByModel[m] || 0) + 1;
  });

  const fgSoldByModel = {};
  cacheInventoryOut.forEach(o => {
    if (String(o.category || '').toUpperCase() !== 'FINISH GOOD') return;
    let m = o.model;
    if (!m && o.item_name && o.item_name.includes(' - ')) {
      m = o.item_name.split(' - ').slice(1).join(' - ').trim();
    }
    if (!m) return;
    const key = String(m).trim().toUpperCase();
    fgSoldByModel[key] = (fgSoldByModel[key] || 0) + (parseFloat(o.qty_out) || 0);
  });

  const fgReceivedByModel = {};
  cacheInventoryFinishGood.forEach(fg => {
    if (String(fg.status || '').toUpperCase() !== 'RECEIVED') return;
    const m = String(fg.model || '').trim().toUpperCase();
    if (!m) return;
    fgReceivedByModel[m] = (fgReceivedByModel[m] || 0) + 1;
  });

  const fgInStockByModel = {};
  const allModels = new Set([
    ...Object.keys(fgReceivedByModel),
    ...Object.keys(demoUnitByModel),
    ...Object.keys(rndUnitByModel),
    ...Object.keys(fgSoldByModel)
  ]);
  allModels.forEach(m => {
    const recv = fgReceivedByModel[m] || 0;
    const sold = fgSoldByModel[m] || 0;
    const demo = demoUnitByModel[m] || 0;
    const rnd  = rndUnitByModel[m] || 0;
    fgInStockByModel[m] = Math.max(0, recv - sold - demo - rnd);
  });

  Object.keys(mapStock).forEach(l1Code => {
    const item = mapStock[l1Code];
    const cat = String(item.category || '').toUpperCase();
    if (cat !== 'BAHAN BAKU') {
      item.demo_qty = 0;
      item.rnd_qty = 0;
      item.fg_qty = 0;
      item.raw_qty = 0;
      return;
    }

    let demoQty = 0;
    let rndQty = 0;
    let fgQty = 0;

    cacheBomDetail.forEach(d => {
      if (String(d.component_item_code || '').trim() !== l1Code) return;
      const bomId = String(d.bom_id || '').trim();
      const qtyPerFg = parseFloat(d.qty) || 1;
      const bomHeader = cacheMasterBom.find(b => String(b.bom_id || '').trim() === bomId);
      if (!bomHeader) return;
      const fgModel = String(bomHeader.parent_item_code || '').trim().toUpperCase();
      if (!fgModel) return;

      const demoCount = demoUnitByModel[fgModel] || 0;
      const rndCount = rndUnitByModel[fgModel] || 0;
      const fgInStockCount = fgInStockByModel[fgModel] || 0;

      demoQty += demoCount * qtyPerFg;
      rndQty += rndCount * qtyPerFg;
      fgQty += fgInStockCount * qtyPerFg;
    });

    item.demo_qty = demoQty;
    item.rnd_qty = rndQty;
    item.fg_qty = fgQty;
    item.raw_qty = Math.max(0, (item.total_in - item.total_out) - demoQty - rndQty - fgQty);
  });

  const nowIso = new Date().toISOString();
  const stockRows = Object.keys(mapStock).map(code => {
    const item = mapStock[code];
    const currStock = item.total_in - item.total_out;
    let status = "Aman";
    if (currStock <= 0) status = "Stok Habis";
    else if (currStock <= item.min_stock) status = "Warning: Reorder";

    const _bomRow = cacheMasterBom.find(b =>
      String(b.parent_item_code || '').trim().toUpperCase() === String(item.item_code || '').trim().toUpperCase()
    );

    return {
      item_code: item.item_code, item_name: item.item_name,
      manufacturer_name: item.manufacturer_name,
      category: item.category, list_category: item.list_category,
      unit: item.unit,
      total_in: item.total_in, total_out: item.total_out,
      current_stock: currStock, min_stock: item.min_stock,
      stock_status: status, last_updated: nowIso,
      demo_qty: item.demo_qty || 0,
      rnd_qty: item.rnd_qty || 0,
      fg_qty: item.fg_qty || 0,
      raw_qty: item.raw_qty || 0,
      product_name: _bomRow ? _bomRow.product_name : null,
      model: _bomRow ? _bomRow.model : null
    };
  });

  if (stockRows.length === 0) return;

  try {
    const { data, error } = await _supabase.from("total_stok").upsert(stockRows, { onConflict: "item_code" }).select();
    if (error) {
      console.error('[Total Stok] UPSERT GAGAL:', error);
      await fallbackRebuildTotalStock(stockRows);
    }
  } catch (e) {
    console.error('[Total Stok] EXCEPTION:', e);
    await fallbackRebuildTotalStock(stockRows);
  }
}

async function fallbackRebuildTotalStock(stockRows) {
  try {
    const del = await _supabase.from("total_stok").delete().neq("item_code", "___DUMMY___");
    if (del.error) return;
    await _supabase.from("total_stok").insert(stockRows);
  } catch (e) { console.error('[Total Stok] Fallback exception:', e); }
}

// ================================================================
// SAVE & DELETE IN/OUT
// ================================================================
async function saveInventoryIn() {
  const itemCode = document.getElementById("inItemCode")?.value;
  if (!itemCode) { alert("Pilih Item!"); return; }
  const qty = parseFloat(document.getElementById("inQty")?.value) || 0;
  if (qty <= 0) { alert("QTY harus > 0!"); return; }
  showLoading(true);
  try {
    const item = cacheMasterItems.find(i => String(i.item_code).trim() === String(itemCode).trim());
    const itemName = item ? item.item_name : itemCode;
    const payload = {
      transaction_id: "IN-" + Date.now().toString().slice(-6),
      transaction_date: document.getElementById("inTransDate")?.value || new Date().toISOString(),
      manufacturer_name: document.getElementById("inManufacturerName")?.value || '-',
      category: document.getElementById("inCategory")?.value || '-',
      list_category: document.getElementById("inListCategory")?.value || '-',
      item_code: itemCode, item_name: itemName, qty_in: qty,
      unit: document.getElementById("inUnit")?.value || 'PCS',
      garansi: document.getElementById("inGaransi")?.value || '-',
      expired_date: document.getElementById("inExpiredDate")?.value || null,
      sn: document.getElementById("inSn")?.value || '-',
      harga: parseFloat(document.getElementById("inHarga")?.value) || 0,
      pajak: parseFloat(document.getElementById("inPajak")?.value) || 0,
      total_harga: parseFloat(document.getElementById("inTotalHarga")?.value) || 0,
      rak: document.getElementById("inRak")?.value || '-',
      lokasi_gudang: document.getElementById("inLokasiGudang")?.value || '-',
      source_type: document.getElementById("inSourceType")?.value || '-',
      reference_no: document.getElementById("inRefNo")?.value || '-',
      notes: document.getElementById("inNotes")?.value || '-',
      created_by: getCurrentUserName(), created_date: new Date().toISOString()
    };
    const { error } = await _supabase.from("inventory_in").insert([payload]);
    if (error) throw error;
    await fetchInventoryIn(); await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryInTable(); renderTotalStockTable(); renderExpiredTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    resetInForm();
    showMessage("Transaksi Masuk disimpan!", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

async function saveInventoryOut() {
  const itemCode = document.getElementById("outItemCode")?.value;
  if (!itemCode) { alert("Pilih Item!"); return; }
  const qty = parseFloat(document.getElementById("outQty")?.value) || 0;
  if (qty <= 0) { alert("QTY harus > 0!"); return; }
  showLoading(true);
  try {
    const item = cacheMasterItems.find(i => String(i.item_code).trim() === String(itemCode).trim());
    const itemName = item ? item.item_name : itemCode;
    const payload = {
      transaction_id: "OUT-" + Date.now().toString().slice(-6),
      transaction_date: document.getElementById("outTransDate")?.value || new Date().toISOString(),
      manufacturer_name: document.getElementById("outManufacturerName")?.value || '-',
      category: document.getElementById("outCategory")?.value || '-',
      list_category: document.getElementById("outListCategory")?.value || '-',
      item_code: itemCode, item_name: itemName, qty_out: qty,
      unit: document.getElementById("outUnit")?.value || 'PCS',
      garansi: document.getElementById("outGaransi")?.value || '-',
      expired_date: document.getElementById("outExpiredDate")?.value || null,
      sn: document.getElementById("outSn")?.value || '-',
      harga: parseFloat(document.getElementById("outHarga")?.value) || 0,
      pajak: parseFloat(document.getElementById("outPajak")?.value) || 0,
      total_harga: parseFloat(document.getElementById("outTotalHarga")?.value) || 0,
      rak: document.getElementById("outRak")?.value || '-',
      lokasi_gudang: document.getElementById("outLokasiGudang")?.value || '-',
      destination_type: document.getElementById("outDestType")?.value || '-',
      reference_no: document.getElementById("outRefNo")?.value || '-',
      notes: document.getElementById("outNotes")?.value || '-',
      created_by: getCurrentUserName(), created_date: new Date().toISOString()
    };
    const { error } = await _supabase.from("inventory_out").insert([payload]);
    if (error) throw error;
    await fetchInventoryOut(); await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryOutTable(); renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    resetOutForm();
    showMessage("Transaksi Keluar disimpan!", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

async function deleteInventoryIn(transId) {
  if (!confirm(`Hapus transaksi masuk ${transId}?`)) return;
  showLoading(true);
  try {
    await _supabase.from("inventory_in").delete().eq("transaction_id", transId);
    await fetchInventoryIn(); await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryInTable(); renderTotalStockTable(); renderExpiredTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    showMessage("Terhapus.", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

async function deleteInventoryOut(transId) {
  if (!confirm(`Hapus transaksi keluar ${transId}?`)) return;
  showLoading(true);
  try {
    await _supabase.from("inventory_out").delete().eq("transaction_id", transId);
    await fetchInventoryOut(); await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryOutTable(); renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    showMessage("Terhapus.", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

function resetInForm() {
  ["inManufacturerName","inCategory","inItemCode","inListCategory","inUnit","inGaransi","inExpiredDate","inSn","inHarga","inTotalHarga","inRak","inLokasiGudang","inRefNo","inNotes"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("inQty").value = "1";
  document.getElementById("inPajak").value = "11";
  setDefaultDates();
  populateItemDropdowns('IN');
}

function resetOutForm() {
  ["outManufacturerName","outCategory","outItemCode","outListCategory","outUnit","outGaransi","outExpiredDate","outSn","outHarga","outTotalHarga","outRak","outLokasiGudang","outRefNo","outNotes"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
  document.getElementById("outQty").value = "1";
  document.getElementById("outPajak").value = "11";
  document.getElementById("outCurrentStock").value = "0";
  setDefaultDates();
  populateItemDropdowns('OUT');
}

// ================================================================
// BOM LOGIC
// ================================================================
function filterBomProductDropdown() {
  const manuf = document.getElementById("inBomManuf")?.value || "";
  const prodSelect = document.getElementById("inBomProduct");
  if (!prodSelect) return;
  let html = `<option value="">-- Pilih Product / Model --</option>`;
  const uniqueProducts = new Map();
  cacheMasterBom.forEach(b => {
    if (!manuf || b.manufacturer_name === manuf) {
      const productName = b.product_name || b.product_id;
      if (!productName) return;
      const product = { product_name: productName, model: String(b.model || '').trim() };
      uniqueProducts.set(JSON.stringify(product), product);
    }
  });
  Array.from(uniqueProducts.values())
    .sort((a, b) => `${a.product_name} ${a.model}`.localeCompare(`${b.product_name} ${b.model}`))
    .forEach(product => {
      const label = product.model ? `${product.product_name} (${product.model})` : product.product_name;
      html += `<option value="${escapeHtml(JSON.stringify(product))}">${escapeHtml(label)}</option>`;
    });
  prodSelect.innerHTML = html;
  filterMasterBomDropdown();
}

function filterMasterBomDropdown() {
  const manuf = document.getElementById("inBomManuf")?.value || "";
  const prod = document.getElementById("inBomProduct")?.value || "";
  const bomSelect = document.getElementById("inMasterBomSelect");
  if (!bomSelect) return;
  const selectedProduct = prod ? JSON.parse(prod) : null;
  let html = `<option value="">-- Pilih Master BOM --</option>`;
  cacheMasterBom.forEach(b => {
    const bManuf = b.manufacturer_name || '';
    const bProd = b.product_name || b.product_id || '';
    const bModel = String(b.model || '').trim();
    if ((!manuf || bManuf === manuf) &&
        (!selectedProduct || (bProd === selectedProduct.product_name && bModel === selectedProduct.model))) {
      const modelLabel = bModel ? ` (${escapeHtml(bModel)})` : '';
      html += `<option value="${escapeHtml(b.bom_id)}">${escapeHtml(b.bom_id)}${modelLabel} - [${escapeHtml(b.parent_item_code) || ''}] ${escapeHtml(b.parent_item_name) || ''}</option>`;
    }
  });
  bomSelect.innerHTML = html;
}

function addBomBreakdownToList() {
  const bomId = document.getElementById("inMasterBomSelect")?.value;
  const multiplierQty = parseFloat(document.getElementById("inBomQty")?.value) || 1;
  if (!bomId) { alert("Pilih Master BOM!"); return; }

  const bomMaster = cacheMasterBom.find(b => String(b.bom_id).toUpperCase() === String(bomId).toUpperCase());
  if (!bomMaster) { alert("Master BOM tidak ditemukan."); return; }

  let details = cacheBomDetail.filter(d => String(d.bom_id).toUpperCase() === String(bomId).toUpperCase());
  let isSinglePart = false;
  if (details.length === 0) {
    isSinglePart = true;
    details = [{ component_item_code: bomMaster.parent_item_code, component_item_name: bomMaster.parent_item_name, qty: 1, unit: bomMaster.unit || 'PCS' }];
  }

  const garansi = document.getElementById("inBomGaransi")?.value || '-';
  const expDate = document.getElementById("inBomExpiredDate")?.value || null;
  const sn = document.getElementById("inBomSn")?.value || '-';
  const harga = parseFloat(document.getElementById("inBomHarga")?.value) || 0;
  const pajak = parseFloat(document.getElementById("inBomPajak")?.value) || 0;
  const totalHarga = parseFloat(document.getElementById("inBomTotalHarga")?.value) || 0;
  const rak = document.getElementById("inBomRak")?.value || '-';
  const lokasi = document.getElementById("inBomLokasiGudang")?.value || '-';

  details.forEach(d => {
    const totalQty = (parseFloat(d.qty) || 1) * multiplierQty;
    currentBomBreakdownList.push({
      bom_id: bomId, parent_name: bomMaster.parent_item_name || '-',
      manufacturer_name: bomMaster.manufacturer_name || '-',
      component_code: d.component_item_code, component_name: d.component_item_name,
      qty_in: totalQty, garansi, expired_date: expDate, sn, harga, pajak, total_harga: totalHarga, rak, lokasi_gudang: lokasi
    });
  });

  renderBomBreakdownPreviewTable();
  showMessage(isSinglePart ? `Ditambahkan 1 item Single Part (${bomMaster.parent_item_code})` : `Ditambahkan ${details.length} komponen`, true);
}

function renderBomBreakdownPreviewTable() {
  const container = document.getElementById("bomBreakdownPreviewArea");
  const tbody = document.getElementById("tableBodyBomBreakdownPreview");
  if (!container || !tbody) return;
  if (currentBomBreakdownList.length === 0) { container.style.display = "none"; tbody.innerHTML = ""; return; }
  container.style.display = "block";
  let html = "";
  currentBomBreakdownList.forEach((item, index) => {
    html += `<tr><td>${escapeHtml(item.parent_name)}</td><td><strong>${escapeHtml(item.component_code)}</strong></td><td>${escapeHtml(item.component_name)}</td><td style="color:#10B981;font-weight:bold;">+${item.qty_in}</td><td>${escapeHtml(item.garansi)}</td><td>${escapeHtml(item.expired_date) || '-'}</td><td>${escapeHtml(item.sn)}</td><td>Rp ${item.total_harga.toLocaleString()}</td><td>${escapeHtml(item.rak)}</td><td>${escapeHtml(item.lokasi_gudang)}</td><td><button class="btn-danger" onclick="currentBomBreakdownList.splice(${index},1);renderBomBreakdownPreviewTable();"><i class="fas fa-trash"></i></button></td></tr>`;
  });
  tbody.innerHTML = html;
}

function clearBomBreakdownList() { currentBomBreakdownList = []; renderBomBreakdownPreviewTable(); }

async function saveBatchBomInventoryIn() {
  if (currentBomBreakdownList.length === 0) { alert("List kosong!"); return; }
  showLoading(true);
  try {
    const timestamp = new Date().toISOString();
    const rows = currentBomBreakdownList.map((item, idx) => ({
      transaction_id: "IN-BOM-" + Date.now().toString().slice(-5) + "-" + (idx + 1),
      transaction_date: timestamp,
      manufacturer_name: item.manufacturer_name || '-', category: 'PART', list_category: 'BOM Component',
      item_code: item.component_code, item_name: item.component_name, qty_in: item.qty_in, unit: 'PCS',
      garansi: item.garansi, expired_date: item.expired_date, sn: item.sn, harga: item.harga, pajak: item.pajak,
      total_harga: item.total_harga, rak: item.rak, lokasi_gudang: item.lokasi_gudang,
      source_type: 'Perakitan BOM IN', reference_no: item.bom_id,
      notes: `BOM IN ${item.bom_id}`, created_by: getCurrentUserName(), created_date: timestamp
    }));
    const { error } = await _supabase.from("inventory_in").insert(rows);
    if (error) throw new Error(error.message);
    await fetchInventoryIn();
    const missingTransactions = rows.filter(row =>
      !cacheInventoryIn.some(saved => String(saved.transaction_id) === String(row.transaction_id))
    );
    if (missingTransactions.length > 0) {
      throw new Error(`Transaksi BOM tidak dapat diverifikasi (${missingTransactions.length} baris tidak ditemukan).`);
    }
    await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryInTable(); renderTotalStockTable(); renderExpiredTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    clearBomBreakdownList();
    showMessage("Input BOM tersimpan!", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

function filterOutBomProductDropdown() {
  const manuf = document.getElementById("outBomManuf")?.value || "";
  const prodSelect = document.getElementById("outBomProduct");
  if (!prodSelect) return;
  let html = `<option value="">-- Pilih Product --</option>`;
  const uniqueProds = new Set();
  cacheMasterBom.forEach(b => {
    if (!manuf || b.manufacturer_name === manuf) {
      const pName = b.product_name || b.product_id;
      if (pName) uniqueProds.add(pName);
    }
  });
  Array.from(uniqueProds).sort().forEach(p => { html += `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`; });
  prodSelect.innerHTML = html;
  filterOutMasterBomDropdown();
}

function filterOutMasterBomDropdown() {
  const manuf = document.getElementById("outBomManuf")?.value || "";
  const prod = document.getElementById("outBomProduct")?.value || "";
  const bomSelect = document.getElementById("outMasterBomSelect");
  if (!bomSelect) return;
  let html = `<option value="">-- Pilih Master BOM --</option>`;
  cacheMasterBom.forEach(b => {
    const bManuf = b.manufacturer_name || '';
    const bProd = b.product_name || b.product_id || '';
    if ((!manuf || bManuf === manuf) && (!prod || bProd === prod)) {
      html += `<option value="${escapeHtml(b.bom_id)}">${escapeHtml(b.bom_id)} - [${escapeHtml(b.parent_item_code) || ''}] ${escapeHtml(b.parent_item_name) || ''}</option>`;
    }
  });
  bomSelect.innerHTML = html;
}

function addOutBomBreakdownToList() {
  const bomId = document.getElementById("outMasterBomSelect")?.value;
  const multiplierQty = parseFloat(document.getElementById("outBomQty")?.value) || 1;
  if (!bomId) { alert("Pilih Master BOM!"); return; }

  const bomMaster = cacheMasterBom.find(b => String(b.bom_id).toUpperCase() === String(bomId).toUpperCase());
  if (!bomMaster) { alert("Master BOM tidak ditemukan."); return; }

  let details = cacheBomDetail.filter(d => String(d.bom_id).toUpperCase() === String(bomId).toUpperCase());
  let isSinglePart = false;
  if (details.length === 0) {
    isSinglePart = true;
    details = [{ component_item_code: bomMaster.parent_item_code, component_item_name: bomMaster.parent_item_name, qty: 1, unit: bomMaster.unit || 'PCS' }];
  }

  const garansi = document.getElementById("outBomGaransi")?.value || '-';
  const expDate = document.getElementById("outBomExpiredDate")?.value || null;
  const sn = document.getElementById("outBomSn")?.value || '-';
  const harga = parseFloat(document.getElementById("outBomHarga")?.value) || 0;
  const pajak = parseFloat(document.getElementById("outBomPajak")?.value) || 0;
  const totalHarga = parseFloat(document.getElementById("outBomTotalHarga")?.value) || 0;
  const rak = document.getElementById("outBomRak")?.value || '-';
  const lokasi = document.getElementById("outBomLokasiGudang")?.value || '-';

  details.forEach(d => {
    const totalQty = (parseFloat(d.qty) || 1) * multiplierQty;
    currentOutBomBreakdownList.push({
      bom_id: bomId, parent_name: bomMaster.parent_item_name || '-',
      manufacturer_name: bomMaster.manufacturer_name || '-',
      component_code: d.component_item_code, component_name: d.component_item_name,
      qty_out: totalQty, garansi, expired_date: expDate, sn, harga, pajak, total_harga: totalHarga, rak, lokasi_gudang: lokasi
    });
  });

  renderOutBomBreakdownPreviewTable();
  showMessage(isSinglePart ? `Ditambahkan 1 item Single Part OUT (${bomMaster.parent_item_code})` : `Ditambahkan ${details.length} komponen`, true);
}

function renderOutBomBreakdownPreviewTable() {
  const container = document.getElementById("outBomBreakdownPreviewArea");
  const tbody = document.getElementById("tableBodyOutBomBreakdownPreview");
  if (!container || !tbody) return;
  if (currentOutBomBreakdownList.length === 0) { container.style.display = "none"; tbody.innerHTML = ""; return; }
  container.style.display = "block";
  let html = "";
  currentOutBomBreakdownList.forEach((item, index) => {
    html += `<tr><td>${escapeHtml(item.parent_name)}</td><td><strong>${escapeHtml(item.component_code)}</strong></td><td>${escapeHtml(item.component_name)}</td><td style="color:#EF4444;font-weight:bold;">-${item.qty_out}</td><td>${escapeHtml(item.garansi)}</td><td>${escapeHtml(item.expired_date) || '-'}</td><td>${escapeHtml(item.sn)}</td><td>Rp ${item.total_harga.toLocaleString()}</td><td>${escapeHtml(item.rak)}</td><td>${escapeHtml(item.lokasi_gudang)}</td><td><button class="btn-danger" onclick="currentOutBomBreakdownList.splice(${index},1);renderOutBomBreakdownPreviewTable();"><i class="fas fa-trash"></i></button></td></tr>`;
  });
  tbody.innerHTML = html;
}

function clearOutBomBreakdownList() { currentOutBomBreakdownList = []; renderOutBomBreakdownPreviewTable(); }

async function saveBatchOutBomInventoryOut() {
  if (currentOutBomBreakdownList.length === 0) { alert("List kosong!"); return; }
  showLoading(true);
  try {
    const timestamp = new Date().toISOString();
    const rows = currentOutBomBreakdownList.map((item, idx) => ({
      transaction_id: "OUT-BOM-" + Date.now().toString().slice(-5) + "-" + (idx + 1),
      transaction_date: timestamp,
      manufacturer_name: item.manufacturer_name || '-', category: 'PART', list_category: 'BOM Component',
      item_code: item.component_code, item_name: item.component_name, qty_out: item.qty_out, unit: 'PCS',
      garansi: item.garansi, expired_date: item.expired_date, sn: item.sn, harga: item.harga, pajak: item.pajak,
      total_harga: item.total_harga, rak: item.rak, lokasi_gudang: item.lokasi_gudang,
      destination_type: 'Perakitan BOM OUT', reference_no: item.bom_id,
      notes: `BOM OUT ${item.bom_id}`, created_by: getCurrentUserName(), created_date: timestamp
    }));
    await _supabase.from("inventory_out").insert(rows);
    await fetchInventoryOut(); await triggerRecalculateTotalStock(); await fetchTotalStock();
    renderDashboard(); renderInventoryOutTable(); renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    clearOutBomBreakdownList();
    showMessage("Output BOM tersimpan!", true);
  } catch (err) { alert("Gagal: " + err.message); } finally { showLoading(false); }
}

async function forceRecalculateStock() {
  if (!confirm('Rebuild total stok dari master + inventory in/out?')) return;
  showLoading(true);
  try {
    await fetchMasterData();
    await fetchInventoryIn();
    await fetchInventoryOut();
    await fetchRndUnits();
    await fetchInventoryFinishGood();
    await loadDemoUnitsAvailable();
    const test = await _supabase.from("total_stok").select("item_code").limit(1);
    if (test.error) { alert('Tabel total_stok error: ' + test.error.message); return; }
    await triggerRecalculateTotalStock();
    await fetchTotalStock();
    renderTotalStockTable();
    renderDashboard();
    populateDashboardFilterDropdowns();
    populateDashboardProductFilter();
    populateTotalStockFilters();
    if (cacheTotalStock.length === 0) alert('Selesai tapi masih kosong.');
    else alert(`Berhasil! ${cacheTotalStock.length} item tersimpan.`);
  } catch (e) { alert('Error: ' + e.message); } finally { showLoading(false); }
}

// ================================================================
// FASE 2 — REORG UI: SWITCH INV SUB
// ================================================================
function switchInvSub(sub) {
  currentInvSub = sub;
  document.querySelectorAll('#tabInventory > div[style*="border-bottom"] .pjt-subtab').forEach(b => b.classList.remove('active'));
  const map = { in: 'btnInvSubIn', inbom: 'btnInvSubInBom', outbom: 'btnInvSubOutBom', out: 'btnInvSubOut', sn: 'btnInvSubSn' };
  const btnActive = document.getElementById(map[sub]);
  if (btnActive) btnActive.classList.add('active');

  const panels = { in: 'invSubIn', inbom: 'invSubInBom', outbom: 'invSubOutBom', out: 'invSubOut', sn: 'invSubSn' };
  Object.keys(panels).forEach(k => {
    const el = document.getElementById(panels[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });
  if (sub === 'sn') loadManufacturerSerialRequests();
}

async function loadManufacturerSerialRequests() {
  const select = document.getElementById('invManufacturerSnReq');
  const tbody = document.getElementById('tableBodyManufacturerSerial');
  if (!select || !tbody) return;
  const selectedReqId = select.value;
  try {
    const { data, error } = await _supabase.from('production_serial_number')
      .select('sn_id, req_id, unit_no, sn_produksi, sn_pabrikan')
      .not('sn_produksi', 'is', null)
      .order('req_id', { ascending: true })
      .order('unit_no', { ascending: true });
    if (error) throw error;

    cacheManufacturerSerialRows = (data || []).filter(row =>
      row.req_id && row.sn_produksi && String(row.sn_produksi).trim() !== '-'
    );
    const requests = new Map();
    cacheManufacturerSerialRows.forEach(row => {
      const reqId = String(row.req_id);
      requests.set(reqId, (requests.get(reqId) || 0) + 1);
    });
    select.innerHTML = '<option value="">-- Pilih Request --</option>' +
      Array.from(requests.entries()).map(([reqId, count]) =>
        `<option value="${escapeHtml(reqId)}">${escapeHtml(reqId)} (${count} unit)</option>`
      ).join('');
    if (selectedReqId && requests.has(selectedReqId)) {
      select.value = selectedReqId;
      await loadManufacturerSerialRows(selectedReqId);
    } else {
      tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Pilih Request untuk memuat unit.</td></tr>';
    }
  } catch (error) {
    console.error('[Inventory SN Pabrikan] Gagal memuat Request:', error);
    tbody.innerHTML = `<tr><td colspan="3" class="text-center" style="color:#FCA5A5;">Gagal memuat Request: ${escapeHtml(error.message || error)}</td></tr>`;
    showMessage(`Gagal memuat daftar SN Pabrikan: ${escapeHtml(error.message || error)}`, false);
  }
}

async function loadManufacturerSerialRows(reqId) {
  const tbody = document.getElementById('tableBodyManufacturerSerial');
  if (!tbody) return;
  if (!reqId) {
    tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Pilih Request untuk memuat unit.</td></tr>';
    return;
  }
  try {
    const rows = cacheManufacturerSerialRows.filter(row => String(row.req_id) === String(reqId));
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">Belum ada unit bernomor SN Produksi pada Request ini.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(row => {
      const snPabrikan = row.sn_pabrikan && String(row.sn_pabrikan).trim() !== '-'
        ? String(row.sn_pabrikan).trim()
        : '';
      return `<tr>
        <td>${escapeHtml(row.unit_no || '-')}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(row.sn_produksi)}</strong></td>
        <td><input type="text" data-manufacturer-sn-id="${escapeHtml(row.sn_id)}" value="${escapeHtml(snPabrikan)}" placeholder="Scan / input SN dari pabrikan" style="width:100%;min-width:180px;" /></td>
      </tr>`;
    }).join('');
  } catch (error) {
    console.error('[Inventory SN Pabrikan] Gagal menampilkan unit:', error);
    tbody.innerHTML = `<tr><td colspan="3" class="text-center" style="color:#FCA5A5;">Gagal menampilkan unit: ${escapeHtml(error.message || error)}</td></tr>`;
  }
}

async function saveManufacturerSerialNumbers() {
  if (userAccessLevel === 'NONE' || userAccessLevel === 'READ') {
    showMessage('Akses Inventory hanya-baca; SN Pabrikan tidak dapat diubah.', false);
    return;
  }
  const reqId = document.getElementById('invManufacturerSnReq')?.value;
  if (!reqId) {
    showMessage('Pilih Request Production terlebih dahulu.', false);
    return;
  }
  const entries = Array.from(document.querySelectorAll('#tableBodyManufacturerSerial [data-manufacturer-sn-id]'))
    .map(input => ({
      snId: input.getAttribute('data-manufacturer-sn-id'),
      value: input.value.trim() === '-' ? '' : input.value.trim(),
      row: cacheManufacturerSerialRows.find(item => String(item.sn_id) === input.getAttribute('data-manufacturer-sn-id'))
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
    showMessage(`SN Pabrikan duplikat dalam Request ini: ${escapeHtml(Array.from(duplicates).join(', '))}.`, false);
    return;
  }

  const now = new Date().toISOString();
  let saved = 0;
  const failures = [];
  showLoading(true);
  try {
    for (const entry of entries) {
      if (!entry.row) {
        failures.push(`SN ${entry.snId}: unit tidak ditemukan pada data yang dimuat.`);
        continue;
      }
      const previous = entry.row.sn_pabrikan && String(entry.row.sn_pabrikan).trim() !== '-'
        ? String(entry.row.sn_pabrikan).trim()
        : '';
      if (entry.value === previous) continue;
      const { data, error } = await _supabase.from('production_serial_number')
        .update({ sn_pabrikan: entry.value || null, updated_date: now })
        .eq('sn_id', entry.snId)
        .eq('req_id', reqId)
        .select('sn_id')
        .maybeSingle();
      if (error) failures.push(`${entry.row.sn_produksi}: ${error.message}`);
      else if (!data) failures.push(`${entry.row.sn_produksi}: data berubah atau tidak dapat diakses; refresh lalu coba lagi.`);
      else saved += 1;
    }

    if (failures.length) {
      showMessage(`Sebagian SN Pabrikan tersimpan (${saved}). Gagal: ${escapeHtml(failures.slice(0, 5).join(' | '))}`, false);
    } else if (!saved) {
      showMessage('Tidak ada perubahan SN Pabrikan untuk disimpan.', true);
    } else {
      showMessage(`${saved} SN Pabrikan berhasil disimpan.`, true);
    }
    await loadManufacturerSerialRequests();
  } catch (error) {
    console.error('[Inventory SN Pabrikan] Gagal menyimpan:', error);
    showMessage(`Gagal menyimpan SN Pabrikan: ${escapeHtml(error.message || error)}`, false);
  } finally {
    showLoading(false);
  }
}

// ================================================================
// P1-B: SWITCH DEMO/RND SUB — supports demo, rnd, harvest
// ================================================================
function switchDemoRndSub(sub) {
  currentDemoRndSub = sub;
  const topNavBtns = [
    document.getElementById('btnDemoRndSubDemo'),
    document.getElementById('btnDemoRndSubRnd'),
    document.getElementById('btnDemoRndSubHarvest')
  ];
  topNavBtns.forEach(b => { if (b) b.classList.remove('active'); });
  const activeBtn = document.getElementById({
    demo: 'btnDemoRndSubDemo', rnd: 'btnDemoRndSubRnd', harvest: 'btnDemoRndSubHarvest'
  }[sub]);
  if (activeBtn) activeBtn.classList.add('active');

  ['demoRndSubDemo','demoRndSubRnd','demoRndSubHarvest'].forEach(id => {
    const el = document.getElementById(id); if (el) el.style.display = 'none';
  });
  const panel = document.getElementById({
    demo: 'demoRndSubDemo', rnd: 'demoRndSubRnd', harvest: 'demoRndSubHarvest'
  }[sub]);
  if (panel) panel.style.display = 'block';

  if (sub === 'demo') switchDemoSub(currentDemoSub);
  else if (sub === 'rnd') switchRndSub(currentRndSub);
  else if (sub === 'harvest') loadHarvestRequests();
}

// ================================================================
// CROSS-MUTATION — 6 TYPES UNIVERSAL
// ================================================================
function openMutationModal(mutationType, unitId) {
  if (mutationType === 'DEMO') mutationType = 'DEMO_TO_FG';
  if (mutationType === 'RND')  mutationType = 'RND_TO_FG';

  const config = MUTATION_MATRIX[mutationType];
  if (!config) { alert('Mutation type tidak valid: ' + mutationType); return; }

  currentMutationType   = mutationType;
  currentMutationUnitId = unitId;

  let unit = null;
  if (config.from === 'DEMO') unit = cacheDemoUnits.find(u => String(u.demo_unit_id) === String(unitId));
  else if (config.from === 'RND') unit = cacheRndUnits.find(u => String(u.rnd_unit_id) === String(unitId));
  else if (config.from === 'FG') unit = cacheInventoryFinishGood.find(u => String(u.finish_good_id) === String(unitId));
  if (!unit) { alert('Unit tidak ditemukan.'); return; }

  document.getElementById('mutationUnitType').value = config.from;

  const titleEl = document.getElementById('mutationModalTitle');
  const descEl  = document.getElementById('mutationModalDesc');
  if (titleEl) titleEl.textContent = config.title;
  if (descEl)  descEl.textContent  = config.desc;

  const unitNo  = unit.demo_no || unit.rnd_no || unit.sn_produksi || '-';
  const snProd  = unit.sn_produksi || unit.sn_production || '-';
  const snSrc   = unit.sn_demo || unit.sn_rnd || snProd;
  document.getElementById('mutationUnitInfo').innerHTML = `
    <div><span style="color:#94A3B8;">Dari:</span> <strong style="color:${config.from==='DEMO'?'#A855F7':(config.from==='RND'?'#EC4899':'#10B981')};">${config.from}</strong></div>
    <div><span style="color:#94A3B8;">Ke:</span> <strong style="color:#6EE7B7;">${config.to}</strong></div>
    <div><span style="color:#94A3B8;">Unit:</span> <strong>${escapeHtml(unitNo)}</strong></div>
    <div><span style="color:#94A3B8;">SN Prod:</span> <strong style="color:#93C5FD;">${escapeHtml(snProd)}</strong></div>
    <div><span style="color:#94A3B8;">SN Source:</span> <strong style="color:#6EE7B7;">${escapeHtml(snSrc)}</strong></div>
    <div><span style="color:#94A3B8;">Produk:</span> <strong>${escapeHtml(unit.product_name||'-')}</strong></div>
    <div style="grid-column:1/-1;"><span style="color:#94A3B8;">Model:</span> <strong>${escapeHtml(unit.model||'-')}</strong></div>
  `;

  document.getElementById('mutationToGudang').value = config.targetGudang;
  document.getElementById('mutationReason').value = '';

  const snSec   = document.getElementById('mutationSnSection');
  const snInput = document.getElementById('mutationSnTarget');
  if (snSec && snInput) {
    if (config.needsSn) {
      snSec.style.display = 'block';
      const snLabelEl = document.getElementById('mutationSnLabel');
      if (snLabelEl) snLabelEl.textContent = config.snLabel || 'SN TARGET *';
      snInput.placeholder = config.snPh || 'SN-XXX';
      const autoSn = config.to === 'DEMO' ? `SN-DEMO-${snProd}` : `SN-RND-${snProd}`;
      snInput.value = autoSn;
    } else {
      snSec.style.display = 'none';
      snInput.value = '';
    }
  }

  document.getElementById('mutationModal').style.display = 'flex';
}

function closeMutationModal() {
  document.getElementById('mutationModal').style.display = 'none';
  currentMutationType = null;
  currentMutationUnitId = null;
}

async function submitMutation() {
  const mutationType = currentMutationType;
  const config = MUTATION_MATRIX[mutationType];
  if (!config) { alert('Tipe mutasi tidak valid.'); return; }

  const toGudang = document.getElementById('mutationToGudang').value;
  const reason   = (document.getElementById('mutationReason').value || '').trim();
  const snTarget = (document.getElementById('mutationSnTarget')?.value || '').trim().toUpperCase();
  if (config.needsSn && !snTarget) { alert('SN wajib diisi!'); return; }

  let unit = null;
  if (config.from === 'DEMO') unit = cacheDemoUnits.find(u => String(u.demo_unit_id) === String(currentMutationUnitId));
  else if (config.from === 'RND') unit = cacheRndUnits.find(u => String(u.rnd_unit_id) === String(currentMutationUnitId));
  else if (config.from === 'FG') unit = cacheInventoryFinishGood.find(u => String(u.finish_good_id) === String(currentMutationUnitId));
  if (!unit) { alert('Unit tidak ditemukan.'); return; }

  const unitNo = unit.demo_no || unit.rnd_no || unit.sn_produksi || '-';
  if (!confirm(`Proses mutasi:\n\n${config.title}\nUnit: ${unitNo}\nTujuan Gudang: ${toGudang}\n${snTarget ? 'SN Target: ' + snTarget : ''}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const mutNo  = `MUT-${mutationType}-${Date.now().toString().slice(-8)}`;
    const snProd = unit.sn_produksi || unit.sn_production || null;
    const snSrc  = unit.sn_demo || unit.sn_rnd || snProd;
    let toUnitId = null;
    let toUnitNo = null;

    switch (mutationType) {
      case 'DEMO_TO_FG': {
        const { error } = await _supabase.from('demo_unit').update({
          status: 'MUTATED_TO_FG',
          notes: `[MUT ${nowStr}] → ${toGudang}${reason ? ' · ' + reason : ''}`
        }).eq('demo_unit_id', currentMutationUnitId);
        if (error) throw error;
        break;
      }
      case 'RND_TO_FG': {
        const { error } = await _supabase.from('rnd_unit').update({
          status: 'MUTATED_TO_FG',
          notes: `[MUT ${nowStr}] → ${toGudang}${reason ? ' · ' + reason : ''}`
        }).eq('rnd_unit_id', currentMutationUnitId);
        if (error) throw error;
        break;
      }
      case 'FG_TO_DEMO': {
        const demoNo = `DEMO-${Date.now().toString().slice(-6)}`;
        const ins = await _supabase.from('demo_unit').insert({
          demo_no: demoNo, sn_demo: snTarget, sn_production: snProd,
          product_name: unit.product_name, model: unit.model,
          manufacturer_name: unit.manufacturer_name || 'NAB',
          status: 'AVAILABLE', location: toGudang,
          notes: `[MUT ${nowStr}] dari FG${reason ? ' · ' + reason : ''}`
        }).select().single();
        if (ins.error) throw ins.error;
        toUnitId = ins.data.demo_unit_id; toUnitNo = demoNo;
        await _supabase.from('production_finish_good').update({
          status: 'MUTATED_TO_DEMO',
          notes: `[MUT ${nowStr}] → Demo ${demoNo}`
        }).eq('finish_good_id', currentMutationUnitId);
        break;
      }
      case 'FG_TO_RND': {
        const rndNo = `RND-${Date.now().toString().slice(-6)}`;
        const ins = await _supabase.from('rnd_unit').insert({
          rnd_no: rndNo, sn_rnd: snTarget, sn_production: snProd,
          product_name: unit.product_name, model: unit.model,
          manufacturer_name: unit.manufacturer_name || 'NAB',
          status: 'AVAILABLE', location: toGudang,
          notes: `[MUT ${nowStr}] dari FG${reason ? ' · ' + reason : ''}`
        }).select().single();
        if (ins.error) throw ins.error;
        toUnitId = ins.data.rnd_unit_id; toUnitNo = rndNo;
        await _supabase.from('production_finish_good').update({
          status: 'MUTATED_TO_RND',
          notes: `[MUT ${nowStr}] → RND ${rndNo}`
        }).eq('finish_good_id', currentMutationUnitId);
        break;
      }
      case 'RND_TO_DEMO': {
        const demoNo = `DEMO-${Date.now().toString().slice(-6)}`;
        const ins = await _supabase.from('demo_unit').insert({
          demo_no: demoNo, sn_demo: snTarget, sn_production: snProd,
          product_name: unit.product_name, model: unit.model,
          manufacturer_name: unit.manufacturer_name || 'NAB',
          status: 'AVAILABLE', location: toGudang,
          notes: `[MUT ${nowStr}] dari RND ${unit.rnd_no}${reason ? ' · ' + reason : ''}`
        }).select().single();
        if (ins.error) throw ins.error;
        toUnitId = ins.data.demo_unit_id; toUnitNo = demoNo;
        await _supabase.from('rnd_unit').update({
          status: 'MUTATED_TO_DEMO',
          notes: `[MUT ${nowStr}] → Demo ${demoNo}`
        }).eq('rnd_unit_id', currentMutationUnitId);
        break;
      }
    }

    const logPayload = {
      mutation_no: mutNo,
      mutation_type: mutationType,
      unit_id: String(currentMutationUnitId),
      unit_no: unitNo,
      sn_production: snProd,
      sn_source: snSrc,
      product_name: unit.product_name || null,
      model: unit.model || null,
      from_gudang: config.from === 'DEMO' ? 'Gudang Demo' : (config.from === 'RND' ? 'Gudang RND' : 'Gudang FG'),
      to_gudang: toGudang,
      reason: reason || '-',
      mutated_by: getCurrentUserName(),
      mutated_at: nowStr,
      to_unit_id: toUnitId ? String(toUnitId) : null,
      to_unit_no: toUnitNo
    };
    const logRes = await _supabase.from('unit_mutation_log').insert(logPayload);
    if (logRes.error) console.warn('mutation log error:', logRes.error);

    showMessage(`✅ ${config.title} berhasil.`, true);
    closeMutationModal();

    await Promise.all([
      fetchInventoryIn(),
      fetchInventoryOut(),
      fetchInventoryFinishGood(),
      fetchRndUnits(),
      loadDemoUnitsAvailable(),
      triggerRecalculateTotalStock(),
      fetchTotalStock()
    ]);

    renderInventoryInTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    renderInventoryFinishGoodTable();
    renderRndUnitsAvailableTable();
    renderDemoUnitsAvailableTable();
  } catch (e) {
    console.error('submitMutation error:', e);
    alert('Gagal mutasi: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// BATCH C — STOCK OPNAME
// ================================================================
async function loadStockOpnameSessions() {
  showLoading(true);
  try {
    const { data, error } = await _supabase.from('stock_opname_session')
      .select('*').order('opname_date', { ascending: false });
    if (error) throw error;
    cacheOpnameSessions = data || [];
    renderOpnameSessionsTable();
  } catch (e) {
    console.error('loadStockOpnameSessions error:', e);
    const tbody = document.getElementById('tableBodyOpnameSessions');
    if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Gagal memuat sesi: ${escapeHtml(e.message)}</td></tr>`;
    showMessage(`Gagal memuat Stock Opname: ${e.message}`, false);
  } finally { showLoading(false); }
}

function renderOpnameSessionsTable() {
  const tbody = document.getElementById('tableBodyOpnameSessions');
  if (!tbody) return;

  const cnt = (s) => cacheOpnameSessions.filter(x => String(x.status || '').toUpperCase() === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('opnameStatDraft', cnt('DRAFT'));
  setTxt('opnameStatPending', cnt('PENDING_APPROVAL'));
  setTxt('opnameStatPosted', cnt('POSTED'));

  if (cacheOpnameSessions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada sesi stock opname. Klik "Buat Sesi Opname Baru" untuk mulai.</td></tr>`;
    return;
  }

  tbody.innerHTML = cacheOpnameSessions.map(s => {
    const status = String(s.status || '').toUpperCase();
    let statusBadge;
    if (status === 'DRAFT') statusBadge = `<span style="color:#94A3B8;">DRAFT</span>`;
    else if (status === 'PENDING_APPROVAL') statusBadge = `<span style="color:#93C5FD;font-weight:600;">MENUNGGU APPROVAL</span>`;
    else if (status === 'POSTED') statusBadge = `<span style="color:#10B981;font-weight:600;">POSTED</span>`;
    else if (status === 'REJECTED') statusBadge = `<span style="color:#FCA5A5;font-weight:600;">DITOLAK</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(status || '-')}</span>`;

    const varianceColor = Number(s.total_variance || 0) === 0 ? '#10B981' : (Number(s.total_variance || 0) > 0 ? '#FCD34D' : '#FCA5A5');
    const varianceVal = Number(s.total_variance || 0);

    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(s.session_no)}</strong></td>
        <td>${escapeHtml(s.opname_date || '-')}</td>
        <td>${escapeHtml(s.scope_category)}</td>
        <td>${escapeHtml(s.warehouse_location || '-')}</td>
        <td>${escapeHtml(s.pic_name || '-')}</td>
        <td style="text-align:center;">Rev.${s.revision || 1}</td>
        <td style="text-align:center; font-weight:700; color:${varianceColor};">${varianceVal > 0 ? '+' : ''}${varianceVal}</td>
        <td>${statusBadge}</td>
        <td style="white-space:nowrap;">
            ${status !== 'POSTED' ? `<button class="btn-secondary" style="padding:4px 8px;font-size:0.7rem;margin-right:4px;" onclick="openOpnameCountModal('${escapeHtml(s.session_id)}')"><i class="fas fa-edit"></i> Hitung</button>` : ''}
            ${status === 'POSTED' ? '<span style="color:#64748B;font-size:0.7rem;">Closed</span>' : ''}
        </td>
      </tr>`;
  }).join('');
}

function openCreateOpnameModal() {
  const modal = document.getElementById('opnameCreateModal');
  if (!modal) return;
  document.getElementById('opnameCreateDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('opnameCreateScope').value = 'STOCK_ITEM';
  document.getElementById('opnameCreateGudang').value = 'Gudang Utama';
  document.getElementById('opnameCreatePic').value = getCurrentUserName();
  document.getElementById('opnameCreateNotes').value = '';
  modal.style.display = 'flex';
}

function closeCreateOpnameModal() {
  const modal = document.getElementById('opnameCreateModal');
  if (modal) modal.style.display = 'none';
}

async function createOpnameSession() {
  if (isReadOnlyMode) { showReadOnlyToast(); return; }
  const date = document.getElementById('opnameCreateDate').value;
  const scope = document.getElementById('opnameCreateScope').value;
  const gudang = document.getElementById('opnameCreateGudang').value;
  const pic = document.getElementById('opnameCreatePic').value.trim();
  const notes = document.getElementById('opnameCreateNotes').value.trim();

  if (!date) { alert('Tanggal wajib diisi!'); return; }
  if (!scope) { alert('Scope wajib dipilih!'); return; }
  if (!gudang) { alert('Gudang wajib dipilih!'); return; }

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const { data: ins, error: e1 } = await _supabase.from('stock_opname_session').insert({
      session_no: null,
      scope_category: scope,
      warehouse_location: gudang,
      opname_date: date,
      pic_name: pic || getCurrentUserName(),
      status: 'DRAFT',
      revision: 1,
      notes: notes || null,
      created_by: getCurrentUserName(),
      created_at: nowStr,
      updated_at: nowStr
    }).select().single();
    if (e1) throw e1;

    showMessage(`Sesi ${ins.session_no} dibuat. Lanjut input hitung fisik.`, true);
    closeCreateOpnameModal();
    await loadStockOpnameSessions();
    openOpnameCountModal(ins.session_id);
  } catch (e) {
    console.error('createOpnameSession error:', e);
    alert('Gagal buat sesi: ' + e.message);
  } finally { showLoading(false); }
}

async function openOpnameCountModal(sessionId) {
  const session = cacheOpnameSessions.find(s => String(s.session_id) === String(sessionId));
  if (!session) { alert('Sesi tidak ditemukan.'); return; }
  if (!document.getElementById('opnameCountModal')) {
    alert('Dialog Stock Opname tidak tersedia.');
    return;
  }

  currentOpnameSessionId = sessionId;

  showLoading(true);
  try {
    document.getElementById('opnameCountTitle').textContent = session.session_no || '-';
    document.getElementById('opnameCountInfo').innerHTML = `
      <div><span style="color:#94A3B8;">Gudang:</span> <strong style="color:#A5F3FC;">${escapeHtml(session.warehouse_location || '-')}</strong></div>
      <div><span style="color:#94A3B8;">Scope:</span> <strong>${escapeHtml(session.scope_category)}</strong></div>
      <div><span style="color:#94A3B8;">Tanggal:</span> <strong>${session.opname_date || '-'}</strong></div>
      <div><span style="color:#94A3B8;">PIC:</span> <strong>${escapeHtml(session.pic_name || '-')}</strong></div>
    `;

    if (String(session.scope_category || '').toUpperCase() === 'STOCK_ITEM' && cacheTotalStock.length === 0) {
      const { data: stock, error: stockError } = await _supabase.from('total_stok')
        .select('*').order('item_code', { ascending: true });
      if (stockError) throw stockError;
      cacheTotalStock = stock || [];
    } else if (String(session.scope_category || '').toUpperCase() === 'DEMO_UNIT' && cacheDemoUnits.length === 0) {
      const { data: units, error: unitsError } = await _supabase.from('demo_unit')
        .select('*').order('demo_no', { ascending: true });
      if (unitsError) throw unitsError;
      cacheDemoUnits = units || [];
    } else if (String(session.scope_category || '').toUpperCase() === 'RND_UNIT' && cacheRndUnits.length === 0) {
      const { data: units, error: unitsError } = await _supabase.from('rnd_unit')
        .select('*').order('rnd_no', { ascending: true });
      if (unitsError) throw unitsError;
      cacheRndUnits = units || [];
    }

    const { data: items, error } = await _supabase.from('stock_opname_item')
      .select('*').eq('session_id', sessionId).order('item_code', { ascending: true });
    if (error) throw error;

    if (!items || items.length === 0) {
      await populateOpnameItems(session);
      const { data: items2, error: itemsError } = await _supabase.from('stock_opname_item')
        .select('*').eq('session_id', sessionId).order('item_code', { ascending: true });
      if (itemsError) throw itemsError;
      cacheOpnameItems = items2 || [];
    } else {
      cacheOpnameItems = items;
    }

    renderOpnameCountItems();
    document.getElementById('opnameCountModal').style.display = 'flex';
  } catch (e) {
    console.error('openOpnameCountModal error:', e);
    alert('Gagal memuat sesi: ' + e.message);
  } finally { showLoading(false); }
}

async function populateOpnameItems(session) {
  const scope = String(session.scope_category || '').toUpperCase();
  const rows = [];

  if (scope === 'STOCK_ITEM') {
    cacheTotalStock.forEach(s => {
      rows.push({
        session_id: session.session_id,
        item_code: s.item_code,
        item_name: s.item_name || s.item_code,
        unit: s.unit || 'PCS',
        category: s.category || '-',
        location: session.warehouse_location,
        system_qty: Number(s.current_stock || 0),
        physical_qty: null,
        difference_qty: null,
        counted_by: null,
        counted_at: null
      });
    });
  } else if (scope === 'DEMO_UNIT') {
    cacheDemoUnits.filter(u => {
      const st = String(u.status || '').toUpperCase();
      return st !== 'MUTATED_TO_FG' && st !== 'MUTATED_TO_RND';
    }).forEach(u => {
      rows.push({
        session_id: session.session_id,
        item_code: u.demo_no,
        item_name: `${u.product_name || '-'} · SN ${u.sn_demo || '-'} · SN Prod ${u.sn_production || '-'}`,
        unit: 'UNIT',
        category: 'DEMO',
        location: 'Gudang Demo',
        system_qty: 1,
        physical_qty: null,
        difference_qty: null,
        counted_by: null,
        counted_at: null
      });
    });
  } else if (scope === 'RND_UNIT') {
    cacheRndUnits.filter(u => {
      const st = String(u.status || '').toUpperCase();
      return st !== 'MUTATED_TO_FG' && st !== 'MUTATED_TO_DEMO';
    }).forEach(u => {
      rows.push({
        session_id: session.session_id,
        item_code: u.rnd_no,
        item_name: `${u.product_name || '-'} · SN ${u.sn_rnd || '-'} · SN Prod ${u.sn_production || '-'}`,
        unit: 'UNIT',
        category: 'RND',
        location: 'Gudang RND',
        system_qty: 1,
        physical_qty: null,
        difference_qty: null,
        counted_by: null,
        counted_at: null
      });
    });
  }

  if (rows.length > 0) {
    const { error } = await _supabase.from('stock_opname_item').insert(rows);
    if (error) throw error;
  }
}

function renderOpnameCountItems() {
  const tbody = document.getElementById('tableBodyOpnameCountItems');
  if (!tbody) return;

  if (cacheOpnameItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Tidak ada item untuk scope/gudang ini.</td></tr>`;
    const varianceCountEl = document.getElementById('opnameVarianceCount');
    if (varianceCountEl) varianceCountEl.textContent = '0';
    const postBtn = document.getElementById('btnPostAdjustment');
    if (postBtn) postBtn.disabled = true;
    return;
  }

  let varianceCount = 0;
  tbody.innerHTML = cacheOpnameItems.map((it, idx) => {
    const physical = it.physical_qty;
    const system = Number(it.system_qty || 0);
    let variance = null;
    let varianceCell = `<span style="color:#475569;">—</span>`;
    if (physical !== null && physical !== undefined) {
      variance = Number(physical) - system;
      if (variance !== 0) varianceCount++;
      const color = variance === 0 ? '#10B981' : (variance > 0 ? '#FCD34D' : '#FCA5A5');
      varianceCell = `<strong style="color:${color};">${variance > 0 ? '+' : ''}${variance}</strong>`;
    }
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(it.item_code)}</strong></td>
        <td>${escapeHtml(it.item_name || '-')}</td>
        <td>${escapeHtml(it.unit || 'PCS')}</td>
        <td style="text-align:center; color:#FCD34D; font-weight:700;">${system}</td>
        <td style="text-align:center;">
          <input type="number" min="0" value="${physical !== null && physical !== undefined ? physical : ''}" placeholder="0"
            data-opname-idx="${idx}" oninput="onOpnameQtyChange(${idx}, this.value)"
            style="width:100%; padding:4px 8px; text-align:center; font-weight:700; color:#6EE7B7; background:#020617; border:1px solid #1E293B; border-radius:6px;" />
        </td>
        <td style="text-align:center;" data-opname-variance>${varianceCell}</td>
        <td>
          <input type="text" placeholder="Catatan..." value="${escapeHtml(it.diff_reason || '')}"
            oninput="onOpnameNoteChange(${idx}, this.value)"
            style="width:100%; padding:4px 8px; font-size:0.72rem; background:#020617; border:1px solid #1E293B; border-radius:6px;" />
        </td>
      </tr>`;
  }).join('');

  const varianceCountEl = document.getElementById('opnameVarianceCount');
  if (varianceCountEl) varianceCountEl.textContent = varianceCount;
  const postBtn = document.getElementById('btnPostAdjustment');
  const activeSession = cacheOpnameSessions.find(s => String(s.session_id) === String(currentOpnameSessionId));
  const activeStatus = String(activeSession?.status || '').toUpperCase();
  const canPost = activeStatus === 'PENDING_APPROVAL' || activeStatus === 'APPROVED';
  const hasUnsavedChanges = cacheOpnameItems.some(it => it._unsaved);
  if (postBtn) postBtn.disabled = varianceCount === 0 || !canPost || hasUnsavedChanges;
}

function onOpnameQtyChange(idx, val) {
  const item = cacheOpnameItems[idx];
  if (!item) return;
  item.physical_qty = val === '' ? null : Number(val);
  item._unsaved = true;
  const row = document.querySelector(`[data-opname-idx="${idx}"]`)?.closest('tr');
  const varianceCell = row?.querySelector('[data-opname-variance]');
  if (varianceCell) {
    if (item.physical_qty === null) {
      varianceCell.innerHTML = `<span style="color:#475569;">—</span>`;
    } else {
      const difference = item.physical_qty - Number(item.system_qty || 0);
      const color = difference === 0 ? '#10B981' : (difference > 0 ? '#FCD34D' : '#FCA5A5');
      varianceCell.innerHTML = `<strong style="color:${color};">${difference > 0 ? '+' : ''}${difference}</strong>`;
    }
  }
  const varianceCount = cacheOpnameItems.filter(it =>
    it.physical_qty !== null && it.physical_qty !== undefined &&
    Number(it.physical_qty) !== Number(it.system_qty || 0)
  ).length;
  const varianceCountEl = document.getElementById('opnameVarianceCount');
  if (varianceCountEl) varianceCountEl.textContent = varianceCount;
  const postBtn = document.getElementById('btnPostAdjustment');
  const activeSession = cacheOpnameSessions.find(s => String(s.session_id) === String(currentOpnameSessionId));
  const activeStatus = String(activeSession?.status || '').toUpperCase();
  const canPost = activeStatus === 'PENDING_APPROVAL' || activeStatus === 'APPROVED';
  const hasUnsavedChanges = cacheOpnameItems.some(it => it._unsaved);
  if (postBtn) postBtn.disabled = varianceCount === 0 || !canPost || hasUnsavedChanges;
}

function onOpnameNoteChange(idx, val) {
  if (!cacheOpnameItems[idx]) return;
  cacheOpnameItems[idx].diff_reason = val || '';
  cacheOpnameItems[idx]._unsaved = true;
  const postBtn = document.getElementById('btnPostAdjustment');
  if (postBtn) postBtn.disabled = true;
}

function closeOpnameCountModal() {
  const modal = document.getElementById('opnameCountModal');
  if (modal) modal.style.display = 'none';
  currentOpnameSessionId = null;
  cacheOpnameItems = [];
}

async function saveOpnameCounts() {
  if (!currentOpnameSessionId) return;
  if (isReadOnlyMode) { showReadOnlyToast(); return; }

  const missing = cacheOpnameItems.filter(it => it.physical_qty === null || it.physical_qty === undefined);
  if (missing.length > 0) {
    if (!confirm(`Masih ada ${missing.length} item belum dihitung (Qty Fisik kosong). Simpan tetap?`)) return;
  }

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    let totalVariance = 0;

    for (const it of cacheOpnameItems) {
      if (!it.item_id) throw new Error(`ID item opname tidak ditemukan untuk ${it.item_code || 'item'}.`);
      const hasPhysicalQty = it.physical_qty !== null && it.physical_qty !== undefined;
      const physical = hasPhysicalQty ? Number(it.physical_qty) : null;
      const system = Number(it.system_qty || 0);
      const diff = hasPhysicalQty ? physical - system : null;
      if (diff !== null) totalVariance += diff;

      const { error } = await _supabase.from('stock_opname_item').update({
        physical_qty: physical,
        difference_qty: diff,
        diff_reason: it.diff_reason || null,
        counted_by: getCurrentUserName(),
        counted_at: hasPhysicalQty ? nowStr : null
      }).eq('item_id', it.item_id);
      if (error) throw error;
      it._unsaved = false;
      it.counted_by = getCurrentUserName();
      it.counted_at = hasPhysicalQty ? nowStr : null;
      it.difference_qty = diff;
    }

    const { error } = await _supabase.from('stock_opname_session').update({
      status: 'PENDING_APPROVAL',
      total_variance: totalVariance,
      updated_at: nowStr
    }).eq('session_id', currentOpnameSessionId);
    if (error) throw error;

    showMessage(`Hitungan tersimpan. Total variance: ${totalVariance > 0 ? '+' : ''}${totalVariance}`, true);
    await loadStockOpnameSessions();
    renderOpnameCountItems();
  } catch (e) {
    console.error('saveOpnameCounts error:', e);
    alert('Gagal simpan: ' + e.message);
  } finally { showLoading(false); }
}

async function postOpnameAdjustment() {
  if (!currentOpnameSessionId) return;
  if (isReadOnlyMode) { showReadOnlyToast(); return; }

  const session = cacheOpnameSessions.find(s => String(s.session_id) === String(currentOpnameSessionId));
  if (!session) { alert('Sesi tidak ditemukan.'); return; }
  const status = String(session.status || '').toUpperCase();
  if (status !== 'PENDING_APPROVAL' && status !== 'APPROVED') {
    alert('Simpan hitungan terlebih dahulu sebelum posting adjustment.');
    return;
  }
  if (cacheOpnameItems.some(it => it._unsaved)) {
    alert('Ada perubahan yang belum disimpan. Simpan hitungan terlebih dahulu.');
    return;
  }

  const itemsWithVariance = cacheOpnameItems.filter(it => {
    if (it.physical_qty === null || it.physical_qty === undefined) return false;
    return Number(it.physical_qty) !== Number(it.system_qty || 0);
  });

  if (itemsWithVariance.length === 0) { alert('Tidak ada variance untuk diposting.'); return; }

  if (!confirm(`Post adjustment untuk ${itemsWithVariance.length} item?\n\n⚠ PERINGATAN: Pastikan Owner sudah approve sebelum posting.\n\nAdjustment akan membuat transaksi inventory_in/out otomatis untuk menyesuaikan stok sistem dengan fisik.`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    let posted = 0;

    for (const it of itemsWithVariance) {
      const physical = Number(it.physical_qty) || 0;
      const system = Number(it.system_qty || 0);
      const diff = physical - system;
      if (diff === 0) continue;

      if (diff > 0) {
        const { error } = await _supabase.from('inventory_in').insert([{
          transaction_id: `ADJ-IN-${Date.now().toString().slice(-6)}-${posted}`,
          transaction_date: nowStr,
          manufacturer_name: '-',
          category: it.category || '-',
          list_category: 'STOCK OPNAME ADJUSTMENT',
          item_code: it.item_code, item_name: it.item_name,
          qty_in: diff, unit: it.unit || 'PCS',
          garansi: '-', expired_date: null, sn: '-',
          harga: 0, pajak: 0, total_harga: 0,
          rak: '-', lokasi_gudang: session.warehouse_location || '-',
          source_type: 'STOCK OPNAME',
          reference_no: session.session_no,
          notes: `Adjustment +${diff} dari opname ${session.session_no}${it.diff_reason ? ' · ' + it.diff_reason : ''}`,
          created_by: getCurrentUserName(), created_date: nowStr
        }]);
        if (error) throw error;
      } else {
        const { error } = await _supabase.from('inventory_out').insert([{
          transaction_id: `ADJ-OUT-${Date.now().toString().slice(-6)}-${posted}`,
          transaction_date: nowStr,
          manufacturer_name: '-',
          category: it.category || '-',
          list_category: 'STOCK OPNAME ADJUSTMENT',
          item_code: it.item_code, item_name: it.item_name,
          qty_out: Math.abs(diff), unit: it.unit || 'PCS',
          garansi: '-', expired_date: null, sn: '-',
          harga: 0, pajak: 0, total_harga: 0,
          rak: '-', lokasi_gudang: session.warehouse_location || '-',
          destination_type: 'STOCK OPNAME',
          reference_no: session.session_no,
          notes: `Adjustment ${diff} dari opname ${session.session_no}${it.diff_reason ? ' · ' + it.diff_reason : ''}`,
          created_by: getCurrentUserName(), created_date: nowStr
        }]);
        if (error) throw error;
      }
      posted++;
    }

    const { error } = await _supabase.from('stock_opname_session').update({
      status: 'POSTED',
      posted_at: nowStr,
      approved_by: getCurrentUserName(),
      approved_at: nowStr,
      updated_at: nowStr
    }).eq('session_id', currentOpnameSessionId);
    if (error) throw error;

    showMessage(`Adjustment ${posted} item diposting. Stok sistem disesuaikan.`, true);
    closeOpnameCountModal();

    await Promise.all([
      fetchInventoryIn(), fetchInventoryOut(),
      triggerRecalculateTotalStock(), fetchTotalStock(),
      loadStockOpnameSessions()
    ]);
    renderInventoryInTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
  } catch (e) {
    console.error('postOpnameAdjustment error:', e);
    alert('Gagal posting: ' + e.message);
  } finally { showLoading(false); }
}

function printOpnameSheet() {
  const session = cacheOpnameSessions.find(s => String(s.session_id) === String(currentOpnameSessionId));
  if (!session) { alert('Sesi tidak ditemukan.'); return; }
  if (cacheOpnameItems.length === 0) { alert('Tidak ada item.'); return; }

  const rowsHtml = cacheOpnameItems.map((it, i) => `
    <tr>
      <td style="text-align:center;">${i + 1}</td>
      <td style="font-family:monospace; font-size:9pt;">${escapeHtml(it.item_code)}</td>
      <td>${escapeHtml(it.item_name)}</td>
      <td style="text-align:center;">${escapeHtml(it.unit || 'PCS')}</td>
      <td style="text-align:center; width:80px;"></td>
      <td style="text-align:center; width:80px;"></td>
      <td style="width:120px;"></td>
    </tr>`).join('');

  const html = `
    <!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Stock Opname ${escapeHtml(session.session_no)}</title>
    <style>
      @page { size: A4; margin: 12mm; }
      body { font-family: Arial, sans-serif; font-size: 10pt; color: #000; margin: 0; }
      .kop { text-align: center; border-bottom: 2px solid #333; padding-bottom: 6px; margin-bottom: 10px; }
      .kop h1 { font-size: 14pt; margin: 0 0 2px 0; }
      .kop h2 { font-size: 11pt; margin: 0; font-weight: normal; }
      .info { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 30px; margin-bottom: 10px; font-size: 10pt; }
      .info strong { display: inline-block; width: 130px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border: 1px solid #333; padding: 5px 6px; font-size: 9pt; vertical-align: middle; }
      th { background: #e0e0e0; text-align: center; font-weight: bold; }
      .ttd { display: flex; justify-content: space-around; margin-top: 30px; }
      .ttd-box { text-align: center; width: 45%; }
      .ttd-title { font-size: 9pt; margin-bottom: 50px; }
      .ttd-line { border-top: 1px solid #000; padding-top: 4px; }
    </style></head><body>
      <div class="kop">
        <h1>PT. NUSANTARA ALKESINDO BERDIKARI</h1>
        <h2>FORM STOCK OPNAME — ${escapeHtml(session.scope_category)}</h2>
      </div>
      <div class="info">
        <div><strong>Session No</strong>: ${escapeHtml(session.session_no)}</div>
        <div><strong>Tanggal</strong>: ${session.opname_date || '-'}</div>
        <div><strong>Gudang</strong>: ${escapeHtml(session.warehouse_location || '-')}</div>
        <div><strong>PIC</strong>: ${escapeHtml(session.pic_name || '-')}</div>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width:30px;">NO</th>
            <th style="width:110px;">ITEM CODE</th>
            <th>ITEM NAME</th>
            <th style="width:50px;">UNIT</th>
            <th style="width:80px;">QTY FISIK</th>
            <th style="width:80px;">QTY SISTEM</th>
            <th style="width:120px;">CATATAN</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="ttd">
        <div class="ttd-box">
          <div class="ttd-title">Petugas Checker</div>
          <div class="ttd-line">(_________________)</div>
        </div>
        <div class="ttd-box">
          <div class="ttd-title">Mengetahui</div>
          <div class="ttd-line">(_________________)</div>
        </div>
      </div>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
    </body></html>
  `;
  const w = window.open('', '_blank', 'width=900,height=800');
  w.document.open(); w.document.write(html); w.document.close();
}

// ================================================================
// PENGAJUAN PEMBELIAN (PR) — Reads from inventory_purchase_request
// ================================================================
async function loadInventoryPR() {
  showLoading(true);
  try {
    await fetchInventoryPR();
    populatePrFilterManuf();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    updatePrSayaRevisiBadge();
  } catch (e) {
    console.error('loadInventoryPR error:', e);
    const tb = document.getElementById('tableBodyPrRekomendasi');
    if (tb) tb.innerHTML = `<tr><td colspan="11" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally {
    showLoading(false);
  }
}

function getActivePrItemCodes() {
  const activeStatuses = ['SUBMITTED', 'REVISI', 'APPROVED', 'PURCHASED', 'ORDERED', 'PARTIAL_RECEIVED'];
  const set = new Set();
  cacheInventoryPR.forEach(pr => {
    const st = String(pr.status || '').toUpperCase();
    if (activeStatuses.includes(st)) {
      set.add(String(pr.item_code || '').trim().toUpperCase());
    }
  });
  return set;
}

function populatePrFilterManuf() {
  const sel = document.getElementById('prFilterManuf');
  if (!sel) return;
  const prev = sel.value;
  const setManuf = new Set();
  cacheTotalStock.forEach(s => {
    if (s.manufacturer_name && s.manufacturer_name !== '-') setManuf.add(s.manufacturer_name);
  });
  let html = `<option value="">-- Semua --</option>`;
  Array.from(setManuf).sort().forEach(m => { html += `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`; });
  sel.innerHTML = html;
  if (prev) sel.value = prev;
}

function getSuggestedPrQty(item) {
  const currStock = Number(item.current_stock || 0);
  const minStock = Number(item.min_stock || 5);
  return Math.max(1, (minStock * 2) - currStock);
}

function renderPrRekomendasiTable() {
  const tbody = document.getElementById('tableBodyPrRekomendasi');
  if (!tbody) return;

  const statusFilter = document.getElementById('prFilterStatus')?.value || 'PERLU_ORDER';
  const manufFilter = document.getElementById('prFilterManuf')?.value || '';
  const search = (document.getElementById('prSearchInput')?.value || '').trim().toUpperCase();
  const activePrItems = getActivePrItemCodes();

  let list = cacheTotalStock.filter(item => {
    const stockStatus = String(item.stock_status || '').toLowerCase();
    const currStock = Number(item.current_stock || 0);
    const minStock = Number(item.min_stock || 5);

    if (statusFilter === 'HABIS') {
      if (!(currStock <= 0 || stockStatus.includes('habis'))) return false;
    } else if (statusFilter === 'WARNING') {
      if (stockStatus.includes('habis')) return false;
      if (!(currStock > 0 && currStock <= minStock)) return false;
    } else if (statusFilter === 'PERLU_ORDER') {
      if (!(currStock <= minStock)) return false;
    }

    if (manufFilter && String(item.manufacturer_name || '') !== manufFilter) return false;
    if (search) {
      const code = String(item.item_code || '').toUpperCase();
      const name = String(item.item_name || '').toUpperCase();
      if (!code.includes(search) && !name.includes(search)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    const aHabis = Number(a.current_stock || 0) <= 0 ? 0 : 1;
    const bHabis = Number(b.current_stock || 0) <= 0 ? 0 : 1;
    if (aHabis !== bHabis) return aHabis - bHabis;
    return String(a.item_code || '').localeCompare(String(b.item_code || ''));
  });

  const totalEl = document.getElementById('prTotalItems');
  if (totalEl) totalEl.textContent = list.length;

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Tidak ada item yang perlu diorder sesuai filter.</td></tr>`;
    updatePrSelectedCount();
    return;
  }

  let html = '';
  list.forEach(item => {
    const code = String(item.item_code || '').trim();
    const currStock = Number(item.current_stock || 0);
    const minStock = Number(item.min_stock || 5);
    const rawQty = Number(item.raw_qty || 0);
    const isHabis = currStock <= 0;
    const isWarning = !isHabis && currStock <= minStock;
    const hasActivePr = activePrItems.has(code.toUpperCase());
    const suggestedQty = getSuggestedPrQty(item);

    let statusCell;
    if (isHabis) statusCell = `<span style="color:#EF4444;font-weight:700;">Stok Habis</span>`;
    else if (isWarning) statusCell = `<span style="color:#F59E0B;font-weight:700;">Warning</span>`;
    else statusCell = `<span style="color:#10B981;font-weight:600;">Aman</span>`;

    const activePrBadge = hasActivePr ? ` <span style="color:#93C5FD;font-size:0.62rem;background:rgba(59,130,246,0.15);padding:2px 6px;border-radius:8px;margin-left:4px;border:1px solid rgba(59,130,246,0.35);">PR aktif</span>` : '';
    const isChecked = prSelectedItems.has(code);
    const rowClass = isHabis ? 'pr-row-urgent' : (isWarning ? 'pr-row-warning' : '');

    html += `
      <tr class="${rowClass}">
        <td style="text-align:center;">
          <input type="checkbox" data-pritem="${escapeHtml(code)}" ${isChecked ? 'checked' : ''} onchange="onPrItemCheckboxChange(this)" />
        </td>
        <td><strong>${escapeHtml(code)}</strong>${activePrBadge}</td>
        <td>${escapeHtml(item.item_name) || '-'}</td>
        <td>${escapeHtml(item.manufacturer_name) || '-'}</td>
        <td>${escapeHtml(item.category) || '-'}</td>
        <td>${escapeHtml(item.unit) || 'PCS'}</td>
        <td style="font-weight:bold;color:${isHabis ? '#EF4444' : (isWarning ? '#F59E0B' : '#10B981')};">${currStock}</td>
        <td>${minStock}</td>
        <td>${rawQty}</td>
        <td>${statusCell}</td>
        <td style="color:#FCD34D;font-weight:700;">${suggestedQty}</td>
      </tr>`;
  });
  tbody.innerHTML = html;

  const selAllChk = document.getElementById('prSelectAllChk');
  if (selAllChk) {
    const allCodes = list.map(i => String(i.item_code || '').trim());
    const allChecked = allCodes.length > 0 && allCodes.every(c => prSelectedItems.has(c));
    selAllChk.checked = allChecked;
  }
  updatePrSelectedCount();
}

function renderPrSayaTable() {
  const tbody = document.getElementById('tableBodyPrSaya');
  if (!tbody) return;

  const cnt = (s) => cacheInventoryPR.filter(p => String(p.status || '').toUpperCase() === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('prSayaStatSubmitted', cnt('SUBMITTED'));
  setTxt('prSayaStatRevisi', cnt('REVISI'));
  setTxt('prSayaStatApproved', cnt('APPROVED'));
  setTxt('prSayaStatRejected', cnt('REJECTED'));
  setTxt('prSayaStatOrdered', cnt('PURCHASED') + cnt('ORDERED'));
  setTxt('prSayaStatReceived', cnt('RECEIVED'));
  setTxt('prSayaStatCancelled', cnt('CANCELLED'));

  if (cacheInventoryPR.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada PR yang diajukan.</td></tr>`;
    return;
  }

  const statusOrder = { 'REVISI': 0, 'SUBMITTED': 1, 'APPROVED': 2, 'PURCHASED': 3, 'ORDERED': 4, 'PARTIAL_RECEIVED': 5, 'REJECTED': 6, 'RECEIVED': 7, 'CANCELLED': 8 };
  const sorted = [...cacheInventoryPR].sort((a, b) => {
    const ao = statusOrder[String(a.status || '').toUpperCase()] ?? 99;
    const bo = statusOrder[String(b.status || '').toUpperCase()] ?? 99;
    if (ao !== bo) return ao - bo;
    return new Date(b.requested_at || 0) - new Date(a.requested_at || 0);
  });

  let html = '';
  sorted.forEach(pr => {
    const status = String(pr.status || '').toUpperCase();
    const reqDate = pr.requested_at ? new Date(pr.requested_at).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '-';

    let priorityChip;
    if (pr.priority === 'URGENT') priorityChip = `<span class="pr-priority-chip pr-priority-urgent">URGENT</span>`;
    else if (pr.priority === 'LOW') priorityChip = `<span class="pr-priority-chip pr-priority-low">LOW</span>`;
    else priorityChip = `<span class="pr-priority-chip pr-priority-normal">NORMAL</span>`;

    let statusChip;
    switch (status) {
      case 'SUBMITTED': statusChip = `<span class="pr-status-chip pr-status-SUBMITTED">MENUNGGU APPROVAL</span>`; break;
      case 'REVISI': statusChip = `<span class="pr-status-chip pr-status-REVISI">PERLU REVISI</span>`; break;
      case 'APPROVED': statusChip = `<span class="pr-status-chip pr-status-APPROVED">APPROVED</span>`; break;
      case 'REJECTED': statusChip = `<span class="pr-status-chip pr-status-REJECTED">REJECTED</span>`; break;
      case 'PURCHASED': statusChip = `<span class="pr-status-chip pr-status-ORDERED">SUDAH PO</span>`; break;
      case 'ORDERED': statusChip = `<span class="pr-status-chip pr-status-ORDERED">ORDERED</span>`; break;
      case 'PARTIAL_RECEIVED': statusChip = `<span class="pr-status-chip pr-status-PARTIAL_RECEIVED">PARTIAL</span>`; break;
      case 'RECEIVED': statusChip = `<span class="pr-status-chip pr-status-RECEIVED">DITERIMA</span>`; break;
      case 'CANCELLED': statusChip = `<span class="pr-status-chip pr-status-CANCELLED">DIBATALKAN</span>`; break;
      default: statusChip = `<span class="badge-status">${escapeHtml(status)}</span>`;
    }

    let aksiHtml = '';
    if (status === 'REVISI') {
      aksiHtml = `
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="btn-secondary" style="padding:5px 11px; font-size:0.7rem; background:#D97706; border-color:#F59E0B; color:white; font-weight:700;" onclick="openWarehouseRevisiModal('${escapeHtml(pr.pr_no)}')"><i class="fas fa-edit"></i> Revisi</button>
          <button class="btn-secondary" style="padding:4px 9px; font-size:0.68rem;" onclick="openPrDetailModal('${escapeHtml(pr.group_no)}')"><i class="fas fa-eye"></i></button>
          <button class="btn-secondary" style="padding:4px 9px; font-size:0.68rem; background:#DC2626; border-color:#EF4444; color:white;" onclick="cancelPr('${escapeHtml(pr.pr_no)}')"><i class="fas fa-times"></i></button>
        </div>`;
    } else if (status === 'SUBMITTED') {
      aksiHtml = `
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="btn-secondary" style="padding:4px 9px; font-size:0.68rem;" onclick="openPrDetailModal('${escapeHtml(pr.group_no)}')"><i class="fas fa-eye"></i></button>
          <button class="btn-secondary" style="padding:4px 9px; font-size:0.68rem; background:#DC2626; border-color:#EF4444; color:white;" onclick="cancelPr('${escapeHtml(pr.pr_no)}')"><i class="fas fa-times"></i></button>
        </div>`;
    } else {
      aksiHtml = `<button class="btn-secondary" style="padding:4px 9px; font-size:0.68rem;" onclick="openPrDetailModal('${escapeHtml(pr.group_no)}')"><i class="fas fa-eye"></i></button>`;
    }

    const revCount = Number(pr.revision_count || 0);
    const revBadge = revCount > 0 ? `<span style="color:#FBBF24;font-weight:700;font-size:0.68rem;">${revCount}×</span>` : '';
    const rowClass = status === 'REVISI' ? 'pr-row-revisi' : '';

    html += `
      <tr class="${rowClass}">
        <td><strong style="color:#FCD34D; font-size:0.68rem;">${escapeHtml(pr.pr_no)}</strong></td>
        <td style="font-size:0.68rem; color:#94A3B8;">${escapeHtml(pr.group_no || '-')}</td>
        <td style="font-size:0.7rem;">${reqDate} ${revBadge}</td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="color:#FCD34D;font-weight:bold;">${pr.qty_requested || 0}</td>
        <td>${pr.qty_approved || '<span style="color:#475569;">—</span>'}</td>
        <td>${priorityChip}</td>
        <td>${statusChip}</td>
        <td style="font-size:0.7rem; color:#94A3B8;">${escapeHtml(pr.approved_by) || '-'}</td>
        <td>${aksiHtml}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
}

function updatePrStatBar() {
  const cnt = (s) => cacheInventoryPR.filter(p => String(p.status || '').toUpperCase() === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const needOrder = cacheTotalStock.filter(s => {
    const curr = Number(s.current_stock || 0);
    const min = Number(s.min_stock || 5);
    return curr <= min;
  }).length;
  setTxt('prStatWarning', needOrder);
  setTxt('prStatSubmitted', cnt('SUBMITTED'));
  setTxt('prStatApproved', cnt('APPROVED'));
  setTxt('prStatRejected', cnt('REJECTED'));
  setTxt('prStatOrdered', cnt('PURCHASED') + cnt('ORDERED'));
}

function updatePrSidebarBadge() {
  const badge = document.getElementById('sidebarPrBadge');
  if (!badge) return;
  const cnt = cacheInventoryPR.filter(p => {
    const st = String(p.status || '').toUpperCase();
    return st === 'SUBMITTED' || st === 'REVISI';
  }).length;
  if (cnt > 0) { badge.textContent = cnt; badge.style.display = 'inline-block'; }
  else badge.style.display = 'none';
}

function updatePrSayaRevisiBadge() {
  const badge = document.getElementById('badgePrSayaRevisi');
  if (!badge) return;
  const cnt = cacheInventoryPR.filter(p => String(p.status || '').toUpperCase() === 'REVISI').length;
  if (cnt > 0) { badge.textContent = cnt; badge.style.display = 'inline-block'; }
  else badge.style.display = 'none';
}

function switchPrSub(sub) {
  currentPrSub = sub;
  document.querySelectorAll('#tabPengajuanPR .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnId = sub === 'rekomendasi' ? 'btnPrRekomendasi' : 'btnPrSaya';
  const btn = document.getElementById(btnId);
  if (btn) btn.classList.add('active');

  const panelRek = document.getElementById('prSubRekomendasi');
  const panelSaya = document.getElementById('prSubSaya');
  if (panelRek)  panelRek.style.display  = sub === 'rekomendasi' ? 'block' : 'none';
  if (panelSaya) panelSaya.style.display = sub === 'saya' ? 'block' : 'none';

  if (sub === 'rekomendasi') renderPrRekomendasiTable();
  if (sub === 'saya') renderPrSayaTable();
}

function onPrItemCheckboxChange(cb) {
  const code = cb.getAttribute('data-pritem');
  if (!code) return;
  if (cb.checked) prSelectedItems.add(code);
  else prSelectedItems.delete(code);
  updatePrSelectedCount();
}

function prToggleSelectAll(checked) {
  if (checked) {
    document.querySelectorAll('#tableBodyPrRekomendasi input[type="checkbox"][data-pritem]').forEach(cb => {
      cb.checked = true;
      const code = cb.getAttribute('data-pritem');
      if (code) prSelectedItems.add(code);
    });
  } else {
    document.querySelectorAll('#tableBodyPrRekomendasi input[type="checkbox"][data-pritem]').forEach(cb => {
      cb.checked = false;
      const code = cb.getAttribute('data-pritem');
      if (code) prSelectedItems.delete(code);
    });
  }
  updatePrSelectedCount();
}

function prSelectAllWarning() {
  document.querySelectorAll('#tableBodyPrRekomendasi input[type="checkbox"][data-pritem]').forEach(cb => {
    cb.checked = true;
    const code = cb.getAttribute('data-pritem');
    if (code) prSelectedItems.add(code);
  });
  updatePrSelectedCount();
  showMessage(`${prSelectedItems.size} item terpilih.`, true);
}

function prClearSelection() {
  prSelectedItems.clear();
  document.querySelectorAll('#tableBodyPrRekomendasi input[type="checkbox"][data-pritem]').forEach(cb => { cb.checked = false; });
  const selAllChk = document.getElementById('prSelectAllChk');
  if (selAllChk) selAllChk.checked = false;
  updatePrSelectedCount();
}

function updatePrSelectedCount() {
  const el = document.getElementById('prSelectedCount');
  if (el) el.textContent = prSelectedItems.size;
  const btn = document.getElementById('btnBuatPr');
  if (btn) btn.disabled = prSelectedItems.size === 0;
}

function openCreatePrModal() {
  if (prSelectedItems.size === 0) { alert('Pilih minimal 1 item terlebih dahulu!'); return; }
  const tbody = document.getElementById('tableBodyPrCreateItems');
  if (!tbody) return;

  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const groupNo = `GRP-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;

  document.getElementById('prCreateGroupNo').value = groupNo;
  document.getElementById('prCreateDate').value = now.toLocaleString('id-ID');
  document.getElementById('prCreateBy').value = getCurrentUserName();
  document.getElementById('prCreateTotalItems').value = prSelectedItems.size + ' item';
  document.getElementById('prCreateNotes').value = '';

  let html = '';
  const sortedCodes = [...prSelectedItems].sort();
  sortedCodes.forEach(code => {
    const item = cacheTotalStock.find(s => String(s.item_code || '').trim() === code);
    if (!item) return;
    const currStock = Number(item.current_stock || 0);
    const minStock = Number(item.min_stock || 5);
    const suggestedQty = getSuggestedPrQty(item);
    const defaultPriority = currStock <= 0 ? 'URGENT' : 'NORMAL';

    html += `
      <tr data-pr-item-row="${escapeHtml(code)}">
        <td><strong>${escapeHtml(code)}</strong></td>
        <td>${escapeHtml(item.item_name) || '-'}</td>
        <td style="color:${currStock <= 0 ? '#EF4444' : '#F59E0B'};font-weight:bold;">${currStock}</td>
        <td>${minStock}</td>
        <td><input type="number" min="1" value="${suggestedQty}" data-pr-qty="${escapeHtml(code)}" style="width:100%; padding:6px 8px; font-size:0.8rem; text-align:center; font-weight:700; color:#6EE7B7;" /></td>
        <td>
          <select data-pr-priority="${escapeHtml(code)}" style="padding:6px 8px; font-size:0.8rem;">
            <option value="NORMAL" ${defaultPriority === 'NORMAL' ? 'selected' : ''}>NORMAL</option>
            <option value="URGENT" ${defaultPriority === 'URGENT' ? 'selected' : ''}>URGENT</option>
            <option value="LOW">LOW</option>
          </select>
        </td>
        <td>${escapeHtml(item.unit) || 'PCS'}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
  document.getElementById('prCreateModal').style.display = 'flex';
}

function closeCreatePrModal() {
  document.getElementById('prCreateModal').style.display = 'none';
}

async function submitPrAjuan() {
  if (prSelectedItems.size === 0) { alert('Tidak ada item untuk diajukan!'); return; }

  const groupNo = document.getElementById('prCreateGroupNo').value;
  const notes = document.getElementById('prCreateNotes').value.trim();
  const requestedBy = getCurrentUserName();

  const items = [];
  let validationError = '';

  prSelectedItems.forEach(code => {
    const item = cacheTotalStock.find(s => String(s.item_code || '').trim() === code);
    if (!item) return;
    const qtyEl = document.querySelector(`[data-pr-qty="${CSS.escape(code)}"]`);
    const prioEl = document.querySelector(`[data-pr-priority="${CSS.escape(code)}"]`);
    const qty = parseInt(qtyEl?.value) || 0;
    if (qty <= 0) { validationError = `Qty untuk ${code} harus > 0`; return; }

    const currStock = Number(item.current_stock || 0);
    const minStock = Number(item.min_stock || 5);
    const stockStatus = String(item.stock_status || '');
    let reason = 'Manual reorder';
    if (currStock <= 0 || stockStatus.toLowerCase().includes('habis')) reason = 'Stok habis';
    else if (currStock <= minStock) reason = 'Reorder point';

    items.push({ item, qty, priority: prioEl?.value || 'NORMAL', reason });
  });

  if (validationError) { alert(validationError); return; }
  if (items.length === 0) { alert('Tidak ada item valid untuk diajukan.'); return; }

  if (!confirm(`Submit PR untuk ${items.length} item?\n\nGroup: ${groupNo}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const ts = Date.now();
    const datePart = nowStr.slice(0, 10).replace(/-/g, '');

    const rows = items.map((it, idx) => {
      const pad = String(idx + 1).padStart(2, '0');
      const prNo = `PR-INV-${datePart}-${ts}-${pad}`;
      return {
        pr_no: prNo, group_no: groupNo,
        item_code: it.item.item_code,
        item_name: it.item.item_name || it.item.item_code,
        manufacturer_name: it.item.manufacturer_name || '-',
        category: it.item.category || '-',
        list_category: it.item.list_category || '-',
        unit: it.item.unit || 'PCS',
        stock_at_request: Number(it.item.current_stock || 0),
        min_stock_at_request: Number(it.item.min_stock || 5),
        raw_qty_at_request: Number(it.item.raw_qty || 0),
        status_stok_at_req: it.item.stock_status || '-',
        qty_requested: it.qty,
        status: 'SUBMITTED',
        priority: it.priority,
        reason: it.reason,
        notes: notes || '-',
        requested_by: requestedBy,
        requested_at: nowStr,
        created_date: nowStr, updated_date: nowStr,
        revision_count: 0, revision_history: []
      };
    });

    const { error } = await _supabase.from('inventory_purchase_request').insert(rows);
    if (error) throw error;

    showMessage(`${rows.length} item berhasil diajukan. Group: ${groupNo}`, true);
    closeCreatePrModal();
    prSelectedItems.clear();
    updatePrSelectedCount();
    await fetchInventoryPR();
    populatePrFilterManuf();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    updatePrSayaRevisiBadge();
  } catch (e) {
    console.error('submitPrAjuan error:', e);
    alert('Gagal submit PR: ' + e.message);
  } finally { showLoading(false); }
}

function openPrDetailModal(groupNo) {
  if (!groupNo) { alert('Group No tidak valid.'); return; }
  const items = cacheInventoryPR.filter(pr => String(pr.group_no || '') === String(groupNo));
  if (items.length === 0) { alert('Detail PR tidak ditemukan.'); return; }

  document.getElementById('prDetailNo').textContent = groupNo;
  const first = items[0];
  const reqDate = first.requested_at ? new Date(first.requested_at).toLocaleString('id-ID') : '-';

  let rowsHtml = '';
  items.forEach(pr => {
    const status = String(pr.status || '').toUpperCase();
    let statusChip;
    switch (status) {
      case 'SUBMITTED': statusChip = `<span class="pr-status-chip pr-status-SUBMITTED">MENUNGGU</span>`; break;
      case 'REVISI': statusChip = `<span class="pr-status-chip pr-status-REVISI">REVISI</span>`; break;
      case 'APPROVED': statusChip = `<span class="pr-status-chip pr-status-APPROVED">APPROVED</span>`; break;
      case 'REJECTED': statusChip = `<span class="pr-status-chip pr-status-REJECTED">REJECTED</span>`; break;
      default: statusChip = `<span class="badge-status">${escapeHtml(status)}</span>`;
    }
    let prioChip;
    if (pr.priority === 'URGENT') prioChip = `<span class="pr-priority-chip pr-priority-urgent">URGENT</span>`;
    else if (pr.priority === 'LOW') prioChip = `<span class="pr-priority-chip pr-priority-low">LOW</span>`;
    else prioChip = `<span class="pr-priority-chip pr-priority-normal">NORMAL</span>`;

    rowsHtml += `
      <tr>
        <td style="font-size:0.7rem;"><strong>${escapeHtml(pr.pr_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
        <td>${escapeHtml(pr.item_name) || '-'}</td>
        <td style="text-align:center; font-weight:700; color:#FCD34D;">${pr.qty_requested || 0}</td>
        <td style="text-align:center;">${pr.qty_approved || '—'}</td>
        <td>${prioChip}</td>
        <td>${statusChip}</td>
      </tr>`;
  });

  let detailHtml = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:1rem;">
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Group No</span><br><strong style="color:#FCD34D;">${escapeHtml(groupNo)}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Tanggal Ajuan</span><br><strong>${reqDate}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Diajukan Oleh</span><br><strong>${escapeHtml(first.requested_by) || '-'}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Total Item</span><br><strong style="color:#6EE7B7;">${items.length}</strong></div>
    </div>
    <div class="service-table-container" style="max-height:240px;">
      <table class="service-table">
        <thead><tr><th>PR NO</th><th>ITEM CODE</th><th>ITEM NAME</th><th style="text-align:center;">QTY REQ</th><th style="text-align:center;">QTY APP</th><th>PRIORITY</th><th>STATUS</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;

  if (first.notes && first.notes !== '-') {
    detailHtml += `<div style="margin-top:1rem; padding:10px 14px; background:rgba(59,130,246,0.08); border:1px solid rgba(59,130,246,0.3); border-radius:10px; font-size:0.8rem;"><strong style="color:#93C5FD;">Catatan Warehouse:</strong> ${escapeHtml(first.notes)}</div>`;
  }

  if (first.approved_by) {
    detailHtml += `<div style="margin-top:1rem; padding:10px 14px; background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:10px; font-size:0.8rem;"><strong style="color:#6EE7B7;">Di-approve oleh:</strong> ${escapeHtml(first.approved_by)} ${first.approved_at ? '(' + formatDate(first.approved_at) + ')' : ''}</div>`;
  }
  if (first.rejected_by) {
    detailHtml += `<div style="margin-top:0.5rem; padding:10px 14px; background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.3); border-radius:10px; font-size:0.8rem;"><strong style="color:#FCA5A5;">Ditolak oleh:</strong> ${escapeHtml(first.rejected_by)}<br><strong>Alasan:</strong> ${escapeHtml(first.rejection_reason || '-')}</div>`;
  }

  document.getElementById('prDetailBody').innerHTML = detailHtml;
  document.getElementById('prDetailModal').style.display = 'flex';
}

function closePrDetailModal() {
  document.getElementById('prDetailModal').style.display = 'none';
}

async function cancelPr(prNo) {
  const pr = cacheInventoryPR.find(p => String(p.pr_no) === String(prNo));
  if (!pr) { alert('PR tidak ditemukan.'); return; }
  const status = String(pr.status || '').toUpperCase();
  if (!['SUBMITTED', 'REVISI'].includes(status)) { alert('Hanya PR dengan status SUBMITTED atau REVISI yang dapat dibatalkan.'); return; }
  if (!confirm(`Batalkan PR ${prNo}?`)) return;

  showLoading(true);
  try {
    const { error } = await _supabase.from('inventory_purchase_request').update({
      status: 'CANCELLED',
      updated_date: new Date().toISOString(),
      notes: (pr.notes && pr.notes !== '-' ? pr.notes + ' | ' : '') + `Dibatalkan oleh ${getCurrentUserName()}`
    }).eq('pr_no', prNo);
    if (error) throw error;
    showMessage(`PR ${prNo} berhasil dibatalkan.`, true);
    await fetchInventoryPR();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    updatePrSayaRevisiBadge();
  } catch (e) {
    console.error('cancelPr error:', e);
    alert('Gagal membatalkan PR: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// WAREHOUSE REVISI
// ================================================================
function openWarehouseRevisiModal(prNo) {
  const pr = cacheInventoryPR.find(p => String(p.pr_no) === String(prNo));
  if (!pr) { alert('PR tidak ditemukan.'); return; }
  if (String(pr.status || '').toUpperCase() !== 'REVISI') { alert('Hanya PR dengan status REVISI yang dapat diproses di sini.'); return; }

  currentWarehouseRevisiItem = pr;
  document.getElementById('warehouseRevisiPrNo').value = pr.pr_no || '-';
  document.getElementById('warehouseRevisiItemCode').value = pr.item_code || '-';
  document.getElementById('warehouseRevisiItemName').value = pr.item_name || '-';

  const notesEl = document.getElementById('warehouseRevisiOwnerNotes');
  if (notesEl) notesEl.innerHTML = `"${escapeHtml(pr.revision_notes || '-')}"`;

  const infoEl = document.getElementById('warehouseRevisiOwnerInfo');
  if (infoEl) {
    const revisedBy = pr.revised_by || '-';
    const revisedAt = pr.revised_at ? formatDate(pr.revised_at) : '-';
    const revCount = Number(pr.revision_count || 0);
    infoEl.innerHTML = `Direvisi oleh: <strong style="color:#FCD34D;">${escapeHtml(revisedBy)}</strong> · ${revisedAt} · Revisi ke-${revCount}`;
  }

  const tbody = document.getElementById('tableBodyWarehouseRevisiItems');
  if (!tbody) return;
  const currQty = Number(pr.qty_requested || 0);
  const unit = pr.unit || 'PCS';

  tbody.innerHTML = `
    <tr data-revisi-row="${escapeHtml(pr.pr_no)}">
      <td><strong style="color:#93C5FD;">${escapeHtml(pr.item_code)}</strong></td>
      <td>${escapeHtml(pr.item_name) || '-'}</td>
      <td style="text-align:center; font-weight:700; color:#FCD34D;">${currQty}</td>
      <td><input type="number" min="1" value="${currQty}" data-revisi-new-qty="${escapeHtml(pr.pr_no)}" style="width:100%; padding:6px 8px; text-align:center; font-weight:700; color:#FBBF24; background:#1a1408;" /></td>
      <td style="text-align:center;">${escapeHtml(unit)}</td>
    </tr>`;

  document.getElementById('warehouseRevisiNotes').value = '';
  document.getElementById('warehouseRevisiModal').style.display = 'flex';
}

function closeWarehouseRevisiModal() {
  document.getElementById('warehouseRevisiModal').style.display = 'none';
  currentWarehouseRevisiItem = null;
}

async function submitWarehouseRevisi() {
  if (!currentWarehouseRevisiItem) { alert('Tidak ada PR yang diproses.'); return; }
  const pr = currentWarehouseRevisiItem;
  const notes = (document.getElementById('warehouseRevisiNotes')?.value || '').trim();
  if (!notes) { alert('Catatan konfirmasi wajib diisi!'); return; }
  if (notes.length < 5) { alert('Catatan minimal 5 karakter.'); return; }

  const inputEl = document.querySelector(`[data-revisi-new-qty="${CSS.escape(pr.pr_no)}"]`);
  const newQty = parseInt(inputEl?.value) || 0;
  if (newQty <= 0) { alert('Qty baru harus > 0!'); return; }

  if (!confirm(`Konfirmasi revisi PR ${pr.pr_no}?\n\nQty Lama: ${pr.qty_requested}\nQty Baru: ${newQty}`)) return;

  const reviser = getCurrentUserName();
  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const qtyBefore = Number(pr.qty_requested || 0);

    const upd = await _supabase.from('inventory_purchase_request').update({
      qty_requested: newQty,
      status: 'SUBMITTED',
      revised_by: reviser,
      revised_at: nowStr,
      updated_date: nowStr,
      revision_notes: `[Dikonfirmasi ${reviser}] ${notes}`
    }).eq('pr_no', pr.pr_no);
    if (upd.error) throw upd.error;

    const history = Array.isArray(pr.revision_history) ? pr.revision_history : [];
    history.push({
      action: 'WAREHOUSE_REVISED', at: nowStr, by: reviser, notes,
      qty_before: qtyBefore, qty_new: newQty, pr_no: pr.pr_no, item_code: pr.item_code
    });
    await _supabase.from('inventory_purchase_request').update({ revision_history: history }).eq('pr_no', pr.pr_no);

    showMessage(`PR ${pr.pr_no} berhasil direvisi & dikirim ulang ke Owner.`, true);
    closeWarehouseRevisiModal();
    await fetchInventoryPR();
    populatePrFilterManuf();
    renderPrRekomendasiTable();
    renderPrSayaTable();
    updatePrStatBar();
    updatePrSidebarBadge();
    updatePrSayaRevisiBadge();
  } catch (e) {
    console.error('submitWarehouseRevisi error:', e);
    alert('Gagal submit revisi: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// PRODUCTION TAB
// ================================================================
function switchProdSub(sub) {
  currentProdSub = sub;
  document.querySelectorAll('#tabProduction .pjt-subtab').forEach(b => b.classList.remove('active'));
  const map = { pjt: 'btnProdSubPjt', req: 'btnProdSubReq', l1: 'btnProdSubL1', fg: 'btnProdSubFg' };
  const btnActive = document.getElementById(map[sub]);
  if (btnActive) btnActive.classList.add('active');

  const panels = { pjt: 'prodSubPjt', req: 'prodSubReq', l1: 'prodSubL1', fg: 'prodSubFg' };
  Object.keys(panels).forEach(k => {
    const el = document.getElementById(panels[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });

  if (sub === 'pjt') loadProdPjtRequest();
  else if (sub === 'fg') loadInventoryFinishGood();
  else if (sub === 'req') renderProductionRequestTable();
  else if (sub === 'l1') renderL1ReturnTable();
}

// ================================================================
// SERVICE HARVEST PART
// ================================================================
async function loadHarvestRequests() {
  if (userAccessLevel === 'NONE') return;
  showLoading(true);
  try {
    await fetchHarvestRequests();
    renderHarvestRequestsTable();
  } catch (e) {
    console.error('loadHarvestRequests error:', e);
    const tb = document.getElementById('tableBodyHarvestRequest');
    if (tb) tb.innerHTML = `<tr><td colspan="11" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderHarvestRequestsTable() {
  const tbody = document.getElementById('tableBodyHarvestRequest');
  if (!tbody) return;

  const cnt = (s) => cacheHarvestRequests.filter(r => String(r.loan_status || '').toUpperCase() === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('harvestStatRequested', cnt('REQUESTED'));
  setTxt('harvestStatOnLoan', cnt('ON_LOAN'));
  setTxt('harvestStatToQc', cnt('RETURNED_TO_QC'));
  setTxt('harvestStatClosed', cnt('CLOSED'));

  const badge = document.getElementById('prodHarvestBadge');
  if (badge) {
    const cntReq = cnt('REQUESTED');
    if (cntReq > 0) { badge.textContent = cntReq; badge.style.display = 'inline-block'; }
    else badge.style.display = 'none';
  }

  if (cacheHarvestRequests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada permintaan harvest part dari Service.</td></tr>`;
    return;
  }

  const loanBadgeMap = {
    REQUESTED:      '<span class="harvest-chip harvest-chip-REQUESTED">Menunggu Pinjam</span>',
    ON_LOAN:        '<span class="harvest-chip harvest-chip-ON_LOAN">Unit Dipinjam</span>',
    RETURNED_TO_QC: '<span class="harvest-chip harvest-chip-RETURNED_TO_QC">Unit di QC</span>',
    CLOSED:         '<span class="harvest-chip harvest-chip-CLOSED">Selesai</span>',
    REJECTED:       '<span class="harvest-chip harvest-chip-REJECTED">Ditolak</span>'
  };

  let html = '';
  cacheHarvestRequests.forEach(r => {
    const loanStatus = String(r.loan_status || r.status || 'REQUESTED').toUpperCase();
    const statusBadge = loanBadgeMap[loanStatus] || `<span class="badge-status">${escapeHtml(loanStatus)}</span>`;

    let rowClass = '';
    if (loanStatus === 'REQUESTED') rowClass = 'harvest-row-pending';
    else if (loanStatus === 'ON_LOAN') rowClass = 'harvest-row-onloan';
    else if (loanStatus === 'RETURNED_TO_QC') rowClass = 'harvest-row-qc';

    let aksiHtml = '';
    if (loanStatus === 'REQUESTED') {
      aksiHtml = `
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn-secondary" style="padding:5px 10px; font-size:0.7rem; background:#059669; border-color:#10B981; color:white;" onclick="openPilihDonorModal(${r.harvest_id})">Pilih Unit &amp; Approve</button>
          <button class="btn-secondary" style="padding:5px 10px; font-size:0.7rem; background:#DC2626; border-color:#EF4444; color:white;" onclick="rejectHarvest(${r.harvest_id})">Reject</button>
        </div>`;
    } else if (loanStatus === 'ON_LOAN') {
      aksiHtml = `<button class="btn-secondary" style="padding:5px 10px; font-size:0.7rem; background:#F59E0B; border-color:#FCD34D; color:white;" onclick="confirmPartHarvested(${r.harvest_id})">Part Diambil</button>`;
    } else if (loanStatus === 'RETURNED_TO_QC') {
      aksiHtml = `<span style="color:#64748B; font-size:0.7rem; font-style:italic;">Menunggu QC selesai…</span>`;
    } else {
      aksiHtml = `<button class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="openHarvestDetailModal(${r.harvest_id})"><i class="fas fa-eye"></i></button>`;
    }

    const eta = r.expected_return_at ? formatDate(r.expected_return_at, false) : '-';
    const donorUnit = r.donor_sn ? `<strong style="color:#6EE7B7;">${escapeHtml(r.donor_sn)}</strong>` : `<span style="color:#475569;">—</span>`;
    const donorProduct = r.donor_product ? `${escapeHtml(r.donor_product)}${r.donor_model ? '<br><small style="color:#94A3B8;">' + escapeHtml(r.donor_model) + '</small>' : ''}` : '-';

    html += `
      <tr class="${rowClass}">
        <td><strong style="color:#FCD34D;">#${r.harvest_id || '-'}</strong></td>
        <td><strong>${escapeHtml(r.no_service || '-')}</strong></td>
        <td>${escapeHtml(r.part_item_code || '-')}<br><small style="color:#94A3B8;">${escapeHtml(r.part_item_name || '')}</small></td>
        <td style="color:#FCD34D; font-weight:700; text-align:center;">${r.qty_needed || 1}</td>
        <td><span class="badge-status">${escapeHtml(r.donor_type || '-')}</span></td>
        <td>${donorUnit}</td>
        <td style="font-size:0.7rem;">${escapeHtml(r.donor_sn || '-')}</td>
        <td>${donorProduct}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem;">${eta}</td>
        <td>${aksiHtml}</td>
      </tr>`;
  });
  tbody.innerHTML = html;
}

function openPilihDonorModal(harvestId) {
  const req = cacheHarvestRequests.find(r => Number(r.harvest_id) === Number(harvestId));
  if (!req) { alert('Request harvest tidak ditemukan.'); return; }
  if (String(req.loan_status || '').toUpperCase() !== 'REQUESTED') { alert('Hanya request dengan status REQUESTED yang dapat diproses.'); return; }

  currentHarvestRequest = req;
  document.getElementById('pilihDonorHarvestId').textContent = req.harvest_id || '-';
  document.getElementById('pilihDonorNoService').textContent = req.no_service || '-';
  document.getElementById('pilihDonorPart').textContent = `${req.part_item_code || '-'} - ${req.part_item_name || '-'}`;
  document.getElementById('pilihDonorQty').textContent = req.qty_needed || 1;
  document.getElementById('pilihDonorType').textContent = req.donor_type || '-';

  document.getElementById('pilihDonorNotes').value = '';
  const etaEl = document.getElementById('pilihDonorEta');
  if (etaEl) {
    const d = new Date(); d.setDate(d.getDate() + 7);
    etaEl.value = d.toISOString().split('T')[0];
  }

  loadDonorUnitsForModal(req.donor_type);
  document.getElementById('pilihDonorModal').style.display = 'flex';
}

async function loadDonorUnitsForModal(donorType) {
  const tbody = document.getElementById('tableBodyPilihDonor');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Memuat unit donor...</td></tr>';

  try {
    let units = [];
    if (String(donorType).toUpperCase() === 'FG') {
      const { data, error } = await _supabase.from('production_finish_good').select('finish_good_id, sn_produksi, product_name, model, location').eq('status', 'RECEIVED').order('created_at', { ascending: true });
      if (error) throw error;
      units = (data || []).map(u => ({ id: u.finish_good_id, sn: u.sn_produksi, product: u.product_name, model: u.model, location: u.location || 'Gudang Produksi' }));
    } else {
      const { data, error } = await _supabase.from('demo_unit').select('demo_unit_id, demo_no, sn_demo, product_name, model').eq('status', 'AVAILABLE').order('demo_no', { ascending: true });
      if (error) throw error;
      units = (data || []).map(u => ({ id: u.demo_unit_id, sn: u.demo_no, product: u.product_name, model: u.model, location: 'Demo Pool' }));
    }

    harvestDonorUnitsCache = units;
    if (units.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color:#FCA5A5;">Tidak ada unit ${escapeHtml(donorType)} yang tersedia (AVAILABLE / RECEIVED).</td></tr>`;
      return;
    }

    tbody.innerHTML = units.map(u => `
      <tr>
        <td style="text-align:center;"><input type="radio" name="pilihDonorRadio" value="${escapeHtml(u.id)}" /></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(u.id)}</strong></td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(u.sn || '-')}</strong></td>
        <td>${escapeHtml(u.product || '-')}</td>
        <td>${escapeHtml(u.model || '-')}</td>
        <td>${escapeHtml(u.location || '-')}</td>
      </tr>`).join('');
  } catch (e) {
    console.error('loadDonorUnitsForModal error:', e);
    tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  }
}

function closePilihDonorModal() {
  document.getElementById('pilihDonorModal').style.display = 'none';
  currentHarvestRequest = null;
  harvestDonorUnitsCache = [];
}

async function confirmPilihDonor() {
  if (!currentHarvestRequest) { alert('Tidak ada request yang diproses.'); return; }
  const selected = document.querySelector('input[name="pilihDonorRadio"]:checked');
  if (!selected) { alert('Pilih 1 unit donor terlebih dahulu!'); return; }

  const donorUnitId = selected.value;
  const donorUnit = harvestDonorUnitsCache.find(u => String(u.id) === String(donorUnitId));
  if (!donorUnit) { alert('Unit donor tidak ditemukan. Refresh halaman.'); return; }

  const eta = document.getElementById('pilihDonorEta')?.value || null;
  const notes = document.getElementById('pilihDonorNotes')?.value?.trim() || '';
  const req = currentHarvestRequest;

  if (!confirm(`Approve harvest request #${req.harvest_id}?\n\nNo Service: ${req.no_service}\nPart: ${req.part_item_code} × ${req.qty_needed}\nDonor: ${donorUnit.sn} (${donorUnit.product})`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const approver = getCurrentUserName();

    const upd = await _supabase.from('service_part_harvest_request').update({
      status: 'APPROVED', loan_status: 'ON_LOAN',
      donor_unit_id: String(donorUnitId), donor_sn: donorUnit.sn,
      donor_product: donorUnit.product, donor_model: donorUnit.model,
      approved_by: approver, approved_at: nowStr,
      loan_out_at: nowStr, loan_out_by: approver,
      expected_return_at: eta ? new Date(eta + 'T00:00:00').toISOString() : null,
      notes: notes || req.notes || null, updated_at: nowStr
    }).eq('harvest_id', req.harvest_id);
    if (upd.error) throw upd.error;

    const reqDonorType = String(req.donor_type || '').toUpperCase();
    if (reqDonorType === 'FG') {
      await _supabase.from('production_finish_good').update({ status: 'ON_LOAN', notes: `Dipinjam untuk harvest part — service ${req.no_service}` }).eq('finish_good_id', donorUnitId);
    } else {
      await _supabase.from('demo_unit').update({ status: 'IN_USE', notes: `Dipinjam untuk harvest part — service ${req.no_service}` }).eq('demo_unit_id', donorUnitId);
    }

    const transId = 'LOAN-' + Date.now().toString().slice(-6);
    const outPayload = {
      transaction_id: transId, transaction_date: nowStr,
      manufacturer_name: donorUnit.product ? 'NAB' : '-',
      category: 'UNIT_LOAN', list_category: 'LOAN',
      item_code: reqDonorType === 'FG' ? `FG-${(donorUnit.product || 'PRODUCT').replace(/\s+/g, '_').toUpperCase()}` : (donorUnit.sn || donorUnitId),
      item_name: donorUnit.model ? `${donorUnit.product} - ${donorUnit.model}` : (donorUnit.product || donorUnit.sn || '-'),
      qty_out: 1, unit: 'UNIT', sn: donorUnit.sn || '-',
      harga: 0, pajak: 0, total_harga: 0,
      destination_type: 'Service Harvest', reference_no: String(req.harvest_id),
      notes: `Unit dipinjam Service ${req.no_service} untuk harvesting part ${req.part_item_code}`,
      created_by: approver, created_date: nowStr,
      source_of_out: 'unit_loan', linked_fg_sn: donorUnit.sn || null,
      product_name: donorUnit.product || null, model: donorUnit.model || null
    };
    await _supabase.from('inventory_out').insert([outPayload]);

    showMessage(`Request #${req.harvest_id} di-approve. Unit ${donorUnit.sn} dipinjam Service.`, true);
    closePilihDonorModal();

    await Promise.all([fetchHarvestRequests(), fetchInventoryOut(), triggerRecalculateTotalStock(), fetchTotalStock(), fetchInventoryFinishGood()]);
    renderHarvestRequestsTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    renderDashboard();
    populateTotalStockFilters();
    populateDashboardProductFilter();
  } catch (e) {
    console.error('confirmPilihDonor error:', e);
    alert('Gagal approve harvest: ' + e.message);
  } finally { showLoading(false); }
}

async function rejectHarvest(harvestId) {
  const req = cacheHarvestRequests.find(r => Number(r.harvest_id) === Number(harvestId));
  if (!req) { alert('Request tidak ditemukan.'); return; }
  const reason = prompt(`Tolak harvest request #${harvestId}?\n\nAlasan penolakan:`);
  if (reason === null) return;
  if (!reason.trim()) { alert('Alasan wajib diisi.'); return; }

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const { error } = await _supabase.from('service_part_harvest_request').update({
      status: 'REJECTED', loan_status: 'REJECTED',
      notes: `[REJECTED oleh ${getCurrentUserName()}] ${reason.trim()}`,
      updated_at: nowStr
    }).eq('harvest_id', harvestId);
    if (error) throw error;
    showMessage(`Request #${harvestId} ditolak.`, true);
    await fetchHarvestRequests();
    renderHarvestRequestsTable();
  } catch (e) {
    console.error('rejectHarvest error:', e);
    alert('Gagal reject: ' + e.message);
  } finally { showLoading(false); }
}

async function confirmPartHarvested(harvestId) {
  const req = cacheHarvestRequests.find(r => Number(r.harvest_id) === Number(harvestId));
  if (!req) { alert('Request tidak ditemukan.'); return; }
  if (String(req.loan_status || '').toUpperCase() !== 'ON_LOAN') { alert('Hanya request dengan status ON_LOAN yang dapat dikonfirmasi.'); return; }
  if (!confirm(`Konfirmasi part sudah diambil dari unit ${req.donor_sn}?`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const actor = getCurrentUserName();

    const transId = 'HARVEST-' + Date.now().toString().slice(-6);
    const outPayload = {
      transaction_id: transId, transaction_date: nowStr,
      manufacturer_name: '-', category: 'PART_HARVEST', list_category: 'PART',
      item_code: req.part_item_code, item_name: req.part_item_name || req.part_item_code,
      qty_out: req.qty_needed || 1, unit: 'PCS', sn: '-',
      harga: 0, pajak: 0, total_harga: 0,
      destination_type: 'Service Harvest', reference_no: String(req.harvest_id),
      notes: `Part di-harvest dari ${req.donor_type} ${req.donor_sn} untuk service ${req.no_service}`,
      created_by: actor, created_date: nowStr,
      source_of_out: 'part_harvest', linked_fg_sn: req.donor_sn || null
    };
    await _supabase.from('inventory_out').insert([outPayload]);

    const upd = await _supabase.from('service_part_harvest_request').update({
      status: 'PART_HARVESTED', loan_status: 'RETURNED_TO_QC',
      part_harvested_at: nowStr, part_harvested_by: actor, updated_at: nowStr
    }).eq('harvest_id', harvestId);
    if (upd.error) throw upd.error;

    const qcPayload = {
      source: 'harvest', req_id: null, sn_id: req.donor_sn || String(harvestId),
      sn_produksi: req.donor_sn || null, sn_customer: null,
      manufacturer: 'NAB', product: req.donor_product || null, product_type: req.donor_model || null,
      qc_count: 1, requester_divisi: 'Inventory', requester_name: actor,
      priority: 'normal', description: `Unit donor harvest — part diambil untuk service ${req.no_service}`,
      technician_note: `Unit ${req.donor_type} ${req.donor_sn} perlu diperiksa & diperbaiki`,
      status: 'pending', request_date: nowStr
    };
    const { data: qcIns, error: errQC } = await _supabase.from('qc_requests').insert([qcPayload]).select().single();
    if (errQC) console.warn('qc_requests insert error:', errQC);

    if (qcIns && qcIns.id) {
      await _supabase.from('service_part_harvest_request').update({ qc_request_id: qcIns.id }).eq('harvest_id', harvestId);
    }

    showMessage(`Part diambil. Unit donor ${req.donor_sn} dikirim ke QC.`, true);
    await Promise.all([fetchHarvestRequests(), fetchInventoryOut(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderHarvestRequestsTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
  } catch (e) {
    console.error('confirmPartHarvested error:', e);
    alert('Gagal konfirmasi part diambil: ' + e.message);
  } finally { showLoading(false); }
}

function openHarvestDetailModal(harvestId) {
  const req = cacheHarvestRequests.find(r => Number(r.harvest_id) === Number(harvestId));
  if (!req) { alert('Request tidak ditemukan.'); return; }

  document.getElementById('harvestDetailId').textContent = req.harvest_id || '-';

  let html = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:1rem;">
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">No Service</span><br><strong style="color:#FCD34D;">${escapeHtml(req.no_service || '-')}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Status</span><br>${escapeHtml(req.loan_status || 'REQUESTED')}</div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Part Diminta</span><br><strong style="color:#93C5FD;">${escapeHtml(req.part_item_code || '-')}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Qty</span><br><strong>${req.qty_needed || 1}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Tipe Donor</span><br><strong>${escapeHtml(req.donor_type || '-')}</strong></div>
      <div><span style="color:#94A3B8;font-size:0.72rem;text-transform:uppercase;font-weight:600;">Unit Donor</span><br><strong style="color:#6EE7B7;">${escapeHtml(req.donor_sn || '—')}</strong></div>
    </div>
  `;

  if (req.notes) {
    html += `<div style="margin-top:0.5rem; padding:10px 14px; background:rgba(59,130,246,0.08); border:1px solid rgba(59,130,246,0.3); border-radius:10px; font-size:0.8rem;"><strong style="color:#93C5FD;">Catatan:</strong> ${escapeHtml(req.notes)}</div>`;
  }

  document.getElementById('harvestDetailBody').innerHTML = html;
  document.getElementById('harvestDetailModal').style.display = 'flex';
}

function closeHarvestDetailModal() {
  document.getElementById('harvestDetailModal').style.display = 'none';
}

// ================================================================
// REQUEST PJT PRODUCTION
// ================================================================
async function loadProdPjtRequest() {
  showLoading(true);
  try {
    const [mktRes, trackRes, fgRes] = await Promise.all([
      _supabase.from('marketing_purchase_request').select('*').order('created_at', { ascending: false }),
      _supabase.from('pjt_tracking').select('*').eq('request_type', 'marketing'),
      _supabase.from('production_finish_good').select('*').eq('status', 'RECEIVED')
    ]);
    if (mktRes.error) throw mktRes.error;

    cachePjtMarketing = mktRes.data || [];
    cachePjtMarketingTracking = trackRes.data || [];
    const fgReceived = fgRes.data || [];

    const fgCountMap = {};
    fgReceived.forEach(fg => {
      const key = `${String(fg.product_name || '').trim().toUpperCase()}|${String(fg.model || '').trim().toUpperCase()}`;
      fgCountMap[key] = (fgCountMap[key] || 0) + 1;
    });

    cacheProdPjtRequest = cachePjtMarketing.map(m => {
      const tracking = cachePjtMarketingTracking.find(t => t.request_no === m.request_no) || {};
      const key = `${String(m.product_name || '').trim().toUpperCase()}|${String(m.model || '').trim().toUpperCase()}`;
      return { ...m, tracking_status: tracking.status || 'PENDING', tracking_id: tracking.tracking_id, fg_stock: fgCountMap[key] || 0 };
    });

    renderProdPjtRequestTable();
  } catch (e) {
    console.error('loadProdPjtRequest error:', e);
    const tb = document.getElementById('tableBodyProdPjtRequest');
    if (tb) tb.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderProdPjtRequestTable() {
  const tbody = document.getElementById('tableBodyProdPjtRequest');
  if (!tbody) return;

  const cntPending  = cacheProdPjtRequest.filter(r => r.tracking_status === 'PENDING').length;
  const cntAvail    = cacheProdPjtRequest.filter(r => ['STOK_DICEK','QC_REQUESTED','QC_PASS','READY_TO_SHIP'].includes(r.tracking_status)).length;
  const cntShortage = cacheProdPjtRequest.filter(r => r.tracking_status === 'SHORTAGE').length;
  const cntBuilding = cacheProdPjtRequest.filter(r => r.tracking_status === 'ON_PRODUCTION').length;
  const cntDone     = cacheProdPjtRequest.filter(r => ['SHIPPED','COMPLETED'].includes(r.tracking_status)).length;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('prodPjtStatPending', cntPending);
  setTxt('prodPjtStatAvail', cntAvail);
  setTxt('prodPjtStatShortage', cntShortage);
  setTxt('prodPjtStatBuilding', cntBuilding);
  setTxt('prodPjtStatDone', cntDone);

  if (cacheProdPjtRequest.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada request PJT untuk Production.</td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  cacheProdPjtRequest.forEach(r => {
    const status = r.tracking_status;
    let statusBadge;
    if (status === 'PENDING') statusBadge = `<span style="color:#F59E0B;font-weight:600;">PENDING</span>`;
    else if (status === 'STOK_DICEK') statusBadge = `<span style="color:#10B981;font-weight:600;">STOCK TERSEDIA</span>`;
    else if (status === 'SHORTAGE') statusBadge = `<span style="color:#EF4444;font-weight:600;">SHORTAGE</span>`;
    else if (status === 'ON_PRODUCTION') statusBadge = `<span style="color:#FCD34D;font-weight:600;">ON PRODUCTION</span>`;
    else if (status === 'QC_REQUESTED') statusBadge = `<span style="color:#6366F1;font-weight:600;">QC PROCESS</span>`;
    else if (status === 'QC_PASS') statusBadge = `<span style="color:#10B981;font-weight:600;">QC PASS</span>`;
    else if (status === 'QC_FAIL') statusBadge = `<span style="color:#EF4444;font-weight:600;">QC FAIL</span>`;
    else if (status === 'FINISHING_REQUESTED') statusBadge = `<span style="color:#FCD34D;font-weight:600;">⏳ FINISHING</span>`;
    else if (status === 'FINISHING_DONE') statusBadge = `<span style="color:#93C5FD;font-weight:600;">✓ FINISHING DONE</span>`;
    else if (status === 'FINISHING_VERIFIED') statusBadge = `<span style="color:#A855F7;font-weight:600;">✓ SIAP PACKING</span>`;
    else if (status === 'PACKED') statusBadge = `<span style="color:#A855F7;font-weight:600;">📦 PACKED</span>`;
    else if (status === 'READY_TO_SHIP') statusBadge = `<span style="color:#10B981;font-weight:600;">READY SHIP</span>`;
    else if (status === 'SHIPPED') statusBadge = `<span style="color:#22c55e;font-weight:600;">SHIPPED</span>`;
    else if (status === 'COMPLETED') statusBadge = `<span style="color:#94A3B8;font-weight:600;">COMPLETED</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(status)}</span>`;

    const fgStockBadge = r.fg_stock > 0 ? `<strong style="color:#10B981;">${r.fg_stock} unit</strong>` : `<strong style="color:#EF4444;">0 unit</strong>`;

    let aksiHtml = '';
    if (status === 'PENDING' || status === 'SHORTAGE') {
      aksiHtml = `
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn-secondary" style="padding:5px 10px; font-size:0.7rem; background:#059669; border-color:#10B981; color:white;" onclick="openPilihFgModal('${escapeHtml(r.request_no)}')">Update Stock</button>
          <button class="btn-secondary" style="padding:5px 10px; font-size:0.7rem; background:#DC2626; border-color:#EF4444; color:white;" onclick="markProdPjtShortage('${escapeHtml(r.request_no)}')">SHORTAGE</button>
        </div>`;
    } else if (status === 'STOK_DICEK') {
      aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;" onclick="openPilihFgModal('${escapeHtml(r.request_no)}')">Update Stock</button>`;
    } else if (status === 'QC_REQUESTED') {
      aksiHtml = `<span style="color:#94A3B8;font-size:0.7rem;font-style:italic;">Menunggu QC…</span>`;
    } else if (status === 'QC_PASS') {
      aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#F59E0B;border-color:#FCD34D;color:white;" onclick="openCsvSnModal('${escapeHtml(r.request_no)}')">Input SN CSV</button>`;
    } else if (status === 'READY_TO_SHIP') {
      aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="confirmShipMarketing('${escapeHtml(r.request_no)}')">Sudah Dikirim</button>`;
    } else if (status === 'SHIPPED') {
      aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#3B82F6;border-color:#2563EB;color:white;" onclick="confirmCompletedMarketing('${escapeHtml(r.request_no)}')">Selesai</button>`;
    } else {
      aksiHtml = `<span style="color:#64748B;font-size:0.7rem;">—</span>`;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no)}</strong></td>
      <td>${r.request_date || '-'}</td>
      <td>${escapeHtml(r.customer_name || '-')}</td>
      <td>${escapeHtml(r.product_name || '-')}</td>
      <td>${escapeHtml(r.model || '-')}</td>
      <td>${r.qty || 1} ${escapeHtml(r.unit || 'UNIT')}</td>
      <td>${fgStockBadge}</td>
      <td>${statusBadge}</td>
      <td>${aksiHtml}</td>`;
    tbody.appendChild(tr);
  });
}

async function markProdPjtShortage(requestNo) {
  if (!confirm(`Tandai request ${requestNo} sebagai SHORTAGE?`)) return;

  showLoading(true);
  try {
    const tracking = cachePjtMarketingTracking.find(t => t.request_no === requestNo);
    const nowStr = new Date().toISOString();

    if (tracking) {
      const { error } = await _supabase.from('pjt_tracking').update({
        status: 'SHORTAGE', updated_by: getCurrentUserName(),
        notes: `Stock kosong — perlu diproduksi (${nowStr})`
      }).eq('tracking_id', tracking.tracking_id);
      if (error) throw error;
    } else {
      const { error } = await _supabase.from('pjt_tracking').insert({
        request_type: 'marketing', request_no: requestNo, status: 'SHORTAGE',
        updated_by: getCurrentUserName(), notes: `Stock kosong — perlu diproduksi (${nowStr})`
      });
      if (error) throw error;
    }

    showMessage(`Request ${requestNo} ditandai SHORTAGE.`, true);
    await loadProdPjtRequest();
  } catch (e) {
    console.error('markProdPjtShortage error:', e);
    alert('Gagal tandai shortage: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// DEMO TAB
// ================================================================
function switchDemoSub(sub) {
  currentDemoSub = sub;
  document.querySelectorAll('#demoRndSubDemo .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnActive = document.getElementById(sub === 'units' ? 'btnDemoUnits' : 'btnDemoLoans');
  if (btnActive) btnActive.classList.add('active');

  const panelUnits = document.getElementById('demoSubUnits');
  const panelLoans = document.getElementById('demoSubLoans');
  if (panelUnits) panelUnits.style.display = sub === 'units' ? 'block' : 'none';
  if (panelLoans) panelLoans.style.display = sub === 'loans' ? 'block' : 'none';

  if (sub === 'units') { loadDemoUnitsAvailable(); loadFgForDemoReg(); }
  else { loadPjtDemo(); }
}

async function loadFgForDemoReg() {
  const sel = document.getElementById('demoUnitFgSelect');
  if (!sel) return;
  const prevValue = sel.value;
  sel.innerHTML = '<option value="">-- Memuat FG tersedia... --</option>';

  try {
    const [fgRes, demoRes, rndRes] = await Promise.all([
      _supabase.from('production_finish_good').select('*').eq('status', 'RECEIVED'),
      _supabase.from('demo_unit').select('sn_production'),
      _supabase.from('rnd_unit').select('sn_production')
    ]);
    if (fgRes.error) throw fgRes.error;

    const usedProdSns = new Set([
      ...((demoRes.data || []).map(d => String(d.sn_production || '').trim())),
      ...((rndRes.data || []).map(d => String(d.sn_production || '').trim()))
    ]);

    const available = (fgRes.data || []).filter(fg => {
      const sn = String(fg.sn_produksi || '').trim();
      return sn && !usedProdSns.has(sn);
    });

    if (available.length === 0) {
      sel.innerHTML = '<option value="">-- Tidak ada FG tersedia --</option>';
      sel.dataset.cache = '[]';
      return;
    }

    sel.innerHTML = '<option value="">-- Pilih Unit FG --</option>' +
      available.map(fg => {
        const label = `${fg.sn_produksi || '-'} · ${fg.product_name || '-'} · ${fg.model || '-'}`;
        return `<option value="${fg.finish_good_id}">${escapeHtml(label)}</option>`;
      }).join('');
    sel.dataset.cache = JSON.stringify(available);
    if (prevValue) sel.value = prevValue;
  } catch (e) {
    console.error('loadFgForDemoReg error:', e);
    sel.innerHTML = '<option value="">Error: ' + escapeHtml(e.message) + '</option>';
    sel.dataset.cache = '[]';
  }
}

function onDemoFgSelectChange() {
  const sel = document.getElementById('demoUnitFgSelect');
  if (!sel) return;
  const fgId = sel.value;
  if (!fgId) {
    ['demoUnitSn','demoUnitProduct','demoUnitModel'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    return;
  }
  const cache = JSON.parse(sel.dataset.cache || '[]');
  const fg = cache.find(f => String(f.finish_good_id) === String(fgId));
  if (!fg) return;
  document.getElementById('demoUnitSn').value = fg.sn_produksi || '';
  document.getElementById('demoUnitProduct').value = fg.product_name || '';
  document.getElementById('demoUnitModel').value = fg.model || '';
}

async function saveDemoUnit() {
  const demoNo = document.getElementById('demoUnitNo').value.trim().toUpperCase();
  const fgId = document.getElementById('demoUnitFgSelect').value;
  const snDemoManual = document.getElementById('demoUnitSnDemo').value.trim().toUpperCase();
  const notes = document.getElementById('demoUnitNotes').value.trim();
  const location = (document.getElementById('demoUnitLocation')?.value || 'Gudang Demo');

  if (!demoNo) { alert('DEMO NO wajib diisi!'); return; }
  if (!fgId) { alert('Pilih unit Finish Good dulu!'); return; }
  if (!snDemoManual) { alert('SN DEMO wajib diisi manual!'); return; }

  const sel = document.getElementById('demoUnitFgSelect');
  const cache = JSON.parse(sel.dataset.cache || '[]');
  const fg = cache.find(f => String(f.finish_good_id) === String(fgId));
  if (!fg) { alert('Unit FG tidak ditemukan. Refresh halaman.'); return; }

  const snProduction = String(fg.sn_produksi || '').trim();
  if (!snProduction) { alert('Unit FG tidak punya SN Produksi.'); return; }

  if (!confirm(`Registrasi unit ${snProduction} sebagai ${demoNo}?\n\nSN Production: ${snProduction}\nSN Demo: ${snDemoManual}\nLokasi: ${location}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();

    const { error: e1 } = await _supabase.from('demo_unit').insert({
      demo_no: demoNo, sn_demo: snDemoManual, sn_production: snProduction,
      product_name: fg.product_name || null, model: fg.model || null,
      manufacturer_name: fg.manufacturer_name || 'NAB',
      status: 'AVAILABLE', location: location, notes: notes || null
    });
    if (e1) throw e1;

    const upd = await _supabase.from('production_finish_good').update({
      status: 'MUTATED_TO_DEMO',
      notes: `[DEMO REG ${nowStr}] → ${demoNo}`
    }).eq('finish_good_id', fgId);
    if (upd.error) console.warn('Update FG error:', upd.error);

    showMessage(`Unit ${demoNo} terdaftar. SN Prod: ${snProduction} · SN Demo: ${snDemoManual}`, true);

    ['demoUnitNo','demoUnitNotes','demoUnitSn','demoUnitSnDemo','demoUnitProduct','demoUnitModel'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    sel.value = '';

    await Promise.all([fetchInventoryFinishGood(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    renderInventoryFinishGoodTable();
    await loadDemoUnitsAvailable();
    await loadFgForDemoReg();
  } catch (e) {
    console.error('saveDemoUnit error:', e);
    alert('Gagal: ' + e.message);
  } finally { showLoading(false); }
}

async function deleteDemoUnit(unitId) {
  if (!confirm('Hapus unit demo ini?\n\nFG akan dikembalikan ke stok.')) return;
  showLoading(true);
  try {
    const { data: unit } = await _supabase.from('demo_unit').select('*').eq('demo_unit_id', unitId).maybeSingle();
    await _supabase.from('demo_unit').delete().eq('demo_unit_id', unitId);

    if (unit && unit.sn_production) {
      const { data: fg } = await _supabase.from('production_finish_good')
        .select('finish_good_id').eq('sn_produksi', unit.sn_production).eq('status', 'MUTATED_TO_DEMO').maybeSingle();
      if (fg) {
        await _supabase.from('production_finish_good').update({
          status: 'RECEIVED',
          notes: `[DEMO DELETED ${new Date().toISOString()}] Dikembalikan ke FG`
        }).eq('finish_good_id', fg.finish_good_id);
      }
    }

    if (unit && unit.demo_no) {
      await _supabase.from('inventory_out').delete().eq('reference_no', unit.demo_no).eq('category', 'DEMO');
    }

    showMessage('Terhapus. Stok FG dikembalikan.', true);
    await Promise.all([fetchInventoryOut(), fetchInventoryFinishGood(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    renderInventoryFinishGoodTable();
    await loadDemoUnitsAvailable();
    await loadFgForDemoReg();
  } catch (e) {
    alert('Gagal: ' + e.message);
  } finally { showLoading(false); }
}

async function loadDemoUnitsAvailable() {
  showLoading(true);
  try {
    const { data, error } = await _supabase.from('demo_unit').select('*').order('demo_no', { ascending: true });
    if (error) throw error;
    cacheDemoUnits = data || [];
    renderDemoUnitsAvailableTable();
  } catch (e) {
    console.error('loadDemoUnitsAvailable error:', e);
    const tb = document.getElementById('tableBodyDemoUnitsAvailable');
    if (tb) tb.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderDemoUnitsAvailableTable() {
  const tbody = document.getElementById('tableBodyDemoUnitsAvailable');
  if (!tbody) return;

  const cntAvail = cacheDemoUnits.filter(u => u.status === 'AVAILABLE').length;
  const cntInUse = cacheDemoUnits.filter(u => u.status === 'IN_USE').length;
  const cntMaint = cacheDemoUnits.filter(u => u.status === 'MAINTENANCE').length;

  const elA = document.getElementById('demoUnitStatAvail'); if (elA) elA.textContent = cntAvail;
  const elI = document.getElementById('demoUnitStatInUse'); if (elI) elI.textContent = cntInUse;
  const elM = document.getElementById('demoUnitStatMaint'); if (elM) elM.textContent = cntMaint;

  if (cacheDemoUnits.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada unit demo terdaftar.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheDemoUnits.map(u => {
    let statusBadge;
    if (u.status === 'AVAILABLE') statusBadge = `<span style="color:#10B981;font-weight:600;">AVAILABLE</span>`;
    else if (u.status === 'IN_USE') statusBadge = `<span style="color:#FCD34D;font-weight:600;">IN USE</span>`;
    else if (u.status === 'MAINTENANCE') statusBadge = `<span style="color:#FCA5A5;font-weight:600;">MAINTENANCE</span>`;
    else if (u.status === 'MUTATED_TO_FG') statusBadge = `<span style="color:#A855F7;font-weight:600;">MUTATED → FG</span>`;
    else if (u.status === 'MUTATED_TO_RND') statusBadge = `<span style="color:#EC4899;font-weight:600;">MUTATED → RND</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(u.status)}</span>`;

    let aksiHtml = '';
    if (u.status === 'AVAILABLE') {
      aksiHtml += `<button class="btn-secondary" style="padding:4px 8px;font-size:0.68rem;background:#A855F7;border-color:#C084FC;color:white;margin-right:4px;" onclick="openMutationModal('DEMO_TO_FG','${u.demo_unit_id}')" title="Kembalikan ke FG"><i class="fas fa-exchange-alt"></i> FG</button>`;
    }
    aksiHtml += `<button class="btn-danger" onclick="deleteDemoUnit('${u.demo_unit_id}')"><i class="fas fa-trash"></i></button>`;

    return `
      <tr>
        <td><strong style="color:#A855F7;">${escapeHtml(u.demo_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(u.sn_production || '-')}</strong></td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(u.sn_demo)}</strong></td>
        <td>${escapeHtml(u.product_name || '-')}</td>
        <td>${escapeHtml(u.model || '-')}</td>
        <td><span style="color:#A5F3FC;">${escapeHtml(u.location || 'Gudang Demo')}</span></td>
        <td>${statusBadge}</td>
        <td>${escapeHtml(u.notes || '-')}</td>
        <td style="white-space:nowrap;">${aksiHtml}</td>
      </tr>`;
  }).join('');
}

// ================================================================
// RND TAB
// ================================================================
function switchRndSub(sub) {
  currentRndSub = sub;
  document.querySelectorAll('#demoRndSubRnd .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnActive = document.getElementById(sub === 'units' ? 'btnRndUnits' : 'btnRndLoans');
  if (btnActive) btnActive.classList.add('active');

  const panelUnits = document.getElementById('rndSubUnits');
  const panelLoans = document.getElementById('rndSubLoans');
  if (panelUnits) panelUnits.style.display = sub === 'units' ? 'block' : 'none';
  if (panelLoans) panelLoans.style.display = sub === 'loans' ? 'block' : 'none';

  if (sub === 'units') { loadRndUnitsAvailable(); loadFgForRndReg(); }
  else { renderRndLoansTable(); }
}

async function loadFgForRndReg() {
  const sel = document.getElementById('rndUnitFgSelect');
  if (!sel) return;
  const prevValue = sel.value;
  sel.innerHTML = '<option value="">-- Memuat FG tersedia... --</option>';

  try {
    const [fgRes, rndRes, demoRes] = await Promise.all([
      _supabase.from('production_finish_good').select('*').eq('status', 'RECEIVED'),
      _supabase.from('rnd_unit').select('sn_production'),
      _supabase.from('demo_unit').select('sn_production')
    ]);
    if (fgRes.error) throw fgRes.error;

    const usedProdSns = new Set([
      ...((rndRes.data || []).map(d => String(d.sn_production || '').trim())),
      ...((demoRes.data || []).map(d => String(d.sn_production || '').trim()))
    ]);
    const available = (fgRes.data || []).filter(fg => {
      const sn = String(fg.sn_produksi || '').trim();
      return sn && !usedProdSns.has(sn);
    });

    if (available.length === 0) {
      sel.innerHTML = '<option value="">-- Tidak ada FG tersedia --</option>';
      sel.dataset.cache = '[]';
      return;
    }

    sel.innerHTML = '<option value="">-- Pilih Unit FG --</option>' +
      available.map(fg => {
        const label = `${fg.sn_produksi || '-'} · ${fg.product_name || '-'} · ${fg.model || '-'}`;
        return `<option value="${fg.finish_good_id}">${escapeHtml(label)}</option>`;
      }).join('');
    sel.dataset.cache = JSON.stringify(available);
    if (prevValue) sel.value = prevValue;
  } catch (e) {
    console.error('loadFgForRndReg error:', e);
    sel.innerHTML = '<option value="">Error: ' + escapeHtml(e.message) + '</option>';
    sel.dataset.cache = '[]';
  }
}

function onRndFgSelectChange() {
  const sel = document.getElementById('rndUnitFgSelect');
  if (!sel) return;
  const fgId = sel.value;
  if (!fgId) {
    ['rndUnitSn','rndUnitProduct','rndUnitModel'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    return;
  }
  const cache = JSON.parse(sel.dataset.cache || '[]');
  const fg = cache.find(f => String(f.finish_good_id) === String(fgId));
  if (!fg) return;
  document.getElementById('rndUnitSn').value = fg.sn_produksi || '';
  document.getElementById('rndUnitProduct').value = fg.product_name || '';
  document.getElementById('rndUnitModel').value = fg.model || '';
}

async function saveRndUnit() {
  const rndNo = document.getElementById('rndUnitNo').value.trim().toUpperCase();
  const fgId = document.getElementById('rndUnitFgSelect').value;
  const snRndManual = document.getElementById('rndUnitSnRnd').value.trim().toUpperCase();
  const notes = document.getElementById('rndUnitNotes').value.trim();
  const location = (document.getElementById('rndUnitLocation')?.value || 'Gudang RND');

  if (!rndNo) { alert('RND NO wajib diisi!'); return; }
  if (!fgId) { alert('Pilih unit Finish Good dulu!'); return; }
  if (!snRndManual) { alert('SN RND wajib diisi manual!'); return; }

  const sel = document.getElementById('rndUnitFgSelect');
  const cache = JSON.parse(sel.dataset.cache || '[]');
  const fg = cache.find(f => String(f.finish_good_id) === String(fgId));
  if (!fg) { alert('Unit FG tidak ditemukan. Refresh halaman.'); return; }

  const snProduction = String(fg.sn_produksi || '').trim();
  if (!snProduction) { alert('Unit FG tidak punya SN Produksi.'); return; }

  if (!confirm(`Registrasi unit ${snProduction} sebagai ${rndNo}?\n\nSN Production: ${snProduction}\nSN RND: ${snRndManual}\nLokasi: ${location}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();

    const { error: e1 } = await _supabase.from('rnd_unit').insert({
      rnd_no: rndNo, sn_rnd: snRndManual, sn_production: snProduction,
      product_name: fg.product_name || null, model: fg.model || null,
      manufacturer_name: fg.manufacturer_name || 'NAB',
      status: 'AVAILABLE', location: location, notes: notes || null
    });
    if (e1) throw e1;

    const upd = await _supabase.from('production_finish_good').update({
      status: 'MUTATED_TO_RND',
      notes: `[RND REG ${nowStr}] → ${rndNo}`
    }).eq('finish_good_id', fgId);
    if (upd.error) console.warn('Update FG error:', upd.error);

    showMessage(`Unit RND ${rndNo} terdaftar. SN Prod: ${snProduction} · SN RND: ${snRndManual}`, true);

    ['rndUnitNo','rndUnitNotes','rndUnitSn','rndUnitSnRnd','rndUnitProduct','rndUnitModel'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    sel.value = '';

    await Promise.all([fetchInventoryFinishGood(), fetchRndUnits(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderTotalStockTable();
    populateTotalStockFilters();
    populateDashboardProductFilter();
    renderInventoryFinishGoodTable();
    await loadRndUnitsAvailable();
    await loadFgForRndReg();
  } catch (e) {
    console.error('saveRndUnit error:', e);
    alert('Gagal: ' + e.message);
  } finally { showLoading(false); }
}

async function loadRndUnitsAvailable() {
  showLoading(true);
  try {
    const { data, error } = await _supabase.from('rnd_unit').select('*').order('rnd_no', { ascending: true });
    if (error) throw error;
    cacheRndUnits = data || [];
    renderRndUnitsAvailableTable();
  } catch (e) {
    console.error('loadRndUnitsAvailable error:', e);
    const tb = document.getElementById('tableBodyRndUnitsAvailable');
    if (tb) tb.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderRndUnitsAvailableTable() {
  const tbody = document.getElementById('tableBodyRndUnitsAvailable');
  if (!tbody) return;

  const cntAvail = cacheRndUnits.filter(u => u.status === 'AVAILABLE').length;
  const cntInUse = cacheRndUnits.filter(u => u.status === 'IN_USE').length;
  const cntMaint = cacheRndUnits.filter(u => u.status === 'MAINTENANCE').length;

  const elA = document.getElementById('rndUnitStatAvail'); if (elA) elA.textContent = cntAvail;
  const elI = document.getElementById('rndUnitStatInUse'); if (elI) elI.textContent = cntInUse;
  const elM = document.getElementById('rndUnitStatMaint'); if (elM) elM.textContent = cntMaint;

  if (cacheRndUnits.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada unit RND terdaftar.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheRndUnits.map(u => {
    let statusBadge;
    if (u.status === 'AVAILABLE') statusBadge = `<span style="color:#10B981;font-weight:600;">AVAILABLE</span>`;
    else if (u.status === 'IN_USE') statusBadge = `<span style="color:#FCD34D;font-weight:600;">IN USE</span>`;
    else if (u.status === 'MAINTENANCE') statusBadge = `<span style="color:#FCA5A5;font-weight:600;">MAINTENANCE</span>`;
    else if (u.status === 'MUTATED_TO_FG') statusBadge = `<span style="color:#A855F7;font-weight:600;">MUTATED → FG</span>`;
    else if (u.status === 'MUTATED_TO_DEMO') statusBadge = `<span style="color:#A855F7;font-weight:600;">MUTATED → DEMO</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(u.status)}</span>`;

    let aksiHtml = '';
    if (u.status === 'AVAILABLE') {
      aksiHtml = `
        <button class="btn-secondary" style="padding:4px 8px;font-size:0.68rem;background:#A855F7;border-color:#C084FC;color:white;margin-right:4px;" onclick="openMutationModal('RND_TO_DEMO','${u.rnd_unit_id}')" title="Mutasi ke Demo"><i class="fas fa-hand-holding-heart"></i> Demo</button>
        <button class="btn-secondary" style="padding:4px 8px;font-size:0.68rem;background:#EC4899;border-color:#F472B6;color:white;margin-right:4px;" onclick="openMutationModal('RND_TO_FG','${u.rnd_unit_id}')" title="Mutasi ke FG"><i class="fas fa-exchange-alt"></i> FG</button>`;
    }
    aksiHtml += `<button class="btn-danger" onclick="deleteRndUnit('${u.rnd_unit_id}')"><i class="fas fa-trash"></i></button>`;

    return `
      <tr>
        <td><strong style="color:#EC4899;">${escapeHtml(u.rnd_no)}</strong></td>
        <td><strong style="color:#93C5FD;">${escapeHtml(u.sn_production || '-')}</strong></td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(u.sn_rnd)}</strong></td>
        <td>${escapeHtml(u.product_name || '-')}</td>
        <td>${escapeHtml(u.model || '-')}</td>
        <td><span style="color:#A5F3FC;">${escapeHtml(u.location || 'Gudang RND')}</span></td>
        <td>${statusBadge}</td>
        <td>${escapeHtml(u.notes || '-')}</td>
        <td style="white-space:nowrap;">${aksiHtml}</td>
      </tr>`;
  }).join('');
}

async function deleteRndUnit(unitId) {
  if (!confirm('Hapus unit RND ini?\n\nFG akan dikembalikan ke stok.')) return;
  showLoading(true);
  try {
    const { data: unit } = await _supabase.from('rnd_unit').select('*').eq('rnd_unit_id', unitId).maybeSingle();
    await _supabase.from('rnd_unit').delete().eq('rnd_unit_id', unitId);

    if (unit && unit.sn_production) {
      const { data: fg } = await _supabase.from('production_finish_good')
        .select('finish_good_id').eq('sn_produksi', unit.sn_production).eq('status', 'MUTATED_TO_RND').maybeSingle();
      if (fg) {
        await _supabase.from('production_finish_good').update({
          status: 'RECEIVED',
          notes: `[RND DELETED ${new Date().toISOString()}] Dikembalikan ke FG`
        }).eq('finish_good_id', fg.finish_good_id);
      }
    }

    if (unit && unit.rnd_no) {
      await _supabase.from('inventory_out').delete().eq('reference_no', unit.rnd_no).eq('category', 'RND');
    }

    showMessage('Terhapus. Stok FG dikembalikan.', true);
    await Promise.all([fetchInventoryOut(), fetchInventoryFinishGood(), fetchRndUnits(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    renderInventoryFinishGoodTable();
    await loadRndUnitsAvailable();
    await loadFgForRndReg();
  } catch (e) {
    alert('Gagal: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// PEMINJAMAN UNIT
// ================================================================
function switchLoanSub(sub) {
  currentLoanSub = sub;
  document.querySelectorAll('#tabPeminjaman .pjt-subtab').forEach(b => b.classList.remove('active'));
  const btnActive = document.getElementById({ new: 'btnLoanNew', active: 'btnLoanActive', history: 'btnLoanHistory' }[sub]);
  if (btnActive) btnActive.classList.add('active');

  const panels = { new: 'loanSubNew', active: 'loanSubActive', history: 'loanSubHistory' };
  Object.keys(panels).forEach(k => {
    const el = document.getElementById(panels[k]);
    if (el) el.style.display = k === sub ? 'block' : 'none';
  });

  if (sub === 'new') initLoanNewForm();
  else loadLoanRequests();
}

function initLoanNewForm() {
  const today = new Date().toISOString().split('T')[0];
  const loanDateEl = document.getElementById('loanDate');
  if (loanDateEl && !loanDateEl.value) loanDateEl.value = today;

  const expDateEl = document.getElementById('loanExpectedReturn');
  if (expDateEl && !expDateEl.value) {
    const d = new Date(); d.setDate(d.getDate() + 7);
    expDateEl.value = d.toISOString().split('T')[0];
  }
}

async function loadAvailableUnitsForLoan() {
  const type = document.getElementById('loanUnitType').value;
  const sel = document.getElementById('loanUnitSelect');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Memuat... --</option>';

  if (!type) { sel.innerHTML = '<option value="">-- Pilih Tipe dulu --</option>'; return; }

  try {
    let units = [];
    if (type === 'DEMO') {
      const { data, error } = await _supabase.from('demo_unit').select('*').eq('status', 'AVAILABLE');
      if (error) throw error;
      units = (data || []).map(u => ({ id: u.demo_unit_id, type: 'DEMO', unit_no: u.demo_no, sn: u.sn_demo, sn_production: u.sn_production, product_name: u.product_name, model: u.model }));
    } else {
      const { data, error } = await _supabase.from('rnd_unit').select('*').eq('status', 'AVAILABLE');
      if (error) throw error;
      units = (data || []).map(u => ({ id: u.rnd_unit_id, type: 'RND', unit_no: u.rnd_no, sn: u.sn_rnd, sn_production: u.sn_production, product_name: u.product_name, model: u.model }));
    }

    if (units.length === 0) {
      sel.innerHTML = `<option value="">-- Tidak ada unit ${type} AVAILABLE --</option>`;
      return;
    }
    sel.innerHTML = '<option value="">-- Pilih Unit --</option>' +
      units.map(u => `<option value="${escapeHtml(u.id)}|${u.type}" data-json='${JSON.stringify(u).replace(/'/g, "&#39;")}'>${escapeHtml(u.unit_no)} · ${escapeHtml(u.sn || '-')} · ${escapeHtml(u.product_name || '-')}</option>`).join('');
  } catch (e) {
    console.error('loadAvailableUnitsForLoan error:', e);
    sel.innerHTML = '<option value="">Error: ' + escapeHtml(e.message) + '</option>';
  }
}

async function submitLoanRequest() {
  const type = document.getElementById('loanUnitType').value;
  const unitSel = document.getElementById('loanUnitSelect');
  const selVal = unitSel.value;
  const institution = document.getElementById('loanInstitution').value.trim();
  const picName = document.getElementById('loanPicName').value.trim();
  const picPhone = document.getElementById('loanPicPhone').value.trim();
  const loanDate = document.getElementById('loanDate').value;
  const expectedReturn = document.getElementById('loanExpectedReturn').value;
  const notes = document.getElementById('loanNotes').value.trim();

  if (!type) { alert('Pilih tipe unit!'); return; }
  if (!selVal) { alert('Pilih unit!'); return; }
  if (!institution) { alert('Instansi wajib diisi!'); return; }
  if (!picName) { alert('Nama PIC wajib diisi!'); return; }
  if (!loanDate || !expectedReturn) { alert('Tanggal pinjam & kembali wajib diisi!'); return; }

  const [unitId, unitType] = selVal.split('|');
  const opt = unitSel.options[unitSel.selectedIndex];
  let unitData = null;
  try { unitData = JSON.parse(opt.dataset.json || '{}'); } catch (e) {}
  if (!unitData || !unitData.id) { alert('Data unit tidak lengkap. Coba pilih ulang.'); return; }

  if (!confirm(`Buat permintaan peminjaman ${unitType} ${unitData.unit_no}?\n\nInstansi: ${institution}\nPIC: ${picName}\nKembali: ${expectedReturn}`)) return;

  showLoading(true);
  try {
    const table = unitType === 'DEMO' ? 'demo_loan_request' : 'rnd_loan_request';
    const unitIdCol = unitType === 'DEMO' ? 'demo_unit_id' : 'rnd_unit_id';
    const unitNoCol = unitType === 'DEMO' ? 'demo_no' : 'rnd_no';
    const snCol = unitType === 'DEMO' ? 'sn_demo' : 'sn_rnd';

    const payload = {
      [unitIdCol]: unitData.id,
      [unitNoCol]: unitData.unit_no,
      [snCol]: unitData.sn,
      product_name: unitData.product_name || null,
      model: unitData.model || null,
      institution, pic_name: picName, pic_phone: picPhone || null,
      loan_date: loanDate, expected_return: expectedReturn,
      status: 'APPROVED', notes: notes || null,
      requested_by: getCurrentUserName(), requested_at: new Date().toISOString(),
      approved_by: getCurrentUserName(), approved_at: new Date().toISOString()
    };

    const { data: insData, error: insErr } = await _supabase.from(table).insert([payload]).select('loan_id').single();
    if (insErr) throw insErr;

    const unitTable = unitType === 'DEMO' ? 'demo_unit' : 'rnd_unit';
    const unitPkCol = unitType === 'DEMO' ? 'demo_unit_id' : 'rnd_unit_id';
    await _supabase.from(unitTable).update({ status: 'IN_USE', notes: `Dipinjam ke ${institution}` }).eq(unitPkCol, unitId);

    const outPayload = {
      transaction_id: 'LOAN-' + Date.now().toString().slice(-6),
      transaction_date: new Date().toISOString(),
      manufacturer_name: 'NAB', category: 'LOAN_' + unitType, list_category: 'PEMINJAMAN',
      item_code: unitData.unit_no, item_name: unitData.product_name || unitData.sn,
      qty_out: 1, unit: 'UNIT', sn: unitData.sn,
      destination_type: 'Loan', reference_no: String(insData.loan_id),
      notes: `Peminjaman ${unitType} — ${institution} · PIC ${picName} · Kembali ${expectedReturn}`,
      created_by: getCurrentUserName(), created_date: new Date().toISOString(),
      lokasi_gudang: unitType === 'DEMO' ? 'Gudang Demo' : 'Gudang RND',
      product_name: unitData.product_name || null, model: unitData.model || null,
      source_of_out: 'loan_' + unitType.toLowerCase()
    };
    await _supabase.from('inventory_out').insert([outPayload]);

    showMessage(`Peminjaman ${unitData.unit_no} tersimpan.`, true);
    document.getElementById('loanUnitType').value = '';
    document.getElementById('loanUnitSelect').innerHTML = '<option value="">-- Pilih Tipe dulu --</option>';
    ['loanInstitution','loanPicName','loanPicPhone','loanNotes'].forEach(id => {
      const el = document.getElementById(id); if (el) el.value = '';
    });

    await Promise.all([fetchInventoryOut(), fetchRndUnits(), loadDemoUnitsAvailable(), loadLoanRequests()]);
    renderInventoryOutTable();
    await loadRndUnitsAvailable();
    switchLoanSub('active');
  } catch (e) {
    console.error('submitLoanRequest error:', e);
    alert('Gagal simpan peminjaman: ' + e.message);
  } finally { showLoading(false); }
}

async function loadLoanRequests() {
  showLoading(true);
  try {
    const [demoRes, rndRes] = await Promise.all([
      _supabase.from('demo_loan_request').select('*').order('loan_date', { ascending: false }),
      _supabase.from('rnd_loan_request').select('*').order('loan_date', { ascending: false })
    ]);
    if (demoRes.error) console.warn('demo_loan_request error:', demoRes.error);
    if (rndRes.error) console.warn('rnd_loan_request error:', rndRes.error);

    cacheDemoLoans = (demoRes.data || []).map(l => ({ ...l, _type: 'DEMO' }));
    cacheRndLoans = (rndRes.data || []).map(l => ({ ...l, _type: 'RND' }));

    renderActiveLoansTable();
    renderLoanHistoryTable();
    renderRndLoansTable();
    renderReminderH3();
    updateSidebarLoanBadge();
  } catch (e) {
    console.error('loadLoanRequests error:', e);
  } finally { showLoading(false); }
}

function renderActiveLoansTable() {
  const tbody = document.getElementById('tableBodyLoanActive');
  if (!tbody) return;

  const allLoans = [...cacheDemoLoans, ...cacheRndLoans];
  const active = allLoans.filter(l => l.status === 'APPROVED' || l.status === 'ACTIVE');

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const today = new Date().toISOString().split('T')[0];
  const overdue = active.filter(l => l.expected_return && l.expected_return < today).length;
  setTxt('loanStatActiveTotal', active.length);
  setTxt('loanStatOverdue', overdue);

  if (active.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Tidak ada unit sedang dipinjam.</td></tr>`;
    return;
  }

  tbody.innerHTML = active.map(l => {
    const type = l._type;
    const unitNo = type === 'DEMO' ? l.demo_no : l.rnd_no;
    const sn = type === 'DEMO' ? l.sn_demo : l.sn_rnd;
    const isOverdue = l.expected_return && l.expected_return < today;
    const statusBadge = isOverdue
      ? `<span style="color:#EF4444;font-weight:700;">LEWAT JATUH TEMPO</span>`
      : `<span style="color:#10B981;font-weight:600;">DIPINJAM</span>`;
    return `
      <tr style="${isOverdue ? 'background:rgba(239,68,68,0.06);' : ''}">
        <td><strong style="color:#FCD34D;">${escapeHtml(l.loan_no || '-')}</strong></td>
        <td><strong style="color:${type === 'DEMO' ? '#A855F7' : '#EC4899'};">${type}</strong></td>
        <td><strong>${escapeHtml(unitNo || '-')}</strong></td>
        <td>${escapeHtml(sn || '-')}</td>
        <td>${escapeHtml(l.institution || '-')}</td>
        <td>${escapeHtml(l.pic_name || '-')}${l.pic_phone ? '<br><small style="color:#94A3B8;">' + escapeHtml(l.pic_phone) + '</small>' : ''}</td>
        <td>${escapeHtml(l.loan_date || '-')}</td>
        <td style="${isOverdue ? 'color:#FCA5A5;font-weight:700;' : ''}">${escapeHtml(l.expected_return || '-')}</td>
        <td>${statusBadge}</td>
        <td>
          <button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="openReturnLoanModal('${type}', '${l.loan_id}')">Kembalikan</button>
        </td>
      </tr>`;
  }).join('');
}

function renderLoanHistoryTable() {
  const tbody = document.getElementById('tableBodyLoanHistory');
  if (!tbody) return;

  const allLoans = [...cacheDemoLoans, ...cacheRndLoans];
  const returned = allLoans.filter(l => l.status === 'RETURNED');

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('loanStatReturned', returned.length);
  setTxt('loanStatTotal', allLoans.length);

  if (returned.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada riwayat peminjaman.</td></tr>`;
    return;
  }

  tbody.innerHTML = returned.map(l => {
    const type = l._type;
    const unitNo = type === 'DEMO' ? l.demo_no : l.rnd_no;
    const sn = type === 'DEMO' ? l.sn_demo : l.sn_rnd;
    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(l.loan_no || '-')}</strong></td>
        <td><strong style="color:${type === 'DEMO' ? '#A855F7' : '#EC4899'};">${type}</strong></td>
        <td>${escapeHtml(unitNo || '-')}</td>
        <td>${escapeHtml(sn || '-')}</td>
        <td>${escapeHtml(l.institution || '-')}</td>
        <td>${escapeHtml(l.pic_name || '-')}</td>
        <td>${escapeHtml(l.loan_date || '-')}</td>
        <td>${escapeHtml(l.actual_return || '-')}</td>
        <td><span style="color:#6EE7B7;font-weight:600;">DIKEMBALIKAN</span></td>
      </tr>`;
  }).join('');
}

function renderRndLoansTable() {
  const tbody = document.getElementById('tableBodyRndLoans');
  if (!tbody) return;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('rndLoanStatPending', cacheRndLoans.filter(l => l.status === 'REQUESTED').length);
  setTxt('rndLoanStatActive', cacheRndLoans.filter(l => l.status === 'APPROVED' || l.status === 'ACTIVE').length);
  setTxt('rndLoanStatReturned', cacheRndLoans.filter(l => l.status === 'RETURNED').length);

  if (cacheRndLoans.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada peminjaman RND.</td></tr>`;
    return;
  }

  tbody.innerHTML = cacheRndLoans.map(l => {
    let statusBadge = `<span class="badge-status">${escapeHtml(l.status)}</span>`;
    if (l.status === 'APPROVED' || l.status === 'ACTIVE') statusBadge = `<span style="color:#10B981;font-weight:600;">DIPINJAM</span>`;
    else if (l.status === 'RETURNED') statusBadge = `<span style="color:#6EE7B7;font-weight:600;">DIKEMBALIKAN</span>`;

    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(l.loan_no || '-')}</strong></td>
        <td>${escapeHtml(l.loan_date || '-')}</td>
        <td><strong>${escapeHtml(l.rnd_no || '-')}</strong></td>
        <td>${escapeHtml(l.sn_rnd || '-')}</td>
        <td>${escapeHtml(l.institution || '-')}</td>
        <td>${escapeHtml(l.pic_name || '-')}</td>
        <td>${escapeHtml(l.expected_return || '-')}</td>
        <td>${statusBadge}</td>
        <td>
          ${l.status === 'APPROVED' || l.status === 'ACTIVE'
            ? `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="openReturnLoanModal('RND', '${l.loan_id}')"><i class="fas fa-undo"></i></button>`
            : `<span style="color:#64748B;font-size:0.7rem;">—</span>`}
        </td>
      </tr>`;
  }).join('');
}

function renderReminderH3() {
  const box = document.getElementById('loanReminderBox');
  const listEl = document.getElementById('loanReminderList');
  if (!box || !listEl) return;

  const allLoans = [...cacheDemoLoans, ...cacheRndLoans];
  const today = new Date();
  const H3 = new Date(today); H3.setDate(H3.getDate() + 3);
  const todayStr = today.toISOString().split('T')[0];
  const h3Str = H3.toISOString().split('T')[0];

  const reminders = allLoans.filter(l => {
    if (l.status !== 'APPROVED' && l.status !== 'ACTIVE') return false;
    if (!l.expected_return) return false;
    return l.expected_return <= h3Str;
  });

  if (reminders.length === 0) { box.style.display = 'none'; return; }

  box.style.display = 'block';
  listEl.innerHTML = reminders.map(l => {
    const type = l._type;
    const unitNo = type === 'DEMO' ? l.demo_no : l.rnd_no;
    const overdue = l.expected_return < todayStr;
    const days = overdue
      ? Math.ceil((today - new Date(l.expected_return)) / (1000 * 60 * 60 * 24))
      : Math.ceil((new Date(l.expected_return) - today) / (1000 * 60 * 60 * 24));
    const statusText = overdue ? `TERLAMBAT ${days} HARI` : `H-${days}`;
    return `<div>• <b>${type}</b> ${escapeHtml(unitNo || '-')} · ${escapeHtml(l.institution || '-')} · Kembali ${l.expected_return} · <b style="color:${overdue ? '#FCA5A5' : '#FCD34D'};">${statusText}</b></div>`;
  }).join('');
}

function updateSidebarLoanBadge() {
  const badge = document.getElementById('sidebarLoanBadge');
  if (!badge) return;
  const allLoans = [...cacheDemoLoans, ...cacheRndLoans];
  const H3 = new Date(); H3.setDate(H3.getDate() + 3);
  const h3Str = H3.toISOString().split('T')[0];
  const active = allLoans.filter(l => (l.status === 'APPROVED' || l.status === 'ACTIVE') && l.expected_return && l.expected_return <= h3Str).length;
  if (active > 0) { badge.textContent = active; badge.style.display = 'inline-block'; }
  else badge.style.display = 'none';
}

// ================================================================
// RETURN LOAN MODAL
// ================================================================
function openReturnLoanModal(type, loanId) {
  const allLoans = type === 'DEMO' ? cacheDemoLoans : cacheRndLoans;
  const l = allLoans.find(x => String(x.loan_id) === String(loanId));
  if (!l) { alert('Data peminjaman tidak ditemukan.'); return; }

  document.getElementById('returnLoanType').value = type;
  document.getElementById('returnLoanId').value = loanId;
  document.getElementById('returnLoanNoLabel').textContent = l.loan_no || '-';
  document.getElementById('returnLoanUnit').textContent = type === 'DEMO' ? (l.demo_no || '-') : (l.rnd_no || '-');
  document.getElementById('returnLoanSn').textContent = type === 'DEMO' ? (l.sn_demo || '-') : (l.sn_rnd || '-');
  document.getElementById('returnLoanInst').textContent = l.institution || '-';
  document.getElementById('returnLoanPic').textContent = l.pic_name || '-';

  document.getElementById('returnLoanActualDate').value = new Date().toISOString().split('T')[0];
  document.getElementById('returnLoanReceivedBy').value = getCurrentUserName();
  document.getElementById('returnLoanCondition').value = '';

  document.getElementById('returnLoanModal').style.display = 'flex';
}

function closeReturnLoanModal() {
  document.getElementById('returnLoanModal').style.display = 'none';
}

async function submitReturnLoan() {
  const type = document.getElementById('returnLoanType').value;
  const loanId = document.getElementById('returnLoanId').value;
  const actualDate = document.getElementById('returnLoanActualDate').value;
  const receivedBy = document.getElementById('returnLoanReceivedBy').value.trim();
  const condition = document.getElementById('returnLoanCondition').value.trim();

  if (!actualDate) { alert('Tanggal kembali aktual wajib diisi!'); return; }
  if (!receivedBy) { alert('Nama penerima wajib diisi!'); return; }

  showLoading(true);
  try {
    const table = type === 'DEMO' ? 'demo_loan_request' : 'rnd_loan_request';
    const unitTable = type === 'DEMO' ? 'demo_unit' : 'rnd_unit';
    const unitPkCol = type === 'DEMO' ? 'demo_unit_id' : 'rnd_unit_id';
    const unitNoCol = type === 'DEMO' ? 'demo_no' : 'rnd_no';

    const { data: loanData } = await _supabase.from(table).select('*').eq('loan_id', loanId).maybeSingle();
    if (!loanData) throw new Error('Data peminjaman tidak ditemukan.');

    const unitId = type === 'DEMO' ? loanData.demo_unit_id : loanData.rnd_unit_id;
    const unitNo = loanData[unitNoCol];

    const { error: e1 } = await _supabase.from(table).update({
      status: 'RETURNED',
      actual_return: actualDate,
      returned_by: receivedBy,
      returned_at: new Date().toISOString(),
      notes: (loanData.notes ? loanData.notes + ' | ' : '') + `[RETURN ${actualDate}] ${condition || 'Kondisi normal'}`
    }).eq('loan_id', loanId);
    if (e1) throw e1;

    await _supabase.from(unitTable).update({ status: 'AVAILABLE', notes: `Dikembalikan ${actualDate}` }).eq(unitPkCol, unitId);

    const inPayload = {
      transaction_id: 'RET-' + Date.now().toString().slice(-6),
      transaction_date: new Date().toISOString(),
      manufacturer_name: 'NAB', category: 'LOAN_RETURN_' + type, list_category: 'PENGEMBALIAN',
      item_code: unitNo, item_name: loanData.product_name || loanData.sn_demo || loanData.sn_rnd || '-',
      qty_in: 1, unit: 'UNIT', sn: type === 'DEMO' ? loanData.sn_demo : loanData.sn_rnd,
      destination_type: 'Return', reference_no: String(loanId),
      notes: `Pengembalian ${type} — dikembalikan ${actualDate} · diterima ${receivedBy}${condition ? ' · ' + condition : ''}`,
      created_by: getCurrentUserName(), created_date: new Date().toISOString(),
      lokasi_gudang: type === 'DEMO' ? 'Gudang Demo' : 'Gudang RND',
      source_of_out: 'loan_return_' + type.toLowerCase()
    };
    await _supabase.from('inventory_in').insert([inPayload]);

    showMessage(`Pengembalian ${unitNo} dikonfirmasi.`, true);
    closeReturnLoanModal();

    await Promise.all([
      fetchInventoryIn(), fetchInventoryOut(),
      loadDemoUnitsAvailable(), fetchRndUnits(),
      triggerRecalculateTotalStock(), fetchTotalStock(), loadLoanRequests()
    ]);
    renderInventoryInTable();
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    await loadRndUnitsAvailable();
  } catch (e) {
    console.error('submitReturnLoan error:', e);
    alert('Gagal konfirmasi pengembalian: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// BATCH D — PURCHASE ORDER: FINISHING / PACKING / MANIFEST
// ================================================================
function switchPoSub(sub) {
  currentPoSub = sub;
  document.querySelectorAll('#tabRequestPJT > div[style*="border-bottom"] .pjt-subtab').forEach(b => b.classList.remove('active'));
  const map = { list: 'btnPoSubList', finishing: 'btnPoSubFinishing', manifest: 'btnPoSubManifest' };
  const btnActive = document.getElementById(map[sub]);
  if (btnActive) btnActive.classList.add('active');

  const panels = { list: 'poSubList', finishing: 'poSubFinishing', manifest: 'poSubManifest' };
  Object.keys(panels).forEach(k => {
    const el = document.getElementById(panels[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });

  if (sub === 'list') loadPjtMarketing();
  if (sub === 'finishing') { switchFinishingSub(currentFinishingSub); loadFinishingRequests(); }
  if (sub === 'manifest') loadShippingManifests();
}

function switchFinishingSub(sub) {
  currentFinishingSub = sub;
  document.querySelectorAll('#poSubFinishing > div[style*="border-bottom"] .pjt-subtab').forEach(b => b.classList.remove('active'));
  const map = { request: 'btnFinSubRequest', report: 'btnFinSubReport', packing: 'btnFinSubPacking' };
  const btnActive = document.getElementById(map[sub]);
  if (btnActive) btnActive.classList.add('active');

  const panels = { request: 'finSubRequest', report: 'finSubReport', packing: 'finSubPacking' };
  Object.keys(panels).forEach(k => {
    const el = document.getElementById(panels[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });
}

async function loadFinishingRequests() {
  showLoading(true);
  try {
    const [finRes, packRes] = await Promise.all([
      _supabase.from('production_finishing_request').select('*').order('requested_at', { ascending: false }),
      _supabase.from('packing_record').select('*').order('packed_at', { ascending: false })
    ]);
    if (finRes.error) {
      if (String(finRes.error.message || '').includes('does not exist')) { cacheFinishingRequests = []; }
      else throw finRes.error;
    } else {
      cacheFinishingRequests = finRes.data || [];
    }
    if (packRes.error) {
      if (String(packRes.error.message || '').includes('does not exist')) { cachePackingRecords = []; }
      else console.warn('packing_record error:', packRes.error);
    } else {
      cachePackingRecords = packRes.data || [];
    }
    renderFinishingRequestTable();
    renderReportFinishingTable();
    renderPackingChecklistTable();
  } catch (e) {
    console.error('loadFinishingRequests error:', e);
    ['tableBodyFinishingRequest','tableBodyReportFinishing','tableBodyPackingChecklist'].forEach(id => {
      const tb = document.getElementById(id);
      if (tb) tb.innerHTML = `<tr><td colspan="9" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
    });
  } finally { showLoading(false); }
}

function renderFinishingRequestTable() {
  const tbody = document.getElementById('tableBodyFinishingRequest');
  if (!tbody) return;

  const pend = cacheFinishingRequests.filter(r => r.status === 'PENDING').length;
  const el1 = document.getElementById('finReqStatPending'); if (el1) el1.textContent = pend;

  const rows = cacheFinishingRequests.filter(r => r.status === 'PENDING' || r.status === 'IN_PROGRESS');
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada request finishing aktif.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => {
    const snArr = Array.isArray(r.sn_list) ? r.sn_list : [];
    const snText = snArr.map(s => s.sn || s).join(', ') || '-';
    const statusBadge = r.status === 'PENDING'
      ? `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>`
      : `<span style="color:#93C5FD;font-weight:600;">IN PROGRESS</span>`;
    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(r.finishing_no || '-')}</strong></td>
        <td><strong>${escapeHtml(r.request_no || '-')}</strong></td>
        <td>${escapeHtml(r.po_no || '-')}</td>
        <td style="text-align:center;color:#FCD34D;font-weight:700;">${r.qty || 0}</td>
        <td style="font-size:0.7rem;">${escapeHtml(snText)}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem;">${r.requested_at ? formatDate(r.requested_at) : '-'}</td>
        <td style="font-size:0.7rem;">${escapeHtml(r.finished_by || '—')}</td>
        <td>${r.status === 'PENDING' ? `<button class="btn-secondary" style="padding:4px 8px;font-size:0.7rem;background:#DC2626;border-color:#EF4444;color:white;" onclick="cancelFinishingRequest('${r.finishing_id}')"><i class="fas fa-times"></i></button>` : '—'}</td>
      </tr>`;
  }).join('');
}

function renderReportFinishingTable() {
  const tbody = document.getElementById('tableBodyReportFinishing');
  if (!tbody) return;

  const doneCnt = cacheFinishingRequests.filter(r => r.status === 'DONE').length;
  const verifiedCnt = cacheFinishingRequests.filter(r => r.status === 'VERIFIED').length;
  const el1 = document.getElementById('finReportStatDone'); if (el1) el1.textContent = doneCnt;
  const el2 = document.getElementById('finReportStatVerified'); if (el2) el2.textContent = verifiedCnt;

  const rows = cacheFinishingRequests.filter(r => r.status === 'DONE' || r.status === 'VERIFIED');
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada report finishing dari Production.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => {
    const snReq = (Array.isArray(r.sn_list) ? r.sn_list : []).map(s => s.sn || s);
    const snRep = (Array.isArray(r.reported_sn_list) ? r.reported_sn_list : []).map(s => s.sn || s);
    const snRepHtml = snRep.length > 0 ? snRep.map(s => `<span style="background:rgba(16,185,129,0.15);color:#6EE7B7;padding:2px 6px;border-radius:6px;margin:1px;display:inline-block;font-size:0.68rem;">${escapeHtml(s)}</span>`).join('') : '—';
    const snReqHtml = snReq.length > 0 ? snReq.map(s => `<span style="background:rgba(59,130,246,0.15);color:#93C5FD;padding:2px 6px;border-radius:6px;margin:1px;display:inline-block;font-size:0.68rem;">${escapeHtml(s)}</span>`).join('') : '—';
    const statusBadge = r.status === 'DONE'
      ? `<span style="color:#93C5FD;font-weight:600;">MENUNGGU VERIFIKASI</span>`
      : `<span style="color:#6EE7B7;font-weight:600;">✓ VERIFIED</span>`;
    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(r.finishing_no || '-')}</strong></td>
        <td><strong>${escapeHtml(r.request_no || '-')}</strong></td>
        <td style="text-align:center;">${r.qty || 0}</td>
        <td style="font-size:0.7rem;">${snReqHtml}</td>
        <td style="font-size:0.7rem;">${snRepHtml}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem;">${escapeHtml(r.finished_by || '-')}</td>
        <td>${r.status === 'DONE' ? `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;font-weight:700;" onclick="openVerifyFinishingModal('${r.finishing_id}')"><i class="fas fa-check"></i> Verify</button>` : `<span style="color:#64748B;font-size:0.7rem;">—</span>`}</td>
      </tr>`;
  }).join('');
}

function renderPackingChecklistTable() {
  const tbody = document.getElementById('tableBodyPackingChecklist');
  if (!tbody) return;

  const readyCnt = cacheFinishingRequests.filter(r => r.status === 'VERIFIED').length;
  const packedCnt = cachePackingRecords.filter(p => p.status === 'PACKED' || p.status === 'DONE').length;
  const el1 = document.getElementById('packStatReady'); if (el1) el1.textContent = readyCnt;
  const el2 = document.getElementById('packStatDone'); if (el2) el2.textContent = packedCnt;

  const verified = cacheFinishingRequests.filter(r => r.status === 'VERIFIED');
  const packingRows = cachePackingRecords.map(p => ({ _type: 'PACKING', ...p }));
  const verifiedRows = verified.map(f => ({ _type: 'FINISHING_READY', ...f }));
  const combined = [...verifiedRows, ...packingRows];

  if (combined.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada unit siap packing.</td></tr>`;
    return;
  }

  tbody.innerHTML = combined.map(r => {
    if (r._type === 'FINISHING_READY') {
      const snCount = Array.isArray(r.sn_list) ? r.sn_list.length : 0;
      return `
        <tr>
          <td><span style="color:#64748B;">— belum —</span></td>
          <td><strong>${escapeHtml(r.request_no || '-')}</strong></td>
          <td>${escapeHtml(r.product_name || '-')}</td>
          <td>${escapeHtml(r.model || '-')}</td>
          <td style="text-align:center;color:#FCD34D;font-weight:700;">${snCount}</td>
          <td><span style="color:#10B981;font-weight:600;">SIAP PACKING</span></td>
          <td>—</td>
          <td>—</td>
          <td><button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#A855F7;border-color:#C084FC;color:white;font-weight:700;" onclick="openPackingModal('${r.finishing_id}')"><i class="fas fa-box-open"></i> Start Packing</button></td>
        </tr>`;
    } else {
      const snCount = Array.isArray(r.sn_list) ? r.sn_list.length : 0;
      return `
        <tr>
          <td><strong style="color:#A855F7;">${escapeHtml(r.packing_no || '-')}</strong></td>
          <td><strong>${escapeHtml(r.request_no || '-')}</strong></td>
          <td>${escapeHtml(r.product_name || '-')}</td>
          <td>${escapeHtml(r.model || '-')}</td>
          <td style="text-align:center;">${snCount}</td>
          <td><span style="color:#22c55e;font-weight:600;">✓ ${escapeHtml(r.status)}</span></td>
          <td style="font-size:0.7rem;">${escapeHtml(r.packed_by || '-')}</td>
          <td style="font-size:0.7rem;">${r.packed_at ? formatDate(r.packed_at) : '-'}</td>
          <td><button class="btn-secondary" style="padding:4px 8px;font-size:0.7rem;" onclick="viewPackingDetail('${r.packing_id}')"><i class="fas fa-eye"></i></button></td>
        </tr>`;
    }
  }).join('');
}

async function openRequestFinishingModal() {
  showLoading(true);
  try {
    const { data, error } = await _supabase.from('pjt_tracking')
      .select('*').eq('request_type', 'marketing').eq('status', 'QC_PASS');
    if (error) throw error;
    cacheFinishingPickPool = data || [];

    const sel = document.getElementById('finishingRequestNoSelect');
    if (!sel) return;
    let html = `<option value="">-- Pilih Request --</option>`;
    cacheFinishingPickPool.forEach(t => {
      html += `<option value="${escapeHtml(t.request_no)}">${escapeHtml(t.request_no)} · ${escapeHtml(t.assigned_unit_no || '-')}</option>`;
    });
    sel.innerHTML = html;
    if (cacheFinishingPickPool.length === 0) {
      sel.innerHTML = `<option value="">-- Tidak ada request QC PASS --</option>`;
    }
    document.getElementById('finishingRequestInfo').innerHTML = `<div style="color:#64748B; grid-column:1/-1;">Pilih request di atas untuk melihat detail SN.</div>`;
    document.getElementById('finishingRequestNotes').value = '';
    document.getElementById('finishingRequestModal').style.display = 'flex';
  } catch (e) {
    console.error('openRequestFinishingModal error:', e);
    alert('Gagal load request QC PASS: ' + e.message);
  } finally { showLoading(false); }
}

function closeRequestFinishingModal() {
  document.getElementById('finishingRequestModal').style.display = 'none';
  cacheFinishingPickPool = [];
}

function onFinishingRequestSelectChange() {
  const reqNo = document.getElementById('finishingRequestNoSelect').value;
  const info = document.getElementById('finishingRequestInfo');
  if (!reqNo) { info.innerHTML = `<div style="color:#64748B; grid-column:1/-1;">Pilih request di atas untuk melihat detail SN.</div>`; return; }
  const t = cacheFinishingPickPool.find(x => x.request_no === reqNo);
  if (!t) return;

  const mkt = cachePjtMarketing.find(m => m.request_no === reqNo);
  info.innerHTML = `
    <div><span style="color:#94A3B8;">Request No:</span> <strong style="color:#FCD34D;">${escapeHtml(reqNo)}</strong></div>
    <div><span style="color:#94A3B8;">Customer:</span> <strong>${escapeHtml(mkt?.customer_name || '-')}</strong></div>
    <div><span style="color:#94A3B8;">Produk:</span> <strong>${escapeHtml(mkt?.product_name || '-')}</strong></div>
    <div><span style="color:#94A3B8;">Model:</span> <strong>${escapeHtml(mkt?.model || '-')}</strong></div>
    <div style="grid-column:1/-1;"><span style="color:#94A3B8;">SN Production:</span> <strong style="color:#6EE7B7;">${escapeHtml(t.assigned_unit_no || '-')}</strong></div>
    <div style="grid-column:1/-1;"><span style="color:#94A3B8;">SN Customer:</span> <strong>${escapeHtml(t.sn_customer || '-')}</strong></div>
  `;
}

async function submitFinishingRequest() {
  const reqNo = document.getElementById('finishingRequestNoSelect').value;
  const notes = document.getElementById('finishingRequestNotes').value.trim();
  if (!reqNo) { alert('Pilih request QC PASS dulu!'); return; }

  const t = cacheFinishingPickPool.find(x => x.request_no === reqNo);
  if (!t) { alert('Data request tidak ditemukan.'); return; }
  const mkt = cachePjtMarketing.find(m => m.request_no === reqNo);

  const snList = t.assigned_unit_no ? [{ sn: t.assigned_unit_no, product_name: mkt?.product_name || null, model: mkt?.model || null }] : [];

  if (!confirm(`Kirim request finishing ke Production?\n\nRequest: ${reqNo}\nSN: ${snList.map(s => s.sn).join(', ') || '-'}`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const { data: ins, error: e1 } = await _supabase.from('production_finishing_request').insert({
      finishing_no: null,
      request_no: reqNo,
      po_no: reqNo,
      qty: snList.length,
      sn_list: snList,
      status: 'PENDING',
      requested_by: getCurrentUserName(),
      requested_at: nowStr,
      notes: notes || null
    }).select().single();
    if (e1) throw e1;

    await _supabase.from('pjt_tracking').update({
      status: 'FINISHING_REQUESTED',
      updated_by: getCurrentUserName()
    }).eq('tracking_id', t.tracking_id);

    showMessage(`Request finishing ${ins.finishing_no} terkirim ke Production.`, true);
    closeRequestFinishingModal();
    await loadFinishingRequests();
    await loadPjtMarketing();
  } catch (e) {
    console.error('submitFinishingRequest error:', e);
    alert('Gagal kirim request finishing: ' + e.message);
  } finally { showLoading(false); }
}

async function cancelFinishingRequest(finishingId) {
  if (!confirm('Batalkan request finishing ini? Production tidak akan memproses.')) return;
  showLoading(true);
  try {
    const fin = cacheFinishingRequests.find(f => String(f.finishing_id) === String(finishingId));
    if (!fin) throw new Error('Request tidak ditemukan.');
    await _supabase.from('production_finishing_request').update({ status: 'CANCELLED', updated_at: new Date().toISOString() }).eq('finishing_id', finishingId);
    await _supabase.from('pjt_tracking').update({ status: 'QC_PASS', updated_by: getCurrentUserName() }).eq('request_no', fin.request_no).eq('status', 'FINISHING_REQUESTED');
    showMessage('Request finishing dibatalkan.', true);
    await loadFinishingRequests();
    await loadPjtMarketing();
  } catch (e) { alert('Gagal batal: ' + e.message); }
  finally { showLoading(false); }
}

function openVerifyFinishingModal(finishingId) {
  const f = cacheFinishingRequests.find(x => String(x.finishing_id) === String(finishingId));
  if (!f) { alert('Request tidak ditemukan.'); return; }
  currentPackingFinishing = f;

  document.getElementById('verifyFinishingNoLabel').textContent = f.finishing_no || '-';
  document.getElementById('verifyFinishingNotes').value = '';

  const snReq = (Array.isArray(f.sn_list) ? f.sn_list : []).map(s => s.sn || s);
  const snRep = (Array.isArray(f.reported_sn_list) ? f.reported_sn_list : []);
  const repMap = {};
  snRep.forEach(r => { repMap[r.sn || r] = r; });

  const tbody = document.getElementById('tableBodyVerifyFinishing');
  if (snReq.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted">Tidak ada SN di request ini.</td></tr>`;
  } else {
    tbody.innerHTML = snReq.map(sn => {
      const rep = repMap[sn];
      const found = !!rep;
      return `
        <tr>
          <td><strong style="color:#93C5FD;">${escapeHtml(sn)}</strong></td>
          <td>${found ? `<span style="color:#6EE7B7;">✓ DONE</span>` : `<span style="color:#FCA5A5;">✗ BELUM DILAPOR</span>`}</td>
          <td>${found ? `<strong style="color:#6EE7B7;">${escapeHtml(rep.sn || sn)}</strong>` : '—'}</td>
          <td style="font-size:0.7rem;">${found ? escapeHtml(rep.notes || '-') : '—'}</td>
        </tr>`;
    }).join('');
  }

  const allMatch = snReq.length > 0 && snReq.every(sn => repMap[sn]);
  const btn = document.getElementById('btnVerifyFinishing');
  if (btn) btn.disabled = !allMatch;
  document.getElementById('verifyFinishingModal').style.display = 'flex';
}

function closeVerifyFinishingModal() {
  document.getElementById('verifyFinishingModal').style.display = 'none';
  currentPackingFinishing = null;
}

async function submitVerifyFinishing() {
  if (!currentPackingFinishing) { alert('Data tidak lengkap.'); return; }
  const notes = document.getElementById('verifyFinishingNotes').value.trim();
  if (!confirm(`Verify finishing ${currentPackingFinishing.finishing_no}?\n\nStatus akan lanjut ke packing.`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    await _supabase.from('production_finishing_request').update({
      status: 'VERIFIED',
      notes: (currentPackingFinishing.notes ? currentPackingFinishing.notes + ' | ' : '') + `[VERIFIED ${nowStr}] ${notes || 'OK'}`,
      updated_at: nowStr
    }).eq('finishing_id', currentPackingFinishing.finishing_id);

    await _supabase.from('pjt_tracking').update({
      status: 'FINISHING_VERIFIED',
      updated_by: getCurrentUserName()
    }).eq('request_no', currentPackingFinishing.request_no).eq('request_type', 'marketing');

    showMessage(`Finishing ${currentPackingFinishing.finishing_no} verified. Lanjut ke packing.`, true);
    closeVerifyFinishingModal();
    await loadFinishingRequests();
    await loadPjtMarketing();
  } catch (e) {
    console.error('submitVerifyFinishing error:', e);
    alert('Gagal verify: ' + e.message);
  } finally { showLoading(false); }
}

async function openPackingModal(finishingId) {
  const f = cacheFinishingRequests.find(x => String(x.finishing_id) === String(finishingId));
  if (!f) { alert('Finishing request tidak ditemukan.'); return; }
  currentPackingFinishing = f;

  document.getElementById('packingModalTitle').textContent = f.finishing_no || '-';

  const mkt = cachePjtMarketing.find(m => m.request_no === f.request_no);
  const productName = mkt?.product_name || '';
  const model = mkt?.model || '';
  document.getElementById('packingModalInfo').innerHTML = `
    <div><span style="color:#94A3B8;">Request:</span> <strong style="color:#FCD34D;">${escapeHtml(f.request_no || '-')}</strong></div>
    <div><span style="color:#94A3B8;">Produk:</span> <strong>${escapeHtml(productName || '-')}</strong></div>
    <div><span style="color:#94A3B8;">Model:</span> <strong>${escapeHtml(model || '-')}</strong></div>
    <div><span style="color:#94A3B8;">Jumlah SN:</span> <strong style="color:#6EE7B7;">${(Array.isArray(f.sn_list) ? f.sn_list.length : 0)}</strong></div>
  `;

  showLoading(true);
  try {
    const { data: masters, error } = await _supabase.from('master_packing_checklist')
      .select('*').eq('status', 'Aktif').eq('product_name', productName);
    if (error) console.warn('master checklist error:', error);
    let template = masters || [];
    if (model) {
      const filtered = template.filter(m => !m.model || m.model === model);
      if (filtered.length > 0) template = filtered;
    }

    const snArr = (Array.isArray(f.sn_list) ? f.sn_list : []).map(s => ({ sn: s.sn || s, product_name: s.product_name || productName, model: s.model || model }));

    const existing = cachePackingRecords.find(p => String(p.finishing_id) === String(finishingId));
    let result = [];
    if (existing && Array.isArray(existing.checklist_result)) {
      result = existing.checklist_result;
    } else {
      result = snArr.map(snItem => ({
        sn: snItem.sn,
        items: template.map(t => ({
          item_name: t.item_name,
          item_description: t.item_description || '',
          category: t.category,
          qty_required: Number(t.qty_required || 1),
          qty_checked: 0,
          checked: false,
          notes: ''
        }))
      }));
    }

    currentPackingFinishing._template = template;
    currentPackingFinishing._result = result;
    renderPackingForm(snArr, result);
    updatePackingProgress();
    document.getElementById('packingModal').style.display = 'flex';
  } catch (e) {
    console.error('openPackingModal error:', e);
    alert('Gagal load packing checklist: ' + e.message);
  } finally { showLoading(false); }
}

function renderPackingForm(snArr, result) {
  const body = document.getElementById('packingModalBody');
  if (!body) return;

  if (!result || result.length === 0) {
    body.innerHTML = `<p style="color:#FCA5A5; text-align:center; padding:2rem;">Tidak ada SN untuk dipacking, atau master checklist kosong untuk produk ini.</p>`;
    return;
  }

  body.innerHTML = result.map((snGroup, idx) => `
    <div style="margin-bottom:1rem; background:rgba(15,23,42,0.5); border:1px solid #1E293B; border-radius:10px; padding:0.8rem;">
      <div style="font-weight:700; color:#C4B5FD; margin-bottom:0.5rem; font-size:0.85rem;">
        <i class="fas fa-barcode"></i> SN: <strong style="color:#FCD34D;">${escapeHtml(snGroup.sn)}</strong>
      </div>
      <div class="service-table-container" style="max-height:250px;">
        <table class="service-table">
          <thead>
            <tr><th style="width:40px; text-align:center;">✓</th><th>ITEM</th><th>KATEGORI</th><th style="text-align:center;">QTY REQ</th><th style="text-align:center; width:100px;">QTY CEK</th><th>CATATAN</th></tr>
          </thead>
          <tbody>
            ${snGroup.items.map((item, i) => `
              <tr>
                <td style="text-align:center;">
                  <input type="checkbox" ${item.checked ? 'checked' : ''} onchange="togglePackingItem(${idx}, ${i}, this.checked)" style="width:16px;height:16px;accent-color:#10B981;" />
                </td>
                <td>${escapeHtml(item.item_name)}</td>
                <td><span class="badge-status">${escapeHtml(item.category)}</span></td>
                <td style="text-align:center;color:#FCD34D;font-weight:600;">${item.qty_required}</td>
                <td style="text-align:center;">
                  <input type="number" min="0" value="${item.qty_checked}" onchange="setPackingQty(${idx}, ${i}, this.value)" style="width:100%;padding:3px 6px;font-size:0.75rem;text-align:center;background:#020617;border:1px solid #1E293B;border-radius:4px;" />
                </td>
                <td>
                  <input type="text" value="${escapeHtml(item.notes || '')}" onchange="setPackingNote(${idx}, ${i}, this.value)" style="width:100%;padding:3px 6px;font-size:0.7rem;background:#020617;border:1px solid #1E293B;border-radius:4px;" placeholder="catatan..." />
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `).join('');
}

function togglePackingItem(snIdx, itemIdx, checked) {
  if (!currentPackingFinishing?._result?.[snIdx]?.items?.[itemIdx]) return;
  const item = currentPackingFinishing._result[snIdx].items[itemIdx];
  item.checked = checked;
  if (checked && (item.qty_checked === 0 || item.qty_checked < item.qty_required)) {
    item.qty_checked = item.qty_required;
    renderPackingForm(currentPackingFinishing._result.map(g => ({ sn: g.sn })), currentPackingFinishing._result);
  }
  updatePackingProgress();
}

function setPackingQty(snIdx, itemIdx, val) {
  if (!currentPackingFinishing?._result?.[snIdx]?.items?.[itemIdx]) return;
  const item = currentPackingFinishing._result[snIdx].items[itemIdx];
  item.qty_checked = Number(val) || 0;
  item.checked = item.qty_checked >= item.qty_required;
  updatePackingProgress();
}

function setPackingNote(snIdx, itemIdx, val) {
  if (!currentPackingFinishing?._result?.[snIdx]?.items?.[itemIdx]) return;
  currentPackingFinishing._result[snIdx].items[itemIdx].notes = val || '';
}

function markAllPackingChecked() {
  if (!currentPackingFinishing?._result) return;
  currentPackingFinishing._result.forEach(g => {
    g.items.forEach(it => { it.checked = true; it.qty_checked = it.qty_required; });
  });
  renderPackingForm(currentPackingFinishing._result.map(g => ({ sn: g.sn })), currentPackingFinishing._result);
  updatePackingProgress();
}

function updatePackingProgress() {
  if (!currentPackingFinishing?._result) { const el = document.getElementById('packingProgress'); if (el) el.textContent = '0 / 0'; return; }
  let total = 0, done = 0;
  currentPackingFinishing._result.forEach(g => {
    g.items.forEach(it => { total++; if (it.checked) done++; });
  });
  const el = document.getElementById('packingProgress');
  if (el) {
    el.textContent = `${done} / ${total}`;
    el.style.color = done === total && total > 0 ? '#10B981' : '#FCD34D';
  }
}

function closePackingModal() {
  document.getElementById('packingModal').style.display = 'none';
  currentPackingFinishing = null;
}

async function submitPacking() {
  if (!currentPackingFinishing?._result) { alert('Data packing tidak lengkap.'); return; }
  const f = currentPackingFinishing;
  const totalItems = f._result.reduce((s, g) => s + g.items.length, 0);
  const checkedItems = f._result.reduce((s, g) => s + g.items.filter(i => i.checked).length, 0);
  if (checkedItems < totalItems) {
    if (!confirm(`${totalItems - checkedItems} item belum dicentang. Tetap simpan?`)) return;
  }

  const mkt = cachePjtMarketing.find(m => m.request_no === f.request_no);
  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const snList = (Array.isArray(f.sn_list) ? f.sn_list : []).map(s => ({ sn: s.sn || s, product_name: s.product_name || mkt?.product_name || null, model: s.model || mkt?.model || null }));

    const existing = cachePackingRecords.find(p => String(p.finishing_id) === String(f.finishing_id));
    const payload = {
      request_no: f.request_no,
      po_no: f.po_no,
      finishing_id: f.finishing_id,
      product_name: mkt?.product_name || null,
      model: mkt?.model || null,
      sn_list: snList,
      checklist_template: f._template || [],
      checklist_result: f._result,
      packed_by: getCurrentUserName(),
      packed_at: nowStr,
      status: 'PACKED',
      updated_at: nowStr
    };

    if (existing) {
      await _supabase.from('packing_record').update(payload).eq('packing_id', existing.packing_id);
    } else {
      payload.packing_no = null;
      payload.created_by = getCurrentUserName();
      const { error } = await _supabase.from('packing_record').insert(payload);
      if (error) throw error;
    }

    await _supabase.from('production_finishing_request').update({ status: 'PACKED', updated_at: nowStr }).eq('finishing_id', f.finishing_id);
    await _supabase.from('pjt_tracking').update({ status: 'READY_TO_SHIP', updated_by: getCurrentUserName() }).eq('request_no', f.request_no).eq('request_type', 'marketing');

    showMessage(`Packing ${f.finishing_no} tersimpan. Status READY TO SHIP.`, true);
    closePackingModal();
    await loadFinishingRequests();
    await loadPjtMarketing();
  } catch (e) {
    console.error('submitPacking error:', e);
    alert('Gagal simpan packing: ' + e.message);
  } finally { showLoading(false); }
}

function viewPackingDetail(packingId) {
  const p = cachePackingRecords.find(x => String(x.packing_id) === String(packingId));
  if (!p) { alert('Packing record tidak ditemukan.'); return; }
  const snCount = Array.isArray(p.sn_list) ? p.sn_list.length : 0;
  let totalItems = 0, doneItems = 0;
  (p.checklist_result || []).forEach(g => { (g.items || []).forEach(i => { totalItems++; if (i.checked) doneItems++; }); });

  alert(`Packing ${p.packing_no}\n\nRequest: ${p.request_no}\nProduk: ${p.product_name || '-'}\nModel: ${p.model || '-'}\nSN: ${snCount} unit\nChecklist: ${doneItems}/${totalItems} item ✓\nPacked by: ${p.packed_by || '-'}\nStatus: ${p.status}`);
}

// ═══════════════════════════════════════════════════════════════
// SHIPPING MANIFEST
// ═══════════════════════════════════════════════════════════════
async function loadShippingManifests() {
  showLoading(true);
  try {
    const [manRes, trackRes] = await Promise.all([
      _supabase.from('shipping_manifest').select('*').order('created_at', { ascending: false }),
      _supabase.from('pjt_tracking').select('*').eq('request_type', 'marketing').eq('status', 'READY_TO_SHIP')
    ]);
    if (manRes.error) {
      if (String(manRes.error.message || '').includes('does not exist')) { cacheShippingManifests = []; }
      else throw manRes.error;
    } else {
      cacheShippingManifests = manRes.data || [];
    }
    cacheFinishingPickPool = trackRes.data || [];

    const pending = cacheFinishingPickPool.length;
    const pickedUp = cacheShippingManifests.filter(m => m.status === 'PICKED_UP' || m.status === 'IN_TRANSIT' || m.status === 'DELIVERED').length;
    const el1 = document.getElementById('manifestStatPending'); if (el1) el1.textContent = pending;
    const el2 = document.getElementById('manifestStatPickedUp'); if (el2) el2.textContent = pickedUp;

    renderShippingManifestTable();
  } catch (e) {
    console.error('loadShippingManifests error:', e);
    const tb = document.getElementById('tableBodyShippingManifest');
    if (tb) tb.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderShippingManifestTable() {
  const tbody = document.getElementById('tableBodyShippingManifest');
  if (!tbody) return;
  if (cacheShippingManifests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada manifest pengiriman.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheShippingManifests.map(m => {
    let statusBadge = `<span class="badge-status">${escapeHtml(m.status)}</span>`;
    if (m.status === 'PENDING') statusBadge = `<span style="color:#F59E0B;font-weight:600;">PENDING</span>`;
    else if (m.status === 'PICKED_UP') statusBadge = `<span style="color:#10B981;font-weight:600;">PICKED UP</span>`;
    else if (m.status === 'IN_TRANSIT') statusBadge = `<span style="color:#93C5FD;font-weight:600;">IN TRANSIT</span>`;
    else if (m.status === 'DELIVERED') statusBadge = `<span style="color:#22c55e;font-weight:600;">DELIVERED</span>`;
    return `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(m.manifest_no || '-')}</strong></td>
        <td><strong>${escapeHtml(m.request_no || '-')}</strong></td>
        <td>${escapeHtml(m.jenis_pengiriman || '-')}</td>
        <td style="font-size:0.7rem;max-width:200px;white-space:normal;">${escapeHtml(m.alamat_pengiriman || '-')}</td>
        <td>${escapeHtml(m.nama_kurir || '-')}</td>
        <td>${escapeHtml(m.telp_kurir || '-')}</td>
        <td>${escapeHtml(m.no_armada || '-')}</td>
        <td style="font-size:0.7rem;">${m.tanggal_kirim ? formatDate(m.tanggal_kirim) : '-'}</td>
        <td>${statusBadge}</td>
        <td><button class="btn-secondary" style="padding:4px 8px;font-size:0.7rem;" onclick="editShippingManifest('${m.manifest_id}')"><i class="fas fa-edit"></i></button></td>
      </tr>`;
  }).join('');
}

async function openShippingManifestModal(manifestId) {
  document.getElementById('manifestMode').value = manifestId ? 'edit' : 'new';
  document.getElementById('manifestRequestNoSelect').innerHTML = `<option value="">-- Memuat... --</option>`;

  showLoading(true);
  try {
    const { data, error } = await _supabase.from('pjt_tracking')
      .select('*').eq('request_type', 'marketing').eq('status', 'READY_TO_SHIP');
    if (error) throw error;
    cacheFinishingPickPool = data || [];

    const sel = document.getElementById('manifestRequestNoSelect');
    let html = `<option value="">-- Pilih Request --</option>`;
    cacheFinishingPickPool.forEach(t => {
      html += `<option value="${escapeHtml(t.request_no)}">${escapeHtml(t.request_no)}</option>`;
    });
    sel.innerHTML = html;

    if (manifestId) {
      const m = cacheShippingManifests.find(x => String(x.manifest_id) === String(manifestId));
      if (m) {
        sel.value = m.request_no || '';
        document.getElementById('manifestJenisPengiriman').value = m.jenis_pengiriman || '';
        document.getElementById('manifestTanggalKirim').value = m.tanggal_kirim ? m.tanggal_kirim.split('T')[0] : new Date().toISOString().split('T')[0];
        document.getElementById('manifestAlamat').value = m.alamat_pengiriman || '';
        document.getElementById('manifestNamaKurir').value = m.nama_kurir || '';
        document.getElementById('manifestTelpKurir').value = m.telp_kurir || '';
        document.getElementById('manifestNoArmada').value = m.no_armada || '';
        document.getElementById('manifestStatus').value = m.status || 'PICKED_UP';
        document.getElementById('manifestNotes').value = m.notes || '';
      }
    } else {
      document.getElementById('manifestJenisPengiriman').value = '';
      document.getElementById('manifestTanggalKirim').value = new Date().toISOString().split('T')[0];
      document.getElementById('manifestAlamat').value = '';
      document.getElementById('manifestNamaKurir').value = '';
      document.getElementById('manifestTelpKurir').value = '';
      document.getElementById('manifestNoArmada').value = '';
      document.getElementById('manifestStatus').value = 'PICKED_UP';
      document.getElementById('manifestNotes').value = '';
    }

    document.getElementById('shippingManifestModal').style.display = 'flex';
  } catch (e) {
    console.error('openShippingManifestModal error:', e);
    alert('Gagal load request: ' + e.message);
  } finally { showLoading(false); }
}

function closeShippingManifestModal() {
  document.getElementById('shippingManifestModal').style.display = 'none';
}

function onManifestRequestSelectChange() { /* noop */ }

function editShippingManifest(manifestId) {
  openShippingManifestModal(manifestId);
}

async function submitShippingManifest() {
  const mode = document.getElementById('manifestMode').value;
  const reqNo = document.getElementById('manifestRequestNoSelect').value;
  const jenis = document.getElementById('manifestJenisPengiriman').value;
  const tgl = document.getElementById('manifestTanggalKirim').value;
  const alamat = document.getElementById('manifestAlamat').value.trim();
  const kurir = document.getElementById('manifestNamaKurir').value.trim();
  const telp = document.getElementById('manifestTelpKurir').value.trim();
  const armada = document.getElementById('manifestNoArmada').value.trim();
  const status = document.getElementById('manifestStatus').value;
  const notes = document.getElementById('manifestNotes').value.trim();

  if (!reqNo) { alert('Pilih request dulu!'); return; }
  if (!jenis) { alert('Jenis pengiriman wajib diisi!'); return; }
  if (!tgl) { alert('Tanggal kirim wajib diisi!'); return; }
  if (!alamat) { alert('Alamat wajib diisi!'); return; }

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const payload = {
      request_no: reqNo,
      po_no: reqNo,
      jenis_pengiriman: jenis,
      alamat_pengiriman: alamat,
      nama_kurir: kurir || null,
      telp_kurir: telp || null,
      no_armada: armada || null,
      tanggal_kirim: new Date(tgl + 'T00:00:00').toISOString(),
      status: status,
      notes: notes || null,
      updated_at: nowStr
    };

    if (mode === 'edit') {
      const existing = cacheShippingManifests.find(m => m.request_no === reqNo);
      if (existing) {
        const { error } = await _supabase.from('shipping_manifest').update(payload).eq('manifest_id', existing.manifest_id);
        if (error) throw error;
      } else {
        payload.manifest_no = null;
        payload.created_by = getCurrentUserName();
        const { error } = await _supabase.from('shipping_manifest').insert(payload);
        if (error) throw error;
      }
    } else {
      payload.manifest_no = null;
      payload.created_by = getCurrentUserName();
      const { error } = await _supabase.from('shipping_manifest').insert(payload);
      if (error) throw error;
    }

    if (['PICKED_UP', 'IN_TRANSIT', 'DELIVERED'].includes(status)) {
      await _supabase.from('pjt_tracking').update({
        status: 'SHIPPED', shipped_at: nowStr, updated_by: getCurrentUserName()
      }).eq('request_no', reqNo).eq('request_type', 'marketing');
    }

    showMessage(`Manifest untuk ${reqNo} tersimpan.`, true);
    closeShippingManifestModal();
    await loadShippingManifests();
    await loadPjtMarketing();
  } catch (e) {
    console.error('submitShippingManifest error:', e);
    alert('Gagal simpan manifest: ' + e.message);
  } finally { showLoading(false); }
}

// ================================================================
// MARKETING (PJT)
// ================================================================
async function loadPjtMarketing() {
  showLoading(true);
  try {
    const { data: mktData, error: e1 } = await _supabase.from('marketing_purchase_request').select('*').order('created_at', { ascending: false });
    if (e1) throw e1;
    cachePjtMarketing = mktData || [];

    const { data: trackData, error: e2 } = await _supabase.from('pjt_tracking').select('*').eq('request_type', 'marketing');
    if (e2) throw e2;
    cachePjtMarketingTracking = trackData || [];

    const existingNos = new Set(cachePjtMarketingTracking.map(t => t.request_no));
    const missing = cachePjtMarketing.filter(m => !existingNos.has(m.request_no));
    if (missing.length > 0) {
      const rows = missing.map(m => ({ request_type: 'marketing', request_no: m.request_no, status: 'PENDING', updated_by: getCurrentUserName() }));
      const ins = await _supabase.from('pjt_tracking').insert(rows);
      if (!ins.error) { await loadPjtMarketing(); return; }
    }
    renderPjtMarketingTable();
  } catch (e) {
    console.error('loadPjtMarketing error:', e);
    const tb = document.getElementById('tableBodyPjtMarketing');
    if (tb) tb.innerHTML = `<tr><td colspan="8" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderPjtMarketingTable() {
  const tbody = document.getElementById('tableBodyPjtMarketing');
  if (!tbody) return;
  const cnt = (s) => cachePjtMarketingTracking.filter(t => t.status === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('mktStatPending', cnt('PENDING') + cnt('STOK_DICEK'));
  setTxt('mktStatQc', cnt('QC_REQUESTED'));
  const finishingStat = cnt('FINISHING_REQUESTED') + cnt('FINISHING_DONE') + cnt('FINISHING_VERIFIED');
  setTxt('mktStatFinishing', finishingStat);
  setTxt('mktStatPacking', cnt('PACKED'));
  setTxt('mktStatReady', cnt('READY_TO_SHIP'));
  setTxt('mktStatShipped', cachePjtMarketingTracking.filter(t => ['SHIPPED','COMPLETED'].includes(t.status)).length);

  if (cachePjtMarketing.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada request pembelian dari PJT.</td></tr>`;
    return;
  }
  tbody.innerHTML = '';
  cachePjtMarketing.forEach(m => {
    const tracking = cachePjtMarketingTracking.find(t => t.request_no === m.request_no);
    const status = tracking ? tracking.status : 'PENDING';
    const assignedSn = tracking ? tracking.assigned_unit_no : null;
    const snCustomer = tracking ? tracking.sn_customer : null;

    let statusBadge;
    if (status === 'PENDING') statusBadge = `<span style="color:#F59E0B;font-weight:600;">PENDING</span>`;
    else if (status === 'STOK_DICEK') statusBadge = `<span style="color:#93C5FD;font-weight:600;">STOK DICEK</span>`;
    else if (status === 'QC_REQUESTED') statusBadge = `<span style="color:#6366F1;font-weight:600;">QC PROCESS</span>`;
    else if (status === 'QC_PASS') statusBadge = `<span style="color:#10B981;font-weight:600;">QC PASS</span>`;
    else if (status === 'QC_FAIL') statusBadge = `<span style="color:#EF4444;font-weight:600;">QC FAIL</span>`;
    else if (status === 'FINISHING_REQUESTED') statusBadge = `<span style="color:#FCD34D;font-weight:600;">⏳ FINISHING</span>`;
    else if (status === 'FINISHING_DONE') statusBadge = `<span style="color:#93C5FD;font-weight:600;">✓ FINISHING DONE</span>`;
    else if (status === 'FINISHING_VERIFIED') statusBadge = `<span style="color:#A855F7;font-weight:600;">✓ SIAP PACKING</span>`;
    else if (status === 'PACKED') statusBadge = `<span style="color:#A855F7;font-weight:600;">📦 PACKED</span>`;
    else if (status === 'READY_TO_SHIP') statusBadge = `<span style="color:#10B981;font-weight:600;">READY SHIP</span>`;
    else if (status === 'SHIPPED') statusBadge = `<span style="color:#22c55e;font-weight:600;">SHIPPED</span>`;
    else if (status === 'COMPLETED') statusBadge = `<span style="color:#94A3B8;font-weight:600;">COMPLETED</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(status)}</span>`;

    let aksiHtml = '';
    if (status === 'PENDING') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;" onclick="openPilihFgModal('${escapeHtml(m.request_no)}')">Cek Stok</button>`;
    else if (status === 'QC_REQUESTED') aksiHtml = `<span style="color:#94A3B8;font-size:0.7rem;font-style:italic;">Menunggu QC…</span>`;
    else if (status === 'QC_PASS') aksiHtml = `
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        <button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#F59E0B;border-color:#FCD34D;color:white;" onclick="openCsvSnModal('${escapeHtml(m.request_no)}')">Input SN CSV</button>
        <button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#A855F7;border-color:#C084FC;color:white;font-weight:700;" onclick="openRequestFinishingModal()"><i class="fas fa-paper-plane"></i> Request Finishing</button>
      </div>`;
    else if (status === 'FINISHING_REQUESTED') aksiHtml = `<span style="color:#94A3B8;font-size:0.7rem;font-style:italic;">⏳ Menunggu Production</span>`;
    else if (status === 'FINISHING_DONE') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="switchPoSub('finishing');switchFinishingSub('report')">Verify Finishing</button>`;
    else if (status === 'FINISHING_VERIFIED') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#A855F7;border-color:#C084FC;color:white;" onclick="switchPoSub('finishing');switchFinishingSub('packing')">Packing</button>`;
    else if (status === 'PACKED' || status === 'READY_TO_SHIP') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="openShippingManifestModal()">Buat Manifest</button>`;
    else if (status === 'SHIPPED') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#3B82F6;border-color:#2563EB;color:white;" onclick="confirmCompletedMarketing('${escapeHtml(m.request_no)}')">Selesai</button>`;
    else if (status === 'QC_FAIL') aksiHtml = `<span style="color:#FCA5A5;font-size:0.7rem;">Unit gagal QC</span>`;
    else aksiHtml = `<span style="color:#64748B;font-size:0.7rem;">—</span>`;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(m.request_no)}</strong></td>
      <td>${m.request_date || '-'}</td>
      <td>${escapeHtml(m.customer_name || '-')}</td>
      <td>${escapeHtml(m.product_name || '-')}<br><small style="color:#94A3B8;">${escapeHtml(m.model || '')}</small></td>
      <td>${m.qty || 1} ${escapeHtml(m.unit || 'UNIT')}</td>
      <td>${statusBadge}</td>
      <td>${snCustomer ? `<strong style="color:#FCD34D;">${escapeHtml(snCustomer)}</strong>` : (assignedSn ? `<small style="color:#94A3B8;">${escapeHtml(assignedSn)}</small>` : '-')}</td>
      <td>${aksiHtml}</td>`;
    tbody.appendChild(tr);
  });
}

async function openPilihFgModal(requestNo) {
  const mkt = cachePjtMarketing.find(m => m.request_no === requestNo);
  if (!mkt) { alert('Request tidak ditemukan'); return; }
  document.getElementById('pilihFgReqNo').textContent = requestNo;
  document.getElementById('pilihFgRequestNo').value = requestNo;

  showLoading(true);
  try {
    const { data, error } = await _supabase.from('production_finish_good').select('*').eq('status', 'RECEIVED').order('created_at', { ascending: true });
    if (error) throw error;
    const filtered = (data || []).filter(fg => {
      const pOk = !mkt.product_name || String(fg.product_name || '').toUpperCase() === String(mkt.product_name).toUpperCase();
      const mOk = !mkt.model || String(fg.model || '').toUpperCase() === String(mkt.model).toUpperCase();
      return pOk && mOk;
    });
    cacheFgAvailable = filtered;
    renderPilihFgTable();
  } catch (e) {
    console.error('openPilihFgModal error:', e);
    document.getElementById('tableBodyPilihFg').innerHTML = `<tr><td colspan="5" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
  document.getElementById('pilihFgModal').style.display = 'flex';
}

function renderPilihFgTable() {
  const tbody = document.getElementById('tableBodyPilihFg');
  if (!cacheFgAvailable.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Tidak ada unit FG yang cocok & tersedia.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheFgAvailable.map(fg => `
    <tr>
      <td style="text-align:center;"><input type="radio" name="pilihFgRadio" value="${fg.finish_good_id}" /></td>
      <td><strong style="color:#6EE7B7;">${escapeHtml(fg.sn_produksi || '-')}</strong></td>
      <td>${escapeHtml(fg.product_name || '-')}</td>
      <td>${escapeHtml(fg.model || '-')}</td>
      <td>${escapeHtml(fg.location || '-')}</td>
    </tr>`).join('');
}

function closePilihFgModal() { document.getElementById('pilihFgModal').style.display = 'none'; }

async function confirmPilihFg() {
  const requestNo = document.getElementById('pilihFgRequestNo').value;
  const selected = document.querySelector('input[name="pilihFgRadio"]:checked');
  if (!selected) { alert('Pilih 1 unit FG dulu!'); return; }
  const fgId = selected.value;
  const fg = cacheFgAvailable.find(f => String(f.finish_good_id) === String(fgId));
  if (!fg) { alert('Unit tidak ditemukan'); return; }
  if (!confirm(`Kirim unit ${fg.sn_produksi} ke Request QC untuk request ${requestNo}?`)) return;

  showLoading(true);
  try {
    const qcPayload = {
      source: 'marketing', req_id: null, sn_id: requestNo,
      sn_produksi: fg.sn_produksi || null, sn_customer: null,
      manufacturer: fg.manufacturer_name || null,
      product: fg.product_name || null, product_type: fg.model || null,
      qc_count: 1, requester_divisi: 'Inventory', requester_name: getCurrentUserName(),
      priority: 'normal', description: `QC request dari Marketing — ${requestNo}`,
      status: 'pending', request_date: new Date().toISOString()
    };
    const { data: qcIns, error: e1 } = await _supabase.from('qc_requests').insert(qcPayload).select().single();
    if (e1) throw e1;
    const { error: e2 } = await _supabase.from('pjt_tracking').update({
      status: 'QC_REQUESTED', assigned_unit_no: fg.sn_produksi || fg.sn_id || null,
      qc_request_id: qcIns.id, updated_by: getCurrentUserName()
    }).eq('request_type', 'marketing').eq('request_no', requestNo);
    if (e2) throw e2;
    showMessage(`Unit ${fg.sn_produksi} dikirim ke Request QC.`, true);
    closePilihFgModal();
    await loadPjtMarketing();
  } catch (e) { console.error('confirmPilihFg error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function openCsvSnModal(requestNo) {
  document.getElementById('csvSnModal').style.display = 'flex';
  document.getElementById('csvSnPreview').style.display = 'none';
  document.getElementById('csvSnPreview').innerHTML = '';
  document.getElementById('csvSnFile').value = '';
  currentCsvFile = null;
  document.getElementById('csvSnModal').dataset.focusReq = requestNo || '';
}

function closeCsvSnModal() { document.getElementById('csvSnModal').style.display = 'none'; }

function setupPjtCsvListener() {
  document.addEventListener('change', (ev) => {
    if (ev.target && ev.target.id === 'csvSnFile') {
      const file = ev.target.files[0];
      if (!file) return;
      currentCsvFile = file;
      const reader = new FileReader();
      reader.onload = (e) => {
        const lines = e.target.result.split(/\r\n|\n/).filter(l => l.trim() !== '');
        const previewBox = document.getElementById('csvSnPreview');
        if (lines.length === 0) { previewBox.textContent = 'File kosong'; previewBox.style.display = 'block'; return; }
        const dataLines = /PRB\//i.test(lines[0]) ? lines : lines.slice(1);
        previewBox.innerHTML = `<strong style="color:#6EE7B7;">Preview (${dataLines.length} baris):</strong><br>` +
          dataLines.slice(0, 15).map(l => `<div style="font-family:monospace; padding:2px 0;">${escapeHtml(l)}</div>`).join('') +
          (dataLines.length > 15 ? `<div style="color:#64748B;">... +${dataLines.length - 15} baris lain</div>` : '');
        previewBox.style.display = 'block';
      };
      reader.readAsText(file);
    }
  });
}

async function processCsvSn() {
  if (!currentCsvFile) { alert('Pilih file CSV dulu!'); return; }
  const text = await currentCsvFile.text();
  const lines = text.split(/\r\n|\n/).filter(l => l.trim() !== '');
  if (lines.length === 0) { alert('File kosong'); return; }

  const dataLines = /PRB\//i.test(lines[0]) ? lines : lines.slice(1);
  const parsed = [];
  for (const line of dataLines) {
    const delim = line.includes(';') ? ';' : ',';
    const parts = line.split(delim).map(p => p.trim().replace(/^"|"$/g, ''));
    if (parts.length < 2) continue;
    const [requestNo, snCustomer] = parts;
    if (!requestNo || !snCustomer) continue;
    parsed.push({ request_no: requestNo, sn_customer: snCustomer });
  }
  if (parsed.length === 0) { alert('Tidak ada baris valid.'); return; }
  if (!confirm(`Proses ${parsed.length} baris CSV?`)) return;

  showLoading(true);
  let okCount = 0, failCount = 0, failDetails = [];
  try {
    for (const row of parsed) {
      const tracking = cachePjtMarketingTracking.find(t => t.request_no === row.request_no && t.status === 'QC_PASS');
      if (!tracking) { failCount++; failDetails.push(`${row.request_no}: belum QC PASS`); continue; }
      if (tracking.qc_request_id) {
        await _supabase.from('qc_requests').update({ sn_customer: row.sn_customer }).eq('id', tracking.qc_request_id);
      }
      const { error } = await _supabase.from('pjt_tracking').update({
        sn_customer: row.sn_customer, status: 'READY_TO_SHIP', updated_by: getCurrentUserName()
      }).eq('tracking_id', tracking.tracking_id);
      if (error) { failCount++; failDetails.push(`${row.request_no}: ${error.message}`); }
      else okCount++;
    }
    let msg = `CSV selesai: ${okCount} sukses, ${failCount} gagal.`;
    if (failDetails.length > 0) msg += `\n\nDetail gagal:\n` + failDetails.slice(0, 5).join('\n');
    alert(msg);
    closeCsvSnModal();
    await loadPjtMarketing();
  } catch (e) { console.error('processCsvSn error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function confirmShipMarketing(requestNo) {
  const mkt = cachePjtMarketing.find(m => m.request_no === requestNo);
  const tracking = cachePjtMarketingTracking.find(t => t.request_no === requestNo);
  if (!mkt || !tracking) { alert('Data tidak ditemukan'); return; }
  const resi = prompt('Masukkan No Resi / Info Pengiriman:', '');
  if (resi === null) return;
  if (!confirm(`Konfirmasi kirim ${requestNo}?\n\nStok FG + L1 akan otomatis berkurang.`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const outPayload = {
      transaction_id: 'OUT-MKT-' + Date.now().toString().slice(-6),
      transaction_date: nowStr,
      manufacturer_name: mkt.manufacturer_name || 'NAB',
      category: 'FINISH GOOD', list_category: 'FINISHED GOODS',
      item_code: `FG-${(mkt.product_name || 'PRODUCT').replace(/\s+/g, '_').toUpperCase()}`,
      item_name: mkt.model ? `${mkt.product_name} - ${mkt.model}` : (mkt.product_name || 'Product'),
      qty_out: 1, unit: 'UNIT', sn: tracking.assigned_unit_no || '-',
      harga: mkt.harga || 0, pajak: mkt.pajak || 0, total_harga: mkt.total_harga || 0,
      destination_type: 'Penjualan', reference_no: requestNo,
      notes: `Kirim Marketing — ${requestNo} | Resi: ${resi || '-'} | SN Customer: ${tracking.sn_customer || '-'}`,
      created_by: getCurrentUserName(), created_date: nowStr,
      product_name: mkt.product_name || null, model: mkt.model || null,
      source_of_out: 'marketing', linked_fg_sn: tracking.assigned_unit_no || null
    };
    const { error: e1 } = await _supabase.from('inventory_out').insert([outPayload]);
    if (e1) console.warn('inventory_out error:', e1);
    const { error: e2 } = await _supabase.from('pjt_tracking').update({
      status: 'SHIPPED', shipped_at: nowStr, notes: `Resi/Pickup: ${resi || '-'}`, updated_by: getCurrentUserName()
    }).eq('tracking_id', tracking.tracking_id);
    if (e2) throw e2;

    if (tracking.assigned_unit_no) {
      const { data: fgRow } = await _supabase.from('production_finish_good')
        .select('finish_good_id').eq('sn_produksi', tracking.assigned_unit_no).maybeSingle();
      if (fgRow) {
        await _supabase.from('production_finish_good').update({
          status: 'SHIPPED',
          notes: `[SHIPPED ${nowStr}] Marketing ${requestNo}`
        }).eq('finish_good_id', fgRow.finish_good_id);
      }
    }

    showMessage(`${requestNo} sudah dikirim. Stok FG + L1 berkurang otomatis.`, true);
    await Promise.all([fetchInventoryOut(), fetchInventoryFinishGood(), triggerRecalculateTotalStock(), fetchTotalStock()]);
    renderInventoryOutTable();
    renderTotalStockTable();
    populateTotalStockFilters();
    await loadPjtMarketing();
  } catch (e) { console.error('confirmShipMarketing error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function confirmCompletedMarketing(requestNo) {
  const tracking = cachePjtMarketingTracking.find(t => t.request_no === requestNo);
  if (!tracking) return;
  if (!confirm(`Konfirmasi ${requestNo} sudah diterima customer?`)) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('pjt_tracking').update({
      status: 'COMPLETED', completed_at: new Date().toISOString(), updated_by: getCurrentUserName()
    }).eq('tracking_id', tracking.tracking_id);
    if (error) throw error;
    await _supabase.from('marketing_purchase_request').update({ status: 'COMPLETED' }).eq('request_no', requestNo);
    showMessage(`${requestNo} selesai.`, true);
    await loadPjtMarketing();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// DEMO — List Peminjaman (Marketing PJT demo flow)
// ================================================================
async function loadPjtDemo() {
  showLoading(true);
  try {
    const [demoRes, trackRes, unitRes] = await Promise.all([
      _supabase.from('demo_request').select('*').order('created_at', { ascending: false }),
      _supabase.from('pjt_tracking').select('*').eq('request_type', 'demo'),
      _supabase.from('demo_unit').select('*').order('demo_no', { ascending: true })
    ]);
    if (demoRes.error) throw demoRes.error;
    cachePjtDemo = demoRes.data || [];
    cachePjtDemoTracking = trackRes.data || [];
    cacheDemoUnits = unitRes.data || [];

    const existingNos = new Set(cachePjtDemoTracking.map(t => t.request_no));
    const missing = cachePjtDemo.filter(d => !existingNos.has(d.demo_no));
    if (missing.length > 0) {
      const rows = missing.map(m => ({ request_type: 'demo', request_no: m.demo_no, status: 'PENDING', updated_by: getCurrentUserName() }));
      const ins = await _supabase.from('pjt_tracking').insert(rows);
      if (!ins.error) { await loadPjtDemo(); return; }
    }
    renderPjtDemoTable();
  } catch (e) {
    console.error('loadPjtDemo error:', e);
    const tb = document.getElementById('tableBodyPjtDemo');
    if (tb) tb.innerHTML = `<tr><td colspan="8" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally { showLoading(false); }
}

function renderPjtDemoTable() {
  const tbody = document.getElementById('tableBodyPjtDemo');
  if (!tbody) return;
  const cnt = (s) => cachePjtDemoTracking.filter(t => t.status === s).length;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('demoStatPending', cnt('PENDING') + cnt('STOK_DICEK'));
  setTxt('demoStatQc', cnt('QC_REQUESTED'));
  setTxt('demoStatReady', cnt('READY_TO_SHIP'));
  setTxt('demoStatShipped', cnt('SHIPPED') + cnt('COMPLETED'));
  setTxt('demoStatReturned', cnt('RETURNED'));

  if (cachePjtDemo.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada request demo.</td></tr>`;
    return;
  }
  tbody.innerHTML = '';
  cachePjtDemo.forEach(d => {
    const tracking = cachePjtDemoTracking.find(t => t.request_no === d.demo_no);
    const status = tracking ? tracking.status : 'PENDING';
    const assignedUnit = tracking ? tracking.assigned_unit_no : null;

    let statusBadge;
    if (status === 'PENDING') statusBadge = `<span style="color:#F59E0B;font-weight:600;">PENDING</span>`;
    else if (status === 'STOK_DICEK') statusBadge = `<span style="color:#93C5FD;font-weight:600;">UNIT DICEK</span>`;
    else if (status === 'QC_REQUESTED') statusBadge = `<span style="color:#6366F1;font-weight:600;">QC PROCESS</span>`;
    else if (status === 'QC_PASS') statusBadge = `<span style="color:#10B981;font-weight:600;">QC PASS</span>`;
    else if (status === 'QC_FAIL') statusBadge = `<span style="color:#EF4444;font-weight:600;">QC FAIL</span>`;
    else if (status === 'READY_TO_SHIP') statusBadge = `<span style="color:#10B981;font-weight:600;">READY SHIP</span>`;
    else if (status === 'SHIPPED') statusBadge = `<span style="color:#22c55e;font-weight:600;">SHIPPED</span>`;
    else if (status === 'COMPLETED') statusBadge = `<span style="color:#94A3B8;font-weight:600;">COMPLETED</span>`;
    else if (status === 'RETURNED') statusBadge = `<span style="color:#6EE7B7;font-weight:600;">RETURNED</span>`;
    else statusBadge = `<span class="badge-status">${escapeHtml(status)}</span>`;

    let aksiHtml = '';
    if (status === 'PENDING') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;" onclick="openPilihDemoModal('${escapeHtml(d.demo_no)}')">Cek Unit</button>`;
    else if (status === 'QC_REQUESTED') aksiHtml = `<span style="color:#94A3B8;font-size:0.7rem;font-style:italic;">Menunggu QC…</span>`;
    else if (status === 'QC_PASS' || status === 'READY_TO_SHIP') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#059669;border-color:#10B981;color:white;" onclick="confirmShipDemo('${escapeHtml(d.demo_no)}')">Sudah Dikirim</button>`;
    else if (status === 'SHIPPED') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#3B82F6;border-color:#2563EB;color:white;" onclick="confirmCompletedDemo('${escapeHtml(d.demo_no)}')">Selesai</button>`;
    else if (status === 'COMPLETED') aksiHtml = `<button class="btn-secondary" style="padding:5px 10px;font-size:0.7rem;background:#10B981;border-color:#6EE7B7;color:white;" onclick="confirmReturnDemo('${escapeHtml(d.demo_no)}')">Terima Kembali</button>`;
    else aksiHtml = `<span style="color:#64748B;font-size:0.7rem;">—</span>`;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong style="color:#FCD34D;">${escapeHtml(d.demo_no)}</strong></td>
      <td>${d.demo_date || '-'}</td>
      <td>${escapeHtml(d.customer_name || '-')}</td>
      <td>${escapeHtml(d.product_name || '-')}<br><small style="color:#94A3B8;">${escapeHtml(d.model || '')}</small></td>
      <td>${d.qty || 1} ${escapeHtml(d.unit || 'UNIT')}</td>
      <td>${assignedUnit ? `<strong style="color:#93C5FD;">${escapeHtml(assignedUnit)}</strong>` : '-'}</td>
      <td>${statusBadge}</td>
      <td>${aksiHtml}</td>`;
    tbody.appendChild(tr);
  });
}

async function openPilihDemoModal(demoNo) {
  const demo = cachePjtDemo.find(d => d.demo_no === demoNo);
  if (!demo) { alert('Request demo tidak ditemukan'); return; }
  document.getElementById('pilihDemoNo').textContent = demoNo;
  document.getElementById('pilihDemoRequestNo').value = demoNo;

  const available = cacheDemoUnits.filter(u => {
    if (u.status !== 'AVAILABLE') return false;
    const pOk = !demo.product_name || String(u.product_name || '').toUpperCase() === String(demo.product_name).toUpperCase();
    const mOk = !demo.model || String(u.model || '').toUpperCase() === String(demo.model).toUpperCase();
    return pOk && mOk;
  });

  const tbody = document.getElementById('tableBodyPilihDemo');
  if (!available.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Tidak ada unit demo AVAILABLE yang cocok.</td></tr>`;
  } else {
    tbody.innerHTML = available.map(u => `
      <tr>
        <td style="text-align:center;"><input type="radio" name="pilihDemoRadio" value="${u.demo_unit_id}" /></td>
        <td><strong style="color:#A855F7;">${escapeHtml(u.demo_no)}</strong></td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(u.sn_demo)}</strong></td>
        <td>${escapeHtml(u.product_name || '-')}</td>
        <td>${escapeHtml(u.model || '-')}</td>
      </tr>`).join('');
  }
  document.getElementById('pilihDemoModal').style.display = 'flex';
}

function closePilihDemoModal() { document.getElementById('pilihDemoModal').style.display = 'none'; }

async function confirmPilihDemo() {
  const demoNo = document.getElementById('pilihDemoRequestNo').value;
  const selected = document.querySelector('input[name="pilihDemoRadio"]:checked');
  if (!selected) { alert('Pilih 1 unit demo dulu!'); return; }
  const unit = cacheDemoUnits.find(u => String(u.demo_unit_id) === String(selected.value));
  if (!unit) { alert('Unit tidak ditemukan'); return; }
  if (!confirm(`Kirim unit ${unit.demo_no} (SN ${unit.sn_demo}) ke Request QC untuk demo ${demoNo}?`)) return;

  showLoading(true);
  try {
    const qcPayload = {
      source: 'demo', req_id: null, sn_id: unit.sn_demo,
      sn_produksi: unit.sn_demo, sn_customer: null,
      manufacturer: unit.manufacturer_name || null,
      product: unit.product_name || null, product_type: unit.model || null,
      qc_count: 1, requester_divisi: 'Inventory', requester_name: getCurrentUserName(),
      priority: 'normal', description: `QC request dari Demo — ${demoNo} (Unit ${unit.demo_no})`,
      status: 'pending', request_date: new Date().toISOString()
    };
    const { data: qcIns, error: e1 } = await _supabase.from('qc_requests').insert(qcPayload).select().single();
    if (e1) throw e1;
    const { error: e2 } = await _supabase.from('pjt_tracking').update({
      status: 'QC_REQUESTED', assigned_unit_no: unit.demo_no,
      qc_request_id: qcIns.id, updated_by: getCurrentUserName()
    }).eq('request_type', 'demo').eq('request_no', demoNo);
    if (e2) throw e2;
    showMessage(`Unit ${unit.demo_no} dikirim ke Request QC.`, true);
    closePilihDemoModal();
    await loadPjtDemo();
  } catch (e) { console.error('confirmPilihDemo error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function confirmShipDemo(demoNo) {
  const demo = cachePjtDemo.find(d => d.demo_no === demoNo);
  const tracking = cachePjtDemoTracking.find(t => t.request_no === demoNo);
  if (!demo || !tracking) { alert('Data tidak ditemukan'); return; }
  const resi = prompt('Masukkan No Resi / Info Pengiriman:', '');
  if (resi === null) return;
  if (!confirm(`Konfirmasi kirim demo ${demoNo}?\n\nUnit demo akan berubah status ke IN_USE.`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const { error: e2 } = await _supabase.from('pjt_tracking').update({
      status: 'SHIPPED', shipped_at: nowStr, notes: `Resi/Pickup: ${resi || '-'}`, updated_by: getCurrentUserName()
    }).eq('tracking_id', tracking.tracking_id);
    if (e2) throw e2;

    if (tracking.assigned_unit_no) {
      await _supabase.from('demo_unit').update({ status: 'IN_USE' }).eq('demo_no', tracking.assigned_unit_no);
    }
    showMessage(`Demo ${demoNo} sudah dikirim.`, true);
    await loadPjtDemo();
    await loadDemoUnitsAvailable();
  } catch (e) { console.error('confirmShipDemo error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function confirmCompletedDemo(demoNo) {
  const tracking = cachePjtDemoTracking.find(t => t.request_no === demoNo);
  if (!tracking) return;
  if (!confirm(`Konfirmasi demo ${demoNo} sudah diterima customer?`)) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('pjt_tracking').update({
      status: 'COMPLETED', completed_at: new Date().toISOString(), updated_by: getCurrentUserName()
    }).eq('tracking_id', tracking.tracking_id);
    if (error) throw error;
    await _supabase.from('demo_request').update({ status: 'DELIVERED' }).eq('demo_no', demoNo);
    showMessage(`Demo ${demoNo} selesai.`, true);
    await loadPjtDemo();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function confirmReturnDemo(demoNo) {
  const tracking = cachePjtDemoTracking.find(t => t.request_no === demoNo);
  if (!tracking) return;
  if (!confirm(`Terima kembali unit demo untuk ${demoNo}?`)) return;

  showLoading(true);
  try {
    const nowStr = new Date().toISOString();
    const { error: e2 } = await _supabase.from('pjt_tracking').update({
      status: 'RETURNED', returned_at: nowStr, updated_by: getCurrentUserName()
    }).eq('tracking_id', tracking.tracking_id);
    if (e2) throw e2;

    if (tracking.assigned_unit_no) {
      await _supabase.from('demo_unit').update({ status: 'AVAILABLE' }).eq('demo_no', tracking.assigned_unit_no);
    }
    await _supabase.from('demo_request').update({ status: 'RETURNED' }).eq('demo_no', demoNo);

    showMessage(`Unit demo ${demoNo} sudah kembali ke pool Demo.`, true);
    await loadPjtDemo();
    await loadDemoUnitsAvailable();
  } catch (e) { console.error('confirmReturnDemo error:', e); alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// REALTIME
// ================================================================
function subscribePjtRealtime() {
  if (pjtRealtimeChannel) { try { pjtRealtimeChannel.unsubscribe(); } catch (e) {} }
  pjtRealtimeChannel = _supabase
    .channel('pjt-tracking-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'qc_requests' }, async (payload) => {
      const row = payload.new;
      if (!row) return;

      if (row.source === 'harvest') {
        if (row.status === 'pass') {
          const { data: hReq } = await _supabase.from('service_part_harvest_request').select('*').eq('qc_request_id', row.id).maybeSingle();
          if (hReq) {
            await _supabase.from('service_part_harvest_request').update({
              loan_status: 'CLOSED', status: 'CLOSED',
              updated_at: new Date().toISOString(),
              notes: `[QC PASS] ${hReq.notes || ''}`.trim()
            }).eq('harvest_id', hReq.harvest_id);

            const donorType = String(hReq.donor_type || '').toUpperCase();
            if (donorType === 'FG') {
              await _supabase.from('production_finish_good').update({ status: 'RECEIVED', notes: `QC PASS setelah harvest` }).eq('finish_good_id', hReq.donor_unit_id);
            } else {
              await _supabase.from('demo_unit').update({ status: 'AVAILABLE', notes: `QC PASS setelah harvest` }).eq('demo_unit_id', hReq.donor_unit_id);
            }

            const activeTab = document.querySelector('.sidebar-tabs .tab-item.active')?.getAttribute('data-tab');
            if (activeTab === 'tabDemoRnd' && currentDemoRndSub === 'harvest') await loadHarvestRequests();
            await fetchInventoryFinishGood();
            await loadDemoUnitsAvailable();
          }
        }
        return;
      }

      if (row.source !== 'marketing' && row.source !== 'demo') return;
      const newStatus = row.status;
      if (newStatus !== 'pass' && newStatus !== 'fail') return;

      const { data: track } = await _supabase.from('pjt_tracking').select('*').eq('qc_request_id', row.id).maybeSingle();
      if (!track) return;
      const updStatus = newStatus === 'pass' ? 'QC_PASS' : 'QC_FAIL';
      await _supabase.from('pjt_tracking').update({ status: updStatus, qc_result: newStatus, updated_by: 'SYSTEM' }).eq('tracking_id', track.tracking_id);
      if (newStatus === 'pass' && track.request_type === 'demo') {
        await _supabase.from('pjt_tracking').update({ status: 'READY_TO_SHIP' }).eq('tracking_id', track.tracking_id);
      }
      const activeTab = document.querySelector('.sidebar-tabs .tab-item.active')?.getAttribute('data-tab');
      if (activeTab === 'tabRequestPJT') await loadPjtMarketing();
      if (activeTab === 'tabProduction' && currentProdSub === 'pjt') await loadProdPjtRequest();
      if (activeTab === 'tabDemoRnd' && currentDemoRndSub === 'demo' && currentDemoSub === 'loans') await loadPjtDemo();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_part_harvest_request' }, (payload) => {
      const activeTab = document.querySelector('.sidebar-tabs .tab-item.active')?.getAttribute('data-tab');
      if (activeTab === 'tabDemoRnd' && currentDemoRndSub === 'harvest') {
        fetchHarvestRequests().then(() => renderHarvestRequestsTable());
      }
    })
    .subscribe();
}

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
window.forceRecalculateStock = forceRecalculateStock;
window.loadInventoryFinishGood = loadInventoryFinishGood;
window.renderInventoryFinishGoodTable = renderInventoryFinishGoodTable;
window.confirmFinishGoodReceive = confirmFinishGoodReceive;
window.toggleSelectAllInvFg = toggleSelectAllInvFg;
window.onInvFgCheckboxChange = onInvFgCheckboxChange;
window.updateInvFgSelectedCount = updateInvFgSelectedCount;
window.fetchInventoryFinishGood = fetchInventoryFinishGood;

window.openCekTokoModal = openCekTokoModal;
window.closeCekTokoModal = closeCekTokoModal;
window.submitCekStok = submitCekStok;
window.onCekTokoQtyChange = onCekTokoQtyChange;
window.resetCekTokoQtyToAuto = resetCekTokoQtyToAuto;
window.createProductionMaterialHandover = createProductionMaterialHandover;
window.deleteProductionMaterialRequestGroup = deleteProductionMaterialRequestGroup;

window.loadPjtMarketing = loadPjtMarketing;
window.openPilihFgModal = openPilihFgModal;
window.closePilihFgModal = closePilihFgModal;
window.confirmPilihFg = confirmPilihFg;
window.openCsvSnModal = openCsvSnModal;
window.closeCsvSnModal = closeCsvSnModal;
window.processCsvSn = processCsvSn;
window.confirmShipMarketing = confirmShipMarketing;
window.confirmCompletedMarketing = confirmCompletedMarketing;

window.switchDemoSub = switchDemoSub;
window.loadDemoUnitsAvailable = loadDemoUnitsAvailable;
window.renderDemoUnitsAvailableTable = renderDemoUnitsAvailableTable;
window.loadPjtDemo = loadPjtDemo;
window.openPilihDemoModal = openPilihDemoModal;
window.closePilihDemoModal = closePilihDemoModal;
window.confirmPilihDemo = confirmPilihDemo;
window.confirmShipDemo = confirmShipDemo;
window.confirmCompletedDemo = confirmCompletedDemo;
window.confirmReturnDemo = confirmReturnDemo;
window.saveDemoUnit = saveDemoUnit;
window.deleteDemoUnit = deleteDemoUnit;
window.loadFgForDemoReg = loadFgForDemoReg;
window.onDemoFgSelectChange = onDemoFgSelectChange;

window.switchProdSub = switchProdSub;
window.loadProdPjtRequest = loadProdPjtRequest;
window.renderProdPjtRequestTable = renderProdPjtRequestTable;
window.markProdPjtShortage = markProdPjtShortage;

window.loadInventoryPR = loadInventoryPR;
window.switchPrSub = switchPrSub;
window.renderPrRekomendasiTable = renderPrRekomendasiTable;
window.renderPrSayaTable = renderPrSayaTable;
window.populatePrFilterManuf = populatePrFilterManuf;
window.updatePrStatBar = updatePrStatBar;
window.updatePrSidebarBadge = updatePrSidebarBadge;
window.updatePrSayaRevisiBadge = updatePrSayaRevisiBadge;
window.onPrItemCheckboxChange = onPrItemCheckboxChange;
window.prToggleSelectAll = prToggleSelectAll;
window.prSelectAllWarning = prSelectAllWarning;
window.prClearSelection = prClearSelection;
window.updatePrSelectedCount = updatePrSelectedCount;
window.openCreatePrModal = openCreatePrModal;
window.closeCreatePrModal = closeCreatePrModal;
window.submitPrAjuan = submitPrAjuan;
window.openPrDetailModal = openPrDetailModal;
window.closePrDetailModal = closePrDetailModal;
window.cancelPr = cancelPr;

window.openWarehouseRevisiModal = openWarehouseRevisiModal;
window.closeWarehouseRevisiModal = closeWarehouseRevisiModal;
window.submitWarehouseRevisi = submitWarehouseRevisi;

window.loadHarvestRequests = loadHarvestRequests;
window.renderHarvestRequestsTable = renderHarvestRequestsTable;
window.openPilihDonorModal = openPilihDonorModal;
window.closePilihDonorModal = closePilihDonorModal;
window.confirmPilihDonor = confirmPilihDonor;
window.rejectHarvest = rejectHarvest;
window.confirmPartHarvested = confirmPartHarvested;
window.openHarvestDetailModal = openHarvestDetailModal;
window.closeHarvestDetailModal = closeHarvestDetailModal;
window.fetchHarvestRequests = fetchHarvestRequests;

window.populateDashboardProductFilter = populateDashboardProductFilter;
window.onDashboardProductChange = onDashboardProductChange;
window.populateTotalStockFilters = populateTotalStockFilters;
window.onTsProductChange = onTsProductChange;
window.loadMasterStock = loadMasterStock;
window.renderControlStokRealtime = renderControlStokRealtime;
window.renderTotalStockTable = renderTotalStockTable;
window.applyDashboardFilter = applyDashboardFilter;
window.fetchRndUnits = fetchRndUnits;

window.switchRndSub = switchRndSub;
window.loadRndUnitsAvailable = loadRndUnitsAvailable;
window.renderRndUnitsAvailableTable = renderRndUnitsAvailableTable;
window.saveRndUnit = saveRndUnit;
window.deleteRndUnit = deleteRndUnit;
window.loadFgForRndReg = loadFgForRndReg;
window.onRndFgSelectChange = onRndFgSelectChange;

window.switchLoanSub = switchLoanSub;
window.initLoanNewForm = initLoanNewForm;
window.loadAvailableUnitsForLoan = loadAvailableUnitsForLoan;
window.submitLoanRequest = submitLoanRequest;
window.loadLoanRequests = loadLoanRequests;
window.renderActiveLoansTable = renderActiveLoansTable;
window.renderLoanHistoryTable = renderLoanHistoryTable;
window.renderRndLoansTable = renderRndLoansTable;
window.renderReminderH3 = renderReminderH3;
window.updateSidebarLoanBadge = updateSidebarLoanBadge;
window.openReturnLoanModal = openReturnLoanModal;
window.closeReturnLoanModal = closeReturnLoanModal;
window.submitReturnLoan = submitReturnLoan;

window.openMutationModal = openMutationModal;
window.closeMutationModal = closeMutationModal;
window.submitMutation = submitMutation;
window.MUTATION_MATRIX = MUTATION_MATRIX;

window.loadStockOpnameSessions = loadStockOpnameSessions;
window.openCreateOpnameModal = openCreateOpnameModal;
window.closeCreateOpnameModal = closeCreateOpnameModal;
window.createOpnameSession = createOpnameSession;
window.openOpnameCountModal = openOpnameCountModal;
window.closeOpnameCountModal = closeOpnameCountModal;
window.onOpnameQtyChange = onOpnameQtyChange;
window.onOpnameNoteChange = onOpnameNoteChange;
window.saveOpnameCounts = saveOpnameCounts;
window.postOpnameAdjustment = postOpnameAdjustment;
window.printOpnameSheet = printOpnameSheet;

window.switchInvSub = switchInvSub;
window.switchDemoRndSub = switchDemoRndSub;

window.switchPoSub = switchPoSub;
window.switchFinishingSub = switchFinishingSub;
window.loadFinishingRequests = loadFinishingRequests;
window.renderFinishingRequestTable = renderFinishingRequestTable;
window.renderReportFinishingTable = renderReportFinishingTable;
window.renderPackingChecklistTable = renderPackingChecklistTable;
window.openRequestFinishingModal = openRequestFinishingModal;
window.closeRequestFinishingModal = closeRequestFinishingModal;
window.onFinishingRequestSelectChange = onFinishingRequestSelectChange;
window.submitFinishingRequest = submitFinishingRequest;
window.cancelFinishingRequest = cancelFinishingRequest;
window.openVerifyFinishingModal = openVerifyFinishingModal;
window.closeVerifyFinishingModal = closeVerifyFinishingModal;
window.submitVerifyFinishing = submitVerifyFinishing;
window.openPackingModal = openPackingModal;
window.closePackingModal = closePackingModal;
window.togglePackingItem = togglePackingItem;
window.setPackingQty = setPackingQty;
window.setPackingNote = setPackingNote;
window.markAllPackingChecked = markAllPackingChecked;
window.submitPacking = submitPacking;
window.viewPackingDetail = viewPackingDetail;
window.loadShippingManifests = loadShippingManifests;
window.renderShippingManifestTable = renderShippingManifestTable;
window.openShippingManifestModal = openShippingManifestModal;
window.closeShippingManifestModal = closeShippingManifestModal;
window.onManifestRequestSelectChange = onManifestRequestSelectChange;
window.editShippingManifest = editShippingManifest;
window.submitShippingManifest = submitShippingManifest;

window.addEventListener('load', () => {
  try { subscribePjtRealtime(); } catch (e) { console.warn('Realtime subscribe error:', e); }
});

// ================================================================
// COMPATIBILITY LAYER v5.1 — Expose cache ke window via getter
// ================================================================
function _exposeCache(name, getter, setter) {
  try {
    Object.defineProperty(window, name, {
      get: getter,
      set: setter || undefined,
      configurable: true
    });
  } catch (e) {
    console.warn('[Compat] Gagal expose', name, e);
  }
}

_exposeCache('cacheInventoryFinishGood',   () => cacheInventoryFinishGood);
_exposeCache('cacheDemoUnits',             () => cacheDemoUnits);
_exposeCache('cacheRndUnits',              () => cacheRndUnits);
_exposeCache('cacheInvFgSelection',        () => cacheInvFgSelection);
_exposeCache('cacheFinishingPickPool',     () => cacheFinishingPickPool);
_exposeCache('cacheFinishingRequests',     () => cacheFinishingRequests);
_exposeCache('cachePackingRecords',        () => cachePackingRecords);
_exposeCache('cacheShippingManifests',     () => cacheShippingManifests);
_exposeCache('cachePjtMarketing',          () => cachePjtMarketing);
_exposeCache('cachePjtMarketingTracking',  () => cachePjtMarketingTracking);
_exposeCache('cacheFgAvailable',           () => cacheFgAvailable);
_exposeCache('cachePjtDemo',               () => cachePjtDemo);
_exposeCache('cachePjtDemoTracking',       () => cachePjtDemoTracking);
_exposeCache('cacheDemoLoans',             () => cacheDemoLoans);
_exposeCache('cacheRndLoans',              () => cacheRndLoans);
_exposeCache('cacheHarvestRequests',       () => cacheHarvestRequests);
_exposeCache('harvestDonorUnitsCache',     () => harvestDonorUnitsCache);
_exposeCache('cacheOpnameItems',           () => cacheOpnameItems);
_exposeCache('cacheOpnameSessions',        () => cacheOpnameSessions);
_exposeCache('cacheInventoryPR',           () => cacheInventoryPR);
_exposeCache('cacheTotalStock',            () => cacheTotalStock);
_exposeCache('cacheMasterItems',           () => cacheMasterItems);
_exposeCache('cacheMasterBom',             () => cacheMasterBom);
_exposeCache('cacheBomDetail',             () => cacheBomDetail);
_exposeCache('cacheInventoryIn',           () => cacheInventoryIn);
_exposeCache('cacheInventoryOut',          () => cacheInventoryOut);
_exposeCache('cacheProductionMaterialReq', () => cacheProductionMaterialReq);
_exposeCache('cachePurchaseRequests',      () => cachePurchaseRequests);
_exposeCache('cacheL1Returns',             () => cacheL1Returns);
_exposeCache('cacheProdPjtRequest',        () => cacheProdPjtRequest);

_exposeCache('currentMutationType',     () => currentMutationType,     v => { currentMutationType = v; });
_exposeCache('currentMutationUnitId',   () => currentMutationUnitId,   v => { currentMutationUnitId = v; });
_exposeCache('currentDemoSub',          () => currentDemoSub,          v => { currentDemoSub = v; });
_exposeCache('currentRndSub',           () => currentRndSub,           v => { currentRndSub = v; });
_exposeCache('currentDemoRndSub',       () => currentDemoRndSub,       v => { currentDemoRndSub = v; });
_exposeCache('currentProdSub',          () => currentProdSub,          v => { currentProdSub = v; });
_exposeCache('currentOpnameSessionId',  () => currentOpnameSessionId,  v => { currentOpnameSessionId = v; });
_exposeCache('currentPackingFinishing', () => currentPackingFinishing, v => { currentPackingFinishing = v; });
_exposeCache('currentSession',          () => currentSession);

window.fetchInventoryFinishGood       = fetchInventoryFinishGood;
window.fetchRndUnits                  = fetchRndUnits;
window.fetchHarvestRequests           = fetchHarvestRequests;
window.fetchTotalStock                = fetchTotalStock;
window.fetchInventoryIn               = fetchInventoryIn;
window.fetchInventoryOut              = fetchInventoryOut;
window.loadDemoUnitsAvailable         = loadDemoUnitsAvailable;
window.loadRndUnitsAvailable          = loadRndUnitsAvailable;
window.loadHarvestRequests            = loadHarvestRequests;
window.triggerRecalculateTotalStock   = triggerRecalculateTotalStock;
window.getCurrentUserName             = getCurrentUserName;
window.showLoading                    = showLoading;
window.showMessage                    = showMessage;
window.escapeHtml                     = escapeHtml;
window.formatDate                     = formatDate;
window.fetchInventoryPR               = fetchInventoryPR;

console.log('[Compat v5.2] ✅ Cache + functions exposed to window. Validasi SN ACC added.');
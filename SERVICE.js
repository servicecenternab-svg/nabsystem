// ==================== FALLBACK USER LOGIN ====================
if (typeof getLoginUser !== 'function') {
  window.getLoginUser = function() {
    try {
      const user = localStorage.getItem('nabUser') || localStorage.getItem('user');
      if (user) return JSON.parse(user);
      const sessionUser = sessionStorage.getItem('user');
      if (sessionUser) return JSON.parse(sessionUser);
    } catch(e) {}
    return null;
  };
}

// ==================== SUPABASE CONFIGURATION ====================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";

if (typeof window.supabaseClient === 'undefined') {
  window.supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
}
var supabase = window.supabaseClient;

// ==================== STATE GLOBAL ====================
let actionsArray = [];
let isSubmitting = false;

let masterItems = [];
let masterManufacturers = [];
let tempSparepartList = [];

let masterStockMap = {};
let SPAREPART_SERVICE_COL = null;

let qcRealtimeChannel = null;
let currentQCService = null;

let completedServicesCache = [];

let newItemMasterManufacturers = [];
let newItemMasterProducts = [];
let newItemMasterItems = [];
let newItemTotalStock = [];

let currentSparepartSub = 'input';

let currentServiceStatus = null;
let currentServicePausedAt = null;
let currentServiceEstimasi = null;
let currentServiceTotalPause = 0;

let kpiCache = null;

// ✅ Kategori Alat
let masterKategoriAlat = [];

// ==================== INITIALIZATION ====================
document.addEventListener("DOMContentLoaded", () => {
  const todayInput = document.querySelector("input[name='tanggal']");
  if (todayInput && !todayInput.value) todayInput.value = new Date().toISOString().split('T')[0];

  const actionDate = document.getElementById('actionDate');
  if (actionDate) actionDate.value = new Date().toISOString().split('T')[0];

  const qcDate = document.getElementById('qcRequestDate');
  if (qcDate) qcDate.value = new Date().toISOString().split('T')[0];

  const soDate = document.getElementById('soTransactionDate');
  if (soDate) {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    soDate.value = now.toISOString().slice(0, 16);
  }

  loadLocalData();

  const user = getLoginUser();
  if (user) {
    const teknisiField = document.querySelector('[name="teknisi"]');
    if (teknisiField) teknisiField.value = user.namaLengkap || user.nama || "";
    const requestByField = document.getElementById('qcRequestBy');
    if (requestByField) requestByField.value = user.namaLengkap || user.nama || "";
    const welcomeEl = document.getElementById("welcomeUser");
    if (welcomeEl) welcomeEl.innerHTML = `<i class="fas fa-user"></i> Selamat datang, ${user.nama || user.namaLengkap}`;
  }

  setupEventListeners();
  fetchActiveServices();
  loadRequestService();
  loadCompletedServices();
  initSparepartModule();
  loadMasterFormDropdowns();
  loadMasterKategoriAlat();

  showMessage('<i class="fas fa-info-circle"></i> Portal Service Center Siap Digunakan (Supabase DB).', 'success');
  setTimeout(() => { const c = document.getElementById("msgContainer"); if(c) c.innerHTML = ""; }, 3500);
});

// ==================== EVENT LISTENERS SETUP ====================
function setupEventListeners() {
  const tabHeaders = document.querySelectorAll('.tab-item');
  tabHeaders.forEach(tab => {
    tab.addEventListener('click', function() {
      const tabId = this.getAttribute('data-tab');
      if (tabId) switchTab(tabId);
    });
  });

  const addBtn = document.getElementById('addActionBtn');
  if (addBtn) addBtn.addEventListener('click', addAction);

  const btnFilter = document.getElementById('btnApplyFilter');
  if (btnFilter) btnFilter.addEventListener('click', applyFilter);

  [1, 2, 3, 4].forEach(i => {
    const btnP = document.getElementById(`btnPrintReport${i}`);
    const btnA = document.getElementById(`btnPrintAction${i}`);
    const btnC = document.getElementById(`btnClear${i}`);

    if (btnP) btnP.addEventListener('click', printServiceReport);
    if (btnA) btnA.addEventListener('click', printServiceReportActionHistory);
    if (btnC) btnC.addEventListener('click', clearAllData);
  });

  const btnAddSo = document.getElementById('btnAddStockOutList');
  if (btnAddSo) btnAddSo.addEventListener('click', addSparepartToTempList);

  const btnResetSo = document.getElementById('btnResetStockOut');
  if (btnResetSo) btnResetSo.addEventListener('click', resetSparepartForm);

  const btnSaveSo = document.getElementById('btnSaveAllStockOut');
  if (btnSaveSo) btnSaveSo.addEventListener('click', saveBatchSparepartToInventory);

  const btnQC = document.getElementById('btnSendRequestQC');
  if (btnQC) btnQC.addEventListener('click', requestQC);

  const alatInput = document.querySelector('input[name="alat"]');
  if (alatInput) {
    alatInput.addEventListener('input', filterSparepartItemDropdown);
    alatInput.addEventListener('change', filterSparepartItemDropdown);
  }

  const tipeAlatInput = document.querySelector('input[name="tipe_alat"]');
  if (tipeAlatInput) {
    tipeAlatInput.addEventListener('input', filterSparepartItemDropdown);
    tipeAlatInput.addEventListener('change', filterSparepartItemDropdown);
  }
}

// ==================== TAB MANAGEMENT ====================
function switchTab(activeTabId) {
  const panels = document.querySelectorAll('.tab-panel');
  const tabHeaders = document.querySelectorAll('.tab-item');

  panels.forEach(p => p.classList.remove('active-panel'));
  tabHeaders.forEach(t => t.classList.remove('active'));

  const targetPanel = document.getElementById(activeTabId);
  if (targetPanel) targetPanel.classList.add('active-panel');

  const activeHeader = document.querySelector(`.tab-item[data-tab="${activeTabId}"]`);
  if (activeHeader) activeHeader.classList.add('active');

  if (activeTabId === 'tabRequestService' || activeTabId === 'tabDashboard') loadRequestService();
  if (activeTabId === 'tabServiceAktif' || activeTabId === 'tabDashboard') fetchActiveServices();

  if (activeTabId === 'tabSparepart') {
    if (typeof switchSparepartSub === 'function') {
      switchSparepartSub(currentSparepartSub || 'input');
    } else {
      filterSparepartItemDropdown();
      loadMasterItemsList();
      loadMasterFormDropdowns();
    }
  }

  if (activeTabId === 'tabQC') {
    const noService = document.getElementById("noServiceField")?.value;
    if (noService) loadQCHistory(noService);
  }

  if (activeTabId === 'tabSelesaiService') {
    loadCompletedServices();
  }

  if (activeTabId === 'tabKPI') {
    loadKPIData();
  }
}

// ================================================================
// ✅ MASTER KATEGORI ALAT
// ================================================================
async function loadMasterKategoriAlat() {
  try {
    const { data, error } = await supabase
      .from('master_kategori_alat')
      .select('kategori, is_active')
      .eq('is_active', true)
      .order('kategori');

    if (error) {
      console.warn('[KategoriAlat] Gagal load:', error.message);
      masterKategoriAlat = [];
      return;
    }

    masterKategoriAlat = (data || []).map(d => d.kategori).filter(Boolean);
    console.log('[KategoriAlat] ✅ Loaded:', masterKategoriAlat.length, 'kategori');

    populateKategoriAlatDropdowns();
  } catch (e) {
    console.warn('[KategoriAlat] Exception:', e.message);
  }
}

function populateKategoriAlatDropdowns() {
  // 1. Form input (Tab Customer)
  const field = document.getElementById('kategoriAlatField');
  if (field) {
    const cur = field.value;
    field.innerHTML = '<option value="">-- Pilih Kategori --</option>';
    masterKategoriAlat.forEach(k => field.appendChild(new Option(k, k)));
    if (cur && masterKategoriAlat.includes(cur)) field.value = cur;
  }

  // 2. Filter di Tab Service Aktif
  const filter = document.getElementById('filterKategoriAlat');
  if (filter) {
    const cur = filter.value;
    filter.innerHTML = '<option value="">Semua Kategori</option>';
    masterKategoriAlat.forEach(k => filter.appendChild(new Option(k, k)));
    if (cur && masterKategoriAlat.includes(cur)) filter.value = cur;
  }

  // 3. Filter di Tab KPI
  const kpiFilter = document.getElementById('kpiKategoriFilter');
  if (kpiFilter) {
    const cur = kpiFilter.value;
    kpiFilter.innerHTML = '<option value="">Semua Kategori</option>';
    masterKategoriAlat.forEach(k => kpiFilter.appendChild(new Option(k, k)));
    if (cur && masterKategoriAlat.includes(cur)) kpiFilter.value = cur;
  }
}

// ================================================================
// SPAREPART SUB-TABS
// ================================================================
function switchSparepartSub(sub) {
  currentSparepartSub = sub;

  const btnInput  = document.getElementById('subtabBtnInput');
  const btnOutput = document.getElementById('subtabBtnOutput');
  const panelInput  = document.getElementById('sparepartSubInput');
  const panelOutput = document.getElementById('sparepartSubOutput');

  if (btnInput)  btnInput.classList.toggle('active',  sub === 'input');
  if (btnOutput) btnOutput.classList.toggle('active', sub === 'output');
  if (panelInput)  panelInput.style.display  = (sub === 'input')  ? 'block' : 'none';
  if (panelOutput) panelOutput.style.display = (sub === 'output') ? 'block' : 'none';

  if (sub === 'input') {
    loadMasterFormDropdowns();
    loadMasterItemsList();
    loadSparepartInputHistory();
  } else if (sub === 'output') {
    filterSparepartItemDropdown();
    const noService = document.getElementById('noServiceField')?.value;
    if (noService) loadSparepartHistoryByService(noService);
  }
}

// ================================================================
// LOAD HISTORY INPUT SPAREPART
// ================================================================
async function loadSparepartInputHistory() {
  const tbody = document.getElementById('sparepartInputHistoryBody');
  if (!tbody) return;

  try {
    const { data, error } = await supabase
      .from('inventory_in')
      .select('transaction_id, transaction_date, item_code, item_name, manufacturer_name, category, qty_in, unit, harga, lokasi_gudang, created_by, source_type, notes')
      .or('source_type.eq.Initial Stock,source_type.eq.Service Master Input')
      .order('transaction_date', { ascending: false })
      .limit(200);

    if (error) throw error;

    const badge = document.getElementById('sparepartInputHistCountBadge');
    if (badge) badge.textContent = `(${(data || []).length} transaksi)`;

    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada history input sparepart.</td></tr>`;
      return;
    }

    let html = '';
    data.forEach(row => {
      let tDate = '-';
      if (row.transaction_date) {
        try {
          tDate = new Date(row.transaction_date).toLocaleString('id-ID', {
            day: '2-digit', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
          });
        } catch(e) {}
      }

      html += `<tr>
        <td><strong style="color:#FCD34D; font-family:monospace;">${escapeHtml(row.transaction_id || '-')}</strong></td>
        <td style="font-size:0.7rem;">${tDate}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(row.item_code || '-')}</strong></td>
        <td>${escapeHtml(row.item_name || '-')}</td>
        <td>${escapeHtml(row.manufacturer_name || '-')}</td>
        <td>${escapeHtml(row.category || '-')}</td>
        <td style="color:#10B981; font-weight:bold;">+${row.qty_in || 0}</td>
        <td>${escapeHtml(row.unit || 'PCS')}</td>
        <td>Rp ${(row.harga || 0).toLocaleString('id-ID')}</td>
        <td>${escapeHtml(row.lokasi_gudang || '-')}</td>
        <td>${escapeHtml(row.created_by || '-')}</td>
      </tr>`;
    });
    tbody.innerHTML = html;

  } catch (err) {
    console.error('[SparepartInputHistory]', err);
    tbody.innerHTML = `<tr><td colspan="11" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(err.message)}</td></tr>`;
  }
}

// ================================================================
// DETEKSI NAMA KOLOM SERVICE DI TABEL `sparepart`
// ================================================================
async function detectSparepartServiceColumn() {
  if (SPAREPART_SERVICE_COL) return SPAREPART_SERVICE_COL;

  const r1 = await supabase.from('sparepart').select('po_number').limit(1);
  if (!r1.error) {
    SPAREPART_SERVICE_COL = 'po_number';
    console.log('[Sparepart] ✅ Kolom service terdeteksi: `po_number`');
    return 'po_number';
  }

  const r2 = await supabase.from('sparepart').select('no_service').limit(1);
  if (!r2.error) {
    SPAREPART_SERVICE_COL = 'no_service';
    console.log('[Sparepart] ✅ Kolom service terdeteksi: `no_service`');
    return 'no_service';
  }

  console.warn('[Sparepart] ⚠️ Tidak bisa deteksi kolom service. Default: po_number');
  SPAREPART_SERVICE_COL = 'po_number';
  return 'po_number';
}

// ================================================================
// HELPER: Terjemahkan error
// ================================================================
function explainInsertError(error) {
  if (!error) return '';
  const msg = (error.message || String(error)).toLowerCase();
  if (msg.includes('row-level security') || msg.includes('rls') || msg.includes('violates row-level')) {
    return 'RLS POLICY BLOKIR INSERT. Buka Supabase → Authentication → Policies → tambahkan policy INSERT untuk role anon/authenticated di tabel yang error.';
  }
  if (msg.includes('permission denied')) {
    return 'Permission Denied. Cek role API key Supabase Anda.';
  }
  if (msg.includes('could not find') && msg.includes('column')) {
    return 'Kolom tidak ada di schema. ' + error.message;
  }
  if (msg.includes('does not exist') || msg.includes('relation')) {
    return 'Tabel belum dibuat di Supabase.';
  }
  if (msg.includes('not-null') || msg.includes('not null')) {
    return 'Ada kolom WAJIB yang belum diisi (constraint NOT NULL).';
  }
  if (msg.includes('duplicate') || msg.includes('unique')) {
    return 'Duplikat data. Cek constraint UNIQUE.';
  }
  return error.message || String(error);
}

// ================================================================
// DIAGNOSTIC: Probe kolom sparepart
// ================================================================
window.probeSparepartSchema = async function() {
  console.log('═══════════════════════════════════════════');
  console.log('📋 SPAREPART TABLE — SCHEMA PROBE');
  console.log('═══════════════════════════════════════════');

  const testCols = [
    'stockout_id', 'po_number', 'no_service', 'transaction_type',
    'transaction_date', 'category', 'list_category',
    'manufacturer_id', 'manufacturer_name', 'product_id',
    'item_code', 'item_name', 'unit', 'qty_out',
    'unit_cost', 'total_cost', 'remark', 'created_by',
    'created_at', 'created_date'
  ];

  const existing = [];
  const missing = [];
  for (const col of testCols) {
    const r = await supabase.from('sparepart').select(col).limit(1);
    if (!r.error) existing.push(col);
    else missing.push(col);
  }

  console.log('✅ Kolom yang ADA (' + existing.length + '):');
  console.log('   ' + existing.join(', '));
  console.log('');
  console.log('❌ Kolom yang TIDAK ADA (' + missing.length + '):');
  console.log('   ' + missing.join(', '));
  console.log('═══════════════════════════════════════════');

  console.log('');
  console.log('🧪 TEST INSERT untuk cek RLS...');
  const testRow = {};
  if (existing.includes('stockout_id')) testRow.stockout_id = 'TEST-' + Date.now();
  if (existing.includes('po_number')) testRow.po_number = 'TEST-RLS';
  if (existing.includes('no_service')) testRow.no_service = 'TEST-RLS';
  if (existing.includes('item_code')) testRow.item_code = 'TEST-RLS';
  if (existing.includes('item_name')) testRow.item_name = 'TEST-RLS';

  const { data: insData, error: insErr } = await supabase.from('sparepart').insert([testRow]).select();
  if (insErr) {
    console.log('❌ INSERT GAGAL:', insErr.message);
    console.log('   💡 ' + explainInsertError(insErr));
  } else {
    console.log('✅ INSERT BERHASIL — RLS tidak memblokir.');
    if (insData && insData[0] && insData[0].stockout_id) {
      await supabase.from('sparepart').delete().eq('stockout_id', insData[0].stockout_id);
      console.log('   Test row dihapus kembali.');
    }
  }
  console.log('═══════════════════════════════════════════');
};

// ==================== HELPER GENERATE NO SERVICE ====================
async function generateNoService() {
  const now = new Date();
  const year = now.getFullYear().toString().slice(2);
  const month = ("0" + (now.getMonth() + 1)).slice(-2);
  const prefix = `NABSERV-${year}${month}-`;

  const { data, error } = await supabase
    .from('service')
    .select('no_service')
    .ilike('no_service', `${prefix}%`)
    .order('no_service', { ascending: false })
    .limit(1);

  let lastNum = 0;
  if (data && data.length > 0) {
    const lastCode = data[0].no_service;
    const parts = lastCode.split('-');
    if (parts.length === 3) {
      lastNum = parseInt(parts[2], 10) || 0;
    }
  }
  const nextNum = String(lastNum + 1).padStart(3, '0');
  return `${prefix}${nextNum}`;
}

// ================================================================
// ✅ HELPER: PARSER TANGGAL ROBUST
// ================================================================
function parseDateSafe(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  if (!str) return null;

  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const d = new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
    if (!isNaN(d.getTime())) return d;
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;
  return null;
}

// ================================================================
// ✅ HELPER: Resolve kolom `estimasi` jadi objek Date
// ================================================================
function resolveEstimasiDate(serviceRow) {
  if (!serviceRow) return null;
  const raw = serviceRow.estimasi;
  if (raw === null || raw === undefined) return null;

  const str = String(raw).trim();
  if (!str) return null;

  // Case 1: Angka murni (misal "3" atau "5") → durasi hari dari tanggal service
  if (/^\d+(\.\d+)?$/.test(str)) {
    const days = parseFloat(str);
    if (isNaN(days) || days < 0) return null;

    const tgl = parseDateSafe(serviceRow.tanggal);
    if (!tgl) return null;

    const target = new Date(tgl);
    target.setDate(target.getDate() + Math.round(days));
    target.setHours(0, 0, 0, 0);
    return target;
  }

  // Case 2: Format tanggal → parse biasa
  return parseDateSafe(str);
}

// ================================================================
// ESTIMASI DURASI
// ================================================================
function computeEstimasiDurasi() {
  const dateInput = document.getElementById('estimasiDateField');
  const infoEl = document.getElementById('estimasiDurasiInfo');
  if (!dateInput || !infoEl) return;

  const val = dateInput.value;
  if (!val) { infoEl.textContent = ''; return; }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const target = new Date(val + 'T00:00:00');
  if (isNaN(target.getTime())) { infoEl.textContent = ''; return; }

  const diffDays = Math.round((target - today) / (24 * 60 * 60 * 1000));

  let workDays = 0;
  const cursor = new Date(today);
  while (cursor < target) {
    cursor.setDate(cursor.getDate() + 1);
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) workDays++;
  }

  if (diffDays < 0) {
    infoEl.textContent = `⚠️ ${Math.abs(diffDays)} hari lewat dari hari ini`;
    infoEl.style.color = '#FCA5A5';
  } else if (diffDays === 0) {
    infoEl.textContent = '📅 Hari ini';
    infoEl.style.color = '#FCD34D';
  } else {
    infoEl.textContent = `≈ ${workDays} hari kerja (${diffDays} hari kalender)`;
    infoEl.style.color = '#6EE7B7';
  }
}

// ================================================================
// STATUS PAUSE — toggle panel
// ================================================================
function onStatusPauseChange() {
  const status = document.getElementById('statusField')?.value;
  const panelSpare = document.getElementById('panelWaitSparepart');
  const panelQC = document.getElementById('panelWaitQC');

  if (panelSpare) panelSpare.style.display = (status === 'Tunggu Sparepart') ? 'block' : 'none';
  if (panelQC)    panelQC.style.display    = (status === 'Proses QC')       ? 'block' : 'none';

  if (status === 'Tunggu Sparepart') {
    const etaEl = document.getElementById('waitEta');
    if (etaEl && !etaEl.value) {
      const d = new Date(); d.setDate(d.getDate() + 7);
      etaEl.value = d.toISOString().split('T')[0];
    }
    populateWaitItemDropdown();
  }
  if (status === 'Proses QC') {
    const etaEl = document.getElementById('waitQcEta');
    if (etaEl && !etaEl.value) {
      const d = new Date(); d.setDate(d.getDate() + 3);
      etaEl.value = d.toISOString().split('T')[0];
    }
  }
}

// ================================================================
// POPULATE dropdown item yang ditunggu
// ================================================================
function populateWaitItemDropdown() {
  const sel = document.getElementById('waitItemCode');
  if (!sel) return;
  const currentVal = sel.value;
  sel.innerHTML = '<option value="">-- Pilih Item --</option>';

  (masterItems || []).forEach(item => {
    const code = String(item.item_code || item.code || '').trim();
    const name = String(item.item_name || item.name || '').trim();
    if (code || name) {
      const val = code || name;
      const label = code && name ? `${code} - ${name}` : (name || code);
      sel.appendChild(new Option(label, val));
    }
  });

  if (currentVal) sel.value = currentVal;
}

// ================================================================
// SAVE WAITING LOG — Sparepart
// ================================================================
async function saveWaitingLogSparepart() {
  const noService = document.getElementById('noServiceField')?.value;
  if (!noService) { showMessage('⚠️ Pilih service terlebih dahulu.', 'error'); return; }

  const itemCode = document.getElementById('waitItemCode')?.value;
  const qty = parseInt(document.getElementById('waitQty')?.value) || 1;
  const eta = document.getElementById('waitEta')?.value || null;
  const note = document.getElementById('waitNote')?.value?.trim() || '';

  if (!itemCode) { showMessage('⚠️ Pilih item sparepart yang ditunggu.', 'error'); return; }

  const matched = masterItems.find(i => String(i.item_code || i.code || '').trim() === itemCode);
  const itemName = matched ? (matched.item_name || matched.name || '-') : '-';
  const user = getLoginUser();
  const createdBy = user ? (user.nama || user.namaLengkap) : 'TEKNISI';

  showLoading();
  try {
    const { error } = await supabase.from('service_waiting_log').insert([{
      no_service: noService,
      waiting_type: 'sparepart',
      item_code: itemCode,
      item_name: itemName,
      qty_needed: qty,
      expected_at: eta,
      status: 'waiting',
      notes: note,
      created_by: createdBy,
      requested_at: new Date().toISOString()
    }]);
    if (error) throw error;

    showMessage('✅ Log tunggu sparepart tersimpan.', 'success');
    document.getElementById('waitNote').value = '';
    await loadWaitingLog(noService);
  } catch (e) {
    console.error('[WaitingLog Sparepart]', e);
    showMessage('❌ Gagal simpan: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// SAVE WAITING LOG — QC
// ================================================================
async function saveWaitingLogQC() {
  const noService = document.getElementById('noServiceField')?.value;
  if (!noService) { showMessage('⚠️ Pilih service terlebih dahulu.', 'error'); return; }

  const eta = document.getElementById('waitQcEta')?.value || null;
  const note = document.getElementById('waitQcNote')?.value?.trim() || '';
  const user = getLoginUser();
  const createdBy = user ? (user.nama || user.namaLengkap) : 'TEKNISI';

  showLoading();
  try {
    const { error } = await supabase.from('service_waiting_log').insert([{
      no_service: noService,
      waiting_type: 'qc_schedule',
      expected_at: eta,
      status: 'waiting',
      notes: note,
      created_by: createdBy,
      requested_at: new Date().toISOString()
    }]);
    if (error) throw error;

    showMessage('✅ Log tunggu QC tersimpan.', 'success');
    document.getElementById('waitQcNote').value = '';
    await loadWaitingLog(noService);
  } catch (e) {
    console.error('[WaitingLog QC]', e);
    showMessage('❌ Gagal simpan: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

// ================================================================
// LOAD WAITING LOG
// ================================================================
async function loadWaitingLog(noService) {
  const tbody = document.getElementById('waitingLogBody');
  if (!tbody) return;
  if (!noService) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Pilih service dulu.</td></tr>`;
    return;
  }

  try {
    const { data, error } = await supabase
      .from('service_waiting_log')
      .select('*')
      .eq('no_service', noService)
      .order('requested_at', { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada log pause.</td></tr>`;
      return;
    }

    tbody.innerHTML = data.map(row => {
      const typeLabel = row.waiting_type === 'sparepart'
        ? '<span class="qc-badge qc-pending">📦 Sparepart</span>'
        : row.waiting_type === 'qc_schedule'
          ? '<span class="qc-badge qc-progress">🔬 QC</span>'
          : `<span class="qc-badge qc-none">${escapeHtml(row.waiting_type)}</span>`;

      const itemInfo = row.item_code
        ? `<strong style="color:#FCD34D;">${escapeHtml(row.item_code)}</strong><br><small>${escapeHtml(row.item_name || '-')}</small>`
        : '-';

      const requestedAt = row.requested_at ? formatDateTimeID(row.requested_at) : '-';
      const etaAt = row.expected_at ? formatDateID(row.expected_at) : '-';
      const actualAt = row.actual_arrival
        ? `<br><small style="color:#6EE7B7;">Datang: ${formatDateTimeID(row.actual_arrival)}</small>`
        : '';

      let statusBadge;
      if (row.status === 'waiting') {
        const isOverdue = row.expected_at && new Date(row.expected_at) < new Date();
        statusBadge = isOverdue
          ? '<span class="qc-badge qc-fail">⏰ Overdue</span>'
          : '<span class="qc-badge qc-pending">⏳ Menunggu</span>';
      } else if (row.status === 'received') {
        statusBadge = '<span class="qc-badge qc-pass">✅ Diterima</span>';
      } else {
        statusBadge = '<span class="qc-badge qc-none">✖ Cancel</span>';
      }

      const actionBtn = row.status === 'waiting'
        ? `<button type="button" class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;" onclick="markWaitingReceived(${row.id}, '${escapeHtml(noService)}')"><i class="fas fa-check"></i> Terima</button>`
        : '-';

      return `<tr>
        <td>${typeLabel}</td>
        <td>${itemInfo}</td>
        <td>${row.qty_needed || '-'}</td>
        <td style="font-size:0.7rem;">${requestedAt}</td>
        <td>${etaAt}${actualAt}</td>
        <td>${statusBadge}</td>
        <td style="font-size:0.7rem;">${escapeHtml(row.notes || '-')}</td>
        <td>${actionBtn}</td>
      </tr>`;
    }).join('');
  } catch (e) {
    console.error('[WaitingLog]', e);
    tbody.innerHTML = `<tr><td colspan="8" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  }
}

// ================================================================
// MARK waiting log as received
// ================================================================
async function markWaitingReceived(logId, noService) {
  if (!confirm('Tandai item ini sudah datang / diterima?')) return;
  showLoading();
  try {
    const { error } = await supabase
      .from('service_waiting_log')
      .update({
        status: 'received',
        actual_arrival: new Date().toISOString(),
        resolved_at: new Date().toISOString()
      })
      .eq('id', logId);
    if (error) throw error;
    showMessage('✅ Log ditandai diterima.', 'success');
    await loadWaitingLog(noService);
  } catch (e) {
    showMessage('❌ ' + e.message, 'error');
  } finally { hideLoading(); }
}

// ================================================================
// SHOW PAUSE INFO
// ================================================================
function showPauseInfo(data) {
  const box = document.getElementById('pauseInfoBox');
  if (!box) return;

  const status = data?.status || '';
  const pausedAt = data?.estimasi_paused_at;
  const totalPause = data?.total_pause_days || 0;

  if (status !== 'Tunggu Sparepart' && status !== 'Proses QC') {
    box.style.display = 'none';
    return;
  }

  box.style.display = 'block';
  const titleEl = document.getElementById('pauseInfoTitle');
  const detailEl = document.getElementById('pauseInfoDetail');

  if (titleEl) {
    titleEl.textContent = status === 'Tunggu Sparepart'
      ? '📦 Service PAUSE — Menunggu Sparepart'
      : '🔬 Service PAUSE — Menunggu Jadwal QC';
  }
  if (detailEl) {
    let detail = '';
    if (pausedAt) {
      const durDays = Math.max(1, Math.ceil((Date.now() - new Date(pausedAt).getTime()) / (24*60*60*1000)));
      detail = `Pause sejak: ${formatDateTimeID(pausedAt)} (${durDays} hari)`;
    } else {
      detail = 'Pause sejak: -';
    }
    if (totalPause > 0) detail += ` · Total pause akumulatif: ${totalPause} hari`;
    detailEl.textContent = detail;
  }
}

// ================================================================
// FORMAT DATE HELPERS
// ================================================================
function formatDateTimeID(v) {
  if (!v) return '-';
  try {
    const d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  } catch(e) { return String(v); }
}

function formatDateID(v) {
  if (!v) return '-';
  try {
    const d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch(e) { return String(v); }
}

// ================================================================
// 🏆 KPI TEKNISI — SCORE CARD
// ================================================================

const KPI_WEIGHTS = {
  totalSelesai:    15,
  avgHariKerja:    20,
  onTimeRate:      15,
  firstPassRate:   20,
  avgQCAttempts:   10,
  failureRate:     10,
  serviceAktif:     5,
  avgSelisih:       5
};

function computeKPIPeriode() {
  const mode = document.getElementById('kpiPeriodFilter')?.value || '3_months';
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  let start = new Date();
  let end = new Date(today);

  if (mode === 'this_month') {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
  } else if (mode === '3_months') {
    start = new Date(today);
    start.setMonth(start.getMonth() - 3);
    start.setDate(1);
  } else if (mode === '6_months') {
    start = new Date(today);
    start.setMonth(start.getMonth() - 6);
    start.setDate(1);
  } else if (mode === '1_year') {
    start = new Date(today);
    start.setFullYear(start.getFullYear() - 1);
    start.setDate(1);
  } else if (mode === 'custom') {
    const s = document.getElementById('kpiDateStart')?.value;
    const e = document.getElementById('kpiDateEnd')?.value;
    if (s) start = new Date(s + 'T00:00:00');
    if (e) end = new Date(e + 'T23:59:59');
  }

  start.setHours(0, 0, 0, 0);

  return {
    start: start.toISOString().split('T')[0],
    end: end.toISOString().split('T')[0]
  };
}

function onKPIPeriodChange() {
  const mode = document.getElementById('kpiPeriodFilter')?.value;
  const isCustom = (mode === 'custom');
  const sWrap = document.getElementById('kpiCustomStartGroup');
  const eWrap = document.getElementById('kpiCustomEndGroup');
  if (sWrap) sWrap.style.display = isCustom ? 'flex' : 'none';
  if (eWrap) eWrap.style.display = isCustom ? 'flex' : 'none';

  if (!isCustom) loadKPIData();
}

function normalizeTeknisiName(name) {
  if (!name) return 'Tidak Diketahui';
  const t = String(name).trim();
  if (!t) return 'Tidak Diketahui';
  return t;
}

async function loadKPIData() {
  const leaderboardBody = document.getElementById('kpiLeaderboardBody');
  const cardsContainer = document.getElementById('kpiTechCardsContainer');
  const teamContainer = document.getElementById('kpiTeamSummary');
  const infoEl = document.getElementById('kpiPeriodText');

  if (leaderboardBody) leaderboardBody.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;"><i class="fas fa-spinner fa-spin"></i> Memuat data...</div>';
  if (cardsContainer) cardsContainer.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;"><i class="fas fa-spinner fa-spin"></i> Menghitung KPI...</div>';
  if (teamContainer) teamContainer.innerHTML = '';

  const { start, end } = computeKPIPeriode();

  if (infoEl) {
    infoEl.innerHTML = `Periode analisis: <b>${formatDateID(start)}</b> s/d <b>${formatDateID(end)}</b>`;
  }

  try {
    // ✅ Filter kategori
    const kategoriFilter = document.getElementById('kpiKategoriFilter')?.value || '';

    let svcQuery = supabase
      .from('service')
      .select('*')
      .gte('tanggal', start)
      .lte('tanggal', end);

    if (kategoriFilter) {
      svcQuery = svcQuery.eq('kategori_alat', kategoriFilter);
    }

    const { data: services, error: errSvc } = await svcQuery;

    if (errSvc) throw errSvc;

    if (!services || services.length === 0) {
      if (leaderboardBody) leaderboardBody.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada data service pada periode ini.</div>';
      if (cardsContainer) cardsContainer.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada data.</div>';
      if (teamContainer) teamContainer.innerHTML = '<div class="kpi-card kpi-info"><div class="kpi-label">Info</div><div class="kpi-value">0</div><div class="kpi-sub">Tidak ada data</div></div>';
      return;
    }

    const { data: activeServices } = await supabase
      .from('service')
      .select('no_service, teknisi, status')
      .neq('status', 'Selesai')
      .neq('status', 'Gagal');

    const noServiceList = services.map(s => s.no_service).filter(Boolean);
    let qcData = [];
    if (noServiceList.length > 0) {
      const { data: qc, error: errQC } = await supabase
        .from('qc_requests')
        .select('no_service, qc_count, status, request_date')
        .in('no_service', noServiceList);
      if (!errQC) qcData = qc || [];
    }

    const grouped = groupServicesByTeknisi(services, qcData, activeServices || []);

    const kpiList = Object.entries(grouped).map(([nama, data]) => {
      const metrics = computeKPIMetrics(data);
      const scores = scoreKPIMetrics(metrics);
      const totalScore = computeWeightedScore(scores);

      return {
        teknisi: nama,
        metrics,
        scores,
        totalScore,
        grade: gradeFromScore(totalScore)
      };
    });

    kpiList.sort((a, b) => b.totalScore - a.totalScore);

    // ✅ Breakdown kategori per teknisi
    kpiList.forEach(k => {
      const katCount = {};
      (k.metrics._allServices || []).forEach(s => {
        const kat = s.kategori_alat || 'Tidak Terkategori';
        katCount[kat] = (katCount[kat] || 0) + 1;
      });
      k.kategoriBreakdown = Object.entries(katCount)
        .map(([k_, v]) => `${k_} (${v})`)
        .join(' · ');
    });

    updateKPITechnicianFilter(kpiList.map(k => k.teknisi));

    const filterT = document.getElementById('kpiTechnicianFilter')?.value || '';
    const displayList = filterT ? kpiList.filter(k => k.teknisi === filterT) : kpiList;

    kpiCache = { all: kpiList, displayed: displayList, period: { start, end } };

    renderKPITeamSummary(kpiList);
    renderKPILeaderboard(displayList);
    renderKPITechCards(displayList);

  } catch (err) {
    console.error('[KPI] loadKPIData error:', err);
    if (leaderboardBody) leaderboardBody.innerHTML = `<div style="padding:2rem;text-align:center;color:#FCA5A5;">Error: ${escapeHtml(err.message)}</div>`;
    if (cardsContainer) cardsContainer.innerHTML = `<div style="padding:2rem;text-align:center;color:#FCA5A5;">Error: ${escapeHtml(err.message)}</div>`;
  }
}

function groupServicesByTeknisi(services, qcData, activeServices) {
  const grouped = {};

  const qcByService = {};
  (qcData || []).forEach(qc => {
    if (!qcByService[qc.no_service]) qcByService[qc.no_service] = [];
    qcByService[qc.no_service].push(qc);
  });

  services.forEach(s => {
    const t = normalizeTeknisiName(s.teknisi);
    if (!grouped[t]) {
      grouped[t] = { services: [], qcByService: {}, activeCount: 0 };
    }
    grouped[t].services.push(s);
    if (qcByService[s.no_service]) {
      grouped[t].qcByService[s.no_service] = qcByService[s.no_service];
    }
  });

  (activeServices || []).forEach(a => {
    const t = normalizeTeknisiName(a.teknisi);
    if (grouped[t]) {
      grouped[t].activeCount++;
    } else {
      grouped[t] = { services: [], qcByService: {}, activeCount: 1 };
    }
  });

  return grouped;
}

// ================================================================
// ✅ FIXED: computeKPIMetrics — pakai resolveEstimasiDate
// ================================================================
function computeKPIMetrics(data) {
  const services = data.services || [];
  const qcByService = data.qcByService || {};
  const activeCount = data.activeCount || 0;

  const selesaiServices = services.filter(s => s.status === 'Selesai');
  const failedServices = services.filter(s => s.status === 'Gagal');

  const totalSelesai = selesaiServices.length;

  // --- KPI 2: Avg Hari Kerja Aktif ---
  const withBothDates = selesaiServices.filter(s => s.tanggal && s.tgl_selesai_perbaikan);
  let avgHariKerja = 0;
  if (withBothDates.length > 0) {
    const durations = withBothDates
      .map(s => {
        const start = parseDateSafe(s.tanggal);
        const end = parseDateSafe(s.tgl_selesai_perbaikan);
        if (!start || !end) return null;
        const totalDays = Math.ceil((end - start) / (24 * 60 * 60 * 1000));
        const pauseDays = Number(s.total_pause_days) || 0;
        return Math.max(1, totalDays - pauseDays);
      })
      .filter(v => v !== null && !isNaN(v) && isFinite(v));

    if (durations.length > 0) {
      avgHariKerja = durations.reduce((a, b) => a + b, 0) / durations.length;
    }
  }

  // --- KPI 3 & 8: On-Time Rate & Avg Selisih — pakai resolveEstimasiDate ---
  const estimasiPairs = selesaiServices
    .map(s => {
      const estDate = resolveEstimasiDate(s);
      const selesaiDate = parseDateSafe(s.tgl_selesai_perbaikan);
      if (!estDate || !selesaiDate) return null;
      return {
        estimasi: estDate,
        selesai: selesaiDate,
        selisihHari: (selesaiDate - estDate) / (24 * 60 * 60 * 1000)
      };
    })
    .filter(p => p !== null && !isNaN(p.selisihHari) && isFinite(p.selisihHari));

  let onTimeRate = 0;
  if (estimasiPairs.length > 0) {
    const onTimeCount = estimasiPairs.filter(p => p.selesai <= p.estimasi).length;
    onTimeRate = (onTimeCount / estimasiPairs.length) * 100;
  }

  let avgSelisih = 0;
  if (estimasiPairs.length > 0) {
    avgSelisih = estimasiPairs.reduce((a, p) => a + p.selisihHari, 0) / estimasiPairs.length;
  }

  // --- KPI 4: First Pass Rate ---
  let totalQCServices = 0;
  let firstPassCount = 0;
  Object.values(qcByService).forEach(qcs => {
    if (!qcs || qcs.length === 0) return;
    totalQCServices++;
    const sorted = [...qcs].sort((a, b) => (Number(a.qc_count) || 1) - (Number(b.qc_count) || 1));
    if (sorted[0].status === 'pass') firstPassCount++;
  });
  const firstPassRate = totalQCServices > 0 ? (firstPassCount / totalQCServices) * 100 : 0;

  // --- KPI 5: Avg QC Attempts ---
  const attemptsArray = Object.values(qcByService)
    .filter(qcs => qcs && qcs.length > 0)
    .map(qcs => qcs.length);
  const avgQCAttempts = attemptsArray.length > 0
    ? attemptsArray.reduce((a, b) => a + b, 0) / attemptsArray.length
    : 0;

  // --- KPI 6: Failure Rate ---
  const failureRate = services.length > 0 ? (failedServices.length / services.length) * 100 : 0;

  return {
    totalSelesai,
    avgHariKerja,
    onTimeRate,
    firstPassRate,
    avgQCAttempts,
    failureRate,
    serviceAktif: activeCount,
    avgSelisih,
    totalServicesPeriod: services.length,
    totalQC: totalQCServices,
    totalEstimasiValid: estimasiPairs.length,
    _allServices: services
  };
}

function scoreKPIMetrics(m) {
  return {
    totalSelesai:    scoreVolume(m.totalSelesai),
    avgHariKerja:    scoreKecepatan(m.avgHariKerja),
    onTimeRate:      scoreOnTime(m.onTimeRate),
    firstPassRate:   scoreFirstPass(m.firstPassRate),
    avgQCAttempts:   scoreQCAttempts(m.avgQCAttempts),
    failureRate:     scoreFailureRate(m.failureRate),
    serviceAktif:    scoreServiceAktif(m.serviceAktif),
    avgSelisih:      scoreSelisih(m.avgSelisih)
  };
}

function scoreVolume(n) {
  if (n === 0) return 0;
  if (n >= 50) return 100;
  if (n >= 30) return 90;
  if (n >= 20) return 80;
  if (n >= 10) return 65;
  if (n >= 5)  return 50;
  return 30;
}
function scoreKecepatan(avg) {
  if (avg === 0) return 0;
  if (avg <= 2)  return 100;
  if (avg <= 3)  return 95;
  if (avg <= 5)  return 85;
  if (avg <= 7)  return 75;
  if (avg <= 10) return 60;
  if (avg <= 14) return 45;
  return 30;
}
function scoreOnTime(rate) {
  if (rate >= 95) return 100;
  if (rate >= 90) return 95;
  if (rate >= 80) return 85;
  if (rate >= 70) return 75;
  if (rate >= 50) return 60;
  return 30;
}
function scoreFirstPass(rate) {
  if (rate >= 95) return 100;
  if (rate >= 90) return 95;
  if (rate >= 80) return 85;
  if (rate >= 70) return 75;
  if (rate >= 50) return 55;
  return 30;
}
function scoreQCAttempts(avg) {
  if (avg === 0) return 100;
  if (avg <= 1.0) return 100;
  if (avg <= 1.2) return 95;
  if (avg <= 1.5) return 85;
  if (avg <= 1.8) return 75;
  if (avg <= 2.2) return 60;
  return 30;
}
function scoreFailureRate(rate) {
  if (rate <= 1)  return 100;
  if (rate <= 3)  return 95;
  if (rate <= 5)  return 85;
  if (rate <= 10) return 70;
  if (rate <= 15) return 50;
  return 30;
}
function scoreServiceAktif(n) {
  if (n === 0)  return 100;
  if (n <= 2)   return 95;
  if (n <= 5)   return 85;
  if (n <= 8)   return 70;
  if (n <= 12)  return 55;
  return 40;
}
function scoreSelisih(avg) {
  if (isNaN(avg) || !isFinite(avg)) return 35;
  const abs = Math.abs(avg);
  if (abs <= 1)  return 100;
  if (abs <= 2)  return 90;
  if (abs <= 3)  return 80;
  if (abs <= 5)  return 65;
  if (abs <= 7)  return 50;
  return 35;
}

function computeWeightedScore(scores) {
  let total = 0;
  let totalWeight = 0;
  Object.entries(KPI_WEIGHTS).forEach(([key, weight]) => {
    if (scores[key] !== undefined) {
      total += scores[key] * weight;
      totalWeight += weight;
    }
  });
  return totalWeight > 0 ? total / totalWeight : 0;
}

function gradeFromScore(score) {
  if (score >= 90) return { grade: 'A', label: 'Excellent', color: '#22c55e', bg: 'rgba(34,197,94,0.15)' };
  if (score >= 80) return { grade: 'B', label: 'Good', color: '#60A5FA', bg: 'rgba(59,130,246,0.15)' };
  if (score >= 70) return { grade: 'C', label: 'Fair', color: '#F59E0B', bg: 'rgba(245,158,11,0.15)' };
  return { grade: 'D', label: 'Needs Improvement', color: '#ef4444', bg: 'rgba(239,68,68,0.15)' };
}

function updateKPITechnicianFilter(list) {
  const sel = document.getElementById('kpiTechnicianFilter');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Semua Teknisi</option>';
  list.slice().sort().forEach(n => sel.appendChild(new Option(n, n)));
  if (current && list.includes(current)) sel.value = current;
}

function renderKPITeamSummary(kpiList) {
  const container = document.getElementById('kpiTeamSummary');
  if (!container) return;

  if (!kpiList || kpiList.length === 0) {
    container.innerHTML = '';
    return;
  }

  const totalTeknisi = kpiList.length;
  const avgScore = kpiList.reduce((a, k) => a + k.totalScore, 0) / totalTeknisi;
  const totalServiceSelesai = kpiList.reduce((a, k) => a + k.metrics.totalSelesai, 0);
  const totalAktif = kpiList.reduce((a, k) => a + k.metrics.serviceAktif, 0);

  let extraCards = '';

  if (totalTeknisi === 1) {
    const k = kpiList[0];
    extraCards = `
      <div class="kpi-card kpi-info">
        <div class="kpi-label"><i class="fas fa-user"></i> Teknisi Aktif</div>
        <div class="kpi-value" style="font-size:1.2rem;color:#60A5FA;">${escapeHtml(k.teknisi)}</div>
        <div class="kpi-sub">Skor: ${k.totalScore.toFixed(1)} · Grade ${k.grade.grade}</div>
      </div>
      <div class="kpi-card kpi-info">
        <div class="kpi-label"><i class="fas fa-info-circle"></i> Info</div>
        <div class="kpi-value" style="font-size:0.85rem;line-height:1.4;">Ranking butuh lebih<br>dari 1 teknisi</div>
        <div class="kpi-sub">Tambah teknisi untuk perbandingan</div>
      </div>
    `;
  } else {
    const best = kpiList[0];
    const worst = kpiList[kpiList.length - 1];
    extraCards = `
      <div class="kpi-card kpi-good">
        <div class="kpi-label"><i class="fas fa-trophy"></i> 🥇 Top Performer</div>
        <div class="kpi-value" style="font-size:1.2rem;color:#22c55e;">${escapeHtml(best.teknisi)}</div>
        <div class="kpi-sub">Skor: ${best.totalScore.toFixed(1)} · Grade ${best.grade.grade}</div>
      </div>
      <div class="kpi-card kpi-bad">
        <div class="kpi-label"><i class="fas fa-triangle-exclamation"></i> Perlu Perhatian</div>
        <div class="kpi-value" style="font-size:1.2rem;color:#ef4444;">${escapeHtml(worst.teknisi)}</div>
        <div class="kpi-sub">Skor: ${worst.totalScore.toFixed(1)} · Grade ${worst.grade.grade}</div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="kpi-card kpi-info">
      <div class="kpi-label"><i class="fas fa-users"></i> Total Teknisi</div>
      <div class="kpi-value">${totalTeknisi}</div>
      <div class="kpi-sub">Aktif dalam periode</div>
    </div>
    <div class="kpi-card kpi-good">
      <div class="kpi-label"><i class="fas fa-check-circle"></i> Service Selesai</div>
      <div class="kpi-value kpi-good-text">${totalServiceSelesai}</div>
      <div class="kpi-sub">Total diselesaikan</div>
    </div>
    <div class="kpi-card kpi-warn">
      <div class="kpi-label"><i class="fas fa-hourglass-half"></i> Service Aktif</div>
      <div class="kpi-value kpi-warn-text">${totalAktif}</div>
      <div class="kpi-sub">Sedang dikerjakan</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label"><i class="fas fa-chart-line"></i> Rata-rata Skor</div>
      <div class="kpi-value">${avgScore.toFixed(1)}</div>
      <div class="kpi-sub">Dari 100 poin</div>
    </div>
    ${extraCards}
  `;
}

function renderKPILeaderboard(kpiList) {
  const container = document.getElementById('kpiLeaderboardBody');
  if (!container) return;

  if (!kpiList || kpiList.length === 0) {
    container.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada teknisi untuk ditampilkan.</div>';
    return;
  }

  let html = '';
  kpiList.forEach((k, idx) => {
    const rankIcon = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
    const g = k.grade;
    const m = k.metrics;
    const rowClass = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : '';

    const onTimeDisplay = (m.totalEstimasiValid > 0) ? m.onTimeRate.toFixed(0) + '%' : '-';
    const firstPassDisplay = (m.totalQC > 0) ? m.firstPassRate.toFixed(0) + '%' : '-';
    const avgHariDisplay = (m.avgHariKerja > 0) ? m.avgHariKerja.toFixed(1) + 'h' : '-';
    const qcAttemptsDisplay = (m.totalQC > 0 && m.avgQCAttempts > 0) ? m.avgQCAttempts.toFixed(2) : '-';

    html += `<div class="leaderboard-row ${rowClass}" onclick="showKPIDetailModal('${escapeHtml(k.teknisi)}')">
      <div style="font-size:1.2rem;text-align:center;">${rankIcon}</div>
      <div>
        <strong style="color:#E9EDF2;">${escapeHtml(k.teknisi)}</strong>
        <div style="font-size:0.65rem;color:#94A3B8;margin-top:2px;">Grade ${g.grade} · ${g.label}</div>
      </div>
      <div class="leaderboard-value">${m.totalSelesai}</div>
      <div class="leaderboard-value">${avgHariDisplay}</div>
      <div class="leaderboard-value">${onTimeDisplay}</div>
      <div class="leaderboard-value">${firstPassDisplay}</div>
      <div class="leaderboard-value">${qcAttemptsDisplay}</div>
      <div class="leaderboard-score" style="color:${g.color};">${k.totalScore.toFixed(1)}</div>
    </div>`;
  });
  container.innerHTML = html;
}

function renderKPITechCards(kpiList) {
  const container = document.getElementById('kpiTechCardsContainer');
  if (!container) return;

  if (!kpiList || kpiList.length === 0) {
    container.innerHTML = '<div style="padding:2rem;text-align:center;color:#94A3B8;">Tidak ada data.</div>';
    return;
  }

  const kpiLabels = {
    totalSelesai:  { label: '📦 Volume Service',     fmt: (v, m) => v },
    avgHariKerja:  { label: '⏱️ Hari Kerja Aktif',   fmt: (v, m) => v > 0 ? v.toFixed(1) + ' hari' : '-' },
    onTimeRate:    { label: '🎯 On-Time Rate',       fmt: (v, m) => m.totalEstimasiValid > 0 ? v.toFixed(0) + '%' : '-' },
    firstPassRate: { label: '✅ First Pass Rate',    fmt: (v, m) => m.totalQC > 0 ? v.toFixed(0) + '%' : '-' },
    avgQCAttempts: { label: '🔄 Avg QC Attempts',    fmt: (v, m) => (m.totalQC > 0 && v > 0) ? v.toFixed(2) : '-' },
    failureRate:   { label: '❌ Failure Rate',       fmt: (v, m) => m.totalServicesPeriod > 0 ? v.toFixed(1) + '%' : '-' },
    serviceAktif:  { label: '⚡ Service Aktif',      fmt: (v, m) => v + ' unit' },
    avgSelisih:    { label: '📅 Selisih Estimasi',   fmt: (v, m) => (m.totalEstimasiValid === 0 || isNaN(v) || !isFinite(v)) ? '-' : ((v >= 0 ? '+' : '') + v.toFixed(1) + ' hari') }
  };

  let html = '';
  kpiList.forEach(k => {
    const g = k.grade;
    const m = k.metrics;

    html += `
      <div class="tech-card">
        <div class="tech-card-header">
          <div class="tech-card-name">
            <div class="tech-avatar">${escapeHtml(k.teknisi.charAt(0).toUpperCase())}</div>
            <div>
              <div class="tech-name">${escapeHtml(k.teknisi)}</div>
              <div class="tech-sub">${m.totalServicesPeriod} service · ${m.totalQC} QC · Grade ${g.grade}</div>
              ${k.kategoriBreakdown ? `<div style="font-size:0.65rem;color:#64748B;margin-top:3px;">${escapeHtml(k.kategoriBreakdown)}</div>` : ''}
            </div>
          </div>
          <div class="grade-badge grade-${g.grade}">${g.grade}</div>
        </div>

        <div class="tech-metrics">
          ${Object.entries(kpiLabels).map(([key, meta]) => {
            const value = m[key];
            const score = k.scores[key];
            const scoreClass = score >= 85 ? 'good' : score >= 70 ? 'warn' : 'bad';
            const display = meta.fmt(value, m);
            return `
              <div class="tech-metric">
                <div class="tech-metric-label">${meta.label}</div>
                <div class="tech-metric-value ${scoreClass}">${display}</div>
                <div class="kpi-progress">
                  <div class="kpi-progress-fill ${scoreClass}" style="width:${score}%;"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div style="margin-top:1rem;text-align:right;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button type="button" class="btn-secondary" onclick="showKPIDetailModal('${escapeHtml(k.teknisi)}')">
            <i class="fas fa-chart-bar"></i> Detail Lengkap
          </button>
          <button type="button" class="btn-secondary" 
                  style="background:rgba(220,38,38,0.15);border-color:#dc2626;color:#FCA5A5;"
                  onclick="printKPITechReport('${escapeHtml(k.teknisi)}')">
            <i class="fas fa-file-pdf"></i> Cetak Rapor
          </button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

function showKPIDetailModal(teknisi) {
  if (!kpiCache || !kpiCache.all) return;
  const data = kpiCache.all.find(k => k.teknisi === teknisi);
  if (!data) return;

  const modal = document.getElementById('kpiDetailModal');
  const body = document.getElementById('kpiDetailModalBody');
  if (!modal || !body) return;

  const g = data.grade;
  const m = data.metrics;
  const s = data.scores;

  const safeNum = (v, digits = 1, suffix = '') => {
    if (isNaN(v) || !isFinite(v) || v === null || v === undefined) return '-';
    return v.toFixed(digits) + suffix;
  };

  const detailMetrics = [
    { key: 'totalSelesai',  label: '📦 Volume Service',        raw: m.totalSelesai },
    { key: 'avgHariKerja',  label: '⏱️ Avg Hari Kerja Aktif',  raw: m.avgHariKerja > 0 ? safeNum(m.avgHariKerja, 1, ' hari') : '-' },
    { key: 'onTimeRate',    label: '🎯 On-Time Rate',           raw: m.totalEstimasiValid > 0 ? safeNum(m.onTimeRate, 1, '%') : '-' },
    { key: 'firstPassRate', label: '✅ First Pass Rate',        raw: m.totalQC > 0 ? safeNum(m.firstPassRate, 1, '%') : '-' },
    { key: 'avgQCAttempts', label: '🔄 Avg QC Attempts',        raw: (m.totalQC > 0 && m.avgQCAttempts > 0) ? safeNum(m.avgQCAttempts, 2) : '-' },
    { key: 'failureRate',   label: '❌ Failure Rate',           raw: m.totalServicesPeriod > 0 ? safeNum(m.failureRate, 1, '%') : '-' },
    { key: 'serviceAktif',  label: '⚡ Service Aktif',          raw: m.serviceAktif + ' unit' },
    { key: 'avgSelisih',    label: '📅 Avg Selisih Estimasi',   raw: (m.totalEstimasiValid === 0 || isNaN(m.avgSelisih) || !isFinite(m.avgSelisih)) ? '-' : ((m.avgSelisih >= 0 ? '+' : '') + m.avgSelisih.toFixed(1) + ' hari') }
  ];

  body.innerHTML = `
    <div style="display:flex;align-items:center;gap:20px;margin-bottom:1.5rem;flex-wrap:wrap;">
      <div class="tech-avatar" style="width:64px;height:64px;font-size:1.5rem;">${escapeHtml(teknisi.charAt(0).toUpperCase())}</div>
      <div style="flex:1;">
        <div style="font-size:1.5rem;font-weight:700;color:#F1F5F9;">${escapeHtml(teknisi)}</div>
        <div style="font-size:0.8rem;color:#94A3B8;margin-top:4px;">
          ${m.totalServicesPeriod} service dalam periode · ${m.totalQC} QC
        </div>
      </div>
      <div class="grade-badge grade-${g.grade}" style="width:80px;height:80px;font-size:2.2rem;">${g.grade}</div>
    </div>

    <div style="background:${g.bg};border:1px solid ${g.color}40;border-radius:16px;padding:1rem;margin-bottom:1.5rem;text-align:center;">
      <div style="font-size:0.7rem;color:#94A3B8;text-transform:uppercase;letter-spacing:1px;">Total Score</div>
      <div style="font-size:2.5rem;font-weight:700;color:${g.color};line-height:1;margin:6px 0;">${data.totalScore.toFixed(1)}</div>
      <div style="font-size:0.85rem;color:${g.color};font-weight:600;">${g.label}</div>
    </div>

    <div class="grid-pro" style="gap:0.75rem;">
      ${detailMetrics.map(d => {
        const score = s[d.key];
        const scoreClass = score >= 85 ? 'good' : score >= 70 ? 'warn' : 'bad';
        return `
          <div class="tech-metric" style="text-align:left;padding:0.75rem 1rem;">
            <div class="tech-metric-label">${d.label}</div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px;">
              <div class="tech-metric-value ${scoreClass}" style="font-size:1.1rem;">${d.raw}</div>
              <div style="font-size:0.75rem;color:#94A3B8;">Skor: ${score}</div>
            </div>
            <div class="kpi-progress">
              <div class="kpi-progress-fill ${scoreClass}" style="width:${score}%;"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    <div style="margin-top:1.5rem;padding:0.75rem 1rem;background:rgba(15,23,42,0.5);border-radius:12px;font-size:0.7rem;color:#94A3B8;">
      <i class="fas fa-info-circle"></i>
      Bobot skor: Volume 15% · Kecepatan 20% · On-Time 15% · First-Pass 20% · QC-Attempts 10% · Failure 10% · Aktif 5% · Selisih 5%
    </div>
  `;

  modal.classList.add('show');
}

function closeKPIDetailModal() {
  const modal = document.getElementById('kpiDetailModal');
  if (modal) modal.classList.remove('show');
}

document.addEventListener('click', function(e) {
  const modal = document.getElementById('kpiDetailModal');
  if (modal && modal.classList.contains('show')) {
    if (e.target === modal) closeKPIDetailModal();
  }
});

function exportKPIReport() {
  if (!kpiCache || !kpiCache.displayed || kpiCache.displayed.length === 0) {
    showMessage('⚠️ Tidak ada data untuk diexport.', 'error');
    return;
  }

  const { start, end } = kpiCache.period;

  const safeNum = (v, digits = 1) => {
    if (isNaN(v) || !isFinite(v) || v === null || v === undefined) return '';
    return v.toFixed(digits);
  };

  const rows = [
    ['Periode', `${start} s/d ${end}`],
    [],
    ['Rank', 'Teknisi', 'Score', 'Grade',
     'Total Selesai', 'Avg Hari Kerja', 'On-Time %', 'First Pass %',
     'Avg QC Attempts', 'Failure Rate %', 'Service Aktif', 'Avg Selisih (hari)']
  ];

  kpiCache.displayed.forEach((k, idx) => {
    const m = k.metrics;
    rows.push([
      idx + 1,
      k.teknisi,
      k.totalScore.toFixed(1),
      k.grade.grade,
      m.totalSelesai,
      safeNum(m.avgHariKerja, 1),
      safeNum(m.onTimeRate, 1),
      safeNum(m.firstPassRate, 1),
      safeNum(m.avgQCAttempts, 2),
      safeNum(m.failureRate, 1),
      m.serviceAktif,
      safeNum(m.avgSelisih, 1)
    ]);
  });

  const csv = rows.map(r => r.map(cell => {
    const s = String(cell === null || cell === undefined ? '' : cell);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');

  const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `KPI_Teknisi_${start}_${end}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showMessage('✅ Export CSV berhasil.', 'success');
}

// ================================================================
// 📄 KPI REPORT — Buka Halaman Cetak
// ================================================================
function printKPITeamReport() {
  if (!kpiCache || !kpiCache.period) {
    showMessage('⚠️ KPI belum dimuat. Klik Refresh KPI dulu.', 'error');
    return;
  }

  const { start, end } = kpiCache.period;
  const url = `kpireport.html?mode=team&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  window.open(url, '_blank');
}

function printKPITechReport(teknisi) {
  if (!teknisi) { showMessage('⚠️ Nama teknisi tidak valid.', 'error'); return; }
  if (!kpiCache || !kpiCache.period) {
    showMessage('⚠️ KPI belum dimuat. Klik Refresh KPI dulu.', 'error');
    return;
  }

  const { start, end } = kpiCache.period;
  const url = `kpireport.html?mode=single&teknisi=${encodeURIComponent(teknisi)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  window.open(url, '_blank');
}

// ================================================================
// ✅ END KPI TEKNISI
// ================================================================

// ==================== SUBMIT SERVICE MAIN FORM ====================
async function handleSubmit(event) {
  event.preventDefault();
  if (isSubmitting) return false;

  const form = document.getElementById("formNAB");
  const customer = form.customer?.value?.trim();
  const tanggal = form.tanggal?.value;

  if (!customer || !tanggal) {
    showMessage('⚠️ Customer dan tanggal wajib diisi', 'error');
    switchTab('tabCustomer');
    return false;
  }

  isSubmitting = true;

  try {
    showMessage('<i class="fas fa-spinner fa-pulse"></i> Menyimpan data ke Cloud Database...', 'loading');

    let noService = document.getElementById("noServiceField").value;
    if (!noService) {
      noService = await generateNoService();
    }

    const newStatus = form.status.value;
    const pauseStatuses = ['Tunggu Sparepart', 'Proses QC'];

    let dbOldStatus = currentServiceStatus;
    let dbOldPausedAt = currentServicePausedAt;
    let dbOldTotalPause = currentServiceTotalPause || 0;
    let dbOldEstimasi = currentServiceEstimasi;

    try {
      const { data: cur, error: errCur } = await supabase
        .from('service')
        .select('status, estimasi, estimasi_paused_at, total_pause_days')
        .eq('no_service', noService)
        .maybeSingle();

      if (!errCur && cur) {
        dbOldStatus = cur.status || dbOldStatus;
        dbOldPausedAt = cur.estimasi_paused_at || null;
        dbOldTotalPause = cur.total_pause_days ?? 0;
        dbOldEstimasi = cur.estimasi || dbOldEstimasi;
        console.log('[Pause Logic] State dari DB:', {
          status: dbOldStatus,
          paused_at: dbOldPausedAt,
          total_pause: dbOldTotalPause,
          estimasi: dbOldEstimasi
        });
      } else {
        console.log('[Pause Logic] State dari lokal (DB tidak ada):', {
          status: dbOldStatus,
          paused_at: dbOldPausedAt,
          total_pause: dbOldTotalPause
        });
      }
    } catch (e) {
      console.warn('[Pause Logic] Gagal baca state DB, pakai lokal:', e.message);
    }

    let newPausedAt = dbOldPausedAt;
    let newEstimasi = form.estimasi.value || dbOldEstimasi;
    let newTotalPause = dbOldTotalPause;

    const wasPaused = pauseStatuses.includes(dbOldStatus);
    const willPause = pauseStatuses.includes(newStatus);

    if (!wasPaused && willPause) {
      newPausedAt = new Date().toISOString();
      console.log('[Pause] ✅ Service mulai PAUSE:', newStatus, '@', newPausedAt);
    }
    else if (wasPaused && willPause && dbOldStatus !== newStatus) {
      newPausedAt = dbOldPausedAt || new Date().toISOString();
      console.log('[Pause] 🔄 Ganti jenis pause:', dbOldStatus, '→', newStatus);
    }
    else if (wasPaused && !willPause) {
      if (dbOldPausedAt) {
        const pauseMs = Date.now() - new Date(dbOldPausedAt).getTime();
        const pauseDays = Math.max(1, Math.ceil(pauseMs / (24*60*60*1000)));
        newTotalPause = (dbOldTotalPause || 0) + pauseDays;

        if (newEstimasi) {
          const d = new Date(newEstimasi + 'T00:00:00');
          d.setDate(d.getDate() + pauseDays);
          newEstimasi = d.toISOString().split('T')[0];
        }
        newPausedAt = null;
        console.log(`[Resume] ✅ Service resume, pause ${pauseDays} hari, estimasi baru: ${newEstimasi}, total pause: ${newTotalPause}`);

        try {
          const { error: eResolve } = await supabase.from('service_waiting_log')
            .update({
              status: 'received',
              actual_arrival: new Date().toISOString(),
              resolved_at: new Date().toISOString()
            })
            .eq('no_service', noService)
            .eq('status', 'waiting');
          if (eResolve) console.warn('[WaitingLog] auto-resolve error:', eResolve.message);
          else console.log('[WaitingLog] ✅ Auto-marked waiting logs as received');
        } catch(e) { console.warn('[WaitingLog] auto-resolve gagal:', e.message); }
      } else {
        console.warn('[Resume] ⚠️ wasPaused=true tapi estimasi_paused_at NULL. Skip hitung pause.');
      }
    }
    else {
      console.log('[Pause Logic] Tidak ada perubahan pause. Status:', dbOldStatus, '→', newStatus);
    }

    // ✅ Kategori Alat
    const kategoriField = form.kategori_alat || document.getElementById('kategoriAlatField');

    const payloadService = {
      no_service: noService,
      tanggal: form.tanggal.value || null,
      customer: form.customer.value || '',
      contact: form.contact.value || '',
      phone: form.phone.value || '',
      email: form.email.value || '',
      alat: form.alat.value || '',
      kategori_alat: kategoriField?.value || null,
      tipe_alat: form.tipe_alat.value || '',
      sn: form.sn.value || '',
      garansi: form.garansi.value || 'Garansi',
      keluhan: form.keluhan.value || '',
      teknisi: form.teknisi.value || '',
      analisa: form.analisa.value || '',
      estimasi: newEstimasi,
      estimasi_paused_at: newPausedAt,
      total_pause_days: newTotalPause,
      status: form.status.value || 'Dalam Perbaikan',
      hasil_perbaikan: form.hasil_perbaikan.value || '',
      tgl_selesai_perbaikan: form.tgl_selesai_perbaikan.value || null,
      request_id: document.getElementById("requestIdField").value || null,
      updated_at: new Date().toISOString()
    };

    const { error: errService } = await supabase
      .from('service')
      .upsert(payloadService, { onConflict: 'no_service' });

    if (errService) throw errService;

    if (actionsArray.length > 0) {
      await supabase.from('service_action').delete().eq('no_service', noService);
      const actionRows = actionsArray.map(a => ({
        no_service: noService,
        tanggal_action: a.date || new Date().toISOString().split('T')[0],
        deskripsi: a.description || '',
        hasil: a.result || ''
      }));
      await supabase.from('service_action').insert(actionRows);
    }

    const reqId = document.getElementById("requestIdField").value;
    if (reqId) {
      await confirmRequestServer(reqId);
    }

    document.getElementById("noServiceField").value = noService;
    document.getElementById("soPoNumber").value = noService;

    showMessage(`✅ Service berhasil disimpan (${noService})`, "success");

    actionsArray = [];
    updateHiddenField();
    renderHistory();

    form.reset();
    form.tanggal.value = new Date().toISOString().split("T")[0];
    document.getElementById("noServiceField").value = noService;
    document.getElementById("soPoNumber").value = noService;
    document.getElementById("requestIdField").value = "";

    fetchActiveServices();
    loadRequestService();
    loadCompletedServices();

    currentServiceStatus     = newStatus;
    currentServicePausedAt   = newPausedAt;
    currentServiceEstimasi   = newEstimasi;
    currentServiceTotalPause = newTotalPause;

    console.log('[Save Done] State akhir:', {
      status: newStatus,
      paused_at: newPausedAt,
      total_pause: newTotalPause,
      estimasi: newEstimasi
    });

    showPauseInfo({ status: newStatus, estimasi_paused_at: newPausedAt, total_pause_days: newTotalPause });
    if (typeof loadWaitingLog === 'function') await loadWaitingLog(noService);

  } catch(err) {
    console.error(err);
    showMessage("❌ " + (err.message || err.toString()), "error");
  } finally {
    isSubmitting = false;
  }
  return false;
}

async function confirmRequestServer(requestId) {
  try {
    await supabase
      .from('request')
      .update({ status: 'CONFIRMED' })
      .eq('request_id', requestId);
  } catch(e) { console.warn("Gagal update status request:", e); }
}

// ==================== ACTIVE SERVICE LOGIC ====================
async function fetchActiveServices(monthStart = "", monthEnd = "", status = "", noService = "", kategoriAlat = "") {
  try {
    showLoading();
    let query = supabase.from('service').select('*').order('tanggal', { ascending: false });

    if (monthStart) {
      query = query.gte('tanggal', `${monthStart}-01`);
    }
    if (monthEnd) {
      const lastDay = new Date(monthEnd.split('-')[0], monthEnd.split('-')[1], 0).getDate();
      query = query.lte('tanggal', `${monthEnd}-${lastDay}`);
    }
    if (status) {
      query = query.eq('status', status);
    } else {
      query = query.neq('status', 'Selesai');
    }
    if (noService) {
      query = query.ilike('no_service', `%${noService}%`);
    }
    if (kategoriAlat) {
      query = query.eq('kategori_alat', kategoriAlat);
    }

    const { data, error } = await query;
    if (error) throw error;

    renderActiveServicesTable(data || []);
  } catch (err) {
    console.error(err);
    showMessage("❌ Error mengambil data service", "error");
  } finally {
    hideLoading();
  }
}

function renderActiveServicesTable(services) {
  const container = document.getElementById('activeServicesContainer');
  if (!services || services.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:2rem;">Tidak ada service aktif.</div>';
    return;
  }
  let html = `<table class="service-table"><thead><tr>
    <th>Tanggal</th><th>Request ID</th><th>No Service</th><th>Customer</th><th>Alat</th>
    <th>SN</th><th>Garansi</th><th>Keluhan</th><th>Teknisi</th><th>Estimasi</th><th>Status</th>
  </tr></thead><tbody>`;
  services.forEach(s => {
    let formattedDate = s.tanggal;
    try { formattedDate = new Date(s.tanggal).toLocaleDateString('id-ID'); } catch (e) {}
    html += `<tr class="service-row" onclick="handleServiceClick('${escapeHtml(s.no_service)}')">
      <td>${formattedDate}</td>
      <td>${s.request_id ? `<span class="request-badge">${escapeHtml(s.request_id)}</span>` : '-'}</td>
      <td><strong>${escapeHtml(s.no_service)}</strong></td>
      <td>${escapeHtml(s.customer)}</td>
      <td>${escapeHtml(s.alat)}</td>
      <td>${escapeHtml(s.sn)}</td>
      <td>${escapeHtml(s.garansi)}</td>
      <td>${escapeHtml(s.keluhan)}</td>
      <td>${escapeHtml(s.teknisi)}</td>
      <td>${escapeHtml(s.estimasi)}</td>
      <td>${escapeHtml(s.status)}</td>
    </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

async function handleServiceClick(noService) {
  try {
    document.getElementById("noServiceField").value = noService;
    document.getElementById("soPoNumber").value = noService;

    showLoading();

    const { data: d, error } = await supabase
      .from('service')
      .select('*')
      .eq('no_service', noService)
      .single();

    if (error || !d) {
      showMessage("❌ Gagal memuat detail service", "error");
      return;
    }

    const form = document.getElementById("formNAB");
    form.tanggal.value = formatDateForInput(d.tanggal);
    form.customer.value = d.customer || "";
    form.contact.value = d.contact || "";
    form.phone.value = d.phone || "";
    form.email.value = d.email || "";
    form.alat.value = d.alat || "";

    // ✅ Kategori Alat
    const katField = form.kategori_alat || document.getElementById('kategoriAlatField');
    if (katField) katField.value = d.kategori_alat || "";

    form.tipe_alat.value = d.tipe_alat || "";
    form.sn.value = d.sn || "";
    form.garansi.value = d.garansi || "Garansi";
    form.keluhan.value = d.keluhan || "";
    form.teknisi.value = d.teknisi || "";
    form.analisa.value = d.analisa || "";
    form.estimasi.value = d.estimasi || "";
    form.status.value = d.status || "Dalam Perbaikan";
    form.hasil_perbaikan.value = d.hasil_perbaikan || "";
    form.tgl_selesai_perbaikan.value = formatDateForInput(d.tgl_selesai_perbaikan);

    currentServiceStatus     = d.status || 'Dalam Perbaikan';
    currentServicePausedAt   = d.estimasi_paused_at || null;
    currentServiceEstimasi   = d.estimasi || null;
    currentServiceTotalPause = d.total_pause_days || 0;

    const estField = document.getElementById('estimasiDateField');
    if (estField) estField.value = formatDateForInput(d.estimasi);
    computeEstimasiDurasi();

    const statusF = document.getElementById('statusField');
    if (statusF) statusF.value = d.status || 'Dalam Perbaikan';
    onStatusPauseChange();

    showPauseInfo(d);
    populateWaitItemDropdown();
    await loadWaitingLog(noService);

    const { data: actionsData } = await supabase
      .from('service_action')
      .select('*')
      .eq('no_service', noService)
      .order('action_id', { ascending: true });

    actionsArray = (actionsData || []).map(a => ({
      date: a.tanggal_action,
      description: a.deskripsi,
      result: a.hasil
    }));
    updateHiddenField();
    renderHistory();

    await loadQCHistory(noService);
    subscribeQCRealtime(noService);

    await loadSparepartHistoryByService(noService);
    filterSparepartItemDropdown();

    switchTab("tabCustomer");
    showMessage(`<i class="fas fa-check-circle"></i> Service <b>${noService}</b> dimuat`, "success");
  } catch (err) {
    console.error(err);
    showMessage("❌ Error memuat data service", "error");
  } finally {
    hideLoading();
  }
}

// ==================== REQUEST SERVICE LOGIC ====================
async function loadRequestService() {
  try {
    const container = document.getElementById("requestServiceContainer");
    if (!container) return;

    const data = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data: page, error } = await supabase
        .from('request')
        .select('*')
        .order('tanggal_request', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) {
        console.error("Gagal mengambil data dari request:", error);
        throw error;
      }
      data.push(...(page || []));
      if (!page || page.length < pageSize) break;
    }

    const migration = await migrateLegacyQcfRequestIds(data);
    renderRequestService(migration.rows);
    if (migration.migratedCount > 0) {
      showMessage(`✅ ${migration.migratedCount} Request ID lama berhasil diperbarui ke format SRV.`, "success");
      await fetchActiveServices();
    }
  } catch(err) {
    console.error("REQUEST ERROR:", err);
    const container = document.getElementById("requestServiceContainer");
    if (container) {
      container.innerHTML = `<div style="color:#FCA5A5;padding:1rem;">Gagal memuat atau memperbarui Request ID: ${escapeHtml(err.message || err)}</div>`;
    }
  }
}

function getServiceRequestYear(dateValue) {
  const value = String(dateValue || "");
  const leadingYear = value.match(/^(\d{4})/);
  if (leadingYear) return Number(leadingYear[1]);
  const trailingYear = value.match(/(\d{4})$/);
  return trailingYear ? Number(trailingYear[1]) : new Date().getFullYear();
}

function getRequestDateSortValue(dateValue) {
  const value = String(dateValue || "");
  const isoDate = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoDate) return Date.UTC(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
  const localDate = value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (localDate) return Date.UTC(Number(localDate[3]), Number(localDate[2]) - 1, Number(localDate[1]));
  return 0;
}

function getServiceRequestCode(division) {
  const value = String(division || "").toLowerCase();
  return value.includes("produksi") || value.includes("production") ? "PRD" : "CST";
}

async function migrateLegacyQcfRequestIds(requests) {
  const rows = requests.map(row => ({ ...row }));
  const legacyRows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("request")
      .select("request_id, tanggal_request, divisi")
      .like("request_id", "QCF-%")
      .order("request_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    legacyRows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  legacyRows.sort((a, b) => getRequestDateSortValue(a.tanggal_request) - getRequestDateSortValue(b.tanggal_request)
    || String(a.request_id).localeCompare(String(b.request_id)));
  if (!legacyRows.length) return { rows, migratedCount: 0 };

  const lastNumbers = {};
  let migratedCount = 0;
  const checkedPrefixes = new Set();
  for (const legacy of legacyRows) {
    const year = getServiceRequestYear(legacy.tanggal_request);
    const code = getServiceRequestCode(legacy.divisi);
    const key = `${year}/${code}`;
    if (!checkedPrefixes.has(key)) {
      const prefix = `SRV ${year}/${code}/`;
      const { data: latest, error: latestError } = await supabase.from("request")
        .select("request_id")
        .like("request_id", `${prefix}%`)
        .order("request_id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestError) throw latestError;
      const latestMatch = String(latest?.request_id || "").match(/\/(\d+)$/);
      if (latestMatch) {
        lastNumbers[key] = Math.max(lastNumbers[key] || 0, Number(latestMatch[1]));
      }
      checkedPrefixes.add(key);
    }

    const sequence = (lastNumbers[key] || 0) + 1;
    const nextRequestId = `SRV ${year}/${code}/${String(sequence).padStart(5, "0")}`;
    const oldRequestId = legacy.request_id;

    const { error: requestError } = await supabase.from("request")
      .update({ request_id: nextRequestId })
      .eq("request_id", oldRequestId);
    if (requestError) throw requestError;

    const { error: serviceError } = await supabase.from("service")
      .update({ request_id: nextRequestId })
      .eq("request_id", oldRequestId);
    if (serviceError) {
      const { error: rollbackError } = await supabase.from("request")
        .update({ request_id: oldRequestId })
        .eq("request_id", nextRequestId);
      if (rollbackError) {
        throw new Error(`Request ${oldRequestId} sudah diperbarui, tetapi referensi service gagal dan rollback juga gagal: ${rollbackError.message}`);
      }
      throw serviceError;
    }

    legacy.request_id = nextRequestId;
    const visibleRow = rows.find(row => row.request_id === oldRequestId);
    if (visibleRow) visibleRow.request_id = nextRequestId;
    lastNumbers[key] = sequence;
    migratedCount += 1;
  }
  return { rows, migratedCount };
}

function renderRequestService(data) {
  const container = document.getElementById("requestServiceContainer");
  if (!container) return;
  if (!data || data.length === 0) {
    container.innerHTML = `<div style="text-align:center;padding:2rem;">Tidak ada request service.</div>`;
    return;
  }
  let html = `<table class="service-table"><thead><tr>
    <th>Request ID</th><th>Tanggal</th><th>Nama Alat</th><th>Tipe</th><th>No Produksi</th><th>No SN</th>
    <th>Keluhan / Kerusakan</th><th>Divisi / Sumber</th><th>Instansi</th><th>Pemohon</th><th>Status</th><th>Aksi</th>
  </tr></thead><tbody>`;
  data.forEach((row) => {
    const statusUpper = (row.status || "").trim().toUpperCase();
    const isConfirmed = statusUpper === "CONFIRMED" || statusUpper === "TERKONFIRMASI" || statusUpper === "ACCEPTED";
    const isQcFailRequest = row.nama_pemohon === "NAB QC Center"
      || String(row.nama_pemohon || "").startsWith("NAB QC Center|FIR:");
    const noProduksi = row.no_produksi || (isQcFailRequest ? row.instansi : "");
    const pemohon = isQcFailRequest ? "NAB QC Center" : row.nama_pemohon;

    html += `<tr>
      <td><strong>${escapeHtml(row.request_id)}</strong></td>
      <td>${escapeHtml(row.tanggal_request)}</td>
      <td>${escapeHtml(row.nama_alat)}</td>
      <td>${escapeHtml(row.tipe)}</td>
      <td>${escapeHtml(noProduksi || "-")}</td>
      <td>${escapeHtml(row.serial_number)}</td>
      <td>${escapeHtml(row.kerusakan)}</td>
      <td>${escapeHtml(row.divisi)}</td>
      <td>${escapeHtml(isQcFailRequest ? "-" : row.instansi)}</td>
      <td>${escapeHtml(pemohon)}</td>
      <td>${isConfirmed ? "CONFIRMED" : escapeHtml(row.status || "PENDING")}</td>
      <td>
        ${isConfirmed ?
          `<button type="button" class="btn-confirmed" disabled><i class="fas fa-lock"></i> Confirmed</button>` :
          `<button type="button" class="btn-danger" onclick="konfirmasiRequest('${escapeHtml(row.request_id)}')"><i class="fas fa-check"></i> CONFIRM</button>`
        }
      </td>
    </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

async function konfirmasiRequest(requestId) {
  try {
    showLoading();
    const { data: req, error } = await supabase
      .from('request')
      .select('*')
      .eq('request_id', requestId)
      .single();

    if (error || !req) {
      showMessage("❌ Request tidak ditemukan di tabel request", "error");
      return;
    }

    const form = document.getElementById("formNAB");
    form.tanggal.value = req.tanggal_request || new Date().toISOString().split('T')[0];
    const isQcFailRequest = req.nama_pemohon === "NAB QC Center"
      || String(req.nama_pemohon || "").startsWith("NAB QC Center|FIR:");
    form.customer.value = isQcFailRequest ? "" : req.instansi || "";
    form.contact.value = isQcFailRequest ? "NAB QC Center" : req.nama_pemohon || "";
    form.phone.value = req.tlp || req.phone || req.telepon || "";

    form.email.value = req.email
                    || req.email_pemohon
                    || req.email_instansi
                    || req.email_customer
                    || "";

    form.alat.value = req.nama_alat || "";
    form.tipe_alat.value = req.tipe || "";
    form.sn.value = req.serial_number || "";
    form.keluhan.value = req.kerusakan || "";
    form.status.value = "Dalam Perbaikan";
    document.getElementById("requestIdField").value = requestId;

    switchTab("tabCustomer");
    showMessage(`✅ Request <b>${requestId}</b> dimuat. Silakan lengkapi form dan tekan tombol <b>Simpan & Proses Data</b> untuk mengonfirmasi.`, "success");
  } catch(err) {
    showMessage("❌ Error mengonfirmasi request", "error");
  } finally {
    hideLoading();
  }
}

// ==================== QUALITY CONTROL LOGIC ====================
async function requestQC() {
  try {
    const noService = document.getElementById("noServiceField").value;
    if (!noService) {
      showMessage("⚠️ Silakan pilih/muat No Service terlebih dahulu.", "error");
      return;
    }

    const requestBy = document.getElementById("qcRequestBy").value || "";
    const requestNote = document.getElementById("qcRequestNote").value || "";
    const requestDate = document.getElementById("qcRequestDate").value || new Date().toISOString().split('T')[0];

    showLoading();

    const testAccess = await supabase.from('qc_requests').select('id').limit(1);
    if (testAccess.error) {
      console.error('[QC] Tabel qc_requests TIDAK DAPAT DIAKSES:', testAccess.error);
      let hint = testAccess.error.message || '';
      const lowHint = hint.toLowerCase();
      if (lowHint.includes('does not exist') || lowHint.includes('relation') || lowHint.includes('not find the table')) {
        hint = 'Tabel <b>qc_requests</b> belum dibuat di Supabase. Jalankan DDL SQL terlebih dahulu di SQL Editor.';
      } else if (lowHint.includes('permission') || lowHint.includes('rls') || lowHint.includes('policy')) {
        hint = 'RLS policy memblokir akses ke <b>qc_requests</b>. Periksa policy RLS di Supabase.';
      } else if (lowHint.includes('jwt') || lowHint.includes('apikey')) {
        hint = 'API Key Supabase tidak valid. Periksa SUPABASE_ANON_KEY.';
      }
      showMessage(`❌ ${hint}`, "error");
      hideLoading();
      return;
    }

    const { data: sData, error: sErr } = await supabase
      .from('service')
      .select('*')
      .eq('no_service', noService)
      .single();

    if (sErr || !sData) {
      showMessage("❌ Data service tidak ditemukan.", "error");
      hideLoading();
      return;
    }

    const { data: existingReqs, error: existErr } = await supabase
      .from('qc_requests')
      .select('id, status, qc_count')
      .eq('no_service', noService);

    if (existErr) {
      console.error('[QC] Gagal cek existing qc_requests:', existErr);
    }

    const isPassed = (existingReqs || []).some(r => r.status === 'pass');
    if (isPassed) {
      showMessage("❌ Gagal Request: Unit ini sudah berstatus <b>QC PASS</b>.", "error");
      hideLoading();
      return;
    }
    const qcCount = (existingReqs ? existingReqs.length : 0) + 1;

    const snInput = (sData.sn || '').trim();
    let snId = snInput;
    let snProduksi = null;
    let snCustomer = snInput || null;
    let reqIdFromSn = null;
    let productName = sData.alat || null;
    let productType = sData.tipe_alat || null;

    if (snInput) {
      let { data: snMatch } = await supabase
        .from('production_serial_number')
        .select('sn_id, sn_produksi, sn_customer, req_id, product_name, model')
        .eq('sn_customer', snInput)
        .maybeSingle();

      if (snMatch) {
        snId       = snMatch.sn_id;
        snProduksi = snMatch.sn_produksi || null;
        snCustomer = snMatch.sn_customer || snInput;
        reqIdFromSn = snMatch.req_id || null;
        productName = snMatch.product_name || productName;
        productType = snMatch.model || productType;
        console.log('[QC] ✅ Match by SN Customer:', snInput, '→ SN Produksi:', snProduksi);
      } else {
        const { data: snMatch2 } = await supabase
          .from('production_serial_number')
          .select('sn_id, sn_produksi, sn_customer, req_id, product_name, model')
          .eq('sn_produksi', snInput)
          .maybeSingle();

        if (snMatch2) {
          snId       = snMatch2.sn_id;
          snProduksi = snMatch2.sn_produksi || snInput;
          snCustomer = snMatch2.sn_customer || null;
          reqIdFromSn = snMatch2.req_id || null;
          productName = snMatch2.product_name || productName;
          productType = snMatch2.model || productType;
          console.log('[QC] ✅ Match by SN Produksi (unit baru):', snInput);
        } else {
          console.warn('[QC] ⚠️ SN tidak match. SN dianggap sebagai SN Customer:', snInput);
          snId       = snInput;
          snProduksi = null;
          snCustomer = snInput;
        }
      }
    }

    const payloadQCRequest = {
      source: 'service',
      no_service: noService,
      req_id: reqIdFromSn,
      sn_id: String(snId || noService),
      sn_produksi: snProduksi || null,
      sn_customer: snCustomer || null,
      manufacturer: null,
      product: productName,
      product_type: productType,
      qc_count: qcCount,
      requester_divisi: 'Service',
      requester_name: requestBy || 'Service Team',
      priority: 'normal',
      description: requestNote || sData.keluhan || null,
      technician_note: requestNote || null,
      status: 'pending',
      request_date: new Date(requestDate + 'T00:00:00').toISOString()
    };

    console.log('[QC] Insert payload ke qc_requests:', payloadQCRequest);

    const { data: insertedData, error: errInsQC } = await supabase
      .from('qc_requests')
      .insert([payloadQCRequest])
      .select();

    if (errInsQC) {
      console.error('[QC] ❌ Gagal insert ke qc_requests:', errInsQC);
      let hint = errInsQC.message || '';
      const lowHint = hint.toLowerCase();
      if (lowHint.includes('column') && lowHint.includes('does not exist')) {
        hint += ' — Ada kolom yang belum ada di tabel qc_requests. Cek DDL SQL.';
      }
      if (lowHint.includes('violates check constraint')) {
        hint += ' — Nilai status/source tidak sesuai constraint.';
      }
      if (lowHint.includes('violates not-null')) {
        hint += ' — Ada field wajib yang kosong (sn_id / source / status).';
      }
      showMessage(`❌ Gagal kirim ke QC: ${hint}`, "error");
      hideLoading();
      return;
    }

    console.log('[QC] ✅ Berhasil insert ke qc_requests:', insertedData);

    showMessage(`✅ Request QC Ke-${qcCount} berhasil dikirim ke Tim QC!`, "success");
    document.getElementById("qcRequestNote").value = "";

    await loadQCHistory(noService);

  } catch(err) {
    console.error('[QC] Unexpected error:', err);
    showMessage("❌ " + (err.message || 'Terjadi kesalahan saat mengirim request QC'), "error");
  } finally {
    hideLoading();
  }
}

// ================================================================
// Load QC History — robust multi-source fallback
// ================================================================
async function loadQCHistory(noService) {
  if (!noService) return;
  try {
    const { data: qcReqs, error: err1 } = await supabase
      .from('qc_requests')
      .select('*')
      .eq('no_service', noService)
      .order('request_date', { ascending: true });

    if (err1) console.warn('[QC] load qc_requests:', err1);

    const qcReqList = qcReqs || [];
    const reqIds = qcReqList.map(r => r.id).filter(Boolean);
    const firIdsFromReq = qcReqList.map(r => r.latest_fir_id).filter(Boolean);
    const snIdsFromReq = qcReqList.map(r => r.sn_id).filter(Boolean);

    let schedules = [];
    if (reqIds.length > 0) {
      const { data: schedData, error: schedErr } = await supabase
        .from('qc_schedules')
        .select('*')
        .in('request_id', reqIds)
        .order('scheduled_date', { ascending: false });
      if (schedErr) console.warn('[QC] load qc_schedules:', schedErr);
      schedules = schedData || [];
    }

    let firs = [];

    if (firIdsFromReq.length > 0) {
      const { data: firData, error: firErr } = await supabase
        .from('production_fir')
        .select('*')
        .in('fir_id', firIdsFromReq);
      if (firErr) console.warn('[QC] load FIR by fir_id:', firErr);
      firs = firData || [];
    }

    const needFallback = qcReqList.filter(r =>
      (r.status === 'pass' || r.status === 'fail') && !r.latest_fir_id
    );

    if (needFallback.length > 0) {
      const fbReqIds = needFallback.map(r => r.id).filter(Boolean);
      const fbSnIds = needFallback.map(r => r.sn_id).filter(Boolean);

      if (fbReqIds.length > 0) {
        try {
          const { data: byReq, error: e1 } = await supabase
            .from('production_fir')
            .select('*')
            .in('qc_request_id', fbReqIds)
            .eq('is_active', true);
          if (!e1 && byReq) {
            byReq.forEach(f => {
              if (!firs.find(x => x.fir_id === f.fir_id)) firs.push(f);
            });
          }
        } catch (e) {
          console.warn('[QC] fallback by qc_request_id gagal:', e.message);
        }
      }

      if (fbSnIds.length > 0) {
        try {
          const { data: bySn, error: e2 } = await supabase
            .from('production_fir')
            .select('*')
            .in('sn_id', fbSnIds)
            .eq('is_active', true)
            .order('created_at', { ascending: false });
          if (!e2 && bySn) {
            bySn.forEach(f => {
              if (!firs.find(x => x.fir_id === f.fir_id)) firs.push(f);
            });
          }
        } catch (e) {
          console.warn('[QC] fallback by sn_id gagal:', e.message);
        }
      }
    }

    const rows = [];

    qcReqList.forEach((r, idx) => {
      const sched = schedules.find(s => s.request_id === r.id);

      let fir = null;
      if (r.latest_fir_id) {
        fir = firs.find(f => f.fir_id === r.latest_fir_id) || null;
      }
      if (!fir) {
        fir = firs.find(f => f.qc_request_id === r.id) || null;
      }
      if (!fir && r.sn_id) {
        fir = firs.find(f => f.sn_id === r.sn_id) || null;
      }

      rows.push({
        source: 'qc_requests',
        qc_count: r.qc_count || (idx + 1),
        request_date: r.request_date,
        request_by: r.requester_name || '-',
        status: r.status || 'pending',
        scheduled_at: sched
          ? `${sched.scheduled_date} ${sched.scheduled_time || ''}`
          : (r.scheduled_at || null),
        inspector: sched ? sched.inspector : null,
        fir: fir || null,
        qc_end_at: r.qc_end_at || (fir ? fir.submitted_at : null),
        notes: r.description || r.technician_note || '-'
      });
    });

    rows.sort((a, b) => (a.qc_count || 0) - (b.qc_count || 0));

    renderQCHistory(rows);
    checkQCStatusAndToggleBtn(rows);

    const lastRow = rows.length > 0 ? rows[rows.length - 1] : null;
    if (lastRow && lastRow.fir) {
      if (Array.isArray(lastRow.fir.checklist) && lastRow.fir.checklist.length > 0) {
        renderQCChecklist(lastRow.fir.checklist);
      }
      else if (Array.isArray(lastRow.fir.function_checks) || Array.isArray(lastRow.fir.electrical_safety)) {
        const mapped = [];

        (lastRow.fir.function_checks || []).forEach(x => {
          const val = x.hasil || '';
          const ok = (val === 'Berfungsi dengan baik' || val === 'Tersedia');
          mapped.push({
            item: x.parameter,
            spesifikasi: x.spesifikasi,
            hasil_ukur: val || '-',
            status: val ? (ok ? 'OK' : 'NOT OK') : 'PENDING',
            note: ''
          });
        });

        (lastRow.fir.electrical_safety || []).forEach(x => {
          mapped.push({
            item: `⚡ ${x.parameter}`,
            spesifikasi: x.spesifikasi,
            hasil_ukur: x.hasil || '-',
            status: x.hasil ? 'OK' : 'PENDING',
            note: ''
          });
        });

        renderQCChecklist(mapped.length > 0 ? mapped : []);
      } else {
        renderQCChecklist([]);
      }
    } else {
      renderQCChecklist([]);
    }

  } catch(err) {
    console.error("Gagal load history QC:", err);
  }
}

function renderQCHistory(rows) {
  const tbody = document.getElementById("historyQCTableBody");
  if (!tbody) return;

  if (!rows || rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:1rem;">Belum ada riwayat pengajuan QC.</td></tr>`;
    return;
  }

  let html = "";
  rows.forEach(row => {
    const statusMap = {
      pending:     `<span style="color:#F59E0B;font-weight:700;">⏳ MENUNGGU JADWAL</span>`,
      scheduled:   `<span style="color:#3B82F6;font-weight:700;">📅 TERJADWAL</span>`,
      in_progress: `<span style="color:#6366F1;font-weight:700;">🔬 SEDANG DI QC</span>`,
      pass:        `<span style="color:#22c55e;font-weight:700;">✅ QC PASS</span>`,
      fail:        `<span style="color:#ef4444;font-weight:700;">❌ QC FAILED</span>`,
      rework:      `<span style="color:#FCD34D;font-weight:700;">🔁 REWORK</span>`,
      closed:      `<span style="color:#94A3B8;font-weight:700;">✔ SELESAI</span>`
    };
    const statusBadge = statusMap[row.status] || `<span style="color:#94A3B8;">${row.status}</span>`;

    let hasilBadge = `<span style="color:#94A3B8;">-</span>`;
    let firInfo = '';

    if (row.fir) {
      if (row.fir.is_all_pass === true) {
        hasilBadge = `<span style="color:#22c55e;font-weight:700;"><i class="fas fa-check-circle"></i> LAIK PAKAI</span>`;
      } else if (row.fir.is_all_pass === false) {
        hasilBadge = `<span style="color:#ef4444;font-weight:700;"><i class="fas fa-times-circle"></i> TIDAK LAIK</span>`;
      } else if (row.fir.status === 'DRAFT') {
        hasilBadge = `<span style="color:#FCD34D;font-weight:600;">📝 DRAFT FIR</span>`;
      }
      if (row.fir.fir_number) {
        firInfo = `<div style="font-size:0.65rem; color:#FCD34D; font-family:monospace; margin-top:2px;">${escapeHtml(row.fir.fir_number)}</div>`;
      }
    } else if (row.status === 'pass') {
      hasilBadge = `<span style="color:#22c55e;font-weight:700;"><i class="fas fa-check-circle"></i> LAIK PAKAI</span>`;
    } else if (row.status === 'fail') {
      hasilBadge = `<span style="color:#ef4444;font-weight:700;"><i class="fas fa-times-circle"></i> TIDAK LAIK</span>`;
    }

    const reqDate = row.request_date ? formatDate(row.request_date) : '-';
    const schedDate = row.scheduled_at
      ? String(row.scheduled_at).replace('T', ' ').split('.')[0].slice(0, 16)
      : '-';
    const qcDate = row.qc_end_at ? formatDate(row.qc_end_at) : '-';

    html += `<tr>
      <td><strong>QC #${row.qc_count || 1}</strong></td>
      <td>${reqDate}</td>
      <td>${escapeHtml(row.request_by)}</td>
      <td>${statusBadge}</td>
      <td style="font-size:0.7rem;">${escapeHtml(schedDate)}</td>
      <td>${escapeHtml(row.inspector || '-')}</td>
      <td>${hasilBadge}${firInfo}</td>
      <td>${qcDate}</td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

function renderQCChecklist(checklist) {
  const tbody = document.getElementById("qcChecklistTableBody");
  if (!tbody) return;

  if (!checklist || checklist.length === 0) {
    tbody.innerHTML = `
      <tr><td>Fisik & Kelengkapan Unit</td><td>Tidak Cacat / Retak</td><td>-</td><td><span class="text-muted">PENDING</span></td><td>-</td></tr>
      <tr><td>Fungsi Power & Display</td><td>Menyala Normal & Respon Sentuh</td><td>-</td><td><span class="text-muted">PENDING</span></td><td>-</td></tr>
      <tr><td>Kinerja Sensor / Output Medis</td><td>Toleransi Error < 2%</td><td>-</td><td><span class="text-muted">PENDING</span></td><td>-</td></tr>
      <tr><td>Keselamatan Listrik (Electrical Safety)</td><td>Lolos Uji Kebocoran Arus</td><td>-</td><td><span class="text-muted">PENDING</span></td><td>-</td></tr>
    `;
    return;
  }

  let html = "";
  checklist.forEach(item => {
    const paramName = item.item || item.parameter || item.step_name || '-';
    const rawStatus = String(item.status || item.result || '').toUpperCase();

    const isOk =
      item.ok === true ||
      rawStatus === 'SESUAI' ||
      rawStatus === 'OK' ||
      rawStatus === 'PASS' ||
      rawStatus === 'LULUS';

    const isPending = rawStatus === 'PENDING' || rawStatus === '';

    const note = item.note || item.catatan || '-';
    const spec = item.spesifikasi || item.standar || item.step_description || '-';

    let statusBadge;
    if (isOk) {
      statusBadge = `<span style="color:#22c55e;font-weight:600;"><i class="fas fa-check"></i> OK</span>`;
    } else if (isPending) {
      statusBadge = `<span class="text-muted">PENDING</span>`;
    } else {
      statusBadge = `<span style="color:#ef4444;font-weight:600;"><i class="fas fa-times"></i> NOT OK</span>`;
    }

    html += `<tr>
      <td><strong>${escapeHtml(paramName)}</strong></td>
      <td>${escapeHtml(spec)}</td>
      <td>${escapeHtml(item.hasil_ukur || item.hasil_uji || '-')}</td>
      <td>${statusBadge}</td>
      <td>${escapeHtml(note)}</td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

function checkQCStatusAndToggleBtn(rows) {
  const btnQC = document.getElementById('btnSendRequestQC');
  if (!btnQC) return;

  const isPassed = (rows || []).some(r => r.status === 'pass');

  if (isPassed) {
    btnQC.disabled = true;
    btnQC.style.opacity = "0.5";
    btnQC.style.cursor = "not-allowed";
    btnQC.innerHTML = `<i class="fas fa-lock"></i> QC SUDAH PASS (Request Dikunci)`;
  } else {
    btnQC.disabled = false;
    btnQC.style.opacity = "1";
    btnQC.style.cursor = "pointer";
    btnQC.innerHTML = `<i class="fas fa-paper-plane"></i> Kirim Request QC`;
  }
}

function subscribeQCRealtime(noService) {
  if (qcRealtimeChannel) {
    try { qcRealtimeChannel.unsubscribe(); } catch(e) {}
    qcRealtimeChannel = null;
  }
  if (!noService) return;

  currentQCService = noService;

  qcRealtimeChannel = supabase
    .channel('qc-realtime-' + noService)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'qc_requests',
      filter: `no_service=eq.${noService}`
    }, (payload) => {
      console.log('[QC Realtime] qc_requests', payload);

      if (payload.eventType === 'UPDATE' && payload.new && payload.old) {
        const oldStatus = payload.old.status;
        const newStatus = payload.new.status;
        if (oldStatus !== newStatus) {
          const msgMap = {
            scheduled:   '📅 QC team sudah menjadwalkan pengujian',
            in_progress: '🔬 QC sedang melakukan pengujian',
            pass:        '✅ QC PASSED — unit laik pakai',
            fail:        '❌ QC FAILED — unit perlu perbaikan ulang',
            rework:      '🔁 Unit dikembalikan untuk rework'
          };
          const msg = msgMap[newStatus] || `Status QC: ${newStatus}`;
          const type = newStatus === 'pass' ? 'success' : newStatus === 'fail' ? 'error' : 'info';
          showMessage(msg, type);
        }
      }
      loadQCHistory(noService);
    })
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'qc_schedules'
    }, (payload) => {
      console.log('[QC Realtime] qc_schedules', payload);
      loadQCHistory(noService);
    })
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'production_fir'
    }, (payload) => {
      console.log('[QC Realtime] production_fir', payload);
      loadQCHistory(noService);
    })
    .subscribe((status) => {
      console.log('[QC Realtime] subscribe status:', status);
    });
}

// ==================== SELESAI SERVICE ====================

async function loadCompletedServices(monthStart = "", monthEnd = "", keyword = "") {
  try {
    showLoading();
    let query = supabase.from('service')
      .select('*')
      .eq('status', 'Selesai')
      .order('tgl_selesai_perbaikan', { ascending: false, nullsFirst: false });

    if (monthStart) {
      query = query.gte('tanggal', `${monthStart}-01`);
    }
    if (monthEnd) {
      const y = parseInt(monthEnd.split('-')[0], 10);
      const m = parseInt(monthEnd.split('-')[1], 10);
      const lastDay = new Date(y, m, 0).getDate();
      query = query.lte('tanggal', `${monthEnd}-${String(lastDay).padStart(2,'0')}`);
    }
    if (keyword) {
      const kw = keyword.replace(/[%,()]/g, '');
      query = query.or(
        `no_service.ilike.%${kw}%,customer.ilike.%${kw}%,sn.ilike.%${kw}%,alat.ilike.%${kw}%`
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    completedServicesCache = data || [];
    renderCompletedServicesTable(completedServicesCache);
  } catch (err) {
    console.error('[Selesai Service] loadCompletedServices:', err);
    showMessage("❌ Error mengambil data service selesai: " + err.message, "error");
    const container = document.getElementById('completedServicesContainer');
    if (container) {
      container.innerHTML = `<div style="text-align:center;padding:2rem;color:#FCA5A5;">
        Error: ${escapeHtml(err.message)}
      </div>`;
    }
  } finally {
    hideLoading();
  }
}

function renderCompletedServicesTable(services) {
  const container = document.getElementById('completedServicesContainer');
  if (!container) return;

  if (!services || services.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:2rem;color:#6b7280;">
        <i class="fas fa-inbox" style="font-size:2rem;display:block;margin-bottom:10px;opacity:0.4;"></i>
        Belum ada service yang selesai.
      </div>`;
    return;
  }

  let html = `<table class="service-table"><thead><tr>
    <th>Tanggal</th>
    <th>No Service</th>
    <th>Customer</th>
    <th>Alat</th>
    <th>SN</th>
    <th>Teknisi</th>
    <th>Tgl Selesai</th>
    <th>Status QC</th>
    <th style="min-width:230px;">Aksi</th>
  </tr></thead><tbody>`;

  services.forEach(s => {
    let formattedDate = s.tanggal || '-';
    try { if (s.tanggal) formattedDate = new Date(s.tanggal).toLocaleDateString('id-ID'); } catch (e) {}

    let tglSelesai = '-';
    if (s.tgl_selesai_perbaikan) {
      try { tglSelesai = new Date(s.tgl_selesai_perbaikan).toLocaleDateString('id-ID'); }
      catch (e) { tglSelesai = s.tgl_selesai_perbaikan; }
    }

    const noServiceSafe = escapeHtml(s.no_service);

    html += `<tr>
      <td>${formattedDate}</td>
      <td><strong>${noServiceSafe}</strong></td>
      <td>${escapeHtml(s.customer)}</td>
      <td>${escapeHtml(s.alat)}</td>
      <td>${escapeHtml(s.sn)}</td>
      <td>${escapeHtml(s.teknisi)}</td>
      <td>${escapeHtml(tglSelesai)}</td>
      <td id="qc-status-${noServiceSafe}">
        <span class="text-muted" style="font-size:0.7rem;">
          <i class="fas fa-spinner fa-spin"></i>
        </span>
      </td>
      <td style="white-space:nowrap;">
        <button type="button" class="btn-secondary"
                onclick="handleServiceClick('${noServiceSafe}')"
                title="Buka detail service">
          <i class="fas fa-eye"></i>
        </button>
        <button type="button" class="btn-secondary"
                onclick="printCompletedServiceReport('${noServiceSafe}')"
                title="Cetak Laporan Service">
          <i class="fas fa-print"></i> Laporan
        </button>
        <button type="button" class="btn-secondary btn-fir"
                onclick="printCompletedServiceFir('${noServiceSafe}')"
                title="Cetak FIR (Sertifikat QC)">
          <i class="fas fa-file-medical-alt"></i> Cetak FIR
        </button>
      </td>
    </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;

  services.forEach(s => loadQCStatusForRow(s.no_service));
}

async function loadQCStatusForRow(noService) {
  if (!noService) return;
  try {
    const { data } = await supabase
      .from('qc_requests')
      .select('status, latest_fir_id, request_date')
      .eq('no_service', noService)
      .order('request_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    const el = document.getElementById(`qc-status-${noService}`);
    if (!el) return;

    if (!data) {
      el.innerHTML = '<span class="text-muted" style="font-size:0.7rem;">Belum QC</span>';
      return;
    }

    const map = {
      pending:     '<span class="qc-badge qc-pending">⏳ Menunggu</span>',
      scheduled:   '<span class="qc-badge qc-pending">📅 Terjadwal</span>',
      in_progress: '<span class="qc-badge qc-progress">🔬 In Progress</span>',
      pass:        '<span class="qc-badge qc-pass">✅ QC PASS</span>',
      fail:        '<span class="qc-badge qc-fail">❌ QC FAIL</span>',
      rework:      '<span class="qc-badge qc-pending">🔁 Rework</span>',
      closed:      '<span class="qc-badge qc-none">✔ Closed</span>'
    };
    el.innerHTML = map[data.status] || `<span class="qc-badge qc-none">${escapeHtml(data.status)}</span>`;
  } catch (e) {
    const el = document.getElementById(`qc-status-${noService}`);
    if (el) el.innerHTML = '<span class="text-muted" style="font-size:0.7rem;">-</span>';
  }
}

function filterCompletedServices() {
  const q = (document.getElementById('searchSelesaiService')?.value || '').trim().toLowerCase();
  const monthStart = document.getElementById('selesaiMonthStart')?.value || '';
  const monthEnd = document.getElementById('selesaiMonthEnd')?.value || '';

  if (monthStart || monthEnd) {
    loadCompletedServices(monthStart, monthEnd, q);
    return;
  }

  let rows = completedServicesCache || [];
  if (q) {
    rows = rows.filter(s =>
      String(s.no_service || '').toLowerCase().includes(q) ||
      String(s.customer || '').toLowerCase().includes(q) ||
      String(s.sn || '').toLowerCase().includes(q) ||
      String(s.alat || '').toLowerCase().includes(q)
    );
  }
  renderCompletedServicesTable(rows);
}

function printCompletedServiceReport(noService) {
  if (!noService) { showMessage("⚠️ No Service tidak valid.", "error"); return; }
  window.open(`servicereport.html?noService=${encodeURIComponent(noService)}`, "_blank");
}

async function printCompletedServiceFir(noService) {
  if (!noService) { showMessage("⚠️ No Service tidak valid.", "error"); return; }

  showLoading();
  try {
    const { data: sData } = await supabase
      .from('service')
      .select('sn, alat, tipe_alat')
      .eq('no_service', noService)
      .maybeSingle();

    const { data: qcReqs, error } = await supabase
      .from('qc_requests')
      .select('id, latest_fir_id, status, request_date, sn_id, sn_produksi, sn_customer')
      .eq('no_service', noService)
      .order('request_date', { ascending: false });

    if (error) throw error;

    let firId = null;

    const withFir = (qcReqs || []).filter(r => r.latest_fir_id);
    if (withFir.length > 0) {
      firId = withFir[0].latest_fir_id;
      console.log('[Cetak FIR] Fallback 1 (latest_fir_id):', firId);
    }

    if (!firId && qcReqs && qcReqs.length > 0) {
      const reqIds = qcReqs.map(r => r.id).filter(Boolean);
      if (reqIds.length > 0) {
        try {
          const { data: firByQc } = await supabase
            .from('production_fir')
            .select('fir_id')
            .in('qc_request_id', reqIds)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1);
          if (firByQc && firByQc.length > 0) {
            firId = firByQc[0].fir_id;
            console.log('[Cetak FIR] Fallback 2 (qc_request_id):', firId);
          }
        } catch(e) { console.warn('[Cetak FIR] Fallback 2 error:', e.message); }
      }
    }

    if (!firId && qcReqs && qcReqs.length > 0) {
      const snIds = qcReqs.map(r => r.sn_id).filter(Boolean);
      if (snIds.length > 0) {
        try {
          const { data: firBySn } = await supabase
            .from('production_fir')
            .select('fir_id')
            .in('sn_id', snIds)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1);
          if (firBySn && firBySn.length > 0) {
            firId = firBySn[0].fir_id;
            console.log('[Cetak FIR] Fallback 3 (sn_id):', firId);
          }
        } catch(e) { console.warn('[Cetak FIR] Fallback 3 error:', e.message); }
      }
    }

    if (!firId && sData && sData.sn) {
      try {
        const { data: firBySn2 } = await supabase
          .from('production_fir')
          .select('fir_id')
          .or(`sn_produksi.eq.${sData.sn},sn_id.eq.${sData.sn}`)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1);
        if (firBySn2 && firBySn2.length > 0) {
          firId = firBySn2[0].fir_id;
          console.log('[Cetak FIR] Fallback 4 (service.sn):', firId);
        }
      } catch(e) { console.warn('[Cetak FIR] Fallback 4 error:', e.message); }
    }

    if (!firId) {
      showMessage("⚠️ Belum ada FIR untuk service ini. Selesaikan proses QC terlebih dahulu.", "warning");
      return;
    }

    window.open(`firprint.html?firId=${encodeURIComponent(firId)}`, "_blank");

  } catch (err) {
    console.error('[Cetak FIR]', err);
    showMessage("❌ Gagal memuat FIR: " + err.message, "error");
  } finally {
    hideLoading();
  }
}

// ================================================================
// INPUT MASTER SPAREPART
// ================================================================

async function loadMasterFormDropdowns() {
  try {
    const { data: manufData } = await supabase
      .from('master_manufacturer')
      .select('*')
      .order('manufacturer_name');
    newItemMasterManufacturers = manufData || [];

    const { data: prodData } = await supabase
      .from('master_product')
      .select('*');
    newItemMasterProducts = prodData || [];

    populateNewItemManufDropdown();
    populateNewItemProductDropdown();
  } catch (e) {
    console.warn('[MasterSparepart] loadMasterFormDropdowns:', e.message);
  }
}

function getManufName(m) {
  return m?.manufacturer_name || m?.nama_manufacturer || m?.name || m?.manufacturer || '';
}

function getProductName(p) {
  return p?.product_name || p?.nama_product || p?.name || p?.product || p?.title || '';
}

function getProductModel(p) {
  return p?.model || p?.tipe || p?.type || p?.model_name || '';
}

function populateNewItemManufDropdown() {
  const sel = document.getElementById('newItemManufacturer');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">-- Pilih Manufacturer --</option>';
  const names = new Set();
  newItemMasterManufacturers.forEach(m => {
    const n = getManufName(m);
    if (n && !names.has(n)) names.add(n);
  });
  [...names].sort().forEach(n => sel.appendChild(new Option(n, n)));
  if (current) sel.value = current;
}

function populateNewItemProductDropdown(filterManuf = '') {
  const sel = document.getElementById('newItemProduct');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Product --</option>';

  const seen = new Set();
  newItemMasterProducts.forEach(p => {
    const pName = getProductName(p);
    if (!pName || seen.has(pName)) return;
    const pManuf = getManufName(p) || p.manufacturer_name || p.manufacturer || '';
    if (filterManuf && pManuf && pManuf !== filterManuf) return;
    seen.add(pName);
    sel.appendChild(new Option(pName, pName));
  });
}

function populateNewItemModelDropdown(productName = '') {
  const sel = document.getElementById('newItemModel');
  if (!sel) return;
  sel.innerHTML = '<option value="">-- Pilih Tipe --</option>';

  const models = new Set();
  newItemMasterProducts.forEach(p => {
    const pName = getProductName(p);
    if (productName && pName !== productName) return;
    const mdl = getProductModel(p);
    if (mdl) models.add(mdl);
  });

  if (models.size === 0) {
    sel.innerHTML = '<option value="">-- Tidak ada data tipe (input manual di Item Name) --</option>';
    return;
  }

  [...models].sort().forEach(m => sel.appendChild(new Option(m, m)));
}

function onNewItemManufChange() {
  const manuf = document.getElementById('newItemManufacturer')?.value || '';
  populateNewItemProductDropdown(manuf);
  populateNewItemModelDropdown('');
}

function onNewItemProductChange() {
  const productName = document.getElementById('newItemProduct')?.value || '';
  populateNewItemModelDropdown(productName);
}

async function saveNewMasterItem() {
  const manufacturer = document.getElementById('newItemManufacturer')?.value.trim();
  const product      = document.getElementById('newItemProduct')?.value.trim();
  const model        = document.getElementById('newItemModel')?.value.trim();
  const itemCode     = document.getElementById('newItemCode')?.value.trim().toUpperCase();
  const itemName     = document.getElementById('newItemName')?.value.trim();
  const category     = document.getElementById('newItemCategory')?.value.trim() || 'SPAREPART';
  const listCategory = document.getElementById('newItemListCategory')?.value.trim() || '-';
  const unit         = document.getElementById('newItemUnit')?.value.trim().toUpperCase() || 'PCS';
  const minStock     = parseInt(document.getElementById('newItemMinStock')?.value) || 0;
  const initialStock = parseInt(document.getElementById('newItemInitialStock')?.value) || 0;
  const unitCost     = parseFloat(document.getElementById('newItemUnitCost')?.value) || 0;
  const notes        = document.getElementById('newItemNotes')?.value.trim() || '';

  if (!manufacturer) { showMessage('⚠️ Manufacturer wajib dipilih.', 'error'); return; }
  if (!product)      { showMessage('⚠️ Product wajib dipilih.', 'error'); return; }
  if (!itemCode)     { showMessage('⚠️ Item Code wajib diisi.', 'error'); return; }
  if (!itemName)     { showMessage('⚠️ Item Name wajib diisi.', 'error'); return; }

  showLoading();
  try {
    const { data: existing } = await supabase
      .from('master_item')
      .select('item_code')
      .eq('item_code', itemCode)
      .maybeSingle();

    if (existing) {
      showMessage(`❌ Item Code "${itemCode}" sudah ada di Master Item.`, 'error');
      return;
    }

    const fullName = model ? `${product} - ${model}` : product;
    const itemNameFinal = itemName || fullName;

    const payloadMaster = {
      item_code: itemCode,
      item_name: itemNameFinal,
      manufacturer_name: manufacturer,
      product_name: product,
      model: model || null,
      category: category,
      list_category: listCategory,
      unit: unit,
      min_stock: minStock
    };

    const { error: e1 } = await supabase.from('master_item').insert([payloadMaster]);
    if (e1) throw e1;

    const user = getLoginUser();
    const createdBy = user ? (user.nama || user.namaLengkap || 'SERVICE') : 'SERVICE';

    const inPayload = {
      transaction_id: 'IN-SPARE-' + Date.now().toString().slice(-6),
      transaction_date: new Date().toISOString(),
      manufacturer_name: manufacturer,
      category: category,
      list_category: listCategory,
      item_code: itemCode,
      item_name: itemNameFinal,
      qty_in: initialStock,
      unit: unit,
      garansi: '-',
      expired_date: null,
      sn: '-',
      harga: unitCost,
      pajak: 0,
      total_harga: initialStock * unitCost,
      rak: '-',
      lokasi_gudang: 'Gudang Service',
      source_type: 'Service Master Input',
      reference_no: '-',
      notes: `Input Master Sparepart Baru dari Service${notes ? ' — ' + notes : ''}`,
      created_by: createdBy,
      created_date: new Date().toISOString()
    };

    const { error: e2 } = await safeInsertInventoryIn([inPayload]);
    if (e2) console.warn('[MasterSparepart] inventory_in gagal:', e2);

    if (initialStock > 0) {
      masterStockMap[itemCode] = {
        current_stock: initialStock,
        min_stock: minStock,
        stock_status: 'Aman'
      };
    }

    showMessage(
      `✅ Master Item "${itemCode}" tersimpan${initialStock > 0 ? ` (+${initialStock} ${unit} stok awal)` : ''}.`,
      'success'
    );

    resetNewItemForm();
    await Promise.all([
      loadMasterFormDropdowns(),
      fetchMasterInventoryData(),
      loadMasterItemsList(),
      loadSparepartInputHistory()
    ]);
    filterSparepartItemDropdown();

  } catch (e) {
    console.error('[MasterSparepart] saveNewMasterItem:', e);
    showMessage('❌ Gagal simpan: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

function resetNewItemForm() {
  ['newItemManufacturer','newItemProduct','newItemModel','newItemCode','newItemName',
   'newItemListCategory','newItemNotes'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const catEl = document.getElementById('newItemCategory'); if (catEl) catEl.value = 'SPAREPART';
  const unitEl = document.getElementById('newItemUnit'); if (unitEl) unitEl.value = 'PCS';
  const minEl = document.getElementById('newItemMinStock'); if (minEl) minEl.value = '5';
  const initEl = document.getElementById('newItemInitialStock'); if (initEl) initEl.value = '0';
  const costEl = document.getElementById('newItemUnitCost'); if (costEl) costEl.value = '0';
}

async function loadMasterItemsList() {
  const tbody = document.getElementById('masterItemsTableBody');
  if (!tbody) return;

  try {
    const { data: items, error: e1 } = await supabase
      .from('master_item')
      .select('*')
      .order('item_code');
    if (e1) throw e1;
    newItemMasterItems = items || [];

    const { data: stockData, error: e2 } = await supabase
      .from('total_stok')
      .select('item_code, current_stock, min_stock, stock_status');
    if (!e2) newItemTotalStock = stockData || [];
    else newItemTotalStock = [];

    const badge = document.getElementById('masterItemsCountBadge');
    if (badge) badge.textContent = `(${newItemMasterItems.length} item)`;

    if (newItemMasterItems.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada Master Item.</td></tr>`;
      return;
    }

    let fallbackStock = {};
    if (newItemTotalStock.length === 0) {
      try {
        const [insRes, outsRes] = await Promise.all([
          supabase.from('inventory_in').select('item_code, qty_in'),
          supabase.from('inventory_out').select('item_code, qty_out')
        ]);
        (insRes.data || []).forEach(r => {
          fallbackStock[r.item_code] = (fallbackStock[r.item_code] || 0) + (parseFloat(r.qty_in) || 0);
        });
        (outsRes.data || []).forEach(r => {
          fallbackStock[r.item_code] = (fallbackStock[r.item_code] || 0) - (parseFloat(r.qty_out) || 0);
        });
      } catch (e) { console.warn('fallback stock error:', e); }
    }

    let html = '';
    newItemMasterItems.forEach(item => {
      const code = item.item_code || '-';
      const stockRow = newItemTotalStock.find(s => String(s.item_code) === String(code));
      const stock = stockRow
        ? Number(stockRow.current_stock || 0)
        : (fallbackStock[code] || 0);
      const minStk = stockRow
        ? Number(stockRow.min_stock || item.min_stock || 0)
        : (item.min_stock || 0);

      let statusBadge;
      if (stock <= 0)                 statusBadge = `<span class="qc-badge qc-fail">❌ HABIS</span>`;
      else if (stock <= minStk)       statusBadge = `<span class="qc-badge qc-pending">⚠️ REORDER</span>`;
      else                            statusBadge = `<span class="qc-badge qc-pass">✅ AMAN</span>`;

      const productInfo = item.model
        ? `${escapeHtml(item.product_name || '-')} <small style="color:#94A3B8;">/ ${escapeHtml(item.model)}</small>`
        : escapeHtml(item.product_name || '-');

      html += `<tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(code)}</strong></td>
        <td>${escapeHtml(item.item_name || '-')}</td>
        <td>${escapeHtml(item.manufacturer_name || '-')}</td>
        <td>${productInfo}</td>
        <td>${escapeHtml(item.category || '-')}</td>
        <td>${escapeHtml(item.unit || 'PCS')}</td>
        <td style="font-weight:bold; color:${stock > 0 ? '#6EE7B7' : '#FCA5A5'};">${stock}</td>
        <td style="color:#94A3B8;">${minStk}</td>
        <td>${statusBadge}</td>
        <td style="white-space:nowrap;">
          <button type="button" class="btn-secondary" style="padding:4px 10px; font-size:0.7rem;"
                  onclick="editMasterItem('${escapeHtml(code)}')" title="Edit">
            <i class="fas fa-pen"></i>
          </button>
          <button type="button" class="btn-danger" style="padding:4px 10px; font-size:0.7rem;"
                  onclick="deleteMasterItem('${escapeHtml(code)}')" title="Hapus">
            <i class="fas fa-trash"></i>
          </button>
        </td>
      </tr>`;
    });
    tbody.innerHTML = html;

  } catch (e) {
    console.error('[MasterSparepart] loadMasterItemsList:', e);
    tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  }
}

async function editMasterItem(itemCode) {
  const item = newItemMasterItems.find(i => String(i.item_code) === String(itemCode));
  if (!item) { showMessage('Item tidak ditemukan.', 'error'); return; }

  const newName = prompt('Item Name:', item.item_name || '');
  if (newName === null) return;
  const newCategory = prompt('Category:', item.category || 'SPAREPART');
  if (newCategory === null) return;
  const newUnit = prompt('Unit:', item.unit || 'PCS');
  if (newUnit === null) return;
  const newMinStock = prompt('Min Stock:', item.min_stock || 0);
  if (newMinStock === null) return;

  showLoading();
  try {
    const { error } = await supabase.from('master_item').update({
      item_name: newName.trim() || item.item_name,
      category: newCategory.trim().toUpperCase() || item.category,
      unit: newUnit.trim().toUpperCase() || item.unit,
      min_stock: parseInt(newMinStock) || 0
    }).eq('item_code', itemCode);

    if (error) throw error;
    showMessage(`✅ Item "${itemCode}" diperbarui.`, 'success');
    await Promise.all([
      fetchMasterInventoryData(),
      loadMasterItemsList()
    ]);
    filterSparepartItemDropdown();
  } catch (e) {
    showMessage('❌ Gagal update: ' + e.message, 'error');
  } finally { hideLoading(); }
}

async function deleteMasterItem(itemCode) {
  if (!confirm(`Hapus Master Item "${itemCode}"?\n\nItem akan hilang dari dropdown. Transaksi lama tetap tersimpan.`)) return;

  showLoading();
  try {
    const { error } = await supabase
      .from('master_item')
      .delete()
      .eq('item_code', itemCode);
    if (error) throw error;
    showMessage(`✅ Item "${itemCode}" dihapus dari Master.`, 'success');
    await Promise.all([
      fetchMasterInventoryData(),
      loadMasterItemsList()
    ]);
    filterSparepartItemDropdown();
  } catch (e) {
    showMessage('❌ Gagal hapus: ' + e.message, 'error');
  } finally { hideLoading(); }
}

// ==================== INTEGRATED SPAREPART & INVENTORY LOGIC ====================
async function initSparepartModule() {
  await fetchMasterInventoryData();
  await detectSparepartServiceColumn();

  const catEl = document.getElementById('soCategory');
  if (catEl) catEl.addEventListener('change', filterSparepartItemDropdown);

  const manufEl = document.getElementById('soManufacturer');
  if (manufEl) manufEl.addEventListener('change', filterSparepartItemDropdown);

  const itemCodeEl = document.getElementById('soItemCode');
  if (itemCodeEl) itemCodeEl.addEventListener('change', onSparepartItemChange);

  const qtyEl = document.getElementById('soQtyOut');
  if (qtyEl) qtyEl.addEventListener('input', calculateSparepartCost);

  const costEl = document.getElementById('soUnitCost');
  if (costEl) costEl.addEventListener('input', calculateSparepartCost);
}

async function fetchMasterInventoryData() {
  try {
    let { data: manufData, error: manufErr } = await supabase
      .from('master_manufacturer')
      .select('*')
      .order('manufacturer_name');

    if (manufErr || !manufData || manufData.length === 0) {
      const resFallback = await supabase.from('manufacturer').select('*');
      manufData = resFallback.data || [];
    }

    if (manufData) {
      masterManufacturers = manufData;
      populateSparepartManufDropdown();
    }

    let { data: itemData, error: itemErr } = await supabase
      .from('master_item')
      .select('*');

    if (itemErr || !itemData || itemData.length === 0) {
      const { data: productData } = await supabase.from('product').select('*');
      itemData = productData || [];
    }

    masterItems = itemData || [];
    console.log("Master Items berhasil dimuat:", masterItems);

    try {
      const { data: stockData, error: stockErr } = await supabase
        .from('total_stok')
        .select('item_code, current_stock, min_stock, stock_status');

      if (!stockErr && stockData) {
        masterStockMap = {};
        stockData.forEach(s => {
          const key = String(s.item_code || '').trim();
          if (!key) return;
          masterStockMap[key] = {
            current_stock: Number(s.current_stock || 0),
            min_stock:     Number(s.min_stock || 0),
            stock_status:  s.stock_status || ''
          };
        });
        console.log(`[Stock] ✅ total_stok loaded: ${Object.keys(masterStockMap).length} item`);
      } else {
        console.warn('[Stock] ⚠️ Gagal load total_stok:', stockErr);
        masterStockMap = {};
      }
    } catch (e) {
      console.warn('[Stock] Exception saat load total_stok:', e);
      masterStockMap = {};
    }

    filterSparepartItemDropdown();
  } catch (err) {
    console.error("Gagal memuat Master Data Inventory Supabase:", err);
  }
}

function populateSparepartManufDropdown() {
  const sel = document.getElementById('soManufacturer');
  if (!sel) return;

  const currentVal = sel.value;
  sel.innerHTML = '<option value="">-- Semua / Pilih Manufacturer --</option>';

  masterManufacturers.forEach(m => {
    const name = m.manufacturer_name || m.nama_manufacturer || m.name || m.manufacturer;
    const id = m.manufacturer_id || m.id || name;
    if (name) sel.appendChild(new Option(name, id));
  });

  if (currentVal) sel.value = currentVal;
}

function filterSparepartItemDropdown() {
  const catEl = document.getElementById('soCategory');
  const manufEl = document.getElementById('soManufacturer');
  const itemSel = document.getElementById('soItemCode');
  if (!itemSel) return;

  const selectedCategory = catEl ? catEl.value.trim().toUpperCase() : '';
  const selectedManuf = manufEl ? manufEl.value.trim() : '';

  const formAlatEl = document.querySelector('input[name="alat"]');
  const selectedAlat = formAlatEl ? formAlatEl.value.trim().toUpperCase() : '';

  const formTipeAlatEl = document.querySelector('input[name="tipe_alat"]');
  const selectedTipeAlat = formTipeAlatEl ? formTipeAlatEl.value.trim().toUpperCase() : '';

  itemSel.innerHTML = '<option value="">-- Pilih Item Sparepart --</option>';

  if (!masterItems || masterItems.length === 0) {
    console.warn("masterItems kosong.");
    return;
  }

  let filtered = masterItems.filter(i => {
    const itemCat = String(i.category || i.kategori || '').trim().toUpperCase();
    const catMatch = !selectedCategory || selectedCategory === 'SPAREPART' || itemCat === selectedCategory || itemCat === '';

    let manufMatch = true;
    if (selectedManuf) {
      const itemManufId = String(i.manufacturer_id || i.id_manufacturer || '').trim();
      const itemManufName = String(i.manufacturer || i.manufacturer_name || '').trim().toUpperCase();
      const selectedManufText = manufEl.options[manufEl.selectedIndex] ? manufEl.options[manufEl.selectedIndex].text.trim().toUpperCase() : '';

      manufMatch = (itemManufId === selectedManuf) ||
                   (itemManufName === selectedManuf.toUpperCase()) ||
                   (itemManufName === selectedManufText);
    }

    let alatMatch = true;
    if (selectedAlat || selectedTipeAlat) {
      const itemAlat = String(i.nama_alat || i.alat || i.device_name || i.item_name || '').toUpperCase();
      const itemTipe = String(i.tipe_alat || i.model || i.type || i.tipe || '').toUpperCase();
      const itemListCat = String(i.list_category || '').toUpperCase();

      const matchAlat = !selectedAlat || itemAlat.includes(selectedAlat) || itemListCat.includes(selectedAlat) || selectedAlat.includes(itemAlat);
      const matchTipe = !selectedTipeAlat || itemTipe.includes(selectedTipeAlat) || itemListCat.includes(selectedTipeAlat) || selectedTipeAlat.includes(itemTipe);

      alatMatch = matchAlat && matchTipe;
    }

    return catMatch && manufMatch && alatMatch;
  });

  if (filtered.length === 0 && (selectedAlat || selectedTipeAlat)) {
    filtered = masterItems.filter(i => {
      const itemCat = String(i.category || i.kategori || '').trim().toUpperCase();
      const catMatch = !selectedCategory || selectedCategory === 'SPAREPART' || itemCat === selectedCategory || itemCat === '';

      let manufMatch = true;
      if (selectedManuf) {
        const itemManufId = String(i.manufacturer_id || i.id_manufacturer || '').trim();
        const itemManufName = String(i.manufacturer || i.manufacturer_name || '').trim().toUpperCase();
        const selectedManufText = manufEl.options[manufEl.selectedIndex] ? manufEl.options[manufEl.selectedIndex].text.trim().toUpperCase() : '';

        manufMatch = (itemManufId === selectedManuf) ||
                     (itemManufName === selectedManuf.toUpperCase()) ||
                     (itemManufName === selectedManufText);
      }
      return catMatch && manufMatch;
    });
  }

  if (filtered.length === 0) {
    filtered = masterItems;
  }

  filtered.forEach(item => {
    const code = String(item.item_code || item.code || item.sku || item.kode_barang || '').trim();
    const name = String(item.item_name || item.name || item.nama_barang || item.nama || '').trim();

    if (code || name) {
      const itemValue = code || name;
      const itemLabel = code && name && code !== name ? `${code} - ${name}` : (name || code);
      itemSel.appendChild(new Option(itemLabel, itemValue));
    }
  });
}

// ================================================================
// onSparepartItemChange — 3 LEVEL FALLBACK
// ================================================================
async function onSparepartItemChange() {
  const code = document.getElementById('soItemCode').value;
  const stockEl = document.getElementById('soTotalStock');

  if (!code) {
    if (stockEl) { stockEl.value = '0'; stockEl.className = ''; }
    return;
  }

  const matched = masterItems.find(i => {
    const itemCode = String(i.item_code || i.code || i.sku || i.kode_barang || '').trim();
    const itemName = String(i.item_name || i.name || i.nama_barang || i.nama || '').trim();
    return itemCode === code || itemName === code;
  });

  if (matched) {
    const listCatEl = document.getElementById('soListCategory');
    if (listCatEl) listCatEl.value = matched.list_category || matched.category || matched.kategori || '-';

    const manufId = matched.manufacturer_id || matched.id_manufacturer;
    if (manufId && document.getElementById('soManufacturer')) {
      document.getElementById('soManufacturer').value = manufId;
    }

    const unitEl = document.getElementById('soUnit');
    if (unitEl) unitEl.value = matched.unit || matched.satuan || 'PCS';

    const costEl = document.getElementById('soUnitCost');
    if (costEl) costEl.value = matched.unit_cost || matched.cost || matched.harga || 0;
  }

  const itemCodeStr = String(
    (matched && (matched.item_code || matched.code || matched.sku || matched.kode_barang)) || code
  ).trim();

  console.log('[Stock] 🔎 Looking up stock for:', itemCodeStr);

  let stockVal = 0;
  let minStk = 0;
  let source = '';

  if (masterStockMap[itemCodeStr]) {
    stockVal = masterStockMap[itemCodeStr].current_stock;
    minStk   = masterStockMap[itemCodeStr].min_stock;
    source   = 'cache (total_stok)';
  } else {
    try {
      const { data, error } = await supabase
        .from('total_stok')
        .select('current_stock, min_stock, stock_status')
        .eq('item_code', itemCodeStr)
        .maybeSingle();

      if (!error && data) {
        stockVal = Number(data.current_stock || 0);
        minStk   = Number(data.min_stock || 0);
        masterStockMap[itemCodeStr] = {
          current_stock: stockVal,
          min_stock: minStk,
          stock_status: data.stock_status || ''
        };
        source = 'live total_stok';
      }
    } catch (e) {
      console.warn('[Stock] Level 2 (total_stok) error:', e);
    }

    if (source === '') {
      try {
        console.log('[Stock] ⚠️ Item tidak ada di total_stok. Fallback hitung dari inventory_in/out...');

        const [inRes, outRes] = await Promise.all([
          supabase.from('inventory_in').select('qty_in').eq('item_code', itemCodeStr),
          supabase.from('inventory_out').select('qty_out').eq('item_code', itemCodeStr)
        ]);

        const totalIn  = (inRes.data  || []).reduce((sum, r) => sum + (parseFloat(r.qty_in)  || 0), 0);
        const totalOut = (outRes.data || []).reduce((sum, r) => sum + (parseFloat(r.qty_out) || 0), 0);

        stockVal = totalIn - totalOut;
        if (stockVal < 0) stockVal = 0;
        minStk = matched ? (matched.min_stock || 5) : 5;
        source = `fallback (IN ${totalIn} − OUT ${totalOut})`;

        masterStockMap[itemCodeStr] = {
          current_stock: stockVal,
          min_stock: minStk,
          stock_status: ''
        };

        console.log(`[Stock] Fallback result → IN=${totalIn}, OUT=${totalOut}, STOCK=${stockVal}`);
      } catch (e) {
        console.warn('[Stock] Level 3 (fallback) error:', e);
      }
    }
  }

  if (stockEl) {
    stockEl.value = stockVal;
    stockEl.className = stockVal <= 0
      ? 'stock-out'
      : (stockVal <= (minStk || 5) ? 'stock-low' : 'stock-available');
  }

  console.log(`[Stock] ✅ Resolved: "${itemCodeStr}" = ${stockVal} (source: ${source})`);

  calculateSparepartCost();
}

function calculateSparepartCost() {
  const qty = parseFloat(document.getElementById('soQtyOut')?.value) || 0;
  const cost = parseFloat(document.getElementById('soUnitCost')?.value) || 0;
  const totalEl = document.getElementById('soTotalCost');
  if (totalEl) totalEl.value = (qty * cost).toFixed(2);
}

function addSparepartToTempList() {
  const noService = document.getElementById('soPoNumber').value || document.getElementById('noServiceField').value;
  const itemCode = document.getElementById('soItemCode').value;
  const qtyOut = parseFloat(document.getElementById('soQtyOut').value) || 0;
  const currentStock = parseFloat(document.getElementById('soTotalStock').value) || 0;

  if (!noService) {
    showMessage('⚠️ Pilih / Muat No Service terlebih dahulu!', 'error');
    return;
  }
  if (!itemCode || qtyOut <= 0) {
    showMessage('⚠️ Pilih Item Sparepart dan QTY_OUT secara valid!', 'error');
    return;
  }
  if (qtyOut > currentStock) {
    showMessage(`⚠️ Stok tidak mencukupi! Stok saat ini: ${currentStock}`, 'error');
    return;
  }

  const matched = masterItems.find(i => String(i.item_code || i.code || i.sku || i.item_name || i.name || '').trim() === String(itemCode).trim());
  const manufId = document.getElementById('soManufacturer').value || (matched ? (matched.manufacturer_id || matched.id_manufacturer) : null);
  const manufObj = masterManufacturers.find(m => (m.manufacturer_id || m.id) === manufId);
  const manufName = manufObj ? (manufObj.manufacturer_name || manufObj.nama_manufacturer) : (matched ? (matched.manufacturer_name || '-') : '-');

  const transDate = document.getElementById('soTransactionDate').value || new Date().toISOString();

  const data = {
    noService: noService,
    transactionDate: transDate,
    category: document.getElementById('soCategory').value || 'SPAREPART',
    listCategory: document.getElementById('soListCategory').value || '-',
    manufacturer_id: manufId,
    manufacturer_name: manufName,
    product_id: matched ? (matched.product_id || matched.item_id || matched.id) : null,
    itemCode: itemCode,
    itemName: matched ? (matched.item_name || matched.name || matched.nama_barang) : '-',
    qtyOut: qtyOut,
    unit: document.getElementById('soUnit').value || 'PCS',
    unitCost: parseFloat(document.getElementById('soUnitCost').value) || 0,
    totalCost: parseFloat(document.getElementById('soTotalCost').value) || 0,
    remark: document.getElementById('soRemark').value || '-'
  };

  tempSparepartList.push(data);
  renderTempSparepartTable();
  resetSparepartForm();
  showMessage('✅ Sparepart berhasil ditambahkan ke daftar sementara', 'success');
}

function renderTempSparepartTable() {
  const tbody = document.getElementById('tempStockOutBody');
  if (!tbody) return;

  if (tempSparepartList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada sparepart ditambahkan ke daftar.</td></tr>`;
    return;
  }

  let html = '';
  tempSparepartList.forEach((item, index) => {
    html += `<tr>
      <td><strong>${escapeHtml(item.noService)}</strong></td>
      <td>${escapeHtml(item.manufacturer_name)}</td>
      <td>${escapeHtml(item.category)}</td>
      <td>${escapeHtml(item.listCategory)}</td>
      <td><strong>${escapeHtml(item.itemCode)}</strong></td>
      <td>${escapeHtml(item.itemName)}</td>
      <td style="color:#FCA5A5;font-weight:bold;">-${item.qtyOut}</td>
      <td>${escapeHtml(item.unit)}</td>
      <td>${item.unitCost}</td>
      <td>${item.totalCost}</td>
      <td>${escapeHtml(item.remark)}</td>
      <td><button type="button" class="btn-danger" onclick="removeTempSparepart(${index})"><i class="fas fa-trash"></i></button></td>
    </tr>`;
  });
  tbody.innerHTML = html;
}

function removeTempSparepart(index) {
  tempSparepartList.splice(index, 1);
  renderTempSparepartTable();
}

function resetSparepartForm() {
  document.getElementById('soItemCode').value = '';
  document.getElementById('soListCategory').value = '';
  document.getElementById('soTotalStock').value = '0';
  document.getElementById('soQtyOut').value = '1';
  document.getElementById('soUnitCost').value = '';
  document.getElementById('soTotalCost').value = '';
  document.getElementById('soRemark').value = '';
}

async function generateStockoutId() {
  const { data } = await supabase
    .from('sparepart')
    .select('stockout_id')
    .ilike('stockout_id', 'SPART-%')
    .order('stockout_id', { ascending: false })
    .limit(1);

  let maxNum = 0;
  if (data && data.length > 0) {
    const num = parseInt(data[0].stockout_id.replace(/[^0-9]/g, ""), 10);
    if (!isNaN(num)) maxNum = num;
  }
  return maxNum + 1;
}

async function safeInsertSparepart(rows) {
  let { error } = await supabase.from('sparepart').insert(rows);
  if (!error) return { error: null };

  const errMsg = error.message || '';
  const colMatch =
    errMsg.match(/Could not find the '([^']+)' column/i) ||
    errMsg.match(/column "([^"]+)" of relation/i) ||
    errMsg.match(/column [a-zA-Z_]+\.([a-z_0-9]+) does not exist/i) ||
    errMsg.match(/'([^']+)' column/i);

  if (colMatch) {
    const badCol = colMatch[1];
    console.warn(`[Sparepart] Auto-drop kolom '${badCol}' yang tidak ada di schema...`);
    const cleanedRows = rows.map(r => {
      const copy = { ...r };
      delete copy[badCol];
      return copy;
    });
    return safeInsertSparepart(cleanedRows);
  }

  return { error };
}

async function safeInsertInventoryOut(rows) {
  let { error } = await supabase.from('inventory_out').insert(rows);
  if (!error) return { error: null };

  const errMsg = error.message || '';
  const colMatch =
    errMsg.match(/Could not find the '([^']+)' column/i) ||
    errMsg.match(/column "([^"]+)" of relation/i) ||
    errMsg.match(/column [a-zA-Z_]+\.([a-z_0-9]+) does not exist/i) ||
    errMsg.match(/'([^']+)' column/i);

  if (colMatch) {
    const badCol = colMatch[1];
    console.warn(`[InventoryOut] Auto-drop kolom '${badCol}' yang tidak ada di schema...`);
    const cleanedRows = rows.map(r => {
      const copy = { ...r };
      delete copy[badCol];
      return copy;
    });
    return safeInsertInventoryOut(cleanedRows);
  }

  return { error };
}

async function safeInsertInventoryIn(rows) {
  let { error } = await supabase.from('inventory_in').insert(rows);
  if (!error) return { error: null };

  const errMsg = error.message || '';
  const colMatch =
    errMsg.match(/Could not find the '([^']+)' column/i) ||
    errMsg.match(/column "([^"]+)" of relation/i) ||
    errMsg.match(/column [a-zA-Z_]+\.([a-z_0-9]+) does not exist/i) ||
    errMsg.match(/'([^']+)' column/i);

  if (colMatch) {
    const badCol = colMatch[1];
    console.warn(`[InventoryIn] Auto-drop kolom '${badCol}' yang tidak ada di schema...`);
    const cleanedRows = rows.map(r => {
      const copy = { ...r };
      delete copy[badCol];
      return copy;
    });
    return safeInsertInventoryIn(cleanedRows);
  }

  return { error };
}

async function saveBatchSparepartToInventory() {
  if (tempSparepartList.length === 0) {
    showMessage('⚠️ Tidak ada sparepart di daftar sementara untuk disimpan', 'error');
    return;
  }

  showLoading();
  try {
    const user = getLoginUser();
    const createdBy = user ? (user.nama || user.namaLengkap) : 'TEKNISI';
    let seqNum = await generateStockoutId();
    const nowIso = new Date().toISOString();

    const serviceCol = await detectSparepartServiceColumn();
    console.log(`[Save Sparepart] Kolom service terdeteksi: ${serviceCol}`);

    const rowsToInsert = [];
    const inventoryOutRows = [];

    for (let item of tempSparepartList) {
      const stockoutId = "SPART-" + String(seqNum).padStart(5, "0");
      seqNum++;

      const rowSparepart = {
        stockout_id: stockoutId,
        transaction_type: 'SERVICE',
        transaction_date: item.transactionDate,
        category: item.category,
        list_category: item.listCategory,
        manufacturer_id: item.manufacturer_id,
        manufacturer_name: item.manufacturer_name || '-',
        product_id: item.product_id,
        item_code: item.itemCode,
        item_name: item.itemName,
        unit: item.unit,
        qty_out: item.qtyOut,
        unit_cost: item.unitCost,
        total_cost: item.totalCost,
        remark: item.remark,
        created_by: createdBy
      };
      rowSparepart[serviceCol] = item.noService;
      rowSparepart[serviceCol === 'po_number' ? 'no_service' : 'po_number'] = item.noService;

      rowsToInsert.push(rowSparepart);

      inventoryOutRows.push({
        transaction_id: 'OUT-SPART-' + Date.now().toString().slice(-6) + '-' + rowsToInsert.length,
        transaction_date: item.transactionDate || nowIso,
        manufacturer_name: item.manufacturer_name || '-',
        category: item.category || 'SPAREPART',
        list_category: item.listCategory || '-',
        item_code: item.itemCode,
        item_name: item.itemName,
        qty_out: item.qtyOut,
        unit: item.unit || 'PCS',
        garansi: '-',
        expired_date: null,
        sn: '-',
        harga: item.unitCost || 0,
        pajak: 0,
        total_harga: item.totalCost || 0,
        rak: '-',
        lokasi_gudang: 'Gudang Service',
        destination_type: 'Service',
        reference_no: item.noService,
        notes: `Sparepart terpasang di service ${item.noService}${item.remark ? ' — ' + item.remark : ''}`,
        created_by: createdBy,
        created_date: nowIso
      });
    }

    let outOk = false, outErr = '';
    try {
      const { error: eOut } = await safeInsertInventoryOut(inventoryOutRows);
      if (eOut) {
        outErr = explainInsertError(eOut);
        console.error('❌ [Save Sparepart] Insert inventory_out GAGAL:', eOut);
      } else {
        outOk = true;
        console.log('✅ [Save Sparepart] Insert inventory_out OK:', inventoryOutRows.length, 'rows');
      }
    } catch (e) {
      outErr = e.message || String(e);
      console.error('❌ [Save Sparepart] Exception inventory_out:', e);
    }

    let spareOk = false, spareErr = '';
    try {
      const { error: eSpare } = await safeInsertSparepart(rowsToInsert);
      if (eSpare) {
        spareErr = explainInsertError(eSpare);
        console.error('❌ [Save Sparepart] Insert sparepart GAGAL:', eSpare);
      } else {
        spareOk = true;
        console.log('✅ [Save Sparepart] Insert sparepart OK:', rowsToInsert.length, 'rows');
      }
    } catch (e) {
      spareErr = e.message || String(e);
      console.error('❌ [Save Sparepart] Exception sparepart:', e);
    }

    if (outOk || spareOk) {
      for (const item of tempSparepartList) {
        try {
          const { data: stockRow } = await supabase
            .from('total_stok')
            .select('current_stock, total_out')
            .eq('item_code', item.itemCode)
            .maybeSingle();

          if (stockRow) {
            const newStock = Math.max(0, Number(stockRow.current_stock || 0) - item.qtyOut);
            const newOut = Number(stockRow.total_out || 0) + item.qtyOut;
            const status = newStock <= 0 ? 'Stok Habis' : (newStock <= 5 ? 'Warning: Reorder' : 'Aman');

            await supabase
              .from('total_stok')
              .update({ current_stock: newStock, total_out: newOut, stock_status: status, last_updated: nowIso })
              .eq('item_code', item.itemCode);

            console.log(`[Stok] ✅ ${item.itemCode}: ${stockRow.current_stock} → ${newStock}`);
          }
        } catch (e) {
          console.warn(`[Stok] Gagal update untuk ${item.itemCode}:`, e.message);
        }
      }

      for (const item of tempSparepartList) {
        if (masterStockMap[item.itemCode]) {
          masterStockMap[item.itemCode].current_stock =
            Math.max(0, masterStockMap[item.itemCode].current_stock - item.qtyOut);
        }
      }
    }

    if (outOk && spareOk) {
      showMessage(`✅ ${rowsToInsert.length} sparepart tersimpan di kedua tabel (Riwayat Barang Keluar + History Sparepart).`, 'success');
    } else if (outOk && !spareOk) {
      showMessage(`✅ Tersimpan di <b>Riwayat Barang Keluar</b> (Inventory).<br>⚠️ TAPI gagal di tabel <b>sparepart</b>: ${escapeHtml(spareErr)}<br><small>Data Anda AMAN di Inventory. Cek Console untuk detail.</small>`, 'error');
    } else if (!outOk && spareOk) {
      showMessage(`✅ Tersimpan di tabel <b>sparepart</b>.<br>⚠️ TAPI gagal di <b>Riwayat Barang Keluar</b>: ${escapeHtml(outErr)}`, 'error');
    } else {
      showMessage(`❌ <b>GAGAL SIMPAN SEMUA!</b><br><br><b>1. sparepart:</b> ${escapeHtml(spareErr)}<br><br><b>2. inventory_out:</b> ${escapeHtml(outErr)}<br><br><small>Buka Console (F12) untuk detail lengkap.</small>`, 'error');
    }

    if (outOk || spareOk) {
      tempSparepartList = [];
      renderTempSparepartTable();
    }

    const noService = document.getElementById('noServiceField').value;
    if (noService) await loadSparepartHistoryByService(noService);

    await fetchMasterInventoryData();

  } catch (err) {
    console.error('❌ [Save Sparepart] Fatal:', err);
    showMessage('❌ ' + (err.message || err.toString()), 'error');
  } finally {
    hideLoading();
  }
}

async function loadSparepartHistoryByService(noService) {
  const tbody = document.getElementById('soHistoryBody');
  if (!tbody) return;
  if (!noService) {
    tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Pilih service dulu.</td></tr>`;
    return;
  }

  try {
    const serviceCol = await detectSparepartServiceColumn();
    const { data, error } = await supabase
      .from('sparepart')
      .select('*')
      .eq(serviceCol, noService);

    if (error) {
      console.error('[SparepartHistory] Query sparepart error:', error);
      console.log('[SparepartHistory] Coba fallback ke inventory_out...');

      const fb = await supabase
        .from('inventory_out')
        .select('*')
        .eq('reference_no', noService)
        .eq('destination_type', 'Service');

      if (fb.error || !fb.data || fb.data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="13" class="text-center" style="color:#FCA5A5;">
          Error query sparepart: ${escapeHtml(explainInsertError(error))}<br>
          <small>Fallback ke inventory_out juga kosong.</small>
        </td></tr>`;
        return;
      }

      tbody.innerHTML = fb.data.map(row => `
        <tr>
          <td><strong>${escapeHtml(row.transaction_id || '-')}</strong></td>
          <td>${escapeHtml(row.reference_no || '-')}</td>
          <td>${formatDate(row.transaction_date)}</td>
          <td>${escapeHtml(row.category || '-')}</td>
          <td>${escapeHtml(row.manufacturer_name || '-')}</td>
          <td><strong style="color:#FCD34D;">${escapeHtml(row.item_code || '-')}</strong></td>
          <td>${escapeHtml(row.item_name || '-')}</td>
          <td style="color:#FCA5A5;font-weight:bold;">-${row.qty_out || 0}</td>
          <td>${escapeHtml(row.unit || 'PCS')}</td>
          <td>Rp ${(row.total_harga || 0).toLocaleString('id-ID')}</td>
          <td><span style="color:#93C5FD; font-style:italic;">${escapeHtml(row.notes || '-')}</span></td>
          <td>${escapeHtml(row.created_by || '-')}</td>
          <td><span style="color:#94A3B8; font-size:0.65rem; font-style:italic;">dari Inventory</span></td>
        </tr>
      `).join('');
      return;
    }

    if (!data || data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="13" class="text-center text-muted">Belum ada riwayat sparepart terpasang.</td></tr>`;
      return;
    }

    const sorted = [...data].sort((a, b) => {
      const da = new Date(a.created_at || a.created_date || a.transaction_date || 0).getTime();
      const db = new Date(b.created_at || b.created_date || b.transaction_date || 0).getTime();
      return db - da;
    });

    tbody.innerHTML = sorted.map(row => {
      const noSvc = row[serviceCol] || row.no_service || row.po_number || '-';
      let manufName = row.manufacturer_name || '';
      if (!manufName && row.manufacturer_id) {
        const m = masterManufacturers.find(mm =>
          String(mm.manufacturer_id || mm.id) === String(row.manufacturer_id)
        );
        manufName = m ? (m.manufacturer_name || m.nama_manufacturer || '-') : '-';
      }
      if (!manufName) manufName = '-';

      return `<tr>
        <td><strong>${escapeHtml(row.stockout_id || '-')}</strong></td>
        <td>${escapeHtml(noSvc)}</td>
        <td>${formatDate(row.transaction_date)}</td>
        <td>${escapeHtml(row.category || '-')}</td>
        <td>${escapeHtml(manufName)}</td>
        <td><strong style="color:#FCD34D;">${escapeHtml(row.item_code || '-')}</strong></td>
        <td>${escapeHtml(row.item_name || '-')}</td>
        <td style="color:#FCA5A5;font-weight:bold;">-${row.qty_out || 0}</td>
        <td>${escapeHtml(row.unit || 'PCS')}</td>
        <td>Rp ${(row.total_cost || 0).toLocaleString('id-ID')}</td>
        <td>${escapeHtml(row.remark || '-')}</td>
        <td>${escapeHtml(row.created_by || '-')}</td>
        <td>
          <button type="button" class="btn-danger" onclick="deleteSparepartHistory('${row.stockout_id}', '${row.product_id || ''}', ${row.qty_out || 0})"><i class="fas fa-trash"></i></button>
        </td>
      </tr>`;
    }).join('');
  } catch (err) {
    console.error('[SparepartHistory] Fatal:', err);
    tbody.innerHTML = `<tr><td colspan="13" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(err.message)}</td></tr>`;
  }
}

async function deleteSparepartHistory(stockoutId, productId, qtyOut) {
  if (!confirm(`Hapus pemasangan sparepart ${stockoutId}? (Stok akan dikembalikan)`)) return;
  showLoading();
  try {
    const serviceCol = await detectSparepartServiceColumn();

    const { data: sp } = await supabase
      .from('sparepart')
      .select('*')
      .eq('stockout_id', stockoutId)
      .maybeSingle();

    const { error } = await supabase
      .from('sparepart')
      .delete()
      .eq('stockout_id', stockoutId);
    if (error) console.warn('Delete sparepart error:', error);

    const noSvc = sp ? (sp[serviceCol] || sp.no_service || sp.po_number) : null;
    if (noSvc && sp && sp.item_code) {
      await supabase
        .from('inventory_out')
        .delete()
        .eq('reference_no', noSvc)
        .eq('item_code', sp.item_code)
        .eq('destination_type', 'Service');
    }

    if (sp && sp.item_code) {
      const qty = Number(sp.qty_out) || 0;
      const { data: stockRow } = await supabase
        .from('total_stok')
        .select('current_stock, total_out')
        .eq('item_code', sp.item_code)
        .maybeSingle();

      if (stockRow) {
        const newStock = Number(stockRow.current_stock || 0) + qty;
        const newOut = Math.max(0, Number(stockRow.total_out || 0) - qty);
        await supabase
          .from('total_stok')
          .update({
            current_stock: newStock,
            total_out: newOut,
            stock_status: newStock <= 0 ? 'Stok Habis' : (newStock <= 5 ? 'Warning: Reorder' : 'Aman'),
            last_updated: new Date().toISOString()
          })
          .eq('item_code', sp.item_code);
      }
    }

    if (productId && qtyOut) {
      const { data: p } = await supabase.from('product').select('current_stock').eq('product_id', productId).maybeSingle();
      if (p) {
        await supabase
          .from('product')
          .update({ current_stock: (p.current_stock || 0) + Number(qtyOut) })
          .eq('product_id', productId);
      }
    }

    showMessage('✅ Sparepart dihapus, stok dikembalikan.', 'success');
    const noService = document.getElementById('noServiceField').value;
    if (noService) await loadSparepartHistoryByService(noService);

    await fetchMasterInventoryData();
  } catch (err) {
    showMessage('❌ Gagal hapus: ' + (err.message || err.toString()), 'error');
  } finally {
    hideLoading();
  }
}

// ==================== ACTION HISTORY ====================
function addAction() {
  const date = document.getElementById('actionDate').value;
  const description = document.getElementById('actionDesc').value.trim();
  const result = document.getElementById('actionResult').value.trim();

  if (!date || !description || !result) {
    showMessage('Harap lengkapi semua field action.', 'error');
    return;
  }

  actionsArray.push({ date, description, result });
  updateHiddenField();
  renderHistory();

  document.getElementById('actionDesc').value = '';
  document.getElementById('actionResult').value = '';
  showMessage('Action ditambahkan.', 'success');
}

function renderHistory() {
  const tbody = document.getElementById("historyActionTableBody");
  if (!tbody) return;
  if (actionsArray.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:1rem;">Belum ada action.</td></tr>`;
    return;
  }
  const noService = document.getElementById("noServiceField").value || "-";
  let html = "";
  actionsArray.forEach(a => {
    html += `<tr><td>${escapeHtml(noService)}</td><td>${escapeHtml(a.date)}</td><td>${escapeHtml(a.description)}</td><td>${escapeHtml(a.result)}</td></tr>`;
  });
  tbody.innerHTML = html;
}

function updateHiddenField() {
  document.getElementById('actionHistoryField').value = JSON.stringify(actionsArray);
  localStorage.setItem('nabActions', JSON.stringify(actionsArray));
}

function loadLocalData() {
  const stored = localStorage.getItem('nabActions');
  if (stored) {
    try { actionsArray = JSON.parse(stored) || []; } catch(e) { actionsArray = []; }
  }
  updateHiddenField();
  renderHistory();
}

// ==================== UTILITY FUNCTIONS ====================
function showLoading() {
  const el = document.getElementById('loadingOverlay');
  if(el) el.style.display = 'flex';
}

function hideLoading() {
  const el = document.getElementById('loadingOverlay');
  if(el) el.style.display = 'none';
}

function showMessage(html, type) {
  const container = document.getElementById("msgContainer");
  if (!container) return;
  const msgDiv = document.createElement("div");
  msgDiv.className = `toast-message ${type}`;
  msgDiv.innerHTML = html;
  container.innerHTML = "";
  container.appendChild(msgDiv);
  if (type !== 'loading') {
    setTimeout(() => {
      if (container.firstChild === msgDiv) container.innerHTML = "";
    }, 6000);
  }
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' }[m]));
}

function formatDateForInput(dateValue) {
  if (!dateValue) return "";
  try {
    const d = new Date(dateValue);
    return d.toISOString().split('T')[0];
  } catch(e) { return ""; }
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d)) return value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function applyFilter() {
  const monthStart = document.getElementById("filterMonthStart").value;
  const monthEnd = document.getElementById("filterMonthEnd").value;
  const status = document.getElementById("filterStatus").value;
  const noService = document.getElementById("filterNoService").value;
  const kategoriAlat = document.getElementById("filterKategoriAlat")?.value || "";
  fetchActiveServices(monthStart, monthEnd, status, noService, kategoriAlat);
}

function printServiceReport() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) { showMessage("⚠️ Pilih service terlebih dahulu.", "error"); return; }
  window.open(`servicereport.html?noService=${encodeURIComponent(noService)}`, "_blank");
}

function printServiceReportActionHistory() {
  const noService = document.getElementById("noServiceField").value;
  if (!noService) { showMessage("⚠️ Pilih service terlebih dahulu.", "error"); return; }
  window.open(`actionhistory.html?noService=${encodeURIComponent(noService)}`, "_blank");
}

function clearAllData() {
  if (!confirm("Yakin ingin menghapus semua data pada form?")) return;
  const form = document.getElementById("formNAB");
  form.reset();
  document.getElementById("noServiceField").value = "";
  document.getElementById("soPoNumber").value = "";
  document.getElementById("requestIdField").value = "";
  actionsArray = [];
  updateHiddenField();
  renderHistory();
  tempSparepartList = [];
  renderTempSparepartTable();

  currentServiceStatus = null;
  currentServicePausedAt = null;
  currentServiceEstimasi = null;
  currentServiceTotalPause = 0;
  showPauseInfo({ status: null });

  switchTab("tabDashboard");
  showMessage('Form berhasil dibersihkan.', 'success');
}

// ================================================================
// 🛠️ DEBUG HELPER
// ================================================================
window.debugSparepart = async function(noService) {
  if (!noService) noService = document.getElementById('noServiceField')?.value;

  console.log('══════════════════════════════════════');
  console.log('🔎 DEBUG SPAREPART — No Service:', noService);
  console.log('═══════════════════════════════════');

  console.log('\n📋 0. Deteksi kolom service:');
  const r0a = await supabase.from('sparepart').select('po_number').limit(1);
  console.log('   po_number:', r0a.error ? `❌ ${r0a.error.message}` : '✅ ADA');
  const r0b = await supabase.from('sparepart').select('no_service').limit(1);
  console.log('   no_service:', r0b.error ? `❌ ${r0b.error.message}` : '✅ ADA');

  console.log('\n📋 1. Isi tabel `sparepart` (5 row terakhir):');
  const r1 = await supabase.from('sparepart').select('*').limit(5);
  console.log('   Total:', r1.data?.length, '| Error:', r1.error);
  if (r1.data && r1.data.length > 0) {
    console.log('   Sample row keys:', Object.keys(r1.data[0]));
    console.table(r1.data);
  }

  if (noService) {
    const col = await detectSparepartServiceColumn();
    console.log(`\n📋 2. Filter \`sparepart\` by ${col}="${noService}":`);
    const r2 = await supabase.from('sparepart').select('*').eq(col, noService);
    console.log('   Total:', r2.data?.length, '| Error:', r2.error);
    if (r2.data) console.table(r2.data);
  }

  console.log('\n📋 3. Isi tabel `inventory_out` (5 row terakhir):');
  const r3 = await supabase.from('inventory_out').select('*').limit(5);
  console.log('   Total:', r3.data?.length, '| Error:', r3.error);

  if (noService) {
    console.log(`\n📋 4. Filter \`inventory_out\` by reference_no="${noService}":`);
    const r4 = await supabase.from('inventory_out').select('*').eq('reference_no', noService);
    console.log('   Total:', r4.data?.length, '| Error:', r4.error);
    if (r4.data) console.table(r4.data);
  }

  console.log('\n═══════════════════════════════════');
  console.log('✅ Debug selesai.');
  console.log('══════════════════════════════════════');
};

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
window.switchTab = switchTab;
window.handleServiceClick = handleServiceClick;
window.konfirmasiRequest = konfirmasiRequest;
window.removeTempSparepart = removeTempSparepart;
window.deleteSparepartHistory = deleteSparepartHistory;
window.filterCompletedServices = filterCompletedServices;
window.loadCompletedServices = loadCompletedServices;
window.printCompletedServiceReport = printCompletedServiceReport;
window.printCompletedServiceFir = printCompletedServiceFir;

window.switchSparepartSub = switchSparepartSub;
window.loadSparepartInputHistory = loadSparepartInputHistory;

window.loadMasterFormDropdowns = loadMasterFormDropdowns;
window.onNewItemManufChange = onNewItemManufChange;
window.onNewItemProductChange = onNewItemProductChange;
window.saveNewMasterItem = saveNewMasterItem;
window.resetNewItemForm = resetNewItemForm;
window.loadMasterItemsList = loadMasterItemsList;
window.editMasterItem = editMasterItem;
window.deleteMasterItem = deleteMasterItem;

window.detectSparepartServiceColumn = detectSparepartServiceColumn;
window.explainInsertError = explainInsertError;
window.safeInsertInventoryOut = safeInsertInventoryOut;
window.safeInsertInventoryIn = safeInsertInventoryIn;

window.computeEstimasiDurasi     = computeEstimasiDurasi;
window.onStatusPauseChange       = onStatusPauseChange;
window.populateWaitItemDropdown  = populateWaitItemDropdown;
window.saveWaitingLogSparepart   = saveWaitingLogSparepart;
window.saveWaitingLogQC          = saveWaitingLogQC;
window.loadWaitingLog            = loadWaitingLog;
window.markWaitingReceived       = markWaitingReceived;
window.showPauseInfo             = showPauseInfo;

window.loadKPIData              = loadKPIData;
window.onKPIPeriodChange        = onKPIPeriodChange;
window.computeKPIPeriode        = computeKPIPeriode;
window.showKPIDetailModal       = showKPIDetailModal;
window.closeKPIDetailModal      = closeKPIDetailModal;
window.exportKPIReport          = exportKPIReport;

window.parseDateSafe            = parseDateSafe;
window.resolveEstimasiDate      = resolveEstimasiDate;

// ✅ Kategori Alat
window.loadMasterKategoriAlat   = loadMasterKategoriAlat;
window.populateKategoriAlatDropdowns = populateKategoriAlatDropdowns;

// ✅ KPI Report
window.printKPITeamReport       = printKPITeamReport;
window.printKPITechReport       = printKPITechReport;
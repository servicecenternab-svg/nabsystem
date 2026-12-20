// ================================================================
// NAB ERP — HR & GA MODULE v3.0.3
// HR: Dashboard, Karyawan, Absensi (CSV+XLS+REPORT), Cuti, Lembur,
//     Dinas Luar Kota, Ganti Hari Lembur, Payroll, Dokumen,
//     Riwayat Gaji, Log Email, Keluarga
// GA: Aset, Maintenance, Permintaan Pembelian, Gudang GA (FIFO),
//     Visitor, Utility
//
// CHANGELOG v3.0.3 (🔧 CUSTOM RANGE TANGGAL):
//  - ✨ NEW: fetchAttendanceForMonth(month, rangeFrom, rangeTo)
//           sekarang bisa terima range tanggal custom dari UI
//  - 🐞 FIX: renderMonthlyAttendanceReport() baca range dari
//           field "Dari Tanggal" & "Sampai Tanggal" (attReportDateFrom
//           & attReportDateTo), bukan cuma dari siklus otomatis
//  - 🐞 FIX: Fallback ke getCycleRange() kalau field kosong
//  - 📝 Contoh: user pilih 25 Agu 2026 ~ 26 Sep 2026 → laporan
//           dihitung dari rentang tsb
//
// CHANGELOG v3.0.2 (🔧 SIKLUS ABSENSI 26 → 25):
//  - ✨ NEW: getCycleRange(month) → return {start, end} siklus 26-25
//  - ✨ NEW: eachDateInRange(start, end) → daftar tanggal + hari
//  - 🐞 FIX: fetchAttendanceForMonth() fetch range siklus bukan kalender
//  - 🐞 FIX: renderMonthlyAttendanceReport() loop pakai cycleDates
//
// CHANGELOG v3.0.1 (🔧 FIX LAPORAN BULANAN KOSONG):
//  - 🐞 FIX: fetchAttendance() limit dinaikkan 3000 → 50000
//  - ✨ NEW: fetchAttendanceForMonth(month) → fetch fresh
//  - ✨ NEW: toDateStr() helper untuk normalisasi Date/timestamp
//  - 🐞 FIX: renderMonthlyAttendanceReport() jadi async + auto fetch
//  - 🐞 FIX: semua indexing tanggal pakai toDateStr()
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const PAYSLIP_FROM_NAME = 'HRD NAB';
const PAYSLIP_FROM_EMAIL = 'hrd@nab.co.id';

// ⚙️ KONFIGURASI ABSENSI (legacy)
const ATT_STD_HOUR   = 8;
const ATT_STD_MINUTE = 0;
const ATT_TOLERANCE  = 30;
const ATT_STD_TOTAL_MIN = (ATT_STD_HOUR * 60 + ATT_STD_MINUTE) + ATT_TOLERANCE;

// ⚙️ KONFIGURASI LAPORAN BULANAN (bisa diubah dari UI)
const ATT_CONFIG_KEY = 'nab_att_config_v1';
const ATT_CONFIG_DEFAULT = {
  stdIn:     '08:00',
  tolerance: 15,
  stdOut:    '17:00',
  otStart:   '18:00',
  sickMax:   3
};
let ATT_CONFIG = { ...ATT_CONFIG_DEFAULT };

// 🧮 PTKP TABLE
const PTKP_TABLE = {
  'TK/0': 54000000, 'TK/1': 58500000, 'TK/2': 63000000, 'TK/3': 67500000,
  'K/0':  58500000, 'K/1':  63000000, 'K/2':  67500000, 'K/3':  72000000
};

// ================================================================
// SESSION & READ-ONLY
// ================================================================
let currentSession = {};
let userAccessLevel = 'FULL';
let isReadOnlyMode = false;

function loadUserSession() {
  try { const s = localStorage.getItem('currentUser'); if (s) currentSession = JSON.parse(s) || {}; }
  catch (e) { currentSession = {}; }
  const p = (currentSession.permissions || []).find(x => x.menu === 'hr' || x.menu === 'hrga' || x.menu === 'ga');
  userAccessLevel = p ? String(p.access).toUpperCase() : 'FULL';
}

function renderUserWidget() {
  const nameEl = document.getElementById('userNameDisplay');
  const roleEl = document.getElementById('userRoleDisplay');
  const avEl = document.getElementById('userAvatar');
  const fullName = currentSession.full_name || currentSession.username || 'GUEST';
  if (nameEl) nameEl.textContent = fullName;
  if (roleEl) {
    const roles = (currentSession.roles || []).join(', ') || currentSession.role || 'HRD-GA';
    roleEl.textContent = roles + (userAccessLevel === 'READ' ? ' · READ-ONLY' : '');
  }
  if (avEl) avEl.textContent = fullName.charAt(0).toUpperCase();
}

function setupReadOnlyMode() {
  if (userAccessLevel !== 'READ') return;
  isReadOnlyMode = true;
  document.body.classList.add('readonly-mode');
  const c = document.querySelector('.dashboard-container');
  const m = document.querySelector('.main-layout');
  if (c && m) {
    const b = document.createElement('div');
    b.id = 'readOnlyBanner';
    b.innerHTML = `<i class="fas fa-eye"></i><div><strong>MODE READ-ONLY</strong> — Akun <b>${escapeHtml(currentSession.full_name || currentSession.username || 'GUEST')}</b> hanya dapat melihat data.</div>`;
    c.insertBefore(b, m);
  }
  document.addEventListener('click', function(e) {
    if (!isReadOnlyMode) return;
    if (e.target.closest('#tabHeaders')) return;
    if (!e.target.closest('.card-elegant')) return;
    const inter = e.target.closest('input, button, select, textarea');
    if (!inter) return;
    if (inter.tagName === 'INPUT' && inter.hasAttribute('readonly')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    showReadOnlyToast(); return false;
  }, true);
}

function showReadOnlyToast() {
  if (window.__roLock) return;
  window.__roLock = true; setTimeout(() => window.__roLock = false, 1800);
  let box = document.getElementById('readOnlyToastBox');
  if (!box) { box = document.createElement('div'); box.id = 'readOnlyToastBox'; document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'readonly-toast';
  t.innerHTML = `<i class="fas fa-lock"></i><div><span class="title">🚫 Read-Only</span><span class="msg">Akses Anda hanya BACA.</span></div>`;
  box.appendChild(t);
  setTimeout(() => { t.style.animation = 'slideOutReadOnly 0.35s'; setTimeout(() => t.remove(), 350); }, 3000);
}

// ================================================================
// STATE CACHE
// ================================================================
let cacheEmployees = [], cacheAttendance = [], cacheLeaveRequests = [], cacheOvertime = [];
let cachePayroll = [], cacheDocuments = [], cacheLeaveBalance = [];
let cacheAssets = [], cacheMaintenance = [];
let cacheVisitors = [], cacheUtility = [];
let cacheGaPR = [];
let cacheSalaryHistory = [];
let cachePayslipLog = [];
let cacheFamilyMembers = [];
let currentAttendanceMonth = '', currentGaPRSub = 'form', currentGaGudangSub = 'katalog';

let cacheGaCatalog = [];
let cacheGaBatches = [];
let cacheGaMovements = [];

// v3.0.0 — new caches
let cacheBusinessTrips = [];
let cacheCompensatory  = [];
let HR_POLICY = { sick_no_doc_max_days_per_year: 3 };

let attXlsPreview = null;
let lastAttReport = null;

// ================================================================
// BOOTSTRAP
// ================================================================
document.addEventListener("DOMContentLoaded", () => {
  loadUserSession(); renderUserWidget(); setupReadOnlyMode(); setupTabNavigation();
  loadAttConfig();

  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
  currentAttendanceMonth = ym;
  const mEl = document.getElementById('attFilterMonth'); if (mEl) mEl.value = ym;
  const pEl = document.getElementById('payrollMonth'); if (pEl) pEl.value = ym;
  const uEl = document.getElementById('gaUtilMonth'); if (uEl) uEl.value = ym;
  const dEl = document.getElementById('gaPRDate'); if (dEl) dEl.value = today.toISOString().slice(0,10);
  const rEl = document.getElementById('gaPRReportMonth'); if (rEl) rEl.value = ym;
  const ggEl = document.getElementById('gaGudReportMonth'); if (ggEl) ggEl.value = ym;
  const lEl = document.getElementById('logFilterMonth'); if (lEl) lEl.value = ym;

  // 🔧 v3.0.3: auto-init tanggal laporan (26 bulan lalu → 25 bulan ini)
  initReportDatesDefault();

  loadAllHrData();
  loadAllGaData();
  updateCompBadge();
});

// 🔧 v3.0.3: Set default tanggal laporan & sync hidden attReportMonth
function initReportDatesDefault() {
  const fromEl = document.getElementById('attReportDateFrom');
  const toEl   = document.getElementById('attReportDateTo');
  const mEl    = document.getElementById('attReportMonth');
  if (!fromEl || !toEl) return;
  if (fromEl.value && toEl.value) {
    if (mEl && !mEl.value) mEl.value = toEl.value.slice(0, 7);
    return;
  }
  const t = new Date();
  const y = t.getFullYear(), m = t.getMonth() + 1;
  let sy = y, sm = m - 1;
  if (sm < 1) { sm = 12; sy--; }
  if (!fromEl.value) fromEl.value = `${sy}-${String(sm).padStart(2,'0')}-26`;
  if (!toEl.value)   toEl.value   = `${y}-${String(m).padStart(2,'0')}-25`;
  if (mEl) mEl.value = toEl.value.slice(0, 7);
}

function setupTabNavigation() {
  document.querySelectorAll("#tabHeaders .tab-item").forEach(tab => {
    tab.addEventListener("click", () => {
      if (tab.classList.contains('disabled')) return;
      document.querySelectorAll("#tabHeaders .tab-item").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active-panel"));
      tab.classList.add("active");
      const id = tab.getAttribute("data-tab");
      const target = document.getElementById(id);
      if (target) target.classList.add("active-panel");

      if (id === 'tabHrEmployees')       { loadEmployees(); populateEmployeeDropdowns(); }
      if (id === 'tabHrAttendance')      { loadAttendanceGrid(); populateAttReportDeptFilter(); initReportDatesDefault(); }
      if (id === 'tabHrLeave')           { loadLeaveRequests(); populateEmployeeDropdowns(); }
      if (id === 'tabHrBusinessTrip')    { loadBusinessTrips(); populateEmployeeDropdowns(); }
      if (id === 'tabHrCompensatory')    { loadCompensatory(); populateEmployeeDropdowns(); updateCompBadge(); }
      if (id === 'tabHrOvertime')        { loadOvertime(); populateEmployeeDropdowns(); }
      if (id === 'tabHrPayroll')         { loadPayroll(); }
      if (id === 'tabHrSalary')          { loadSalaryHistory(); populateSalHistDropdown(); }
      if (id === 'tabHrPayslipLog')      { loadPayslipLog(); }
      if (id === 'tabHrDocuments')       { loadDocuments(); populateEmployeeDropdowns(); }
      if (id === 'tabGaAssets')          { loadAssets(); }
      if (id === 'tabGaMaintenance')     { loadMaintenance(); populateEmployeeDropdowns(); }
      if (id === 'tabGaPurchase')        { switchGaPRSub(currentGaPRSub); populateGaPRRequesterDropdown(); loadGaPR(); }
      if (id === 'tabGaGudang')          { switchGaGudangSub(currentGaGudangSub); }
      if (id === 'tabGaVisitor')         { loadVisitors(); }
      if (id === 'tabGaUtility')         { loadUtility(); }
    });
  });
}

// ================================================================
// UTILS
// ================================================================
function showLoading(show = true) { const o = document.getElementById("loadingOverlay"); if (o) o.style.display = show ? "flex" : "none"; }
function showMessage(msg, ok = true) {
  const c = document.getElementById("msgContainer"); if (!c) return;
  c.innerHTML = `<div class="${ok ? 'msg-success' : 'msg-error'}">${msg}</div>`;
  setTimeout(() => c.innerHTML = "", 5000);
}
function upperCaseInput(e) { if (e) e.value = e.value.toUpperCase(); }
function escapeHtml(s) {
  if (s == null) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function formatRupiah(n) { if (!n && n !== 0) return 'Rp 0'; return 'Rp ' + Number(n).toLocaleString('id-ID'); }
function fmtDate(d) { if (!d) return '-'; try { return new Date(d).toLocaleDateString('id-ID', {day:'2-digit',month:'short',year:'numeric'}); } catch(e) { return d; } }
function fmtDateTime(d) { if (!d) return '-'; try { return new Date(d).toLocaleString('id-ID', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}); } catch(e) { return d; } }
function calcAge(birthDate) {
  if (!birthDate) return null;
  const b = new Date(birthDate), now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}
function downloadCSV(rows, filename) {
  if (!rows.length) { alert('Tidak ada data untuk di-export'); return; }
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(',')].concat(rows.map(r => headers.map(h => {
    const v = r[h] == null ? '' : String(r[h]);
    return `"${v.replace(/"/g,'""')}"`;
  }).join(','))).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function renderBadge(val, r) {
  if (typeof val === 'function') return val(r);
  return val || escapeHtml(r.status);
}
function timeToMinutes(t) {
  if (!t) return 0;
  const parts = String(t).split(':').map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}
function formatHM(hours) {
  const h = Math.floor(Math.abs(hours) || 0);
  const m = Math.round(((Math.abs(hours) || 0) - h) * 60);
  return `${h}:${String(m).padStart(2,'0')}`;
}

// 🔧 v3.0.1: normalisasi nilai tanggal jadi string YYYY-MM-DD
function toDateStr(d) {
  if (!d) return '';
  if (d instanceof Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return String(d).slice(0, 10);
}

// ================================================================
// 🔧 v3.0.2: SIKLUS ABSENSI 26 → 25 (Fallback Default)
// ================================================================
function getCycleRange(month) {
  // month = 'YYYY-MM' → return { start: 'YYYY-MM-26' (bulan lalu), end: 'YYYY-MM-25' }
  const [yyyy, mm] = month.split('-').map(Number);
  let startY = yyyy, startM = mm - 1;
  if (startM < 1) { startM = 12; startY--; }
  const start = `${startY}-${String(startM).padStart(2,'0')}-26`;
  const end   = `${yyyy}-${String(mm).padStart(2,'0')}-25`;
  return { start, end };
}

function eachDateInRange(start, end) {
  const out = [];
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end   + 'T00:00:00');
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return out;
  for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
    const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    out.push({ date: ds, dow: d.getDay() });
  }
  return out;
}

// ✅ Normalisasi is_active → boolean
function normalizeIsActive(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') {
    const s = v.toLowerCase().trim();
    return s === 'true' || s === '1' || s === 'ya' || s === 'y' || s === 'aktif';
  }
  return !!v;
}
function isEmpActive(e) { return e && e.is_active !== false; }

// ================================================================
// CONFIG PANEL LAPORAN BULANAN
// ================================================================
function loadAttConfig() {
  try {
    const raw = localStorage.getItem(ATT_CONFIG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      ATT_CONFIG = { ...ATT_CONFIG_DEFAULT, ...cfg };
    }
  } catch(_) { ATT_CONFIG = { ...ATT_CONFIG_DEFAULT }; }

  const elIn  = document.getElementById('attCfgStdIn');      if (elIn)  elIn.value  = ATT_CONFIG.stdIn;
  const elTol = document.getElementById('attCfgTolerance');   if (elTol) elTol.value = ATT_CONFIG.tolerance;
  const elOut = document.getElementById('attCfgStdOut');      if (elOut) elOut.value = ATT_CONFIG.stdOut;
  const elOt  = document.getElementById('attCfgOtStart');     if (elOt)  elOt.value  = ATT_CONFIG.otStart;
  const elSick= document.getElementById('attCfgSickMax');     if (elSick) elSick.value = ATT_CONFIG.sickMax || 3;

  HR_POLICY.sick_no_doc_max_days_per_year = parseInt(ATT_CONFIG.sickMax) || 3;
  const q = document.getElementById('sickNoDocQuota');
  if (q) q.textContent = HR_POLICY.sick_no_doc_max_days_per_year;
}

function saveAttConfig() {
  const stdIn     = document.getElementById('attCfgStdIn')?.value  || '08:00';
  const tolerance = parseInt(document.getElementById('attCfgTolerance')?.value) || 15;
  const stdOut    = document.getElementById('attCfgStdOut')?.value || '17:00';
  const otStart   = document.getElementById('attCfgOtStart')?.value || '18:00';
  const sickMax   = parseInt(document.getElementById('attCfgSickMax')?.value) || 3;

  ATT_CONFIG = { stdIn, tolerance, stdOut, otStart, sickMax };
  HR_POLICY.sick_no_doc_max_days_per_year = sickMax;
  const q = document.getElementById('sickNoDocQuota');
  if (q) q.textContent = sickMax;

  try { localStorage.setItem(ATT_CONFIG_KEY, JSON.stringify(ATT_CONFIG)); } catch(_) {}

  _supabase.from('hr_policies').upsert({
    policy_key: 'sick_no_doc_max_days_per_year',
    policy_value: sickMax,
    updated_at: new Date().toISOString()
  }, { onConflict: 'policy_key' }).then(()=>{}).catch(()=>{});

  if (lastAttReport) renderMonthlyAttendanceReport();
}

function resetAttConfig() {
  if (!confirm('Reset pengaturan laporan ke default?\n\nJam Masuk: 08:00\nToleransi: 15 menit\nJam Pulang: 17:00\nMulai Lembur: 18:00\nSakit Non-Surat: 3 hari/tahun')) return;
  ATT_CONFIG = { ...ATT_CONFIG_DEFAULT };
  HR_POLICY.sick_no_doc_max_days_per_year = ATT_CONFIG_DEFAULT.sickMax;
  try { localStorage.removeItem(ATT_CONFIG_KEY); } catch(_) {}
  const elIn  = document.getElementById('attCfgStdIn');      if (elIn)  elIn.value  = ATT_CONFIG.stdIn;
  const elTol = document.getElementById('attCfgTolerance');   if (elTol) elTol.value = ATT_CONFIG.tolerance;
  const elOut = document.getElementById('attCfgStdOut');      if (elOut) elOut.value = ATT_CONFIG.stdOut;
  const elOt  = document.getElementById('attCfgOtStart');     if (elOt)  elOt.value  = ATT_CONFIG.otStart;
  const elSick= document.getElementById('attCfgSickMax');     if (elSick) elSick.value = ATT_CONFIG.sickMax;
  const q = document.getElementById('sickNoDocQuota'); if (q) q.textContent = ATT_CONFIG.sickMax;
  showMessage('✅ Pengaturan direset ke default.', true);
  if (lastAttReport) renderMonthlyAttendanceReport();
}

// ================================================================
// PTKP & PPh21 TER
// ================================================================
function buildPtkpStatus(marital, dependents) {
  const m = String(marital || 'TK').toUpperCase() === 'K' ? 'K' : 'TK';
  const d = Math.min(Math.max(parseInt(dependents) || 0, 0), 3);
  return `${m}/${d}`;
}
function getPtkpAmount(status) { return PTKP_TABLE[status] || 54000000; }

const TER_A = [
  { max: 5400000,   rate: 0.0000 }, { max: 5650000,   rate: 0.0025 },
  { max: 5950000,   rate: 0.0050 }, { max: 6300000,   rate: 0.0075 },
  { max: 6600000,   rate: 0.0100 }, { max: 6950000,   rate: 0.0125 },
  { max: 7350000,   rate: 0.0150 }, { max: 7800000,   rate: 0.0175 },
  { max: 8300000,   rate: 0.0200 }, { max: 8850000,   rate: 0.0225 },
  { max: 9650000,   rate: 0.0250 }, { max: 10050000,  rate: 0.0300 },
  { max: 10350000,  rate: 0.0350 }, { max: 10700000,  rate: 0.0400 },
  { max: 11050000,  rate: 0.0500 }, { max: 11600000,  rate: 0.0600 },
  { max: 12500000,  rate: 0.0700 }, { max: 13750000,  rate: 0.0800 },
  { max: 15100000,  rate: 0.0900 }, { max: 16950000,  rate: 0.1000 },
  { max: 19750000,  rate: 0.1100 }, { max: 24150000,  rate: 0.1200 },
  { max: 26450000,  rate: 0.1300 }, { max: 28000000,  rate: 0.1400 },
  { max: 30050000,  rate: 0.1500 }, { max: 32400000,  rate: 0.1600 },
  { max: 35400000,  rate: 0.1700 }, { max: 39100000,  rate: 0.1800 },
  { max: 43850000,  rate: 0.1900 }, { max: 47800000,  rate: 0.2000 },
  { max: 51400000,  rate: 0.2100 }, { max: 56300000,  rate: 0.2200 },
  { max: 62200000,  rate: 0.2300 }, { max: 68600000,  rate: 0.2400 },
  { max: 77500000,  rate: 0.2500 }, { max: 89000000,  rate: 0.2600 },
  { max: 103000000, rate: 0.2700 }, { max: 125000000, rate: 0.2800 },
  { max: 157000000, rate: 0.2900 }, { max: 206000000, rate: 0.3000 },
  { max: 337000000, rate: 0.3100 }, { max: 454000000, rate: 0.3200 },
  { max: 550000000, rate: 0.3300 }, { max: 695000000, rate: 0.3400 },
  { max: Infinity,  rate: 0.3500 }
];

function hitungPph21TER(grossMonthly, ptkpStatus) {
  const g = parseFloat(grossMonthly) || 0;
  const bracket = TER_A.find(b => g <= b.max) || TER_A[TER_A.length-1];
  return Math.round(g * bracket.rate);
}

// ================================================================
// LOAD ALL
// ================================================================
async function loadAllHrData() {
  showLoading(true);
  try {
    await Promise.all([
      fetchEmployees(), fetchAttendance(), fetchLeaveRequests(), fetchOvertime(),
      fetchPayroll(), fetchDocuments(), fetchLeaveBalance(),
      fetchSalaryHistory(), fetchPayslipLog(),
      fetchBusinessTrips(), fetchCompensatory(), fetchHrPolicies()
    ]);
    renderHrDashboard(); populateEmployeeDropdowns(); populateDeptFilters();
    populateAttReportDeptFilter();
    renderEmployeeTable(); renderLeaveTable(); renderOvertimeTable();
    renderPayrollTable(); renderDocumentsTable();
    renderSalaryHistoryTable(); renderPayslipLogTable();
    renderBusinessTripTable(); renderCompensatoryTable();
  } catch (e) { console.error('loadAllHrData:', e); }
  finally { showLoading(false); }
}

async function loadAllGaData() {
  try {
    await Promise.all([
      fetchAssets(), fetchMaintenance(), fetchVisitors(), fetchUtility(), fetchGaPR(),
      fetchGaCatalog(), fetchGaBatches(), fetchGaMovements()
    ]);
    renderAssetTable(); renderMaintenanceTable(); renderVisitorTable(); renderUtilityTable();
    renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory(); updateGaPRBadge();
    renderGaGudangKatalog(); renderGaGudangMasukHistory(); renderGaGudangPemakaianHistory();
    renderGaGudangJasa(); renderGaGudangReport(); updateGaGudangBadge();
  } catch (e) { console.error('loadAllGaData:', e); }
}

// ================================================================
// FETCH — HR
// ================================================================
async function fetchEmployees() {
  try {
    const { data, error } = await _supabase.from('hr_employees').select('*').order('full_name');
    if (error) throw error;
    cacheEmployees = (data || []).map(e => ({ ...e, is_active: normalizeIsActive(e.is_active) }));
    const activeCount = cacheEmployees.filter(isEmpActive).length;
    console.log('[fetchEmployees] Loaded:', cacheEmployees.length, 'total,', activeCount, 'active');
    if (cacheEmployees.length && activeCount === 0) {
      console.warn('[fetchEmployees] ⚠️ SEMUA karyawan dianggap NON-AKTIF.');
    }
  } catch (e) {
    console.error('[fetchEmployees] Error:', e);
    cacheEmployees = [];
  }
}

async function fetchAttendance() {
  try {
    const { data, error } = await _supabase
      .from('hr_attendance')
      .select('*')
      .order('attendance_date', { ascending: false })
      .limit(50000);
    if (error) throw error;
    cacheAttendance = data || [];
    console.log('[fetchAttendance] Loaded', cacheAttendance.length, 'records');
  } catch (e) {
    console.error('[fetchAttendance] Error:', e);
    cacheAttendance = [];
  }
}

// 🔧 v3.0.3: fetch attendance by custom range (rangeFrom & rangeTo)
// Fallback ke siklus kalau rangeFrom/rangeTo tidak diberikan
async function fetchAttendanceForMonth(month, rangeFrom, rangeTo) {
  if (!month && !rangeFrom) return 0;
  let start, end;
  if (rangeFrom && rangeTo) {
    start = rangeFrom; end = rangeTo;
  } else {
    const cycle = getCycleRange(month);
    start = cycle.start; end = cycle.end;
  }
  console.log('[fetchAttendanceForMonth] Range', start, '~', end);
  try {
    const { data, error } = await _supabase
      .from('hr_attendance')
      .select('*')
      .gte('attendance_date', start)
      .lte('attendance_date', end)
      .limit(10000);
    if (error) throw error;

    const map = new Map();
    cacheAttendance.forEach(a => {
      const k = `${a.employee_nik}|${toDateStr(a.attendance_date)}`;
      map.set(k, a);
    });
    (data || []).forEach(a => {
      const k = `${a.employee_nik}|${toDateStr(a.attendance_date)}`;
      map.set(k, a);
    });
    cacheAttendance = Array.from(map.values());

    console.log('[fetchAttendanceForMonth] Got', (data || []).length, 'records for range', start, '~', end);
    return (data || []).length;
  } catch (e) {
    console.error('[fetchAttendanceForMonth] Error:', e);
    return 0;
  }
}

async function fetchLeaveRequests() {
  try { const { data, error } = await _supabase.from('hr_leave_requests').select('*').order('created_at', { ascending: false }); if (error) throw error; cacheLeaveRequests = data || []; }
  catch (e) { console.error(e); cacheLeaveRequests = []; }
}
async function fetchOvertime() {
  try { const { data, error } = await _supabase.from('hr_overtime').select('*').order('overtime_date', { ascending: false }); if (error) throw error; cacheOvertime = data || []; }
  catch (e) { console.error(e); cacheOvertime = []; }
}
async function fetchPayroll() {
  try { const { data, error } = await _supabase.from('hr_payroll').select('*').order('payroll_month', { ascending: false }); if (error) throw error; cachePayroll = data || []; }
  catch (e) { console.error(e); cachePayroll = []; }
}
async function fetchDocuments() {
  try { const { data, error } = await _supabase.from('hr_documents').select('*').order('created_at', { ascending: false }); if (error) throw error; cacheDocuments = data || []; }
  catch (e) { console.error(e); cacheDocuments = []; }
}
async function fetchLeaveBalance() {
  try { const { data, error } = await _supabase.from('hr_leave_balance').select('*'); if (error) throw error; cacheLeaveBalance = data || []; }
  catch (e) { console.error(e); cacheLeaveBalance = []; }
}
async function fetchSalaryHistory() {
  try {
    const { data, error } = await _supabase.from('hr_salary_history').select('*').order('effective_date', { ascending: false });
    if (error) throw error;
    cacheSalaryHistory = data || [];
  } catch (e) { console.warn('fetchSalaryHistory:', e.message); cacheSalaryHistory = []; }
}
async function fetchPayslipLog() {
  try {
    const { data, error } = await _supabase.from('hr_payslip_log').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    cachePayslipLog = data || [];
  } catch (e) { console.warn('fetchPayslipLog:', e.message); cachePayslipLog = []; }
}
async function fetchFamilyMembers(nik) {
  try {
    let q = _supabase.from('hr_employee_family').select('*').order('birth_date', { ascending: true });
    if (nik) q = q.eq('employee_nik', nik);
    const { data, error } = await q;
    if (error) throw error;
    cacheFamilyMembers = data || [];
  } catch (e) { console.warn('fetchFamilyMembers:', e.message); cacheFamilyMembers = []; }
}

// ================================================================
// FETCH — Dinas Luar Kota & Ganti Hari (v3.0.0)
// ================================================================
async function fetchBusinessTrips() {
  try {
    const { data, error } = await _supabase.from('hr_business_trips').select('*')
      .order('start_date', { ascending: false });
    if (error) throw error;
    cacheBusinessTrips = data || [];
  } catch (e) { console.warn('fetchBusinessTrips:', e.message); cacheBusinessTrips = []; }
}

async function fetchCompensatory() {
  try {
    const { data, error } = await _supabase.from('hr_compensatory_days').select('*')
      .order('work_date', { ascending: false });
    if (error) throw error;
    cacheCompensatory = data || [];
  } catch (e) { console.warn('fetchCompensatory:', e.message); cacheCompensatory = []; }
}

async function fetchHrPolicies() {
  try {
    const { data, error } = await _supabase.from('hr_policies').select('*');
    if (error) throw error;
    (data || []).forEach(p => {
      if (p.policy_value !== null && p.policy_value !== undefined) HR_POLICY[p.policy_key] = p.policy_value;
    });
    if (HR_POLICY.sick_no_doc_max_days_per_year) {
      ATT_CONFIG.sickMax = parseInt(HR_POLICY.sick_no_doc_max_days_per_year) || 3;
      const q = document.getElementById('sickNoDocQuota');
      if (q) q.textContent = ATT_CONFIG.sickMax;
    }
  } catch (_) { /* pakai default */ }
}

// ================================================================
// FETCH — GA
// ================================================================
async function fetchAssets() {
  try { const { data, error } = await _supabase.from('ga_assets').select('*').order('asset_code'); if (error) throw error; cacheAssets = data || []; }
  catch (e) { console.error(e); cacheAssets = []; }
}
async function fetchMaintenance() {
  try { const { data, error } = await _supabase.from('ga_maintenance').select('*').order('created_at', { ascending: false }); if (error) throw error; cacheMaintenance = data || []; }
  catch (e) { console.error(e); cacheMaintenance = []; }
}
async function fetchVisitors() {
  try { const { data, error } = await _supabase.from('ga_visitors').select('*').order('check_in', { ascending: false }).limit(200); if (error) throw error; cacheVisitors = data || []; }
  catch (e) { console.error(e); cacheVisitors = []; }
}
async function fetchUtility() {
  try { const { data, error } = await _supabase.from('ga_utility_bills').select('*').order('bill_month', { ascending: false }); if (error) throw error; cacheUtility = data || []; }
  catch (e) { console.error(e); cacheUtility = []; }
}
async function fetchGaPR() {
  try { const { data, error } = await _supabase.from('ga_purchase_requests').select('*').order('created_at', { ascending: false }); if (error) throw error; cacheGaPR = data || []; }
  catch (e) { console.error('fetchGaPR:', e); cacheGaPR = []; }
}
async function fetchGaCatalog() {
  try { const { data, error } = await _supabase.from('ga_warehouse_catalog').select('*').order('item_code'); if (error) throw error; cacheGaCatalog = data || []; }
  catch (e) { console.error(e); cacheGaCatalog = []; }
}
async function fetchGaBatches() {
  try { const { data, error } = await _supabase.from('ga_warehouse_batches').select('*').order('received_date'); if (error) throw error; cacheGaBatches = data || []; }
  catch (e) { console.error(e); cacheGaBatches = []; }
}
async function fetchGaMovements() {
  try { const { data, error } = await _supabase.from('ga_warehouse_movements').select('*').order('created_at', { ascending: false }).limit(500); if (error) throw error; cacheGaMovements = data || []; }
  catch (e) { console.error(e); cacheGaMovements = []; }
}

// ================================================================
// DASHBOARD HR
// ================================================================
function renderHrDashboard() {
  const today = new Date().toISOString().slice(0,10);
  const thisMonth = today.slice(0,7);
  const activeEmps = cacheEmployees.filter(isEmpActive);
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('hrStatTotalEmp', activeEmps.length);
  setTxt('hrStatPresentToday', cacheAttendance.filter(a => toDateStr(a.attendance_date) === today && a.status !== 'A').length);
  setTxt('hrStatCutiAktif', cacheLeaveRequests.filter(l => l.status === 'APPROVED' && l.start_date <= today && l.end_date >= today).length);
  const monthOt = cacheOvertime.filter(o => toDateStr(o.overtime_date).startsWith(thisMonth) && o.status === 'APPROVED');
  setTxt('hrStatOvertimeMonth', monthOt.reduce((s, o) => s + (parseFloat(o.total_hours) || 0), 0).toFixed(1));
  setTxt('hrStatPayrollMonth', formatRupiah(cachePayroll.filter(p => p.payroll_month === thisMonth).reduce((s, p) => s + (parseFloat(p.take_home_pay) || 0), 0)));
  setTxt('hrStatAlphaMonth', cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(thisMonth) && a.status === 'A').length);
  setTxt('hrStatLateMonth', cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(thisMonth) && a.status === 'T').length);
  setTxt('hrStatPendingApproval', cacheLeaveRequests.filter(l => l.status === 'PENDING').length + cacheOvertime.filter(o => o.status === 'PENDING').length);
}

// ================================================================
// HR: MASTER KARYAWAN
// ================================================================
function recalcTotalPreviewEmp() {
  const v = id => parseFloat(document.getElementById(id)?.value) || 0;
  const total = v('empBasicSalary') + v('empAllowTransport') + v('empAllowMeal') + v('empAllowPosition');
  const el = document.getElementById('empTotalPreview'); if (el) el.value = total;
}
function recalcPTKP() {
  const marital = document.getElementById('empMaritalStatus')?.value || 'TK';
  const dep = parseInt(document.getElementById('empDependents')?.value) || 0;
  const status = buildPtkpStatus(marital, dep);
  const amount = getPtkpAmount(status);
  const elStatus = document.getElementById('empPtkpStatus'); if (elStatus) elStatus.value = status;
  const elAmt = document.getElementById('empPtkpAmount'); if (elAmt) elAmt.value = formatRupiah(amount);
}

async function loadEmployees() {
  showLoading(true);
  try { await fetchEmployees(); renderEmployeeTable(); populateEmployeeDropdowns(); populateDeptFilters(); populateAttReportDeptFilter(); renderHrDashboard(); }
  finally { showLoading(false); }
}

function renderEmployeeTable() {
  const tbody = document.getElementById('tableBodyEmployees'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('empStatActive', cacheEmployees.filter(isEmpActive).length);
  setTxt('empStatInactive', cacheEmployees.filter(e => !isEmpActive(e)).length);

  const fDept = document.getElementById('empFilterDept')?.value || '';
  const fStatus = document.getElementById('empFilterStatus')?.value || '';
  const q = (document.getElementById('empSearchBox')?.value || '').toLowerCase().trim();
  let list = cacheEmployees;
  if (fDept) list = list.filter(e => e.department === fDept);
  if (fStatus === 'aktif') list = list.filter(isEmpActive);
  if (fStatus === 'nonaktif') list = list.filter(e => !isEmpActive(e));
  if (q) list = list.filter(e => String(e.nik || '').toLowerCase().includes(q) || String(e.full_name || '').toLowerCase().includes(q));

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="16" class="text-center text-muted">Belum ada data karyawan.</td></tr>`; return; }
  tbody.innerHTML = list.map(e => {
    const tunj = (parseFloat(e.allowance_transport)||0) + (parseFloat(e.allowance_meal)||0) + (parseFloat(e.allowance_position)||0);
    const emailBadge = e.email
      ? `<span style="color:#6EE7B7; font-size:0.7rem;">${escapeHtml(e.email)}</span>`
      : `<span style="color:#F59E0B; font-size:0.7rem;" title="Email belum diisi"><i class="fas fa-exclamation-triangle"></i> BELUM DIISI</span>`;
    const bpjsKes = e.has_bpjs_kes !== false
      ? `<span style="color:#6EE7B7; font-size:0.7rem;">✅ ${escapeHtml(e.bpjs_kes_class || 'KELAS_1')}</span>`
      : `<span style="color:#94A3B8; font-size:0.7rem;">— Tidak</span>`;
    const bpjsTk = e.has_bpjs_tk !== false
      ? `<span style="color:#6EE7B7; font-size:0.7rem;">✅ Aktif</span>`
      : `<span style="color:#94A3B8; font-size:0.7rem;">— Tidak</span>`;
    const ptkpBadge = `<span style="color:#FCD34D; font-size:0.72rem; font-weight:600;">${escapeHtml(e.ptkp_status || 'TK/0')}</span>`;
    return `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(e.nik)}</strong></td>
      <td>${escapeHtml(e.full_name)}</td>
      <td>${escapeHtml(e.department || '-')}</td>
      <td>${escapeHtml(e.position || '-')}</td>
      <td><span style="color:${e.employee_status==='TETAP'?'#10B981':e.employee_status==='KONTRAK'?'#FCD34D':'#93C5FD'};">${escapeHtml(e.employee_status || '-')}</span></td>
      <td>${fmtDate(e.join_date)}</td>
      <td>${formatRupiah(e.basic_salary)}</td>
      <td>${formatRupiah(tunj)}</td>
      <td>${bpjsKes}</td>
      <td>${bpjsTk}</td>
      <td>${ptkpBadge}</td>
      <td>${escapeHtml(e.bank_name || '-')}</td>
      <td>${escapeHtml(e.phone || '-')}</td>
      <td>${emailBadge}</td>
      <td>${isEmpActive(e) ? '<span style="color:#10B981;">✅</span>' : '<span style="color:#EF4444;">❌</span>'}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="editEmployee('${e.employee_id}')" title="Edit"><i class="fas fa-edit"></i></button>
        <button class="btn-purple btn-sm" style="margin-right:4px;" onclick="openSalaryChangeModal('${e.employee_id}')" title="Ubah Gaji"><i class="fas fa-chart-line"></i></button>
        <button class="btn-danger" onclick="deleteEmployee('${e.employee_id}','${escapeHtml(e.full_name)}')" title="Nonaktifkan"><i class="fas fa-trash"></i></button>
      </td></tr>`;
  }).join('');
}

async function saveEmployee() {
  const nik = document.getElementById('empNik').value.trim();
  const fullName = document.getElementById('empFullName').value.trim();
  const email = document.getElementById('empEmail').value.trim();
  if (!nik || !fullName) { alert('NIK dan Nama wajib diisi!'); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { alert('Format email tidak valid!'); return; }

  const editId = document.getElementById('empEditId').value;
  const marital = document.getElementById('empMaritalStatus').value || 'TK';
  const dependents = parseInt(document.getElementById('empDependents').value) || 0;
  const ptkpStatus = buildPtkpStatus(marital, dependents);

  const payload = {
    nik, full_name: fullName,
    department: document.getElementById('empDepartment').value || null,
    position: document.getElementById('empPosition').value || null,
    employee_status: document.getElementById('empStatus').value,
    join_date: document.getElementById('empJoinDate').value || null,
    basic_salary: parseFloat(document.getElementById('empBasicSalary').value) || 0,
    allowance_transport: parseFloat(document.getElementById('empAllowTransport').value) || 0,
    allowance_meal: parseFloat(document.getElementById('empAllowMeal').value) || 0,
    allowance_position: parseFloat(document.getElementById('empAllowPosition').value) || 0,
    bpjs_kes_number: document.getElementById('empBpjsKes').value || null,
    has_bpjs_kes: document.getElementById('empHasBpjsKes').value === 'true',
    bpjs_kes_class: document.getElementById('empBpjsKesClass').value || 'KELAS_1',
    bpjs_tk_number: document.getElementById('empBpjsTk').value || null,
    has_bpjs_tk: document.getElementById('empHasBpjsTk').value === 'true',
    bpjs_kes_rate: 1.0,
    bpjs_tk_rate: 3.0,
    npwp: document.getElementById('empNpwp').value || null,
    marital_status: marital,
    dependents_count: dependents,
    ptkp_status: ptkpStatus,
    tax_method: document.getElementById('empTaxMethod').value || 'TER',
    bank_name: document.getElementById('empBankName').value || null,
    bank_account: document.getElementById('empBankAccount').value || null,
    phone: document.getElementById('empPhone').value || null,
    email: email || null,
    emergency_name: document.getElementById('empEmergencyName').value || null,
    emergency_phone: document.getElementById('empEmergencyPhone').value || null,
    address: document.getElementById('empAddress').value || null,
    is_active: true,
    updated_at: new Date().toISOString()
  };

  showLoading(true);
  try {
    if (editId) {
      const { error } = await _supabase.from('hr_employees').update(payload).eq('employee_id', editId);
      if (error) throw error;
      showMessage(`✅ Karyawan ${fullName} diupdate.`, true);
    } else {
      const { error } = await _supabase.from('hr_employees').insert(payload);
      if (error) throw error;
      try {
        await _supabase.from('hr_leave_balance').insert({
          employee_nik: nik, year: new Date().getFullYear(), quota_days: 12, used_days: 0, remaining_days: 12
        });
      } catch(_) {}
      try {
        const effectiveDate = payload.join_date || new Date().toISOString().slice(0,10);
        await _supabase.from('hr_salary_history').insert({
          employee_nik: nik, effective_date: effectiveDate,
          basic_salary: payload.basic_salary,
          allowance_transport: payload.allowance_transport,
          allowance_meal: payload.allowance_meal,
          allowance_position: payload.allowance_position,
          reason: 'Gaji awal (baseline)',
          created_by: currentSession.full_name || currentSession.username || 'HRD'
        });
      } catch(_) {}
      showMessage(`✅ Karyawan ${fullName} ditambahkan.`, true);
    }
    resetEmployeeForm();
    await fetchEmployees(); await fetchSalaryHistory();
    renderEmployeeTable(); populateEmployeeDropdowns(); populateDeptFilters(); populateAttReportDeptFilter(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function editEmployee(id) {
  const e = cacheEmployees.find(x => x.employee_id === id); if (!e) return;
  const set = (i, v) => { const el = document.getElementById(i); if (el) el.value = (v == null ? '' : v); };
  set('empEditId', e.employee_id); set('empNik', e.nik); set('empFullName', e.full_name);
  set('empDepartment', e.department); set('empPosition', e.position); set('empStatus', e.employee_status);
  set('empJoinDate', e.join_date); set('empBasicSalary', e.basic_salary);
  set('empAllowTransport', e.allowance_transport); set('empAllowMeal', e.allowance_meal); set('empAllowPosition', e.allowance_position);
  set('empBpjsKes', e.bpjs_kes_number); set('empBpjsTk', e.bpjs_tk_number); set('empNpwp', e.npwp);
  set('empBankName', e.bank_name); set('empBankAccount', e.bank_account); set('empPhone', e.phone);
  set('empEmail', e.email || '');
  set('empEmergencyName', e.emergency_name); set('empEmergencyPhone', e.emergency_phone); set('empAddress', e.address);

  const hasKes = e.has_bpjs_kes === false ? 'false' : 'true';
  document.getElementById('empHasBpjsKes').value = hasKes;
  document.getElementById('empBpjsKesClass').value = e.bpjs_kes_class || 'KELAS_1';
  const hasTk = e.has_bpjs_tk === false ? 'false' : 'true';
  document.getElementById('empHasBpjsTk').value = hasTk;
  document.getElementById('empMaritalStatus').value = e.marital_status || 'TK';
  document.getElementById('empDependents').value = String(e.dependents_count || 0);
  document.getElementById('empTaxMethod').value = e.tax_method || 'TER';
  recalcPTKP();

  document.getElementById('empFormTitle').textContent = 'Edit: ' + e.full_name;
  document.getElementById('empSaveBtnText').textContent = 'Update';

  const famSection = document.getElementById('empFamilySection');
  if (famSection) {
    famSection.style.display = 'block';
    document.getElementById('familyEmpName').textContent = e.full_name;
    resetFamilyForm();
    await fetchFamilyMembers(e.nik);
    renderFamilyTable();
  }

  recalcTotalPreviewEmp(); window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteEmployee(id, name) {
  if (!confirm(`Nonaktifkan ${name}?`)) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_employees').update({ is_active: false, resign_date: new Date().toISOString().slice(0,10) }).eq('employee_id', id);
    if (error) throw error;
    showMessage(`✅ ${name} dinonaktifkan.`, true);
    await fetchEmployees(); renderEmployeeTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetEmployeeForm() {
  ['empEditId','empNik','empFullName','empPosition','empJoinDate','empBpjsKes','empBpjsTk','empNpwp','empBankAccount','empPhone','empEmail','empEmergencyName','empEmergencyPhone','empAddress'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('empDepartment').value = '';
  document.getElementById('empStatus').value = 'KONTRAK';
  document.getElementById('empBankName').value = '';
  ['empBasicSalary','empAllowTransport','empAllowMeal','empAllowPosition','empTotalPreview'].forEach(i => { const el = document.getElementById(i); if (el) el.value = '0'; });
  const eKes = document.getElementById('empHasBpjsKes'); if (eKes) eKes.value = 'true';
  const eCls = document.getElementById('empBpjsKesClass'); if (eCls) eCls.value = 'KELAS_1';
  const eTk = document.getElementById('empHasBpjsTk'); if (eTk) eTk.value = 'true';
  const eMar = document.getElementById('empMaritalStatus'); if (eMar) eMar.value = 'TK';
  const eDep = document.getElementById('empDependents'); if (eDep) eDep.value = '0';
  const eTax = document.getElementById('empTaxMethod'); if (eTax) eTax.value = 'TER';
  recalcPTKP();

  document.getElementById('empFormTitle').textContent = 'Tambah Karyawan Baru';
  document.getElementById('empSaveBtnText').textContent = 'Simpan Karyawan';
  const famSection = document.getElementById('empFamilySection');
  if (famSection) famSection.style.display = 'none';
}

function populateEmployeeDropdowns() {
  const actives = cacheEmployees.filter(isEmpActive);
  const opts = '<option value="">-- Pilih Karyawan --</option>' + actives.map(e => `<option value="${escapeHtml(e.nik)}">${escapeHtml(e.nik)} - ${escapeHtml(e.full_name)}</option>`).join('');
  ['leaveEmployee','otEmployee','docEmployee','gaMaintRequester','btEmployee','compEmployee'].forEach(id => {
    const el = document.getElementById(id); if (el) el.innerHTML = opts;
  });
}

function populateDeptFilters() {
  const depts = [...new Set(cacheEmployees.map(e => e.department).filter(Boolean))].sort();
  const opts = '<option value="">-- Semua --</option>' + depts.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  ['empFilterDept','attFilterDept'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = opts; });
}

function populateAttReportDeptFilter() {
  const sel = document.getElementById('attReportDept');
  if (!sel) return;
  const cur = sel.value;
  const depts = [...new Set(cacheEmployees.map(e => e.department).filter(Boolean))].sort();
  const opts = '<option value="">-- Semua --</option>' + depts.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  sel.innerHTML = opts;
  if (cur) sel.value = cur;
}

function exportEmployeesExcel() {
  const rows = cacheEmployees.map(e => ({
    NIK: e.nik, Nama: e.full_name, Departemen: e.department, Jabatan: e.position, Status: e.employee_status,
    Tgl_Masuk: e.join_date, Gaji_Pokok: e.basic_salary, Tunj_Transport: e.allowance_transport,
    Tunj_Makan: e.allowance_meal, Tunj_Jabatan: e.allowance_position,
    BPJS_Kes: e.bpjs_kes_number || '', Ikut_BPJS_Kes: e.has_bpjs_kes === false ? 'Tidak' : 'Ya',
    Kelas_BPJS_Kes: e.bpjs_kes_class || 'KELAS_1',
    BPJS_TK: e.bpjs_tk_number || '', Ikut_BPJS_TK: e.has_bpjs_tk === false ? 'Tidak' : 'Ya',
    NPWP: e.npwp || '', Status_Pernikahan: e.marital_status || 'TK',
    Jumlah_Anak: e.dependents_count || 0, PTKP: e.ptkp_status || 'TK/0',
    Bank: e.bank_name, Rekening: e.bank_account, No_HP: e.phone, Email: e.email || '',
    Alamat: e.address, Aktif: isEmpActive(e) ? 'Ya' : 'Tidak'
  }));
  downloadCSV(rows, 'Master_Karyawan.csv');
}

// ================================================================
// DATA KELUARGA
// ================================================================
function resetFamilyForm() {
  ['famName','famBirthDate','famNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  const rel = document.getElementById('famRelation'); if (rel) rel.value = 'ANAK';
  const g = document.getElementById('famGender'); if (g) g.value = '';
  const btn = document.getElementById('famSaveBtnText'); if (btn) btn.textContent = 'Tambah Anggota';
}

async function saveFamilyMember() {
  const nik = document.getElementById('empNik').value.trim();
  if (!nik) { alert('Pilih/isi NIK karyawan dulu!'); return; }
  const name = document.getElementById('famName').value.trim();
  const relation = document.getElementById('famRelation').value;
  const birthDate = document.getElementById('famBirthDate').value || null;
  const gender = document.getElementById('famGender').value || null;
  const notes = document.getElementById('famNotes').value.trim() || null;
  if (!name) { alert('Nama anggota wajib!'); return; }

  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_employee_family').insert({
      employee_nik: nik, member_name: name, relation,
      birth_date: birthDate, gender, is_active: true, notes
    });
    if (error) throw error;
    showMessage(`✅ ${relation} "${name}" ditambahkan.`, true);
    await fetchFamilyMembers(nik);
    await fetchEmployees();
    renderFamilyTable();
    renderEmployeeTable();
    const emp = cacheEmployees.find(e => e.nik === nik);
    if (emp) {
      document.getElementById('empDependents').value = String(emp.dependents_count || 0);
      document.getElementById('empMaritalStatus').value = emp.marital_status || 'TK';
      recalcPTKP();
    }
    resetFamilyForm();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderFamilyTable() {
  const tbody = document.getElementById('tableBodyFamily'); if (!tbody) return;
  if (!cacheFamilyMembers.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada data anggota keluarga.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheFamilyMembers.map(f => {
    const age = calcAge(f.birth_date);
    const isAnakMasihTanggungan = f.relation === 'ANAK' && (age == null || age < 21);
    const statusBadge = f.is_active === false
      ? `<span style="color:#94A3B8;">❌ Nonaktif</span>`
      : isAnakMasihTanggungan
        ? `<span style="color:#10B981;">✅ Tanggungan</span>`
        : f.relation === 'ANAK'
          ? `<span style="color:#F59E0B;">⚠️ ≥21 th</span>`
          : `<span style="color:#6EE7B7;">✅ Aktif</span>`;
    return `<tr>
      <td>${escapeHtml(f.member_name || '-')}</td>
      <td>${escapeHtml(f.relation || '-')}</td>
      <td>${fmtDate(f.birth_date)}</td>
      <td>${age != null ? age + ' th' : '-'}</td>
      <td>${escapeHtml(f.gender || '-')}</td>
      <td>${statusBadge}</td>
      <td style="max-width:180px;white-space:normal;">${escapeHtml(f.notes || '-')}</td>
      <td style="white-space:nowrap;">
        <button class="btn-danger" onclick="deleteFamilyMember('${f.id}')" title="Hapus"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

async function deleteFamilyMember(id) {
  const f = cacheFamilyMembers.find(x => String(x.id) === String(id));
  if (!f) return;
  if (!confirm(`Hapus anggota keluarga "${f.member_name}"?`)) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_employee_family').delete().eq('id', id);
    if (error) throw error;
    showMessage('Anggota keluarga dihapus.', true);
    const nik = f.employee_nik;
    await fetchFamilyMembers(nik);
    await fetchEmployees();
    renderFamilyTable();
    renderEmployeeTable();
    const emp = cacheEmployees.find(e => e.nik === nik);
    if (emp) {
      document.getElementById('empDependents').value = String(emp.dependents_count || 0);
      recalcPTKP();
    }
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// RIWAYAT GAJI
// ================================================================
async function loadSalaryHistory() {
  showLoading(true);
  try {
    await Promise.all([fetchSalaryHistory(), fetchEmployees()]);
    populateSalHistDropdown();
    renderSalaryHistoryTable();
  } finally { showLoading(false); }
}

function populateSalHistDropdown() {
  const sel = document.getElementById('salHistFilterEmp');
  if (!sel) return;
  const opts = '<option value="">-- Semua Karyawan --</option>' +
    cacheEmployees.map(e => `<option value="${escapeHtml(e.nik)}">${escapeHtml(e.nik)} - ${escapeHtml(e.full_name)}</option>`).join('');
  const cur = sel.value;
  sel.innerHTML = opts;
  if (cur) sel.value = cur;
}

function renderSalaryHistoryTable() {
  const tbody = document.getElementById('tableBodySalaryHistory'); if (!tbody) return;
  const fNik = document.getElementById('salHistFilterEmp')?.value || '';
  const q = (document.getElementById('salHistSearchBox')?.value || '').toLowerCase().trim();

  let list = [...cacheSalaryHistory].sort((a,b) => new Date(b.effective_date) - new Date(a.effective_date));
  if (fNik) list = list.filter(h => h.employee_nik === fNik);
  if (q) list = list.filter(h => {
    const emp = cacheEmployees.find(e => e.nik === h.employee_nik);
    return String(h.employee_nik || '').toLowerCase().includes(q) ||
           String(emp?.full_name || '').toLowerCase().includes(q);
  });

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="12" class="text-center text-muted">Belum ada riwayat gaji.</td></tr>`;
    return;
  }

  const byNik = {};
  cacheSalaryHistory.forEach(h => {
    if (!byNik[h.employee_nik]) byNik[h.employee_nik] = [];
    byNik[h.employee_nik].push(h);
  });
  Object.keys(byNik).forEach(nik => {
    byNik[nik].sort((a,b) => new Date(a.effective_date) - new Date(b.effective_date));
  });
  function prevOf(h) {
    const arr = byNik[h.employee_nik] || [];
    const idx = arr.findIndex(x => x.id === h.id);
    return idx > 0 ? arr[idx-1] : null;
  }

  tbody.innerHTML = list.map(h => {
    const emp = cacheEmployees.find(e => e.nik === h.employee_nik);
    const total = (parseFloat(h.basic_salary)||0) + (parseFloat(h.allowance_transport)||0) + (parseFloat(h.allowance_meal)||0) + (parseFloat(h.allowance_position)||0);
    const prev = prevOf(h);
    let deltaHtml = '<span style="color:#94A3B8;">—</span>';
    if (prev) {
      const prevTotal = (parseFloat(prev.basic_salary)||0) + (parseFloat(prev.allowance_transport)||0) + (parseFloat(prev.allowance_meal)||0) + (parseFloat(prev.allowance_position)||0);
      const diff = total - prevTotal;
      if (diff > 0) deltaHtml = `<span style="color:#10B981; font-weight:bold;">▲ ${formatRupiah(diff)}</span>`;
      else if (diff < 0) deltaHtml = `<span style="color:#EF4444; font-weight:bold;">▼ ${formatRupiah(Math.abs(diff))}</span>`;
      else deltaHtml = `<span style="color:#94A3B8;">=</span>`;
    }
    return `<tr>
      <td><strong style="color:#FCD34D;">${fmtDate(h.effective_date)}</strong></td>
      <td>${escapeHtml(h.employee_nik)}</td>
      <td>${escapeHtml(emp?.full_name || '-')}</td>
      <td>${formatRupiah(h.basic_salary)}</td>
      <td>${formatRupiah(h.allowance_transport)}</td>
      <td>${formatRupiah(h.allowance_meal)}</td>
      <td>${formatRupiah(h.allowance_position)}</td>
      <td style="color:#6EE7B7; font-weight:bold;">${formatRupiah(total)}</td>
      <td>${deltaHtml}</td>
      <td style="max-width:180px; white-space:normal;">${escapeHtml(h.reason || '-')}</td>
      <td>${escapeHtml(h.created_by || '-')}</td>
      <td>${fmtDateTime(h.created_at)}</td>
    </tr>`;
  }).join('');
}

function openSalaryChangeModal(employeeId) {
  const e = cacheEmployees.find(x => x.employee_id === employeeId);
  if (!e) { alert('Karyawan tidak ditemukan!'); return; }
  document.getElementById('salChgEmployeeId').value = e.employee_id;
  document.getElementById('salChgNik').value = e.nik;
  document.getElementById('salChgNikDisplay').textContent = e.nik;
  document.getElementById('salChgNameDisplay').textContent = e.full_name;
  document.getElementById('salChgDeptDisplay').textContent = (e.department || '-') + ' · ' + (e.position || '-');
  const curTotal = (parseFloat(e.basic_salary)||0) + (parseFloat(e.allowance_transport)||0) + (parseFloat(e.allowance_meal)||0) + (parseFloat(e.allowance_position)||0);
  document.getElementById('salChgCurrentDisplay').textContent = formatRupiah(curTotal);

  document.getElementById('salChgEffectiveDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('salChgBasicSalary').value = e.basic_salary || 0;
  document.getElementById('salChgAllowTransport').value = e.allowance_transport || 0;
  document.getElementById('salChgAllowMeal').value = e.allowance_meal || 0;
  document.getElementById('salChgAllowPosition').value = e.allowance_position || 0;
  document.getElementById('salChgReason').value = '';
  recalcSalChgTotal();

  document.getElementById('salaryChangeModal').style.display = 'flex';
}

function closeSalaryChangeModal() { document.getElementById('salaryChangeModal').style.display = 'none'; }

function recalcSalChgTotal() {
  const v = id => parseFloat(document.getElementById(id)?.value) || 0;
  const total = v('salChgBasicSalary') + v('salChgAllowTransport') + v('salChgAllowMeal') + v('salChgAllowPosition');
  const elTotal = document.getElementById('salChgTotalPreview'); if (elTotal) elTotal.value = total;

  const nik = document.getElementById('salChgNik').value;
  const emp = cacheEmployees.find(x => x.nik === nik);
  const curTotal = emp ? ((parseFloat(emp.basic_salary)||0) + (parseFloat(emp.allowance_transport)||0) + (parseFloat(emp.allowance_meal)||0) + (parseFloat(emp.allowance_position)||0)) : 0;
  const diff = total - curTotal;
  const elDelta = document.getElementById('salChgDeltaPreview');
  if (elDelta) {
    if (diff > 0) { elDelta.value = '▲ +' + formatRupiah(diff); elDelta.style.color = '#10B981'; }
    else if (diff < 0) { elDelta.value = '▼ -' + formatRupiah(Math.abs(diff)); elDelta.style.color = '#EF4444'; }
    else { elDelta.value = 'Tidak ada perubahan'; elDelta.style.color = '#94A3B8'; }
  }
}

async function submitSalaryChange() {
  const nik = document.getElementById('salChgNik').value;
  const empId = document.getElementById('salChgEmployeeId').value;
  const effectiveDate = document.getElementById('salChgEffectiveDate').value;
  const basic = parseFloat(document.getElementById('salChgBasicSalary').value) || 0;
  const tr = parseFloat(document.getElementById('salChgAllowTransport').value) || 0;
  const meal = parseFloat(document.getElementById('salChgAllowMeal').value) || 0;
  const pos = parseFloat(document.getElementById('salChgAllowPosition').value) || 0;
  const reason = document.getElementById('salChgReason').value.trim();

  if (!nik || !empId) { alert('Karyawan tidak valid!'); return; }
  if (!effectiveDate) { alert('Tanggal berlaku wajib diisi!'); return; }
  if (basic <= 0) { alert('Gaji pokok harus > 0!'); return; }
  if (!reason) { alert('Alasan kenaikan wajib diisi!'); return; }

  showLoading(true);
  try {
    const { error: err1 } = await _supabase.from('hr_salary_history').insert({
      employee_nik: nik, effective_date: effectiveDate,
      basic_salary: basic, allowance_transport: tr, allowance_meal: meal, allowance_position: pos,
      reason: reason, created_by: currentSession.full_name || currentSession.username || 'HRD'
    });
    if (err1) throw err1;

    const { error: err2 } = await _supabase.from('hr_employees').update({
      basic_salary: basic, allowance_transport: tr, allowance_meal: meal, allowance_position: pos,
      updated_at: new Date().toISOString()
    }).eq('employee_id', empId);
    if (err2) throw err2;

    showMessage(`✅ Perubahan gaji ${nik} tersimpan (berlaku ${fmtDate(effectiveDate)}).`, true);
    closeSalaryChangeModal();
    await fetchEmployees(); await fetchSalaryHistory();
    renderEmployeeTable(); renderSalaryHistoryTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function exportSalaryHistoryExcel() {
  if (!cacheSalaryHistory.length) { alert('Tidak ada data'); return; }
  const rows = cacheSalaryHistory.map(h => {
    const emp = cacheEmployees.find(e => e.nik === h.employee_nik);
    const total = (parseFloat(h.basic_salary)||0) + (parseFloat(h.allowance_transport)||0) + (parseFloat(h.allowance_meal)||0) + (parseFloat(h.allowance_position)||0);
    return {
      Tgl_Berlaku: h.effective_date, NIK: h.employee_nik, Nama: emp?.full_name || '-',
      Gaji_Pokok: h.basic_salary, Tunj_Transport: h.allowance_transport,
      Tunj_Makan: h.allowance_meal, Tunj_Jabatan: h.allowance_position,
      Total: total, Alasan: h.reason || '', Dicatat_Oleh: h.created_by || '',
      Waktu_Catat: h.created_at
    };
  });
  downloadCSV(rows, 'Riwayat_Gaji.csv');
}

async function getSalaryForMonth(nik, month) {
  const endOfMonth = month + '-31';
  try {
    const { data, error } = await _supabase
      .from('hr_salary_history').select('*')
      .eq('employee_nik', nik).lte('effective_date', endOfMonth)
      .order('effective_date', { ascending: false }).limit(1);
    if (!error && data && data.length > 0) return data[0];
  } catch(_) {}
  const emp = cacheEmployees.find(x => x.nik === nik);
  if (emp) {
    return {
      basic_salary: emp.basic_salary || 0,
      allowance_transport: emp.allowance_transport || 0,
      allowance_meal: emp.allowance_meal || 0,
      allowance_position: emp.allowance_position || 0,
      _fallback: true
    };
  }
  return { basic_salary: 0, allowance_transport: 0, allowance_meal: 0, allowance_position: 0, _fallback: true };
}

// ================================================================
// HR: ABSENSI
// ================================================================
async function loadAttendanceGrid() {
  showLoading(true);
  try { await fetchAttendance(); renderAttendanceGrid(); renderHrDashboard(); }
  finally { showLoading(false); }
}

function renderAttendanceGrid() {
  const head = document.getElementById('attGridHead'), body = document.getElementById('attGridBody'); if (!head || !body) return;
  const month = document.getElementById('attFilterMonth')?.value || currentAttendanceMonth;
  if (!month) { body.innerHTML = `<tr><td class="text-center text-muted">Pilih bulan dahulu</td></tr>`; return; }
  const [yyyy, mm] = month.split('-').map(Number);
  const daysInMonth = new Date(yyyy, mm, 0).getDate();
  const fDept = document.getElementById('attFilterDept')?.value || '';
  let emps = cacheEmployees.filter(isEmpActive);
  if (fDept) emps = emps.filter(e => e.department === fDept);

  let headHtml = `<tr><th style="position:sticky;left:0;z-index:11;background:#1E3A8A;">NIK</th><th style="position:sticky;left:80px;z-index:11;background:#1E3A8A;">NAMA</th>`;
  for (let d = 1; d <= daysInMonth; d++) headHtml += `<th style="text-align:center;min-width:32px;">${d}</th>`;
  headHtml += `<th style="text-align:center;">H</th><th style="text-align:center;">T</th><th style="text-align:center;">A</th></tr>`;
  head.innerHTML = headHtml;

  const attMap = {};
  cacheAttendance.forEach(a => {
    const ds = toDateStr(a.attendance_date);
    if (ds.startsWith(month)) attMap[`${a.employee_nik}|${ds}`] = a;
  });

  let totalH = 0, totalT = 0, totalA = 0, html = '';
  emps.forEach(e => {
    let cntH = 0, cntT = 0, cntA = 0;
    html += `<tr>
      <td style="position:sticky;left:0;background:#0F172A;z-index:5;"><strong style="color:#93C5FD;">${escapeHtml(e.nik)}</strong></td>
      <td style="position:sticky;left:80px;background:#0F172A;z-index:5;">${escapeHtml(e.full_name)}</td>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${month}-${String(d).padStart(2,'0')}`;
      const isWeekend = new Date(dateStr).getDay() === 0;
      const a = attMap[`${e.nik}|${dateStr}`];
      let c = '', bg = 'transparent';
      if (a) {
        if (a.status === 'H') { c = 'H'; bg = 'rgba(16,185,129,0.15)'; cntH++; }
        else if (a.status === 'T') { c = 'T'; bg = 'rgba(245,158,11,0.2)'; cntT++; }
        else if (a.status === 'A') { c = 'A'; bg = 'rgba(239,68,68,0.15)'; cntA++; }
        else if (a.status === 'C') { c = 'C'; bg = 'rgba(139,92,246,0.15)'; }
        else if (a.status === 'I') { c = 'I'; bg = 'rgba(59,130,246,0.15)'; }
        else if (a.status === 'S') { c = 'S'; bg = 'rgba(239,68,68,0.1)'; }
      } else if (isWeekend) { c = '·'; bg = 'rgba(100,116,139,0.1)'; }
      html += `<td style="text-align:center;background:${bg};font-weight:600;color:${c==='A'?'#FCA5A5':c==='T'?'#FCD34D':c==='H'?'#6EE7B7':'#94A3B8'};">${c || '—'}</td>`;
    }
    totalH += cntH; totalT += cntT; totalA += cntA;
    html += `<td style="text-align:center;font-weight:bold;color:#10B981;">${cntH}</td>`;
    html += `<td style="text-align:center;font-weight:bold;color:#F59E0B;">${cntT}</td>`;
    html += `<td style="text-align:center;font-weight:bold;color:#EF4444;">${cntA}</td></tr>`;
  });
  body.innerHTML = html || `<tr><td colspan="${daysInMonth+5}" class="text-center text-muted">Tidak ada karyawan aktif</td></tr>`;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('attStatH', totalH); setTxt('attStatT', totalT); setTxt('attStatA', totalA);
  setTxt('attStatC', cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(month) && a.status === 'C').length);
  setTxt('attStatI', cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(month) && a.status === 'I').length);
  setTxt('attStatS', cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(month) && a.status === 'S').length);
}

async function processAttendanceCsv() {
  const fileEl = document.getElementById('attCsvFile');
  const file = fileEl?.files[0];
  if (!file) { alert('Pilih file CSV dulu!'); return; }
  showLoading(true);
  try {
    const text = await file.text();
    const lines = text.split(/\r\n|\n/).filter(l => l.trim() !== '');
    if (lines.length < 2) { alert('File kosong'); return; }
    const firstLine = lines[0];
    const delim = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
    const headers = firstLine.split(delim).map(h => h.trim().replace(/^"|"$/g,'').toLowerCase());
    const idxNik = headers.findIndex(h => /nik|employee\s*id|emp\s*id|pin|id/i.test(h));
    const idxDate = headers.findIndex(h => /tanggal|date|tgl/i.test(h));
    const idxIn = headers.findIndex(h => /masuk|in|clock\s*in/i.test(h) && !/keluar|out/i.test(h));
    const idxOut = headers.findIndex(h => /keluar|out|clock\s*out/i.test(h));
    if (idxNik < 0 || idxDate < 0) { alert('Kolom NIK & Tanggal tidak terdeteksi.'); return; }

    const parsed = [];
    for (let i = 1; i < lines.length; i++) {
      const parts = lines[i].split(delim).map(p => p.trim().replace(/^"|"$/g,''));
      const nik = parts[idxNik], dateRaw = parts[idxDate];
      if (!nik || !dateRaw) continue;
      let dateStr = null;
      const m1 = dateRaw.match(/^(\d{4})-(\d{2})-(\d{2})/);
      const m2 = dateRaw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
      if (m1) dateStr = `${m1[1]}-${m1[2]}-${m1[3]}`;
      else if (m2) dateStr = `${m2[3]}-${String(m2[2]).padStart(2,'0')}-${String(m2[1]).padStart(2,'0')}`;
      if (!dateStr) continue;
      const checkIn = idxIn >= 0 && parts[idxIn] ? parts[idxIn].split(' ')[0] : null;
      const checkOut = idxOut >= 0 && parts[idxOut] ? parts[idxOut].split(' ')[0] : null;
      let status = 'H', lateMin = 0;
      if (checkIn) {
        const [hh, mm] = checkIn.split(':').map(Number);
        const inMin = hh * 60 + mm;
        if (inMin > ATT_STD_TOTAL_MIN) { status = 'T'; lateMin = inMin - ATT_STD_TOTAL_MIN; }
      }
      parsed.push({ employee_nik: nik, attendance_date: dateStr, check_in: checkIn, check_out: checkOut, status, late_minutes: lateMin, source: 'CSV_UPLOAD', uploaded_at: new Date().toISOString() });
    }
    if (!parsed.length) { alert('Tidak ada baris valid.'); return; }
    if (!confirm(`Ditemukan ${parsed.length} baris valid. Proses?`)) return;
    const { error } = await _supabase.from('hr_attendance').upsert(parsed, { onConflict: 'employee_nik,attendance_date' });
    if (error) throw error;
    showMessage(`✅ Upload ${parsed.length} baris absensi.`, true);
    document.getElementById('attUploadPreview').style.display = 'none';
    fileEl.value = '';
    await fetchAttendance(); renderAttendanceGrid(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function downloadAttendanceTemplate() {
  const csv = 'NIK,Nama,Tanggal,Jam Masuk,Jam Keluar\nEMP001,Budi Santoso,2025-01-15,08:15:00,17:30:00\nEMP002,Siti Nurhaliza,2025-01-15,08:05:00,17:25:00\n';
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'Template_Absensi.csv'; a.click();
  URL.revokeObjectURL(url);
}

function exportAttendanceExcel() {
  const month = document.getElementById('attFilterMonth')?.value;
  if (!month) { alert('Pilih bulan'); return; }
  const rows = cacheAttendance.filter(a => toDateStr(a.attendance_date).startsWith(month)).map(a => ({
    NIK: a.employee_nik, Tanggal: toDateStr(a.attendance_date), Jam_Masuk: a.check_in || '', Jam_Keluar: a.check_out || '',
    Status: a.status, Terlambat_Menit: a.late_minutes || 0, Sumber: a.source,
    Kategori: a.work_category || 'REGULER'
  }));
  downloadCSV(rows, `Absensi_${month}.csv`);
}

document.addEventListener('change', (ev) => {
  if (ev.target?.id === 'attCsvFile') {
    const file = ev.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const lines = e.target.result.split(/\r\n|\n/).filter(l => l.trim() !== '');
      const box = document.getElementById('attUploadPreview');
      box.innerHTML = `<strong style="color:#6EE7B7;">Preview (${lines.length} baris):</strong><br>` + lines.slice(0, 8).map(l => `<div style="font-family:monospace;padding:2px 0;color:#94A3B8;">${escapeHtml(l)}</div>`).join('');
      box.style.display = 'block';
    };
    reader.readAsText(file);
  }
});

// ================================================================
// IMPORT XLS DARI MESIN ABSEN
// ================================================================
function _findNextValue(row, labelIdx) {
  for (let i = labelIdx + 1; i < row.length; i++) {
    const v = String(row[i] == null ? '' : row[i]).trim();
    if (v) return { value: v, idx: i };
  }
  return null;
}
function _findLabel(row, regex) {
  for (let i = 0; i < row.length; i++) {
    const v = String(row[i] == null ? '' : row[i]).trim();
    if (regex.test(v)) return i;
  }
  return -1;
}
function _buildDateSequence(startDateStr, dayNumbers) {
  const [sy, sm] = startDateStr.split('-').map(Number);
  const out = [];
  let curY = sy, curM = sm, prevDay = 0;
  for (const dayNum of dayNumbers) {
    if (prevDay && dayNum < prevDay) {
      curM++; if (curM > 12) { curM = 1; curY++; }
    }
    out.push(`${curY}-${String(curM).padStart(2,'0')}-${String(dayNum).padStart(2,'0')}`);
    prevDay = dayNum;
  }
  return out;
}

function _parseAttendanceXlsSheet(rows) {
  let dateRangeRow = -1, startDate = null, endDate = null;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const row = rows[i] || [];
    for (const cell of row) {
      const m = String(cell == null ? '' : cell).match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
      if (m) { startDate = m[1]; endDate = m[2]; dateRangeRow = i; break; }
    }
    if (dateRangeRow >= 0) break;
  }
  if (dateRangeRow < 0) throw new Error('Header rentang tanggal "YYYY-MM-DD ~ YYYY-MM-DD" tidak ditemukan.');

  let dateRowIdx = -1;
  for (let i = dateRangeRow; i < Math.min(rows.length, dateRangeRow + 8); i++) {
    const row = rows[i] || [];
    const dayCount = row.filter(c => /^\d{1,2}$/.test(String(c == null ? '' : c).trim())).length;
    if (dayCount >= 10) { dateRowIdx = i; break; }
  }
  if (dateRowIdx < 0) throw new Error('Baris nomor tanggal tidak ditemukan.');

  const dateRow = rows[dateRowIdx];
  const dateCols = [];
  for (let c = 0; c < dateRow.length; c++) {
    const v = String(dateRow[c] == null ? '' : dateRow[c]).trim();
    if (/^\d{1,2}$/.test(v)) dateCols.push({ colIdx: c, dayNum: parseInt(v, 10) });
  }
  if (!dateCols.length) throw new Error('Kolom tanggal tidak terdeteksi.');

  const dates = _buildDateSequence(startDate, dateCols.map(d => d.dayNum));

  const records = [];
  for (let i = dateRowIdx + 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const idIdx = _findLabel(row, /^ID\s*:?\s*$/i);
    if (idIdx < 0) continue;
    const nameIdx = _findLabel(row, /^Nama\s*:?\s*$/i);
    if (nameIdx < 0) continue;
    const deptIdx = _findLabel(row, /^Dept\.?\s*:?\s*$/i);

    const idVal = _findNextValue(row, idIdx);
    const nameVal = _findNextValue(row, nameIdx);
    const deptVal = deptIdx >= 0 ? _findNextValue(row, deptIdx) : null;
    if (!idVal || !idVal.value) continue;

    const machineId = String(idVal.value).trim();
    const name = nameVal ? String(nameVal.value).trim() : '';
    const dept = deptVal ? String(deptVal.value).trim() : '';

    const timeRow = rows[i + 1] || [];
    dates.forEach((date, idx) => {
      const colIdx = dateCols[idx].colIdx;
      const raw = String(timeRow[colIdx] == null ? '' : timeRow[colIdx]).trim();
      if (!raw) return;

      if (/^absen$/i.test(raw)) {
        records.push({
          machineId, name, dept, date,
          times: [], status: 'A', lateMinutes: 0,
          checkIn: null, checkOut: null, rawScan: 'Absen'
        });
        return;
      }

      const times = raw.match(/\d{2}:\d{2}/g) || [];
      if (!times.length) return;

      const checkIn = times[0] || null;
      const checkOut = times.length > 1 ? times[times.length - 1] : null;

      let status = 'H', lateMin = 0;
      if (checkIn) {
        const [hh, mm] = checkIn.split(':').map(Number);
        const inMin = hh * 60 + mm;
        if (inMin > ATT_STD_TOTAL_MIN) { status = 'T'; lateMin = inMin - ATT_STD_TOTAL_MIN; }
      }

      records.push({
        machineId, name, dept, date,
        times, status, lateMinutes: lateMin,
        checkIn, checkOut, rawScan: raw
      });
    });

    i++;
  }

  return { startDate, endDate, dates, records };
}

function _mapAttendanceRecordsToEmployees(records) {
  const nikSet = new Set(cacheEmployees.map(e => String(e.nik || '').trim()));
  return records.map(r => {
    const mapped = nikSet.has(String(r.machineId).trim());
    return { ...r, mappedNik: mapped ? String(r.machineId).trim() : null };
  });
}

async function previewAttendanceXls() {
  const fileEl = document.getElementById('attXlsFile');
  const file = fileEl?.files?.[0];
  if (!file) { alert('Pilih file .xls / .xlsx dulu!'); return; }

  if (typeof XLSX === 'undefined') {
    alert('Library SheetJS belum termuat. Cek koneksi ke CDN lalu refresh halaman.');
    return;
  }

  showLoading(true);
  try {
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: 'array', cellDates: false });

    let sheetName = workbook.SheetNames.find(n => /lap\.?\s*log\s*absen/i.test(n));
    if (!sheetName) sheetName = workbook.SheetNames.find(n => /log\s*absen/i.test(n));
    if (!sheetName) sheetName = workbook.SheetNames.find(n => /absen/i.test(n) && !/stat|jadwal|exception|kartu|laporan jadwal/i.test(n));
    if (!sheetName) throw new Error('Sheet "Lap. Log Absen" tidak ditemukan di file ini.');

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });

    const parsed = _parseAttendanceXlsSheet(rows);
    if (!parsed.records.length) throw new Error('Tidak ada data absensi yang bisa diparse dari sheet "' + sheetName + '".');

    if (!cacheEmployees.length) await fetchEmployees();
    const mapped = _mapAttendanceRecordsToEmployees(parsed.records);

    const totalRecords = mapped.length;
    const okRecords    = mapped.filter(r => r.mappedNik).length;
    const errRecords   = mapped.filter(r => !r.mappedNik).length;
    const alphaRecords = mapped.filter(r => r.status === 'A').length;
    const lateRecords  = mapped.filter(r => r.status === 'T').length;

    attXlsPreview = {
      sheetName,
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      records: mapped,
      totalRecords, okRecords, errRecords, alphaRecords, lateRecords,
      fileName: file.name
    };

    renderAttXlsPreview();
  } catch (e) {
    alert('Gagal parse file: ' + e.message);
    attXlsPreview = null;
    resetAttXlsPreview();
  } finally {
    showLoading(false);
  }
}

function renderAttXlsPreview() {
  const wrap = document.getElementById('attXlsPreviewWrap');
  const sumEl = document.getElementById('attXlsPreviewSummary');
  const tbody = document.getElementById('attXlsPreviewBody');
  const btnProcess = document.getElementById('btnAttXlsProcess');
  if (!wrap || !sumEl || !tbody) return;
  if (!attXlsPreview) { wrap.style.display = 'none'; return; }

  const p = attXlsPreview;

  sumEl.innerHTML = `
    <span class="pill pill-info">📄 ${escapeHtml(p.fileName)}</span>
    <span class="pill pill-info">📑 Sheet: ${escapeHtml(p.sheetName)}</span>
    <span class="pill pill-info">📅 ${escapeHtml(p.startDate)} ~ ${escapeHtml(p.endDate)}</span>
    <span class="pill pill-ok">✅ Valid: ${p.okRecords}</span>
    ${p.errRecords > 0 ? `<span class="pill pill-err">⚠️ NIK tidak terdaftar: ${p.errRecords}</span>` : ''}
    <span class="pill pill-warn">🅰️ Alpha: ${p.alphaRecords}</span>
    <span class="pill pill-warn">⏰ Terlambat: ${p.lateRecords}</span>
    <span class="pill pill-info">Total baris: ${p.totalRecords}</span>
  `;

  const rowsToShow = p.records.slice(0, 300);
  tbody.innerHTML = rowsToShow.map(r => {
    const rowCls = !r.mappedNik ? 'row-err' : (r.status === 'A' ? 'row-warn' : 'row-ok');
    const nikCell = r.mappedNik
      ? `<span style="color:#6EE7B7;">${escapeHtml(r.mappedNik)}</span>`
      : `<span style="color:#FCA5A5;" title="NIK tidak ditemukan di Master Karyawan">❌ ${escapeHtml(r.machineId)}</span>`;
    const statusBadge = r.status === 'A'
      ? `<span style="color:#FCA5A5;font-weight:600;">A</span>`
      : r.status === 'T'
        ? `<span style="color:#FCD34D;font-weight:600;">T</span>`
        : `<span style="color:#6EE7B7;font-weight:600;">H</span>`;
    return `<tr class="${rowCls}">
      <td>${escapeHtml(r.machineId)}</td>
      <td>${escapeHtml(r.name || '-')}</td>
      <td>${nikCell}</td>
      <td>${escapeHtml(r.date)}</td>
      <td>${escapeHtml(r.checkIn || '-')}</td>
      <td>${escapeHtml(r.checkOut || '-')}</td>
      <td>${statusBadge}</td>
      <td>${r.lateMinutes || 0}</td>
      <td style="font-size:0.65rem;color:#94A3B8;">${escapeHtml(r.rawScan || '')}</td>
    </tr>`;
  }).join('');

  if (p.records.length > rowsToShow.length) {
    tbody.innerHTML += `<tr><td colspan="9" class="text-center text-muted">… menampilkan ${rowsToShow.length} dari ${p.records.length} baris</td></tr>`;
  }

  if (btnProcess) {
    btnProcess.disabled = (p.okRecords === 0);
    btnProcess.style.opacity = p.okRecords === 0 ? 0.5 : 1;
    btnProcess.style.cursor = p.okRecords === 0 ? 'not-allowed' : 'pointer';
  }

  wrap.style.display = 'block';
}

async function processAttendanceXls() {
  if (!attXlsPreview || !attXlsPreview.records.length) { alert('Belum ada preview. Klik "Preview File" dulu.'); return; }

  const mappedOnly = attXlsPreview.records.filter(r => r.mappedNik);
  if (!mappedOnly.length) { alert('Tidak ada baris dengan NIK yang cocok. Periksa Master Karyawan.'); return; }

  const errCount = attXlsPreview.totalRecords - mappedOnly.length;
  const msg = `Simpan ${mappedOnly.length} baris absensi ke database?\n\n` +
    `Rentang: ${attXlsPreview.startDate} ~ ${attXlsPreview.endDate}\n` +
    (errCount ? `⚠️ ${errCount} baris di-skip karena NIK tidak terdaftar.\n` : '') +
    `\nData lama dengan (NIK + tanggal) yang sama akan ditimpa (upsert).`;
  if (!confirm(msg)) return;

  const payload = mappedOnly.map(r => ({
    employee_nik: r.mappedNik,
    attendance_date: r.date,
    check_in: r.checkIn || null,
    check_out: r.checkOut || null,
    status: r.status,
    late_minutes: r.lateMinutes || 0,
    source: 'MESIN_XLS',
    raw_scans: (r.times && r.times.length) ? r.times.join(',') : (r.rawScan || null),
    uploaded_at: new Date().toISOString()
  }));

  showLoading(true);
  try {
    const chunkSize = 500;
    let inserted = 0;
    for (let i = 0; i < payload.length; i += chunkSize) {
      const chunk = payload.slice(i, i + chunkSize);
      const { error } = await _supabase.from('hr_attendance').upsert(chunk, { onConflict: 'employee_nik,attendance_date' });
      if (error) throw error;
      inserted += chunk.length;
    }

    showMessage(`✅ Berhasil menyimpan ${inserted} baris absensi dari file mesin.${errCount ? ' (' + errCount + ' di-skip)' : ''}`, true);
    resetAttXlsPreview();
    document.getElementById('attXlsFile').value = '';
    await fetchAttendance();
    renderAttendanceGrid();
    renderHrDashboard();
  } catch (e) {
    alert('Gagal simpan: ' + e.message);
  } finally {
    showLoading(false);
  }
}

function resetAttXlsPreview() {
  attXlsPreview = null;
  const wrap = document.getElementById('attXlsPreviewWrap'); if (wrap) wrap.style.display = 'none';
  const sumEl = document.getElementById('attXlsPreviewSummary'); if (sumEl) sumEl.innerHTML = '';
  const tbody = document.getElementById('attXlsPreviewBody'); if (tbody) tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada preview.</td></tr>`;
}

// ================================================================
// v3.0.0 — SICK WITHOUT DOC YTD
// ================================================================
function getSickNoDocYTD(nik, year) {
  return cacheLeaveRequests
    .filter(l => l.employee_nik === nik
             && String(l.leave_type).toUpperCase() === 'SAKIT'
             && !l.has_document
             && l.status !== 'REJECTED'
             && toDateStr(l.start_date).startsWith(String(year)))
    .reduce((s, l) => s + (parseInt(l.days_count) || 0), 0);
}

// ================================================================
// LAPORAN BULANAN ABSENSI (v3.0.3 — CUSTOM RANGE TANGGAL)
// ================================================================
async function renderMonthlyAttendanceReport() {
  try {
    console.log('[renderMonthlyAttendanceReport v3.0.3] START');

    // 🔧 v3.0.3: Baca range tanggal custom dari UI
    const fromEl = document.getElementById('attReportDateFrom');
    const toEl   = document.getElementById('attReportDateTo');
    const monthEl = document.getElementById('attReportMonth');

    let rangeFrom = fromEl?.value || '';
    let rangeTo   = toEl?.value   || '';
    let month     = '';

    if (rangeFrom && rangeTo) {
      month = rangeTo.slice(0, 7);
      // Sync hidden field untuk backward-compat
      if (monthEl) monthEl.value = month;
      console.log('[renderMonthlyAttendanceReport] Custom range:', rangeFrom, '~', rangeTo);
    } else if (monthEl && monthEl.value) {
      month = monthEl.value;
      const cycle = getCycleRange(month);
      rangeFrom = cycle.start;
      rangeTo   = cycle.end;
      console.log('[renderMonthlyAttendanceReport] Fallback to cycle:', rangeFrom, '~', rangeTo);
    } else {
      alert('Pilih rentang tanggal laporan dulu!\n\n(Field "Dari Tanggal" & "Sampai Tanggal")');
      return;
    }

    // Validasi range
    if (rangeFrom > rangeTo) {
      alert('Tanggal "Dari" tidak boleh lebih besar dari "Sampai".\n\nDari: ' + rangeFrom + '\nSampai: ' + rangeTo);
      return;
    }

    // ---------- Load employees jika belum ada ----------
    if (!cacheEmployees.length) {
      await fetchEmployees();
    }
    if (!cacheEmployees.length) {
      const tbody0 = document.getElementById('tableBodyAttMonthlyReport');
      if (tbody0) tbody0.innerHTML = `<tr><td colspan="22" class="text-center text-muted">Gagal memuat data karyawan. Cek koneksi &amp; RLS Supabase.</td></tr>`;
      alert('Gagal memuat data karyawan. Silakan refresh halaman.');
      return;
    }

    // ---------- Fetch fresh untuk RANGE ini ----------
    showLoading(true);
    try {
      await fetchAttendanceForMonth(month, rangeFrom, rangeTo);
      await fetchLeaveRequests();
      await fetchOvertime();
      await fetchBusinessTrips();
      await fetchCompensatory();
    } catch (e) {
      console.warn('Partial fetch error:', e);
    } finally {
      showLoading(false);
    }

    const activeEmps = cacheEmployees.filter(isEmpActive);
    if (!activeEmps.length) {
      const tbody0 = document.getElementById('tableBodyAttMonthlyReport');
      if (tbody0) tbody0.innerHTML = `<tr><td colspan="22" class="text-center text-muted">
        Tidak ada karyawan aktif. Total di database: ${cacheEmployees.length}.<br>
        Cek kolom <strong>AKTIF</strong> di tab Master Karyawan.
      </td></tr>`;
      alert('Tidak ada karyawan aktif.\n\nTotal karyawan di database: ' + cacheEmployees.length);
      return;
    }

    // 🔧 v3.0.3: Pakai range tanggal custom dari UI
    const [yyyy] = rangeTo.split('-').map(Number); // anchor year untuk sakit YTD
    const cycleDates = eachDateInRange(rangeFrom, rangeTo);
    let workDays = 0;
    cycleDates.forEach(cd => { if (cd.dow >= 1 && cd.dow <= 5) workDays++; });
    console.log('[Report] Range:', rangeFrom, '~', rangeTo, '| workDays:', workDays, '| dates:', cycleDates.length);

    const cfg = ATT_CONFIG;
    const stdInMin     = timeToMinutes(cfg.stdIn);
    const stdOutMin    = timeToMinutes(cfg.stdOut);
    const otStartMin   = timeToMinutes(cfg.otStart);
    const tolMin       = parseInt(cfg.tolerance) || 15;
    const lateThreshold = stdInMin + tolMin;
    const sickMax = parseInt(HR_POLICY.sick_no_doc_max_days_per_year) || parseInt(cfg.sickMax) || 3;

    const fDept = document.getElementById('attReportDept')?.value || '';
    let emps = activeEmps;
    if (fDept) emps = emps.filter(e => e.department === fDept);

    // Helper: cek apakah tanggal ada di range
    const inCycle = (dateStr) => dateStr >= rangeFrom && dateStr <= rangeTo;

    // ===== Index Attendance per NIK × date =====
    const attByNik = {};
    let matchedAtt = 0;
    cacheAttendance.forEach(a => {
      const dateStr = toDateStr(a.attendance_date);
      if (!inCycle(dateStr)) return;
      matchedAtt++;
      if (!attByNik[a.employee_nik]) attByNik[a.employee_nik] = {};
      attByNik[a.employee_nik][dateStr] = a;
    });
    console.log('[Report] Attendance records matching range', rangeFrom, '~', rangeTo, ':', matchedAtt);

    // ===== Index Leave per NIK × date (approved only, exclude weekend) =====
    const leaveByNikDate = {};
    cacheLeaveRequests.forEach(l => {
      if (l.status !== 'APPROVED') return;
      const nik = l.employee_nik;
      if (!leaveByNikDate[nik]) leaveByNikDate[nik] = {};
      const start = new Date(l.start_date);
      const end = new Date(l.end_date);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const ds = toDateStr(d);
        if (!inCycle(ds)) continue;
        const dow = d.getDay();
        if (dow === 0 || dow === 6) continue;
        leaveByNikDate[nik][ds] = {
          type: String(l.leave_type || '').toUpperCase(),
          hasDoc: !!l.has_document
        };
      }
    });

    // ===== Index Overtime approved per NIK =====
    const otByNik = {};
    cacheOvertime.forEach(o => {
      if (o.status !== 'APPROVED') return;
      const dStr = toDateStr(o.overtime_date);
      if (!inCycle(dStr)) return;
      if (!otByNik[o.employee_nik]) otByNik[o.employee_nik] = 0;
      otByNik[o.employee_nik] += parseFloat(o.total_hours) || 0;
    });

    // ===== Index Business Trip per NIK × date =====
    const tripByNikDate = {};
    cacheBusinessTrips.forEach(t => {
      if (t.status !== 'APPROVED' && t.status !== 'COMPLETED') return;
      const nik = t.employee_nik;
      if (!tripByNikDate[nik]) tripByNikDate[nik] = {};
      const start = new Date(t.start_date), end = new Date(t.end_date);
      if (isNaN(start.getTime()) || isNaN(end.getTime())) return;
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const ds = toDateStr(d);
        if (!inCycle(ds)) continue;
        tripByNikDate[nik][ds] = true;
      }
    });

    // ===== Index Compensatory per NIK × date =====
    const compByNikDate = {};
    cacheCompensatory.forEach(c => {
      if (!['APPROVED','USED'].includes(c.status)) return;
      const nik = c.employee_nik;
      if (!compByNikDate[nik]) compByNikDate[nik] = {};
      const wd = toDateStr(c.work_date);
      const cu = toDateStr(c.comp_date_used);
      if (inCycle(wd)) compByNikDate[nik][wd] = 'WORK_LIBUR';
      if (inCycle(cu)) compByNikDate[nik][cu] = 'GANTI_HARI';
    });

    // ===== Hitung per karyawan =====
    const results = [];
    emps.forEach(e => {
      const att = attByNik[e.nik] || {};
      const leaves = leaveByNikDate[e.nik] || {};
      const trips = tripByNikDate[e.nik] || {};
      const comps = compByNikDate[e.nik] || {};

      let hadir = 0, alpha = 0;
      let telatHari = 0, telatMenit = 0;
      let pulangCepatHari = 0, pulangCepatMenit = 0;
      let izinS = 0, izinN = 0, cuti = 0, sakitS = 0, sakitN = 0;
      let otScanMin = 0;
      let dinasLuar = 0, lemburHariLibur = 0, gantiHariPakai = 0;
      const alasanPulangCepat = [];

      for (const cd of cycleDates) {
        const dateStr = cd.date;
        const dow = cd.dow;
        const isWeekend = (dow === 0 || dow === 6);

        const a = att[dateStr];
        const leave = leaves[dateStr];
        const isTrip = trips[dateStr];
        const compFlag = comps[dateStr];

        if (isTrip) { dinasLuar++; hadir++; continue; }
        if (compFlag === 'GANTI_HARI') { gantiHariPakai++; hadir++; continue; }

        if (isWeekend) {
          if (a && (a.work_category === 'LEMBUR_HARI_LIBUR' || a.work_category === 'GANTI_HARI')) {
            lemburHariLibur++; hadir++;
          } else if (compFlag === 'WORK_LIBUR') {
            lemburHariLibur++; hadir++;
          }
          continue;
        }

        if (a) {
          hadir++;
          if (a.check_in) {
            const inMin = timeToMinutes(a.check_in);
            if (inMin > lateThreshold) {
              telatHari++;
              telatMenit += (inMin - stdInMin);
            }
          }
          if (a.check_out) {
            const outMin = timeToMinutes(a.check_out);
            if (outMin < stdOutMin) {
              pulangCepatHari++;
              pulangCepatMenit += (stdOutMin - outMin);
              if (a.early_leave_reason) alasanPulangCepat.push(a.early_leave_reason);
            }
            if (outMin > otStartMin) otScanMin += (outMin - otStartMin);
          }
        } else if (leave) {
          const t = leave.type;
          if (t === 'SAKIT') { leave.hasDoc ? sakitS++ : sakitN++; }
          else if (t === 'IZIN') { leave.hasDoc ? izinS++ : izinN++; }
          else if (t === 'GANTI_HARI') { gantiHariPakai++; }
          else { cuti++; }
        } else {
          alpha++;
        }
      }

      results.push({
        nik: e.nik, name: e.full_name, dept: e.department || '-',
        workDays, hadir, alpha,
        telatHari, telatMenit,
        pulangCepatHari, pulangCepatMenit,
        alasanPulangCepat: alasanPulangCepat.slice(0, 3).join('; ') || '-',
        izinS, izinN, cuti, sakitS, sakitN,
        sakitNoDocYTD: getSickNoDocYTD(e.nik, yyyy),
        dinasLuar, lemburHariLibur, gantiHariPakai,
        otApproveH: otByNik[e.nik] || 0,
        otScanH: otScanMin / 60
      });
    });

    lastAttReport = {
      month,
      cycle: { start: rangeFrom, end: rangeTo },
      results, workDays,
      cfg: { ...ATT_CONFIG }, sickMax
    };

    // ===== Summary Cards =====
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('attRepStatWorkDays', workDays);
    setTxt('attRepStatPresent', results.reduce((s,r) => s + r.hadir, 0));
    setTxt('attRepStatAlpha', results.reduce((s,r) => s + r.alpha, 0));
    setTxt('attRepStatLate', results.reduce((s,r) => s + r.telatHari, 0));
    setTxt('attRepStatLeave', results.reduce((s,r) => s + r.izinS + r.izinN + r.cuti + r.sakitS + r.sakitN, 0));
    setTxt('attRepStatOT', formatHM(results.reduce((s,r) => s + r.otApproveH, 0)));
    setTxt('attRepStatTrip', results.reduce((s,r) => s + r.dinasLuar, 0));
    setTxt('attRepStatComp', results.reduce((s,r) => s + r.gantiHariPakai, 0));

    // ===== Tabel (22 kolom) =====
    const tbody = document.getElementById('tableBodyAttMonthlyReport');
    if (!tbody) { alert('Elemen tabel laporan tidak ditemukan.'); return; }

    if (!results.length) {
      tbody.innerHTML = `<tr><td colspan="22" class="text-center text-muted">
        Tidak ada data untuk filter ini. (Divisi: ${escapeHtml(fDept) || 'Semua'})
      </td></tr>`;
      return;
    }

    tbody.innerHTML = results.map(r => `
      <tr>
        <td><strong style="color:#93C5FD;">${escapeHtml(r.nik)}</strong></td>
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.dept)}</td>
        <td style="text-align:center;color:#93C5FD;font-weight:bold;">${r.workDays}</td>
        <td style="text-align:center;color:#10B981;font-weight:bold;">${r.hadir}</td>
        <td style="text-align:center;color:${r.alpha > 0 ? '#FCA5A5' : '#475569'};font-weight:bold;">${r.alpha}</td>
        <td style="text-align:center;color:${r.telatHari > 0 ? '#FCD34D' : '#475569'};font-weight:bold;">${r.telatHari}</td>
        <td style="text-align:center;color:${r.telatMenit > 0 ? '#FCD34D' : '#475569'};">${r.telatMenit}</td>
        <td style="text-align:center;color:${r.pulangCepatHari > 0 ? '#F59E0B' : '#475569'};">${r.pulangCepatHari}</td>
        <td style="text-align:center;color:${r.pulangCepatMenit > 0 ? '#F59E0B' : '#475569'};">${r.pulangCepatMenit}</td>
        <td style="font-size:0.7rem;max-width:220px;white-space:normal;color:#93C5FD;">${escapeHtml(r.alasanPulangCepat)}</td>
        <td style="text-align:center;">${r.izinS > 0 ? `<span class="badge-s">${r.izinS}</span>` : '<span class="badge-zero">0</span>'}</td>
        <td style="text-align:center;">${r.izinN > 0 ? `<span class="badge-n">${r.izinN}</span>` : '<span class="badge-zero">0</span>'}</td>
        <td style="text-align:center;color:#8B5CF6;font-weight:bold;">${r.cuti}</td>
        <td style="text-align:center;">${r.sakitS > 0 ? `<span class="badge-s">${r.sakitS}</span>` : '<span class="badge-zero">0</span>'}</td>
        <td style="text-align:center;">${r.sakitN > 0 ? `<span class="badge-n">${r.sakitN}</span>` : '<span class="badge-zero">0</span>'}</td>
        <td style="text-align:center;color:${r.sakitNoDocYTD >= sickMax ? '#FCA5A5' : '#FCD34D'};font-weight:bold;">${r.sakitNoDocYTD}/${sickMax}</td>
        <td style="text-align:center;color:#93C5FD;font-weight:bold;">${r.dinasLuar}</td>
        <td style="text-align:center;color:#FCD34D;font-weight:bold;">${formatHM(r.otApproveH)}</td>
        <td style="text-align:center;color:#F59E0B;font-weight:bold;">${r.lemburHariLibur}</td>
        <td style="text-align:center;color:#6EE7B7;font-weight:bold;">${r.gantiHariPakai}</td>
        <td style="text-align:center;color:#93C5FD;font-weight:bold;">${formatHM(r.otScanH)}</td>
      </tr>
    `).join('');

    console.log('[renderMonthlyAttendanceReport v3.0.3] DONE — rendered', results.length, 'rows for range', rangeFrom, '~', rangeTo);
  } catch (err) {
    console.error('[renderMonthlyAttendanceReport] FATAL ERROR:', err);
    alert('Gagal generate laporan: ' + (err.message || err));
  }
}

function exportMonthlyAttendanceReport() {
  if (!lastAttReport || !lastAttReport.results.length) {
    alert('Belum ada data untuk di-export. Klik "Tampilkan Laporan" dulu.');
    return;
  }
  const { month, cycle, results } = lastAttReport;
  const rows = results.map(r => ({
    NIK: r.nik,
    Nama: r.name,
    Divisi: r.dept,
    Periode: cycle ? `${cycle.start} ~ ${cycle.end}` : month,
    Hari_Kerja: r.workDays,
    Hadir: r.hadir,
    Alpha: r.alpha,
    Telat_Hari: r.telatHari,
    Telat_Menit: r.telatMenit,
    Pulang_Cepat_Hari: r.pulangCepatHari,
    Pulang_Cepat_Menit: r.pulangCepatMenit,
    Alasan_Pulang_Cepat: r.alasanPulangCepat,
    Izin_Surat: r.izinS,
    Izin_Non_Surat: r.izinN,
    Cuti: r.cuti,
    Sakit_Surat: r.sakitS,
    Sakit_Non_Surat: r.sakitN,
    Sakit_Non_Surat_YTD: r.sakitNoDocYTD,
    Dinas_Luar_Hari: r.dinasLuar,
    Lembur_Approve_Jam: formatHM(r.otApproveH),
    Lembur_Hari_Libur: r.lemburHariLibur,
    Ganti_Hari: r.gantiHariPakai,
    Lembur_Scan_Jam: formatHM(r.otScanH)
  }));
  const fname = cycle ? `Laporan_Absensi_${cycle.start}_${cycle.end}.csv` : `Laporan_Absensi_${month}.csv`;
  downloadCSV(rows, fname);
}

window.renderMonthlyAttendanceReport = renderMonthlyAttendanceReport;
window.exportMonthlyAttendanceReport = exportMonthlyAttendanceReport;

// ================================================================
// HR: CUTI & IZIN
// ================================================================
async function loadLeaveRequests() { showLoading(true); try { await fetchLeaveRequests(); renderLeaveTable(); renderHrDashboard(); } finally { showLoading(false); } }

function calcLeaveDays() {
  const s = document.getElementById('leaveStart').value, e = document.getElementById('leaveEnd').value;
  if (!s || !e) { document.getElementById('leaveDays').value = ''; return; }
  const d1 = new Date(s), d2 = new Date(e);
  if (d2 < d1) { document.getElementById('leaveDays').value = 0; return; }
  document.getElementById('leaveDays').value = Math.floor((d2 - d1) / 86400000) + 1;
}

async function saveLeaveRequest() {
  const nik = document.getElementById('leaveEmployee').value, type = document.getElementById('leaveType').value;
  const start = document.getElementById('leaveStart').value, end = document.getElementById('leaveEnd').value;
  const days = parseInt(document.getElementById('leaveDays').value) || 0;
  const reason = document.getElementById('leaveReason').value.trim();
  const hasDocument = document.getElementById('leaveHasDocument')?.checked || false;

  if (!nik || !start || !end) { alert('Lengkapi data!'); return; }

  if (String(type).toUpperCase() === 'SAKIT' && !hasDocument) {
    const currentYear = new Date(start).getFullYear();
    const ytd = getSickNoDocYTD(nik, currentYear);
    const max = parseInt(HR_POLICY.sick_no_doc_max_days_per_year) || parseInt(ATT_CONFIG.sickMax) || 3;
    const akan = ytd + days;
    if (akan > max) {
      const kabar = `⚠️ Sakit tanpa surat dokter:\n\n` +
                    `- Sudah terpakai tahun ini: ${ytd} hari\n` +
                    `- Pengajuan ini: ${days} hari\n` +
                    `- Batas maksimal: ${max} hari/tahun\n\n` +
                    `Kelebihan ${akan - max} hari akan otomatis dihitung ALPHA (tidak masuk).\n\n` +
                    `Lanjutkan?`;
      if (!confirm(kabar)) return;
    }
  }

  const reqNo = 'CTR-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-5);
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_leave_requests').insert({
      request_no: reqNo, employee_nik: nik, leave_type: type,
      start_date: start, end_date: end, days_count: days,
      reason: reason || '-', status: 'PENDING',
      has_document: hasDocument
    });
    if (error) throw error;
    showMessage(`✅ ${reqNo} dibuat.`, true);
    resetLeaveForm(); await fetchLeaveRequests(); renderLeaveTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetLeaveForm() {
  ['leaveEmployee','leaveStart','leaveEnd','leaveDays','leaveReason'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('leaveType').value = 'CUTI_TAHUNAN';
  const cb = document.getElementById('leaveHasDocument');
  if (cb) cb.checked = false;
  if (typeof onLeaveDocChange === 'function') onLeaveDocChange();
}

function renderLeaveTable() {
  const tbody = document.getElementById('tableBodyLeave'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('leaveStatPending', cacheLeaveRequests.filter(l => l.status === 'PENDING').length);
  setTxt('leaveStatApproved', cacheLeaveRequests.filter(l => l.status === 'APPROVED').length);
  setTxt('leaveStatRejected', cacheLeaveRequests.filter(l => l.status === 'REJECTED').length);
  const q = document.getElementById('sickNoDocQuota');
  if (q) q.textContent = HR_POLICY.sick_no_doc_max_days_per_year || 3;

  if (!cacheLeaveRequests.length) { tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada pengajuan.</td></tr>`; return; }
  tbody.innerHTML = cacheLeaveRequests.map(l => {
    const emp = cacheEmployees.find(e => e.nik === l.employee_nik);
    const badge = l.status === 'PENDING' ? `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>` : l.status === 'APPROVED' ? `<span style="color:#10B981;font-weight:600;">✅ APPROVED</span>` : `<span style="color:#EF4444;font-weight:600;">❌ REJECTED</span>`;
    const aksi = l.status === 'PENDING' ? `<button class="btn-success btn-sm" style="margin-right:4px;" onclick="approveLeave('${l.leave_id}')"><i class="fas fa-check"></i></button><button class="btn-danger" onclick="rejectLeave('${l.leave_id}')"><i class="fas fa-times"></i></button>` : `<span style="color:#64748B;font-size:0.7rem;">—</span>`;
    const docBadge = l.has_document
      ? `<span class="badge-s" title="Ada surat resmi">✅ Ada</span>`
      : `<span class="badge-n" title="Tidak ada surat">— Tidak</span>`;
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(l.request_no)}</strong></td>
      <td>${escapeHtml(l.employee_nik)}</td>
      <td>${escapeHtml(emp?.full_name || '-')}</td>
      <td>${escapeHtml(l.leave_type)}</td>
      <td>${fmtDate(l.start_date)}</td><td>${fmtDate(l.end_date)}</td><td>${l.days_count || 0}</td>
      <td style="max-width:200px;white-space:normal;">${escapeHtml(l.reason || '-')}</td>
      <td style="text-align:center;">${docBadge}</td>
      <td>${badge}</td><td>${aksi}</td></tr>`;
  }).join('');
}

async function approveLeave(id) {
  if (!confirm('Approve cuti ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_leave_requests').update({ status: 'APPROVED', approved_by: 'HRD', approved_at: new Date().toISOString() }).eq('leave_id', id);
    if (error) throw error;
    showMessage('✅ Cuti diapprove.', true);
    await fetchLeaveRequests(); renderLeaveTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function rejectLeave(id) {
  const reason = prompt('Alasan reject:');
  if (reason === null) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_leave_requests').update({ status: 'REJECTED', approved_by: 'HRD', approved_at: new Date().toISOString(), rejection_reason: reason || '-' }).eq('leave_id', id);
    if (error) throw error;
    showMessage('Cuti direject.', true);
    await fetchLeaveRequests(); renderLeaveTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// v3.0.0 — DINAS LUAR KOTA
// ================================================================
function calcBtDays() {
  const s = document.getElementById('btStart').value;
  const e = document.getElementById('btEnd').value;
  const el = document.getElementById('btDays');
  if (!s || !e) { if (el) el.value = ''; return; }
  const d1 = new Date(s), d2 = new Date(e);
  if (d2 < d1) { el.value = 0; return; }
  el.value = Math.floor((d2 - d1) / 86400000) + 1;
}

function resetBusinessTripForm() {
  ['btEmployee','btDestination','btStart','btEnd','btDays','btTransport','btPurpose','btNotes'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  const c = document.getElementById('btCost'); if (c) c.value = '0';
}

async function saveBusinessTrip() {
  const nik = document.getElementById('btEmployee').value;
  const dest = document.getElementById('btDestination').value.trim();
  const start = document.getElementById('btStart').value;
  const end = document.getElementById('btEnd').value;
  const purpose = document.getElementById('btPurpose').value.trim();
  if (!nik || !dest || !start || !end || !purpose) {
    alert('Lengkapi: karyawan, tujuan, tanggal, keperluan!'); return;
  }
  const emp = cacheEmployees.find(e => e.nik === nik);
  const tripNo = 'TRIP-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-5);
  const days = parseInt(document.getElementById('btDays').value) || 0;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_business_trips').insert({
      trip_no: tripNo, employee_nik: nik,
      employee_name: emp?.full_name || nik,
      department: emp?.department || null,
      start_date: start, end_date: end,
      destination: dest, purpose,
      transport_mode: document.getElementById('btTransport').value || null,
      cost_estimate: parseFloat(document.getElementById('btCost').value) || 0,
      status: 'PENDING',
      notes: document.getElementById('btNotes').value || null,
      created_by: currentSession.full_name || currentSession.username || 'HRD'
    });
    if (error) throw error;
    showMessage(`✅ Trip ${tripNo} (${days} hari) tersimpan.`, true);
    resetBusinessTripForm();
    await fetchBusinessTrips(); renderBusinessTripTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function loadBusinessTrips() {
  showLoading(true);
  try { await fetchBusinessTrips(); renderBusinessTripTable(); }
  finally { showLoading(false); }
}

function renderBusinessTripTable() {
  const tbody = document.getElementById('tableBodyBusinessTrip'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const thisMonth = new Date().toISOString().slice(0,7);
  const monthTrips = cacheBusinessTrips.filter(t => toDateStr(t.start_date).startsWith(thisMonth));

  setTxt('btStatPending',  cacheBusinessTrips.filter(t => t.status === 'PENDING').length);
  setTxt('btStatApproved', cacheBusinessTrips.filter(t => t.status === 'APPROVED').length);
  setTxt('btStatDaysMonth', monthTrips.reduce((s,t) => {
    const d1 = new Date(t.start_date), d2 = new Date(t.end_date);
    return s + (Math.floor((d2 - d1)/86400000) + 1);
  }, 0));

  if (!cacheBusinessTrips.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada dinas luar kota.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheBusinessTrips.map(t => {
    const days = Math.floor((new Date(t.end_date) - new Date(t.start_date)) / 86400000) + 1;
    const badge = t.status === 'PENDING'  ? '<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>'
                : t.status === 'APPROVED' ? '<span style="color:#10B981;font-weight:600;">✅ APPROVED</span>'
                : t.status === 'COMPLETED'? '<span style="color:#93C5FD;font-weight:600;">🏁 COMPLETED</span>'
                : '<span style="color:#EF4444;font-weight:600;">❌ REJECTED</span>';
    const aksi = t.status === 'PENDING'
      ? `<button class="btn-success btn-sm" style="margin-right:4px;" onclick="approveBusinessTrip('${t.trip_id}')"><i class="fas fa-check"></i></button>
         <button class="btn-danger" onclick="rejectBusinessTrip('${t.trip_id}')"><i class="fas fa-times"></i></button>`
      : `<button class="btn-danger" onclick="deleteBusinessTrip('${t.trip_id}')"><i class="fas fa-trash"></i></button>`;
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(t.trip_no)}</strong></td>
      <td>${escapeHtml(t.employee_nik)}</td>
      <td>${escapeHtml(t.employee_name || '-')}</td>
      <td>${escapeHtml(t.destination)}</td>
      <td>${fmtDate(t.start_date)}</td>
      <td>${fmtDate(t.end_date)}</td>
      <td style="color:#93C5FD;font-weight:bold;">${days}</td>
      <td>${escapeHtml(t.transport_mode || '-')}</td>
      <td style="color:#6EE7B7;">${formatRupiah(t.cost_estimate)}</td>
      <td>${badge}</td>
      <td>${aksi}</td>
    </tr>`;
  }).join('');
}

async function approveBusinessTrip(id) {
  if (!confirm('Approve dinas luar ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_business_trips').update({
      status: 'APPROVED',
      approved_by: currentSession.full_name || currentSession.username || 'HRD',
      approved_at: new Date().toISOString()
    }).eq('trip_id', id);
    if (error) throw error;
    showMessage('✅ Dinas luar diapprove.', true);
    await fetchBusinessTrips(); renderBusinessTripTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function rejectBusinessTrip(id) {
  const reason = prompt('Alasan reject:'); if (reason === null) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_business_trips').update({
      status: 'REJECTED', notes: reason || '-',
      approved_by: currentSession.full_name || 'HRD',
      approved_at: new Date().toISOString()
    }).eq('trip_id', id);
    if (error) throw error;
    showMessage('Ditolak.', true);
    await fetchBusinessTrips(); renderBusinessTripTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteBusinessTrip(id) {
  if (!confirm('Hapus data trip ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_business_trips').delete().eq('trip_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchBusinessTrips(); renderBusinessTripTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// v3.0.0 — GANTI HARI LEMBUR
// ================================================================
function detectDayType() {
  const val = document.getElementById('compWorkDate')?.value;
  const el = document.getElementById('compDayType');
  if (!val || !el) { if (el) el.value = ''; return; }
  const dow = new Date(val).getDay();
  el.value = dow === 0 ? 'MINGGU' : dow === 6 ? 'SABTU' : 'HARI KERJA';
}

function calcCompAmount() {
  const hours = parseFloat(document.getElementById('compHours').value) || 0;
  const rate = parseFloat(document.getElementById('compRate').value) || 0;
  const choice = document.getElementById('compChoice').value;
  const el = document.getElementById('compAmount');
  if (el) el.value = (choice === 'LEMBUR') ? Math.round(hours * rate) : 0;
}

function resetCompensatoryForm() {
  ['compEmployee','compWorkDate','compDayType','compReason'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('compHours').value = '8';
  document.getElementById('compRate').value = '30000';
  document.getElementById('compAmount').value = '0';
  document.getElementById('compChoice').value = 'GANTI_HARI';
}

async function saveCompensatory() {
  const nik = document.getElementById('compEmployee').value;
  const workDate = document.getElementById('compWorkDate').value;
  const hours = parseFloat(document.getElementById('compHours').value) || 0;
  const choice = document.getElementById('compChoice').value;
  const rate = parseFloat(document.getElementById('compRate').value) || 0;
  if (!nik || !workDate) { alert('Karyawan & tanggal kerja wajib!'); return; }
  if (hours <= 0) { alert('Jam kerja harus > 0'); return; }

  const emp = cacheEmployees.find(e => e.nik === nik);
  const compNo = 'CMP-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-5);
  const amount = choice === 'LEMBUR' ? Math.round(hours * rate) : 0;
  const dayType = document.getElementById('compDayType').value || 'HARI KERJA';

  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_compensatory_days').insert({
      comp_no: compNo, employee_nik: nik,
      employee_name: emp?.full_name || nik,
      work_date: workDate, day_type: dayType,
      choice, hours_worked: hours,
      overtime_amount: amount,
      status: 'PENDING',
      reason: document.getElementById('compReason').value || null
    });
    if (error) throw error;

    await _supabase.from('hr_attendance').upsert({
      employee_nik: nik, attendance_date: workDate,
      check_in: null, check_out: null,
      status: 'H', late_minutes: 0,
      work_category: choice === 'LEMBUR' ? 'LEMBUR_HARI_LIBUR' : 'GANTI_HARI',
      source: 'COMPENSATORY',
      uploaded_at: new Date().toISOString()
    }, { onConflict: 'employee_nik,attendance_date' });

    showMessage(`✅ ${compNo} tersimpan (${choice}).`, true);
    resetCompensatoryForm();
    await fetchCompensatory(); await fetchAttendance();
    renderCompensatoryTable(); updateCompBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function loadCompensatory() {
  showLoading(true);
  try { await fetchCompensatory(); renderCompensatoryTable(); updateCompBadge(); }
  finally { showLoading(false); }
}

function updateCompBadge() {
  const pending = cacheCompensatory.filter(c => c.status === 'PENDING').length;
  const b = document.getElementById('badgeSidebarComp');
  if (b) { b.textContent = pending; b.style.display = pending > 0 ? 'inline-block' : 'none'; }
}

function renderCompensatoryTable() {
  const tbody = document.getElementById('tableBodyCompensatory'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('compStatPending', cacheCompensatory.filter(c => c.status === 'PENDING').length);
  setTxt('compStatGranted', cacheCompensatory.filter(c => c.choice === 'GANTI_HARI' && ['APPROVED','USED'].includes(c.status)).length);
  setTxt('compStatUsed',    cacheCompensatory.filter(c => c.status === 'USED').length);
  setTxt('compStatAvailable', cacheCompensatory.filter(c => c.choice === 'GANTI_HARI' && c.status === 'APPROVED' && !c.comp_date_used).length);

  if (!cacheCompensatory.length) {
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada data ganti hari.</td></tr>`;
    return;
  }
  tbody.innerHTML = cacheCompensatory.map(c => {
    const badge = c.status === 'PENDING'  ? '<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>'
                : c.status === 'APPROVED' ? '<span style="color:#10B981;font-weight:600;">✅ APPROVED</span>'
                : c.status === 'USED'     ? '<span style="color:#93C5FD;font-weight:600;">🎯 USED</span>'
                : c.status === 'EXPIRED'  ? '<span style="color:#94A3B8;font-weight:600;">⌛ EXPIRED</span>'
                : '<span style="color:#EF4444;">❌ REJECTED</span>';
    const choiceBadge = c.choice === 'LEMBUR'
      ? '<span style="color:#FCD34D;font-weight:600;">💰 Lembur</span>'
      : '<span style="color:#6EE7B7;font-weight:600;">🔄 Ganti Hari</span>';
    const compInfo = c.choice === 'GANTI_HARI'
      ? (c.comp_date_used ? `Dipakai: ${fmtDate(c.comp_date_used)}`
                          : `<span style="color:#FCD34D;">Saldo tersedia</span>`)
      : '-';
    let aksi = '';
    if (c.status === 'PENDING') {
      aksi = `<button class="btn-success btn-sm" style="margin-right:4px;" onclick="approveCompensatory('${c.comp_id}')"><i class="fas fa-check"></i></button>
              <button class="btn-danger" onclick="deleteCompensatory('${c.comp_id}')"><i class="fas fa-trash"></i></button>`;
    } else if (c.choice === 'GANTI_HARI' && c.status === 'APPROVED' && !c.comp_date_used) {
      aksi = `<button class="btn-warning btn-sm" onclick="useCompensatory('${c.comp_id}')"><i class="fas fa-calendar-check"></i> Pakai</button>`;
    } else {
      aksi = `<button class="btn-danger btn-sm" onclick="deleteCompensatory('${c.comp_id}')"><i class="fas fa-trash"></i></button>`;
    }
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(c.comp_no)}</strong></td>
      <td>${escapeHtml(c.employee_nik)}</td>
      <td>${escapeHtml(c.employee_name || '-')}</td>
      <td>${fmtDate(c.work_date)}</td>
      <td>${escapeHtml(c.day_type || '-')}</td>
      <td>${c.hours_worked || 0}</td>
      <td>${choiceBadge}</td>
      <td style="color:#FCD34D;">${formatRupiah(c.overtime_amount)}</td>
      <td style="color:#6EE7B7;">${compInfo}</td>
      <td>${badge}</td>
      <td>${aksi}</td>
    </tr>`;
  }).join('');
}

async function approveCompensatory(id) {
  if (!confirm('Approve data ini?')) return;
  showLoading(true);
  try {
    const upd = {
      status: 'APPROVED',
      approved_by: currentSession.full_name || 'HRD',
      approved_at: new Date().toISOString()
    };
    const c = cacheCompensatory.find(x => x.comp_id === id);
    if (c && c.choice === 'GANTI_HARI' && !c.comp_date_grant) {
      const grant = new Date(c.work_date);
      grant.setDate(grant.getDate() + 30);
      upd.comp_date_grant = grant.toISOString().slice(0,10);
    }
    const { error } = await _supabase.from('hr_compensatory_days').update(upd).eq('comp_id', id);
    if (error) throw error;
    showMessage('✅ Approved.', true);
    await fetchCompensatory(); renderCompensatoryTable(); updateCompBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function useCompensatory(id) {
  const date = prompt('Tanggal pemakaian ganti hari (YYYY-MM-DD):', new Date().toISOString().slice(0,10));
  if (!date) return;
  showLoading(true);
  try {
    const c = cacheCompensatory.find(x => x.comp_id === id);
    const { error } = await _supabase.from('hr_compensatory_days').update({
      comp_date_used: date, status: 'USED'
    }).eq('comp_id', id);
    if (error) throw error;

    await _supabase.from('hr_attendance').upsert({
      employee_nik: c.employee_nik, attendance_date: date,
      status: 'H', work_category: 'GANTI_HARI',
      source: 'COMPENSATORY_USE',
      uploaded_at: new Date().toISOString()
    }, { onConflict: 'employee_nik,attendance_date' });

    showMessage('✅ Ganti hari tercatat.', true);
    await fetchCompensatory(); await fetchAttendance();
    renderCompensatoryTable(); updateCompBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteCompensatory(id) {
  if (!confirm('Hapus data ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_compensatory_days').delete().eq('comp_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchCompensatory(); renderCompensatoryTable(); updateCompBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// HR: LEMBUR
// ================================================================
async function loadOvertime() { showLoading(true); try { await fetchOvertime(); renderOvertimeTable(); renderHrDashboard(); } finally { showLoading(false); } }

function calcOvertimeAmount() {
  const s = document.getElementById('otStart').value, e = document.getElementById('otEnd').value;
  const rate = parseFloat(document.getElementById('otRate').value) || 0;
  let hours = 0;
  if (s && e) {
    const [sh, sm] = s.split(':').map(Number), [eh, em] = e.split(':').map(Number);
    let mins = (eh*60+em) - (sh*60+sm); if (mins < 0) mins += 1440;
    hours = mins / 60;
  }
  document.getElementById('otHours').value = hours.toFixed(2);
  document.getElementById('otAmount').value = Math.round(hours * rate);
}

async function saveOvertime() {
  const nik = document.getElementById('otEmployee').value, date = document.getElementById('otDate').value;
  const s = document.getElementById('otStart').value, e = document.getElementById('otEnd').value;
  if (!nik || !date) { alert('Karyawan & tanggal wajib!'); return; }
  const hours = parseFloat(document.getElementById('otHours').value) || 0;
  const rate = parseFloat(document.getElementById('otRate').value) || 0;
  const amount = parseFloat(document.getElementById('otAmount').value) || 0;
  const reason = document.getElementById('otReason').value.trim();
  if (hours <= 0) { alert('Jam lembur harus > 0'); return; }
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_overtime').insert({ employee_nik: nik, overtime_date: date, start_time: s, end_time: e, total_hours: hours, rate_per_hour: rate, total_amount: amount, reason: reason || '-', status: 'PENDING' });
    if (error) throw error;
    showMessage('✅ Data lembur disimpan.', true);
    resetOvertimeForm(); await fetchOvertime(); renderOvertimeTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetOvertimeForm() {
  ['otEmployee','otDate','otStart','otEnd','otReason'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('otHours').value = '0';
  document.getElementById('otRate').value = '30000';
  document.getElementById('otAmount').value = '0';
}

function renderOvertimeTable() {
  const tbody = document.getElementById('tableBodyOvertime'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('otStatPending', cacheOvertime.filter(o => o.status === 'PENDING').length);
  const approved = cacheOvertime.filter(o => o.status === 'APPROVED');
  setTxt('otStatApproved', approved.length);
  setTxt('otStatTotalHours', approved.reduce((s, o) => s + (parseFloat(o.total_hours) || 0), 0).toFixed(1));
  setTxt('otStatTotalAmount', formatRupiah(approved.reduce((s, o) => s + (parseFloat(o.total_amount) || 0), 0)));
  if (!cacheOvertime.length) { tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada data lembur.</td></tr>`; return; }
  tbody.innerHTML = cacheOvertime.slice(0, 200).map(o => {
    const emp = cacheEmployees.find(e => e.nik === o.employee_nik);
    const badge = o.status === 'PENDING' ? `<span style="color:#F59E0B;font-weight:600;">⏳ PENDING</span>` : o.status === 'APPROVED' ? `<span style="color:#10B981;font-weight:600;">✅ APPROVED</span>` : `<span style="color:#EF4444;">❌ ${escapeHtml(o.status)}</span>`;
    const aksi = o.status === 'PENDING' ? `<button class="btn-success btn-sm" style="margin-right:4px;" onclick="approveOvertime('${o.overtime_id}')"><i class="fas fa-check"></i></button><button class="btn-danger" onclick="deleteOvertime('${o.overtime_id}')"><i class="fas fa-trash"></i></button>` : `<button class="btn-danger" onclick="deleteOvertime('${o.overtime_id}')"><i class="fas fa-trash"></i></button>`;
    return `<tr>
      <td>${fmtDate(o.overtime_date)}</td>
      <td>${escapeHtml(o.employee_nik)}</td>
      <td>${escapeHtml(emp?.full_name || '-')}</td>
      <td>${escapeHtml(o.start_time || '-')}</td><td>${escapeHtml(o.end_time || '-')}</td>
      <td style="color:#8B5CF6;font-weight:bold;">${o.total_hours || 0}</td>
      <td>${formatRupiah(o.rate_per_hour)}</td>
      <td style="color:#FCD34D;font-weight:bold;">${formatRupiah(o.total_amount)}</td>
      <td style="max-width:200px;white-space:normal;">${escapeHtml(o.reason || '-')}</td>
      <td>${badge}</td><td>${aksi}</td></tr>`;
  }).join('');
}

async function approveOvertime(id) {
  if (!confirm('Approve lembur ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_overtime').update({ status: 'APPROVED', approved_by: 'HRD', approved_at: new Date().toISOString() }).eq('overtime_id', id);
    if (error) throw error;
    showMessage('✅ Lembur diapprove.', true);
    await fetchOvertime(); renderOvertimeTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteOvertime(id) {
  if (!confirm('Hapus data lembur?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_overtime').delete().eq('overtime_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchOvertime(); renderOvertimeTable(); renderHrDashboard();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// HR: PAYROLL
// ================================================================
async function loadPayroll() {
  showLoading(true);
  try {
    await Promise.all([fetchPayroll(), fetchEmployees(), fetchAttendance(), fetchOvertime(), fetchSalaryHistory(), fetchPayslipLog(), fetchCompensatory()]);
    renderPayrollTable();
    updatePayrollEmailStats();
  } finally { showLoading(false); }
}

async function generatePayroll() {
  const month = document.getElementById('payrollMonth').value;
  if (!month) { alert('Pilih bulan!'); return; }
  const emps = cacheEmployees.filter(isEmpActive);
  if (!emps.length) { alert('Tidak ada karyawan aktif'); return; }
  if (!confirm(
    `Generate payroll ${emps.length} karyawan untuk ${month}?\n\n` +
    `• Gaji diambil dari riwayat gaji (effective_date)\n` +
    `• BPJS otomatis conditional (flag ikut/tidak)\n` +
    `• PPh21 auto-hitung pakai TER (PP 58/2023) sesuai status PTKP\n` +
    `• Lembur dari hr_overtime + comp day pilihan LEMBUR`
  )) return;
  showLoading(true);
  try {
    await fetchSalaryHistory();

    const workDays = 22;
    const rows = [];

    for (const emp of emps) {
      const sal = await getSalaryForMonth(emp.nik, month);
      const basic = parseFloat(sal.basic_salary) || 0;
      const tr = parseFloat(sal.allowance_transport) || 0;
      const meal = parseFloat(sal.allowance_meal) || 0;
      const pos = parseFloat(sal.allowance_position) || 0;

      const otAmountReg = cacheOvertime
        .filter(o => o.employee_nik === emp.nik && toDateStr(o.overtime_date).startsWith(month) && o.status === 'APPROVED')
        .reduce((s, o) => s + (parseFloat(o.total_amount) || 0), 0);

      const otAmountComp = cacheCompensatory
        .filter(c => c.employee_nik === emp.nik
                  && toDateStr(c.work_date).startsWith(month)
                  && c.choice === 'LEMBUR'
                  && ['APPROVED','USED'].includes(c.status))
        .reduce((s, c) => s + (parseFloat(c.overtime_amount) || 0), 0);

      const otAmount = otAmountReg + otAmountComp;

      const alphaCount = cacheAttendance
        .filter(a => a.employee_nik === emp.nik && toDateStr(a.attendance_date).startsWith(month) && a.status === 'A').length;

      const absenceDeduction = Math.round(alphaCount * (basic / workDays));

      const bpjsKes = emp.has_bpjs_kes !== false
        ? Math.round(basic * ((parseFloat(emp.bpjs_kes_rate) || 1) / 100)) : 0;
      const bpjsTk = emp.has_bpjs_tk !== false
        ? Math.round(basic * ((parseFloat(emp.bpjs_tk_rate) || 3) / 100)) : 0;

      const gross = basic + tr + meal + pos + otAmount;

      let pph21 = 0;
      const taxMethod = emp.tax_method || 'TER';
      const ptkp = emp.ptkp_status || 'TK/0';
      if (taxMethod === 'TER') pph21 = hitungPph21TER(gross, ptkp);

      const totalDed = bpjsKes + bpjsTk + pph21 + absenceDeduction;

      rows.push({
        payroll_month: month, employee_nik: emp.nik, employee_name: emp.full_name, department: emp.department || '-',
        basic_salary: basic, allowance_transport: tr, allowance_meal: meal, allowance_position: pos,
        overtime_amount: otAmount,
        bpjs_kes_deduction: bpjsKes, bpjs_tk_deduction: bpjsTk,
        pph21_deduction: pph21,
        absence_deduction: absenceDeduction,
        kasbon_deduction: 0,
        gross_salary: gross, total_deduction: totalDed, take_home_pay: gross - totalDed,
        ptkp_status: ptkp, tax_method: taxMethod,
        payment_status: 'PENDING'
      });
    }

    const { error } = await _supabase.from('hr_payroll').upsert(rows, { onConflict: 'payroll_month,employee_nik' });
    if (error) throw error;

    showMessage(`✅ Payroll ${month} generate ${rows.length} karyawan.`, true);
    await fetchPayroll(); renderPayrollTable(); renderHrDashboard();
    updatePayrollEmailStats();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderPayrollTable() {
  const tbody = document.getElementById('tableBodyPayroll'); if (!tbody) return;
  const month = document.getElementById('payrollMonth')?.value || '';
  const list = cachePayroll.filter(p => p.payroll_month === month);
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('payStatCount', list.length);
  setTxt('payStatGross', formatRupiah(list.reduce((s, p) => s + (parseFloat(p.gross_salary) || 0), 0)));
  setTxt('payStatDeduction', formatRupiah(list.reduce((s, p) => s + (parseFloat(p.total_deduction) || 0), 0)));
  setTxt('payStatNet', formatRupiah(list.reduce((s, p) => s + (parseFloat(p.take_home_pay) || 0), 0)));

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="17" class="text-center text-muted">Belum ada payroll bulan ini.</td></tr>`; return; }
  tbody.innerHTML = list.map(p => {
    const tunj = (parseFloat(p.allowance_transport)||0) + (parseFloat(p.allowance_meal)||0) + (parseFloat(p.allowance_position)||0);
    const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
    const log = cachePayslipLog.find(l => String(l.payroll_id) === String(p.payroll_id));
    let emailBadge = '<span class="email-badge-pending">⏳ BELUM</span>';
    if (log) {
      if (log.status === 'SENT') emailBadge = '<span class="email-badge-ok" title="' + fmtDateTime(log.sent_at) + '">✅ TERKIRIM</span>';
      else if (log.status === 'FAILED') emailBadge = '<span class="email-badge-fail" title="' + escapeHtml(log.error_message || '') + '">❌ GAGAL</span>';
    } else if (!emp?.email) {
      emailBadge = '<span class="email-badge-fail" title="Email karyawan belum diisi di Master">🚫 NO EMAIL</span>';
    }
    return `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(p.employee_nik)}</strong></td>
      <td>${escapeHtml(p.employee_name || '-')}</td>
      <td>${escapeHtml(p.department || '-')}</td>
      <td>${formatRupiah(p.basic_salary)}</td><td>${formatRupiah(tunj)}</td>
      <td style="color:#FCD34D;">${formatRupiah(p.overtime_amount)}</td>
      <td style="color:#6EE7B7;">${formatRupiah(p.gross_salary)}</td>
      <td>${formatRupiah(p.bpjs_kes_deduction)}</td><td>${formatRupiah(p.bpjs_tk_deduction)}</td>
      <td>${formatRupiah(p.pph21_deduction)}</td><td>${formatRupiah(p.absence_deduction)}</td>
      <td style="color:#FCD34D;">${formatRupiah(p.kasbon_deduction)}</td>
      <td style="color:#FCA5A5;">${formatRupiah(p.total_deduction)}</td>
      <td style="color:#10B981;font-weight:bold;">${formatRupiah(p.take_home_pay)}</td>
      <td>${p.payment_status === 'PAID' ? '<span style="color:#10B981;">✅ PAID</span>' : '<span style="color:#F59E0B;">⏳</span>'}</td>
      <td>${emailBadge}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="showSlipGaji('${p.payroll_id}')" title="Lihat Slip"><i class="fas fa-file-invoice"></i></button>
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="editPayroll('${p.payroll_id}')" title="Edit PPh"><i class="fas fa-edit"></i></button>
        <button class="btn-warning btn-sm" onclick="sendSinglePayslip('${p.payroll_id}')" title="Kirim Slip via Email"><i class="fas fa-envelope"></i></button>
      </td></tr>`;
  }).join('');
  updatePayrollEmailStats();
}

function updatePayrollEmailStats() {
  const month = document.getElementById('payrollMonth')?.value || '';
  const list = cachePayroll.filter(p => p.payroll_month === month);
  let sent = 0, failed = 0, pending = 0;
  list.forEach(p => {
    const log = cachePayslipLog.find(l => String(l.payroll_id) === String(p.payroll_id));
    if (!log) { pending++; return; }
    if (log.status === 'SENT') sent++;
    else if (log.status === 'FAILED') failed++;
    else pending++;
  });
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('payEmailSent', sent);
  setTxt('payEmailFailed', failed);
  setTxt('payEmailPending', pending);
  setTxt('payEmailTotal', list.length);
}

async function editPayroll(id) {
  const p = cachePayroll.find(x => x.payroll_id === id); if (!p) return;
  const pph = prompt(`PPh 21 ${p.employee_name} (Rp) [override auto-TER]:`, p.pph21_deduction || 0); if (pph === null) return;
  const pphN = parseFloat(pph) || 0;
  const totalDed = (parseFloat(p.bpjs_kes_deduction)||0) + (parseFloat(p.bpjs_tk_deduction)||0) + pphN + (parseFloat(p.absence_deduction)||0) + (parseFloat(p.other_deduction)||0);
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_payroll').update({
      pph21_deduction: pphN,
      total_deduction: totalDed,
      take_home_pay: (parseFloat(p.gross_salary)||0) - totalDed
    }).eq('payroll_id', id);
    if (error) throw error;
    showMessage('✅ Payroll diupdate.', true);
    await fetchPayroll(); renderPayrollTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function showSlipGaji(id) {
  const p = cachePayroll.find(x => x.payroll_id === id); if (!p) return;
  const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
  const tunj = (parseFloat(p.allowance_transport)||0) + (parseFloat(p.allowance_meal)||0) + (parseFloat(p.allowance_position)||0);
  const html = `
    <div style="text-align:center;margin-bottom:1rem;border-bottom:2px solid #333;padding-bottom:0.8rem;">
      <div style="font-size:1.4rem;font-weight:800;letter-spacing:1px;">NAB</div>
      <div style="font-size:0.85rem;color:#555;">Slip Gaji Karyawan</div>
      <div style="font-size:0.8rem;color:#777;">Periode: ${p.payroll_month}</div>
    </div>
    <table style="width:100%;font-size:0.8rem;margin-bottom:1rem;border-collapse:collapse;">
      <tr><td style="padding:3px 0;width:40%;">NIK</td><td style="font-weight:600;">: ${escapeHtml(p.employee_nik)}</td></tr>
      <tr><td style="padding:3px 0;">Nama</td><td style="font-weight:600;">: ${escapeHtml(p.employee_name || '-')}</td></tr>
      <tr><td style="padding:3px 0;">Departemen</td><td>: ${escapeHtml(p.department || '-')}</td></tr>
      <tr><td style="padding:3px 0;">Jabatan</td><td>: ${escapeHtml(emp?.position || '-')}</td></tr>
      <tr><td style="padding:3px 0;">Status PTKP</td><td>: ${escapeHtml(p.ptkp_status || emp?.ptkp_status || '-')}</td></tr>
      <tr><td style="padding:3px 0;">Bank / Rekening</td><td>: ${escapeHtml(emp ? (emp.bank_name||'-') + ' / ' + (emp.bank_account||'-') : '-')}</td></tr>
    </table>
    <table style="width:100%;font-size:0.8rem;border-collapse:collapse;margin-bottom:1rem;">
      <tr style="background:#f3f4f6;"><th colspan="2" style="text-align:left;padding:6px;">PENERIMAAN</th><th style="text-align:right;padding:6px;">Jumlah (Rp)</th></tr>
      <tr><td colspan="2" style="padding:4px 6px;">Gaji Pokok</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.basic_salary)||0).toLocaleString('id-ID')}</td></tr>
      <tr><td colspan="2" style="padding:4px 6px;">Tunjangan</td><td style="text-align:right;padding:4px 6px;">${tunj.toLocaleString('id-ID')}</td></tr>
      <tr><td colspan="2" style="padding:4px 6px;">Lembur</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.overtime_amount)||0).toLocaleString('id-ID')}</td></tr>
      <tr style="font-weight:700;border-top:1px solid #ddd;"><td colspan="2" style="padding:6px;">TOTAL BRUTO</td><td style="text-align:right;padding:6px;">${(parseFloat(p.gross_salary)||0).toLocaleString('id-ID')}</td></tr>
    </table>
    <table style="width:100%;font-size:0.8rem;border-collapse:collapse;margin-bottom:1rem;">
      <tr style="background:#f3f4f6;"><th colspan="2" style="text-align:left;padding:6px;">POTONGAN</th><th style="text-align:right;padding:6px;">Jumlah (Rp)</th></tr>
      <tr><td colspan="2" style="padding:4px 6px;">BPJS Kesehatan</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.bpjs_kes_deduction)||0).toLocaleString('id-ID')}</td></tr>
      <tr><td colspan="2" style="padding:4px 6px;">BPJS Ketenagakerjaan</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.bpjs_tk_deduction)||0).toLocaleString('id-ID')}</td></tr>
      <tr><td colspan="2" style="padding:4px 6px;">PPh 21</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.pph21_deduction)||0).toLocaleString('id-ID')}</td></tr>
      <tr><td colspan="2" style="padding:4px 6px;">Potongan Alpha</td><td style="text-align:right;padding:4px 6px;">${(parseFloat(p.absence_deduction)||0).toLocaleString('id-ID')}</td></tr>
      <tr style="font-weight:700;border-top:1px solid #ddd;"><td colspan="2" style="padding:6px;">TOTAL POTONGAN</td><td style="text-align:right;padding:6px;">${(parseFloat(p.total_deduction)||0).toLocaleString('id-ID')}</td></tr>
    </table>
    <table style="width:100%;font-size:1rem;border-collapse:collapse;border:2px solid #333;">
      <tr style="background:#333;color:white;"><td style="padding:10px;font-weight:700;">TAKE HOME PAY</td><td style="text-align:right;padding:10px;font-weight:800;">Rp ${(parseFloat(p.take_home_pay)||0).toLocaleString('id-ID')}</td></tr>
    </table>
    <div style="margin-top:2rem;display:flex;justify-content:space-between;font-size:0.75rem;">
      <div style="text-align:center;">Diterima oleh,<br><br><br><br>( ${escapeHtml(p.employee_name || '-')} )</div>
      <div style="text-align:center;">Disetujui oleh,<br><br><br><br>( HRD )</div>
    </div>`;
  document.getElementById('slipGajiContent').innerHTML = html;
  document.getElementById('slipGajiModal').style.display = 'flex';
}

function closeSlipGajiModal() { document.getElementById('slipGajiModal').style.display = 'none'; }

function exportPayrollExcel() {
  const month = document.getElementById('payrollMonth')?.value;
  if (!month) { alert('Pilih bulan'); return; }
  const list = cachePayroll.filter(p => p.payroll_month === month);
  if (!list.length) { alert('Tidak ada data'); return; }
  const rows = list.map(p => {
    const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
    return { NIK: p.employee_nik, Nama: p.employee_name, Bank: emp?.bank_name || '-', Rekening: emp?.bank_account || '-', Amount: p.take_home_pay, Departemen: p.department, Bulan: p.payroll_month };
  });
  downloadCSV(rows, `Payroll_${month}.csv`);
}

// ================================================================
// EMAIL SLIP
// ================================================================
function buildSlipEmailHtml(p, emp) {
  const tunj = (parseFloat(p.allowance_transport)||0) + (parseFloat(p.allowance_meal)||0) + (parseFloat(p.allowance_position)||0);
  const fmt = n => Number(n||0).toLocaleString('id-ID');
  return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#111;background:#f5f5f5;padding:20px;">
    <div style="max-width:640px;margin:auto;background:#fff;border:1px solid #ddd;border-radius:8px;padding:24px;">
      <div style="text-align:center;border-bottom:2px solid #2563EB;padding-bottom:12px;margin-bottom:16px;">
        <div style="font-size:22px;font-weight:800;color:#2563EB;letter-spacing:1px;">NAB</div>
        <div style="font-size:13px;color:#555;">Slip Gaji Karyawan</div>
        <div style="font-size:12px;color:#777;">Periode: <b>${escapeHtml(p.payroll_month)}</b></div>
      </div>
      <table style="width:100%;font-size:12px;margin-bottom:12px;">
        <tr><td style="width:40%;padding:3px 0;">NIK</td><td>: <b>${escapeHtml(p.employee_nik)}</b></td></tr>
        <tr><td style="padding:3px 0;">Nama</td><td>: <b>${escapeHtml(p.employee_name || '-')}</b></td></tr>
        <tr><td style="padding:3px 0;">Departemen</td><td>: ${escapeHtml(p.department || '-')}</td></tr>
        <tr><td style="padding:3px 0;">Jabatan</td><td>: ${escapeHtml(emp?.position || '-')}</td></tr>
        <tr><td style="padding:3px 0;">Status PTKP</td><td>: ${escapeHtml(p.ptkp_status || emp?.ptkp_status || '-')}</td></tr>
      </table>
      <table style="width:100%;font-size:12px;border-collapse:collapse;margin-bottom:12px;">
        <tr style="background:#eff6ff;"><th colspan="2" style="text-align:left;padding:6px;">PENERIMAAN</th><th style="text-align:right;padding:6px;">Jumlah (Rp)</th></tr>
        <tr><td colspan="2" style="padding:4px 6px;">Gaji Pokok</td><td style="text-align:right;padding:4px 6px;">${fmt(p.basic_salary)}</td></tr>
        <tr><td colspan="2" style="padding:4px 6px;">Tunjangan</td><td style="text-align:right;padding:4px 6px;">${fmt(tunj)}</td></tr>
        <tr><td colspan="2" style="padding:4px 6px;">Lembur</td><td style="text-align:right;padding:4px 6px;">${fmt(p.overtime_amount)}</td></tr>
        <tr style="font-weight:700;border-top:1px solid #ddd;"><td colspan="2" style="padding:6px;">TOTAL BRUTO</td><td style="text-align:right;padding:6px;">${fmt(p.gross_salary)}</td></tr>
      </table>
      <table style="width:100%;font-size:12px;border-collapse:collapse;margin-bottom:12px;">
        <tr style="background:#fef2f2;"><th colspan="2" style="text-align:left;padding:6px;">POTONGAN</th><th style="text-align:right;padding:6px;">Jumlah (Rp)</th></tr>
        <tr><td colspan="2" style="padding:4px 6px;">BPJS Kesehatan</td><td style="text-align:right;padding:4px 6px;">${fmt(p.bpjs_kes_deduction)}</td></tr>
        <tr><td colspan="2" style="padding:4px 6px;">BPJS Ketenagakerjaan</td><td style="text-align:right;padding:4px 6px;">${fmt(p.bpjs_tk_deduction)}</td></tr>
        <tr><td colspan="2" style="padding:4px 6px;">PPh 21</td><td style="text-align:right;padding:4px 6px;">${fmt(p.pph21_deduction)}</td></tr>
        <tr><td colspan="2" style="padding:4px 6px;">Potongan Alpha</td><td style="text-align:right;padding:4px 6px;">${fmt(p.absence_deduction)}</td></tr>
        <tr style="font-weight:700;border-top:1px solid #ddd;"><td colspan="2" style="padding:6px;">TOTAL POTONGAN</td><td style="text-align:right;padding:6px;">${fmt(p.total_deduction)}</td></tr>
      </table>
      <table style="width:100%;border-collapse:collapse;border:2px solid #333;">
        <tr style="background:#333;color:#fff;"><td style="padding:10px;font-weight:700;font-size:14px;">TAKE HOME PAY</td><td style="text-align:right;padding:10px;font-weight:800;font-size:14px;">Rp ${fmt(p.take_home_pay)}</td></tr>
      </table>
      <p style="font-size:11px;color:#888;text-align:center;margin-top:20px;">
        Email otomatis dari NAB ERP. Untuk pertanyaan hubungi HRD.<br>
        <b>${escapeHtml(PAYSLIP_FROM_NAME)}</b> &lt;${escapeHtml(PAYSLIP_FROM_EMAIL)}&gt;
      </p>
    </div>
  </body></html>`;
}

async function kirimEmailSlip(payrollId) {
  const p = cachePayroll.find(x => String(x.payroll_id) === String(payrollId));
  if (!p) return { ok: false, error: 'Payroll tidak ditemukan' };
  const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
  if (!emp) return { ok: false, error: 'Karyawan tidak ditemukan' };
  if (!emp.email) return { ok: false, error: 'Email karyawan kosong' };

  const existing = cachePayslipLog.find(l => String(l.payroll_id) === String(payrollId) && l.status === 'SENT');
  if (existing) return { ok: true, skipped: true, message: 'Sudah pernah terkirim' };

  const html = buildSlipEmailHtml(p, emp);
  const subject = `Slip Gaji ${p.payroll_month} — ${emp.full_name}`;

  try {
    const { data, error } = await _supabase.functions.invoke('send-payslip', {
      body: { payroll_id: payrollId, to: emp.email, subject, html, from_name: PAYSLIP_FROM_NAME, from_email: PAYSLIP_FROM_EMAIL }
    });
    if (error) throw error;
    const providerId = data?.id || data?.provider_id || null;
    await _supabase.from('hr_payslip_log').insert({
      payroll_id: p.payroll_id, employee_nik: p.employee_nik, employee_name: p.employee_name,
      email_to: emp.email, payroll_month: p.payroll_month,
      status: 'SENT', provider_id: providerId, sent_at: new Date().toISOString()
    });
    return { ok: true, providerId };
  } catch (err) {
    const errMsg = err?.message || 'Edge function tidak tersedia / error jaringan';
    try {
      await _supabase.from('hr_payslip_log').insert({
        payroll_id: p.payroll_id, employee_nik: p.employee_nik, employee_name: p.employee_name,
        email_to: emp.email, payroll_month: p.payroll_month,
        status: 'FAILED', error_message: errMsg
      });
    } catch(_) {}
    return { ok: false, error: errMsg };
  }
}

async function sendSinglePayslip(payrollId) {
  const p = cachePayroll.find(x => String(x.payroll_id) === String(payrollId)); if (!p) return;
  const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
  if (!emp?.email) { alert(`Email ${p.employee_name || p.employee_nik} belum diisi di Master Karyawan!`); return; }
  if (!confirm(`Kirim slip gaji ${p.payroll_month} untuk ${p.employee_name} ke ${emp.email}?`)) return;

  showLoading(true);
  try {
    const res = await kirimEmailSlip(payrollId);
    if (res.ok) {
      showMessage(`✅ Slip ${p.employee_name} ${res.skipped ? '(sudah pernah dikirim)' : 'terkirim ke ' + emp.email}.`, true);
    } else {
      showMessage(`❌ Gagal kirim ${p.employee_name}: ${res.error}`, false);
    }
    await fetchPayslipLog();
    renderPayrollTable();
    renderPayslipLogTable();
  } finally { showLoading(false); }
}

async function sendAllPayslips() {
  const month = document.getElementById('payrollMonth')?.value;
  if (!month) { alert('Pilih bulan payroll dulu!'); return; }
  const list = cachePayroll.filter(p => p.payroll_month === month);
  if (!list.length) { alert('Tidak ada data payroll bulan ini. Generate dulu.'); return; }

  const noEmail = list.filter(p => {
    const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
    return !emp?.email;
  });
  const siapKirim = list.length - noEmail.length;

  if (!confirm(
    `Kirim slip gaji ${month} ke ${siapKirim} karyawan?\n\n` +
    (noEmail.length ? `⚠️ ${noEmail.length} karyawan tidak punya email (akan di-skip).\n\n` : '') +
    `Proses ini memerlukan waktu. Lanjutkan?`
  )) return;

  showLoading(true);
  let ok = 0, fail = 0, skip = 0;
  try {
    for (const p of list) {
      const emp = cacheEmployees.find(e => e.nik === p.employee_nik);
      if (!emp?.email) { skip++; continue; }
      const res = await kirimEmailSlip(p.payroll_id);
      if (res.ok) ok++; else fail++;
      await new Promise(r => setTimeout(r, 250));
    }
    await fetchPayslipLog();
    renderPayrollTable();
    renderPayslipLogTable();
    showMessage(`✅ Selesai. Terkirim: ${ok}, Gagal: ${fail}, Skip (tanpa email): ${skip}`, fail === 0);
  } finally { showLoading(false); }
}

async function loadPayslipLog() {
  showLoading(true);
  try { await fetchPayslipLog(); await fetchEmployees(); renderPayslipLogTable(); }
  finally { showLoading(false); }
}

function renderPayslipLogTable() {
  const tbody = document.getElementById('tableBodyPayslipLog'); if (!tbody) return;
  const fMonth = document.getElementById('logFilterMonth')?.value || '';
  const fStatus = document.getElementById('logFilterStatus')?.value || '';
  const q = (document.getElementById('logSearchBox')?.value || '').toLowerCase().trim();

  let list = cachePayslipLog;
  if (fMonth) list = list.filter(l => l.payroll_month === fMonth);
  if (fStatus) list = list.filter(l => l.status === fStatus);
  if (q) list = list.filter(l =>
    String(l.employee_nik || '').toLowerCase().includes(q) ||
    String(l.email_to || '').toLowerCase().includes(q) ||
    String(l.employee_name || '').toLowerCase().includes(q)
  );

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('logStatSent', cachePayslipLog.filter(l => l.status === 'SENT').length);
  setTxt('logStatFailed', cachePayslipLog.filter(l => l.status === 'FAILED').length);
  setTxt('logStatTotal', cachePayslipLog.length);

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada log pengiriman.</td></tr>`; return; }
  tbody.innerHTML = list.slice(0, 300).map(l => {
    const badge = l.status === 'SENT'
      ? `<span class="email-badge-ok">✅ TERKIRIM</span>`
      : l.status === 'FAILED'
        ? `<span class="email-badge-fail">❌ GAGAL</span>`
        : `<span class="email-badge-pending">⏳ ${escapeHtml(l.status)}</span>`;
    return `<tr>
      <td>${fmtDateTime(l.sent_at || l.created_at)}</td>
      <td>${escapeHtml(l.payroll_month || '-')}</td>
      <td>${escapeHtml(l.employee_nik || '-')}</td>
      <td>${escapeHtml(l.employee_name || '-')}</td>
      <td>${escapeHtml(l.email_to || '-')}</td>
      <td>${badge}</td>
      <td style="font-size:0.65rem;color:#94A3B8;">${escapeHtml(l.provider_id || '-')}</td>
      <td style="font-size:0.7rem;max-width:260px;white-space:normal;color:#FCA5A5;">${escapeHtml(l.error_message || '-')}</td>
      <td style="white-space:nowrap;">
        ${l.status === 'FAILED' && l.payroll_id ? `<button class="btn-warning btn-sm" onclick="sendSinglePayslip('${l.payroll_id}')" title="Kirim Ulang"><i class="fas fa-redo"></i></button>` : '<span style="color:#64748B;font-size:0.7rem;">—</span>'}
      </td>
    </tr>`;
  }).join('');
}

// ================================================================
// HR: DOKUMEN
// ================================================================
async function loadDocuments() { showLoading(true); try { await fetchDocuments(); renderDocumentsTable(); } finally { showLoading(false); } }

async function saveDocument() {
  const nik = document.getElementById('docEmployee').value;
  if (!nik) { alert('Pilih karyawan!'); return; }
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_documents').insert({
      employee_nik: nik, document_type: document.getElementById('docType').value,
      document_no: document.getElementById('docNo').value || null,
      issue_date: document.getElementById('docIssue').value || null,
      expired_date: document.getElementById('docExpired').value || null,
      file_url: document.getElementById('docFileUrl').value || null,
      notes: document.getElementById('docNotes').value || null
    });
    if (error) throw error;
    showMessage('✅ Dokumen disimpan.', true);
    resetDocumentForm(); await fetchDocuments(); renderDocumentsTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetDocumentForm() {
  ['docEmployee','docNo','docIssue','docExpired','docFileUrl','docNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('docType').value = 'KONTRAK';
}

function renderDocumentsTable() {
  const tbody = document.getElementById('tableBodyDocuments'); if (!tbody) return;
  if (!cacheDocuments.length) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada dokumen.</td></tr>`; return; }
  const today = new Date().toISOString().slice(0,10);
  tbody.innerHTML = cacheDocuments.map(d => {
    const emp = cacheEmployees.find(e => e.nik === d.employee_nik);
    let status = '-';
    if (d.expired_date) {
      if (d.expired_date < today) status = `<span style="color:#EF4444;font-weight:600;">❌ EXPIRED</span>`;
      else {
        const days = Math.floor((new Date(d.expired_date) - new Date(today)) / 86400000);
        status = days <= 30 ? `<span style="color:#F59E0B;font-weight:600;">⚠️ ${days} hari</span>` : `<span style="color:#10B981;">✅ Aktif</span>`;
      }
    }
    return `<tr>
      <td>${escapeHtml(d.employee_nik)}</td>
      <td>${escapeHtml(emp?.full_name || '-')}</td>
      <td>${escapeHtml(d.document_type || '-')}</td>
      <td>${escapeHtml(d.document_no || '-')}</td>
      <td>${fmtDate(d.issue_date)}</td><td>${fmtDate(d.expired_date)}</td>
      <td>${status}</td>
      <td>${d.file_url ? `<a href="${escapeHtml(d.file_url)}" target="_blank" style="color:#93C5FD;"><i class="fas fa-external-link-alt"></i></a>` : '-'}</td>
      <td style="max-width:180px;white-space:normal;">${escapeHtml(d.notes || '-')}</td>
      <td><button class="btn-danger" onclick="deleteDocument('${d.document_id}')"><i class="fas fa-trash"></i></button></td></tr>`;
  }).join('');
}

async function deleteDocument(id) {
  if (!confirm('Hapus dokumen?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('hr_documents').delete().eq('document_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchDocuments(); renderDocumentsTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// GA: MASTER ASET
// ================================================================
async function loadAssets() { showLoading(true); try { await fetchAssets(); renderAssetTable(); } finally { showLoading(false); } }

async function saveAsset() {
  const code = document.getElementById('gaAssetCode').value.trim();
  const name = document.getElementById('gaAssetName').value.trim();
  if (!code || !name) { alert('Kode & Nama aset wajib!'); return; }
  const editId = document.getElementById('gaAssetEditId').value;
  const payload = {
    asset_code: code, asset_name: name,
    category: document.getElementById('gaAssetCategory').value || null,
    location: document.getElementById('gaAssetLocation').value || null,
    pic: document.getElementById('gaAssetPic').value || null,
    purchase_date: document.getElementById('gaAssetPurchaseDate').value || null,
    purchase_price: parseFloat(document.getElementById('gaAssetPrice').value) || 0,
    condition: document.getElementById('gaAssetCondition').value,
    notes: document.getElementById('gaAssetNotes').value || null
  };
  showLoading(true);
  try {
    if (editId) {
      const { error } = await _supabase.from('ga_assets').update(payload).eq('asset_id', editId);
      if (error) throw error;
      showMessage('✅ Aset diupdate.', true);
    } else {
      const { error } = await _supabase.from('ga_assets').insert(payload);
      if (error) throw error;
      showMessage('✅ Aset ditambahkan.', true);
    }
    resetAssetForm(); await fetchAssets(); renderAssetTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function editAsset(id) {
  const a = cacheAssets.find(x => x.asset_id === id); if (!a) return;
  const set = (i, v) => { const el = document.getElementById(i); if (el) el.value = v; };
  set('gaAssetEditId', a.asset_id); set('gaAssetCode', a.asset_code); set('gaAssetName', a.asset_name);
  set('gaAssetCategory', a.category); set('gaAssetLocation', a.location); set('gaAssetPic', a.pic);
  set('gaAssetPurchaseDate', a.purchase_date); set('gaAssetPrice', a.purchase_price);
  set('gaAssetCondition', a.condition); set('gaAssetNotes', a.notes);
  document.getElementById('gaAssetFormTitle').textContent = 'Edit Aset';
  document.getElementById('gaAssetSaveText').textContent = 'Update';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteAsset(id) {
  if (!confirm('Hapus aset ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_assets').delete().eq('asset_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchAssets(); renderAssetTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetAssetForm() {
  ['gaAssetEditId','gaAssetCode','gaAssetName','gaAssetLocation','gaAssetPic','gaAssetPurchaseDate','gaAssetNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('gaAssetCategory').value = '';
  document.getElementById('gaAssetCondition').value = 'BAIK';
  document.getElementById('gaAssetPrice').value = '0';
  document.getElementById('gaAssetFormTitle').textContent = 'Tambah Aset Baru';
  document.getElementById('gaAssetSaveText').textContent = 'Simpan Aset';
}

function renderAssetTable() {
  const tbody = document.getElementById('tableBodyGaAssets'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaAssetStatGood', cacheAssets.filter(a => a.condition === 'BAIK').length);
  setTxt('gaAssetStatMinor', cacheAssets.filter(a => a.condition === 'RUSAK_RINGAN').length);
  setTxt('gaAssetStatHeavy', cacheAssets.filter(a => a.condition === 'RUSAK_BERAT').length);
  setTxt('gaAssetStatTotal', cacheAssets.length);
  if (!cacheAssets.length) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada aset terdaftar.</td></tr>`; return; }
  tbody.innerHTML = cacheAssets.map(a => {
    const condBadge = a.condition === 'BAIK' ? `<span style="color:#10B981;font-weight:600;">✅ Baik</span>` : a.condition === 'RUSAK_RINGAN' ? `<span style="color:#F59E0B;font-weight:600;">⚠️ Rusak Ringan</span>` : `<span style="color:#EF4444;font-weight:600;">❌ Rusak Berat</span>`;
    return `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(a.asset_code)}</strong></td>
      <td>${escapeHtml(a.asset_name)}</td>
      <td>${escapeHtml(a.category || '-')}</td>
      <td>${escapeHtml(a.location || '-')}</td>
      <td>${escapeHtml(a.pic || '-')}</td>
      <td>${fmtDate(a.purchase_date)}</td>
      <td>${formatRupiah(a.purchase_price)}</td>
      <td>${condBadge}</td>
      <td style="max-width:180px;white-space:normal;">${escapeHtml(a.notes || '-')}</td>
      <td>
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="editAsset('${a.asset_id}')"><i class="fas fa-edit"></i></button>
        <button class="btn-danger" onclick="deleteAsset('${a.asset_id}')"><i class="fas fa-trash"></i></button>
      </td></tr>`;
  }).join('');
}

// ================================================================
// GA: MAINTENANCE
// ================================================================
async function loadMaintenance() { showLoading(true); try { await fetchMaintenance(); renderMaintenanceTable(); } finally { showLoading(false); } }

async function saveMaintenance() {
  const requester = document.getElementById('gaMaintRequester').value;
  const asset = document.getElementById('gaMaintAsset').value.trim();
  const desc = document.getElementById('gaMaintDescription').value.trim();
  if (!asset || !desc) { alert('Aset & deskripsi wajib!'); return; }
  const ticketNo = 'MNT-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-5);
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_maintenance').insert({
      ticket_no: ticketNo, requester_nik: requester || null, asset_location: asset,
      description: desc, priority: document.getElementById('gaMaintPriority').value,
      status: 'OPEN', request_date: new Date().toISOString()
    });
    if (error) throw error;
    showMessage(`✅ Ticket ${ticketNo} dibuat.`, true);
    document.getElementById('gaMaintAsset').value = '';
    document.getElementById('gaMaintDescription').value = '';
    document.getElementById('gaMaintRequester').value = '';
    await fetchMaintenance(); renderMaintenanceTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderMaintenanceTable() {
  const tbody = document.getElementById('tableBodyGaMaintenance'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaMaintStatOpen', cacheMaintenance.filter(m => m.status === 'OPEN').length);
  setTxt('gaMaintStatProgress', cacheMaintenance.filter(m => m.status === 'IN_PROGRESS').length);
  setTxt('gaMaintStatDone', cacheMaintenance.filter(m => m.status === 'DONE').length);
  setTxt('gaMaintStatCost', formatRupiah(cacheMaintenance.reduce((s, m) => s + (parseFloat(m.cost) || 0), 0)));
  if (!cacheMaintenance.length) { tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada ticket maintenance.</td></tr>`; return; }
  tbody.innerHTML = cacheMaintenance.map(m => {
    const statusBadge = m.status === 'OPEN' ? `<span style="color:#F59E0B;font-weight:600;">🔓 OPEN</span>` : m.status === 'IN_PROGRESS' ? `<span style="color:#93C5FD;font-weight:600;">🔧 IN PROGRESS</span>` : `<span style="color:#10B981;font-weight:600;">✅ DONE</span>`;
    const prioBadge = m.priority === 'URGENT' ? `<span style="color:#EF4444;font-weight:600;">🔥 URGENT</span>` : m.priority === 'HIGH' ? `<span style="color:#F59E0B;font-weight:600;">⚡ HIGH</span>` : m.priority === 'LOW' ? `<span style="color:#94A3B8;">Low</span>` : `<span style="color:#93C5FD;">Normal</span>`;
    const emp = cacheEmployees.find(e => e.nik === m.requester_nik);
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(m.ticket_no)}</strong></td>
      <td>${fmtDate(m.request_date)}</td>
      <td>${escapeHtml(emp?.full_name || m.requester_nik || '-')}</td>
      <td>${escapeHtml(m.asset_location || '-')}</td>
      <td style="max-width:200px;white-space:normal;">${escapeHtml(m.description || '-')}</td>
      <td>${prioBadge}</td>
      <td>${statusBadge}</td>
      <td>${escapeHtml(m.technician || '-')}</td>
      <td>${formatRupiah(m.cost)}</td>
      <td>${fmtDate(m.completed_date)}</td>
      <td>
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="updateMaintenance('${m.maintenance_id}')" title="Update"><i class="fas fa-edit"></i></button>
        <button class="btn-danger" onclick="deleteMaintenance('${m.maintenance_id}')"><i class="fas fa-trash"></i></button>
      </td></tr>`;
  }).join('');
}

async function updateMaintenance(id) {
  const m = cacheMaintenance.find(x => x.maintenance_id === id); if (!m) return;
  const status = prompt('Status (OPEN / IN_PROGRESS / DONE):', m.status); if (status === null) return;
  const technician = prompt('Teknisi/Vendor:', m.technician || ''); if (technician === null) return;
  const cost = prompt('Biaya (Rp):', m.cost || 0); if (cost === null) return;
  const upd = { status, technician: technician || null, cost: parseFloat(cost) || 0 };
  if (status === 'DONE') upd.completed_date = new Date().toISOString().slice(0,10);
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_maintenance').update(upd).eq('maintenance_id', id);
    if (error) throw error;
    showMessage('✅ Ticket diupdate.', true);
    await fetchMaintenance(); renderMaintenanceTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function deleteMaintenance(id) {
  if (!confirm('Hapus ticket?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_maintenance').delete().eq('maintenance_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchMaintenance(); renderMaintenanceTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// GA: PERMINTAAN PEMBELIAN
// ================================================================
function switchGaPRSub(sub) {
  currentGaPRSub = sub;
  ['form','list','approval','history','report'].forEach(s => {
    const btn = document.getElementById('btnGaPR' + s.charAt(0).toUpperCase() + s.slice(1));
    if (btn) btn.classList.remove('active');
  });
  const map = { form:'btnGaPRForm', list:'btnGaPRList', approval:'btnGaPRApproval', history:'btnGaPRHistory', report:'btnGaPRReport' };
  const btn = document.getElementById(map[sub]);
  if (btn) btn.classList.add('active');

  const mapPanel = { form:'gaPRSubForm', list:'gaPRSubList', approval:'gaPRSubApproval', history:'gaPRSubHistory', report:'gaPRSubReport' };
  Object.keys(mapPanel).forEach(k => {
    const el = document.getElementById(mapPanel[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });

  if (sub === 'list')     loadGaPR();
  if (sub === 'approval') loadGaPR();
  if (sub === 'history')  loadGaPR();
  if (sub === 'report') {
    const el = document.getElementById('gaPRReportMonth');
    if (el && !el.value) {
      const t = new Date();
      el.value = `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`;
    }
    renderGaPRReport();
  }
}

async function loadGaPR() {
  showLoading(true);
  try {
    await fetchGaPR();
    await fetchEmployees();
    populateGaPRRequesterDropdown();
    renderGaPRList();
    renderGaPRApprovalQueue();
    renderGaPRHistory();
    renderGaPRReport();
    updateGaPRBadge();
  } finally { showLoading(false); }
}

function populateGaPRRequesterDropdown() {
  const sel = document.getElementById('gaPRRequester'); if (!sel) return;
  const actives = cacheEmployees.filter(isEmpActive);
  sel.innerHTML = '<option value="">-- Pilih Karyawan --</option>' +
    actives.map(e => `<option value="${escapeHtml(e.nik)}">${escapeHtml(e.nik)} - ${escapeHtml(e.full_name)}</option>`).join('');
}

function calcGaPRTotal() {
  const qty = parseFloat(document.getElementById('gaPRQty')?.value) || 0;
  const price = parseFloat(document.getElementById('gaPRPrice')?.value) || 0;
  const total = qty * price;
  const el = document.getElementById('gaPRTotal'); if (el) el.value = Math.round(total);
}

function resetGaPRForm() {
  ['gaPRDivision','gaPRRequester','gaPRCategory','gaPRItemName','gaPRSpec','gaPRUnit','gaPRVendor','gaPRReason'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  const dEl = document.getElementById('gaPRDate');
  if (dEl) dEl.value = new Date().toISOString().slice(0,10);
  document.getElementById('gaPRQty').value = '1';
  document.getElementById('gaPRPrice').value = '0';
  document.getElementById('gaPRTotal').value = '0';
  document.getElementById('gaPRPriority').value = 'NORMAL';
}

async function submitGaPR() {
  const division = document.getElementById('gaPRDivision').value;
  const nik      = document.getElementById('gaPRRequester').value;
  const category = document.getElementById('gaPRCategory').value;
  const item     = document.getElementById('gaPRItemName').value.trim();
  const reason   = document.getElementById('gaPRReason').value.trim();
  if (!division) { alert('Pilih divisi!'); return; }
  if (!nik)      { alert('Pilih nama pemohon!'); return; }
  if (!category) { alert('Pilih kategori!'); return; }
  if (!item)     { alert('Nama barang / jasa wajib diisi!'); return; }
  if (!reason)   { alert('Alasan wajib diisi!'); return; }

  const emp = cacheEmployees.find(e => e.nik === nik);
  const requestNo = 'PR-' + new Date().getFullYear() + '-' + Date.now().toString().slice(-5);
  const qty   = parseFloat(document.getElementById('gaPRQty').value) || 1;
  const price = parseFloat(document.getElementById('gaPRPrice').value) || 0;
  const total = parseFloat(document.getElementById('gaPRTotal').value) || (qty * price);

  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').insert({
      request_no: requestNo,
      request_date: document.getElementById('gaPRDate').value || new Date().toISOString().slice(0,10),
      requester_nik: nik,
      requester_name: emp ? emp.full_name : nik,
      requester_division: division,
      category, item_name: item,
      specification: document.getElementById('gaPRSpec').value || null,
      qty, unit: document.getElementById('gaPRUnit').value || 'Pcs',
      estimated_price: price, total_estimate: total,
      reason, priority: document.getElementById('gaPRPriority').value,
      vendor_suggestion: document.getElementById('gaPRVendor').value || null,
      status: 'PENDING_GA'
    });
    if (error) throw error;
    showMessage(`✅ Request ${requestNo} berhasil disubmit ke GA.`, true);
    resetGaPRForm();
    await fetchGaPR();
    updateGaPRBadge();
    renderGaPRList();
    renderGaPRApprovalQueue();
    renderGaPRHistory();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function updateGaPRBadge() {
  const cntPending = cacheGaPR.filter(r => r.status === 'PENDING_GA' || r.status === 'PENDING_PIMPINAN').length;
  const badge = document.getElementById('badgeGaPRPending');
  if (badge) { badge.textContent = cntPending; badge.style.display = cntPending > 0 ? 'inline-block' : 'none'; }

  const cntApproved = cacheGaPR.filter(r => r.status === 'APPROVED').length;
  const listBadge = document.getElementById('badgeGaPRList');
  if (listBadge) { listBadge.textContent = cntApproved; listBadge.style.display = cntApproved > 0 ? 'inline-block' : 'none'; }

  const sb = document.getElementById('badgeSidebarGaPR');
  if (sb) {
    const displayCnt = cntPending > 0 ? cntPending : cntApproved;
    sb.textContent = displayCnt;
    sb.style.display = displayCnt > 0 ? 'inline-block' : 'none';
    sb.style.background = cntPending > 0 ? '#EF4444' : '#3B82F6';
  }
}

async function kirimKePurchasing(id) {
  const r = cacheGaPR.find(x => String(x.request_id) === String(id));
  if (!r) { alert('PR tidak ditemukan!'); return; }
  if (r.status !== 'APPROVED') {
    alert(`PR ini berstatus ${r.status}. Hanya PR APPROVED yang bisa dikirim ke Purchasing.`);
    return;
  }
  if (!confirm(`Kirim PR ${r.request_no} ke Purchasing?\n\nItem: ${r.item_name}\nQty: ${r.qty} ${r.unit || ''}\nEstimasi: ${formatRupiah(r.total_estimate)}`)) return;

  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').update({
      sent_to_purchasing_at: new Date().toISOString(),
      sent_to_purchasing_by: currentSession.full_name || currentSession.username || 'GA',
      updated_at: new Date().toISOString()
    }).eq('request_id', id);
    if (error) throw error;
    showMessage(`✅ PR ${r.request_no} dikirim ke Purchasing.`, true);
    await fetchGaPR();
    renderGaPRList();
    renderGaPRApprovalQueue();
    renderGaPRHistory();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderGaPRList() {
  const tbody = document.getElementById('tableBodyGaPRList'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaPRListStatTotal', cacheGaPR.length);
  setTxt('gaPRListStatPending', cacheGaPR.filter(r => ['PENDING_GA','PENDING_PIMPINAN'].includes(r.status)).length);
  setTxt('gaPRListStatApproved', cacheGaPR.filter(r => r.status === 'APPROVED').length);
  setTxt('gaPRListStatPurchased', cacheGaPR.filter(r => ['PURCHASED','RECEIVED'].includes(r.status)).length);

  const fStatus = document.getElementById('gaPRListFilterStatus')?.value || '';
  const fDiv = document.getElementById('gaPRListFilterDiv')?.value || '';
  const q = (document.getElementById('gaPRListSearchBox')?.value || '').toLowerCase().trim();

  let list = cacheGaPR;
  if (fStatus) list = list.filter(r => r.status === fStatus);
  if (fDiv)    list = list.filter(r => r.requester_division === fDiv);
  if (q) list = list.filter(r =>
    String(r.request_no || '').toLowerCase().includes(q) ||
    String(r.item_name || '').toLowerCase().includes(q) ||
    String(r.requester_name || '').toLowerCase().includes(q) ||
    String(r.po_number || '').toLowerCase().includes(q)
  );

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data sesuai filter.</td></tr>`; return; }

  const badges = {
    PENDING_GA: '<span style="color:#F59E0B;font-weight:600;">⏳ Menunggu GA</span>',
    PENDING_PIMPINAN: '<span style="color:#8B5CF6;font-weight:600;">⏳ Menunggu Pimpinan</span>',
    APPROVED: r => {
      const sentInfo = r.sent_to_purchasing_at
        ? `<br><small style="color:#6EE7B7;font-size:0.65rem;"><i class="fas fa-paper-plane"></i> Terkirim</small>`
        : `<br><small style="color:#FCD34D;font-size:0.65rem;">Menunggu PO</small>`;
      return `<span style="color:#10B981;font-weight:600;">✅ Perlu Beli</span>${sentInfo}`;
    },
    APPROVED_STOCK: '<span style="color:#6EE7B7;font-weight:600;">✅ Dari Stok</span>',
    PURCHASED: r => {
      const poInfo = r.po_number ? `<br><small style="color:#FCD34D;font-size:0.65rem;">📦 ${escapeHtml(r.po_number)}</small>` : '';
      return `<span style="color:#93C5FD;font-weight:600;">📦 Dibeli</span>${poInfo}`;
    },
    RECEIVED: r => {
      const poInfo = r.po_number ? `<br><small style="color:#10B981;font-size:0.65rem;">🎁 ${escapeHtml(r.po_number)}</small>` : '';
      return `<span style="color:#10B981;font-weight:600;">🎁 Diterima</span>${poInfo}`;
    },
    REJECTED: '<span style="color:#EF4444;font-weight:600;">❌ Ditolak</span>',
    CANCELLED: '<span style="color:#94A3B8;font-weight:600;">🚫 Batal</span>'
  };

  tbody.innerHTML = list.map((r, i) => {
    const linkHtml = r.purchase_link
      ? `<a href="${escapeHtml(r.purchase_link)}" target="_blank" style="color:#6EE7B7; text-decoration:none;"><i class="fas fa-external-link-alt"></i> Buka</a>`
      : `<span style="color:#64748B; font-size:0.7rem;">—</span>`;
    return `<tr>
      <td><strong style="color:#FCD34D; font-size:0.85rem;">${i+1}</strong><br><small style="color:#94A3B8; font-size:0.65rem;">${escapeHtml(r.request_no)}</small></td>
      <td><strong style="color:#E9EDF2;">${escapeHtml(r.item_name)}</strong><br><small style="color:#94A3B8; font-size:0.65rem;">${escapeHtml(r.requester_division || '')} · ${escapeHtml(r.requester_name || '')}</small></td>
      <td style="max-width:220px; white-space:normal; font-size:0.72rem;">${escapeHtml(r.specification || '-')}</td>
      <td style="color:#93C5FD;">${formatRupiah(r.estimated_price)}</td>
      <td>${r.qty} <small style="color:#94A3B8;">${escapeHtml(r.unit || '')}</small></td>
      <td style="color:#6EE7B7; font-weight:bold;">${formatRupiah(r.total_estimate)}</td>
      <td>${linkHtml}</td>
      <td>${renderBadge(badges[r.status], r)}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="editGaPRLink('${r.request_id}')" title="Isi / Edit Link Pembelian"><i class="fas fa-link"></i></button>
        <button class="btn-secondary btn-sm" onclick="openGaPRDetail('${r.request_id}')" title="Lihat Detail"><i class="fas fa-eye"></i></button>
      </td>
    </tr>`;
  }).join('');
}

async function editGaPRLink(id) {
  const r = cacheGaPR.find(x => x.request_id === id); if (!r) return;
  const current = r.purchase_link || '';
  const link = prompt(`Link Pembelian untuk:\n${r.item_name}\n\nMasukkan URL (kosongkan + OK untuk hapus):`, current);
  if (link === null) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').update({
      purchase_link: link.trim() || null, updated_at: new Date().toISOString()
    }).eq('request_id', id);
    if (error) throw error;
    showMessage('✅ Link pembelian disimpan.', true);
    await fetchGaPR(); renderGaPRList(); renderGaPRHistory();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderGaPRApprovalQueue() {
  const tbody = document.getElementById('tableBodyGaPRApproval'); if (!tbody) return;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaPRStatPendingGA',       cacheGaPR.filter(r => r.status === 'PENDING_GA').length);
  setTxt('gaPRStatPendingPimpinan', cacheGaPR.filter(r => r.status === 'PENDING_PIMPINAN').length);
  setTxt('gaPRStatApproved',        cacheGaPR.filter(r => ['APPROVED','APPROVED_STOCK','PURCHASED','RECEIVED'].includes(r.status)).length);

  const list = cacheGaPR.filter(r => ['PENDING_GA','PENDING_PIMPINAN','APPROVED'].includes(r.status));
  if (!list.length) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Tidak ada request pending. 👍</td></tr>`; return; }
  tbody.innerHTML = list.map(r => {
    let badge = '';
    if (r.status === 'PENDING_GA')       badge = `<span style="color:#F59E0B;font-weight:600;">⏳ MENUNGGU GA</span>`;
    if (r.status === 'PENDING_PIMPINAN') badge = `<span style="color:#8B5CF6;font-weight:600;">⏳ MENUNGGU PIMPINAN</span>`;
    if (r.status === 'APPROVED') {
      const sentInfo = r.sent_to_purchasing_at
        ? `<br><small style="color:#6EE7B7;font-size:0.65rem;">✓ terkirim ${fmtDate(r.sent_to_purchasing_at)}</small>`
        : `<br><small style="color:#FCD34D;font-size:0.65rem;">belum terkirim</small>`;
      badge = `<span style="color:#10B981;font-weight:600;">✅ MENUNGGU PO</span>${sentInfo}`;
    }

    const prioBadge = r.priority === 'URGENT' ? '<span style="color:#EF4444;font-weight:600;">🔥 URGENT</span>'
                    : r.priority === 'HIGH'   ? '<span style="color:#F59E0B;font-weight:600;">⚡ HIGH</span>'
                    : r.priority === 'LOW'    ? '<span style="color:#94A3B8;">Low</span>'
                    : '<span style="color:#93C5FD;">Normal</span>';

    let aksi = '';
    if (r.status === 'PENDING_GA') {
      aksi = `<button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="openGaPRDetail('${r.request_id}')" title="Detail"><i class="fas fa-eye"></i></button>
              <button class="btn-warning btn-sm" style="margin-right:4px;" onclick="gaPRReview('${r.request_id}')" title="Review GA"><i class="fas fa-tasks"></i> Review</button>
              <button class="btn-danger" onclick="rejectGaPR('${r.request_id}')"><i class="fas fa-times"></i></button>`;
    } else if (r.status === 'PENDING_PIMPINAN') {
      aksi = `<button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="openGaPRDetail('${r.request_id}')" title="Detail"><i class="fas fa-eye"></i></button>
              <button class="btn-success btn-sm" style="margin-right:4px;" onclick="pimpinanApproveGaPR('${r.request_id}')" title="Approve Pimpinan"><i class="fas fa-check"></i> Approve</button>
              <button class="btn-danger" onclick="rejectGaPR('${r.request_id}')"><i class="fas fa-times"></i></button>`;
    } else if (r.status === 'APPROVED') {
      aksi = `<button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="openGaPRDetail('${r.request_id}')" title="Detail"><i class="fas fa-eye"></i></button>
              <button class="btn-warning btn-sm" onclick="kirimKePurchasing('${r.request_id}')" title="Kirim Ulang ke Purchasing"><i class="fas fa-paper-plane"></i> Kirim Ulang</button>`;
    }
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no)}</strong></td>
      <td>${fmtDate(r.request_date)}</td>
      <td>${escapeHtml(r.requester_division || '-')}</td>
      <td>${escapeHtml(r.requester_name || '-')}</td>
      <td>${escapeHtml(r.item_name)}<br><small style="color:#94A3B8;">${escapeHtml(r.category || '')}</small></td>
      <td>${r.qty} ${escapeHtml(r.unit || '')}</td>
      <td>${formatRupiah(r.total_estimate)}</td>
      <td>${prioBadge}</td>
      <td>${badge}</td>
      <td style="white-space:nowrap;">${aksi}</td>
    </tr>`;
  }).join('');
}

async function gaPRReview(id) {
  const r = cacheGaPR.find(x => x.request_id === id); if (!r) return;
  const hasStock = confirm(`Request ${r.request_no}: ${r.item_name}\n\nApakah barang TERSEDIA di stok GA?\n\n• OK → ACC dari stok\n• Cancel → Perlu beli (lanjut ACC pimpinan)`);
  if (hasStock) {
    const stockQty = prompt(`Berapa qty stok yang tersedia di GA?`, r.qty);
    if (stockQty === null) return;
    const notes = prompt('Catatan GA (opsional):', '');
    if (notes === null) return;
    showLoading(true);
    try {
      const { error } = await _supabase.from('ga_purchase_requests').update({
        status: 'APPROVED_STOCK', stock_available: true,
        stock_qty: parseFloat(stockQty) || r.qty, stock_notes: notes || null,
        ga_review_notes: 'ACC langsung dari stok GA', ga_reviewed_by: 'GA',
        ga_reviewed_at: new Date().toISOString(),
        pimpinan_name: 'AUTO-ACC (Stok GA)', pimpinan_approved_at: new Date().toISOString(),
        pimpinan_notes: 'Stok tersedia di GA — tidak perlu approve pimpinan',
        updated_at: new Date().toISOString()
      }).eq('request_id', id);
      if (error) throw error;
      showMessage(`✅ Request ${r.request_no} di-ACC dari stok GA.`, true);
      await fetchGaPR(); renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory(); updateGaPRBadge();
      updateGaGudangBadge();
    } catch (e) { alert('Gagal: ' + e.message); }
    finally { showLoading(false); }
  } else {
    const notes = prompt('Catatan untuk Pimpinan (opsional):', '');
    if (notes === null) return;
    showLoading(true);
    try {
      const { error } = await _supabase.from('ga_purchase_requests').update({
        status: 'PENDING_PIMPINAN', stock_available: false,
        ga_review_notes: notes || 'Perlu pembelian baru', ga_reviewed_by: 'GA',
        ga_reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq('request_id', id);
      if (error) throw error;
      showMessage(`✅ Request ${r.request_no} diteruskan ke Pimpinan.`, true);
      await fetchGaPR(); renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory(); updateGaPRBadge();
    } catch (e) { alert('Gagal: ' + e.message); }
    finally { showLoading(false); }
  }
}

async function pimpinanApproveGaPR(id) {
  const r = cacheGaPR.find(x => x.request_id === id); if (!r) return;
  const pimpinan = prompt('Nama Pimpinan yang meng-ACC:', '') || 'Pimpinan';
  const notes = prompt('Catatan Pimpinan (opsional):', '') || '';
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').update({
      status: 'APPROVED',
      pimpinan_name: pimpinan, pimpinan_approved_at: new Date().toISOString(), pimpinan_notes: notes,
      sent_to_purchasing_at: new Date().toISOString(), sent_to_purchasing_by: 'AUTO (ACC Pimpinan)',
      updated_at: new Date().toISOString()
    }).eq('request_id', id);
    if (error) throw error;
    showMessage(`✅ Request ${r.request_no} di-ACC oleh ${pimpinan}. Otomatis terkirim ke Purchasing.`, true);
    await fetchGaPR(); renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory(); updateGaPRBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

async function rejectGaPR(id) {
  const r = cacheGaPR.find(x => x.request_id === id); if (!r) return;
  const reason = prompt('Alasan reject:');
  if (reason === null) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').update({
      status: 'REJECTED', ga_review_notes: reason || 'Tidak ada alasan',
      ga_reviewed_by: 'GA', ga_reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq('request_id', id);
    if (error) throw error;
    showMessage('Request ditolak.', true);
    await fetchGaPR(); renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory(); updateGaPRBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderGaPRHistory() {
  const tbody = document.getElementById('tableBodyGaPRHistory'); if (!tbody) return;
  const fStatus = document.getElementById('gaPRFilterStatus')?.value || '';
  const fDiv = document.getElementById('gaPRFilterDiv')?.value || '';
  const q = (document.getElementById('gaPRSearchBox')?.value || '').toLowerCase().trim();

  let list = cacheGaPR;
  if (fStatus) list = list.filter(r => r.status === fStatus);
  if (fDiv)    list = list.filter(r => r.requester_division === fDiv);
  if (q) list = list.filter(r =>
    String(r.request_no || '').toLowerCase().includes(q) ||
    String(r.item_name || '').toLowerCase().includes(q) ||
    String(r.requester_name || '').toLowerCase().includes(q) ||
    String(r.po_number || '').toLowerCase().includes(q)
  );

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada data sesuai filter.</td></tr>`; return; }

  const badges = {
    PENDING_GA: '<span style="color:#F59E0B;font-weight:600;">⏳ Menunggu GA</span>',
    PENDING_PIMPINAN: '<span style="color:#8B5CF6;font-weight:600;">⏳ Menunggu Pimpinan</span>',
    APPROVED: '<span style="color:#10B981;font-weight:600;">✅ Approved (Beli)</span>',
    APPROVED_STOCK: '<span style="color:#6EE7B7;font-weight:600;">✅ Approved dari Stok</span>',
    PURCHASED: r => {
      const info = r.po_number ? `<br><small style="color:#FCD34D;font-size:0.65rem;">📦 ${escapeHtml(r.po_number)}${r.purchased_at ? ' · ' + fmtDate(r.purchased_at) : ''}</small>` : '';
      return `<span style="color:#93C5FD;font-weight:600;">📦 Dibeli</span>${info}`;
    },
    RECEIVED: r => {
      const info = r.po_number ? `<br><small style="color:#10B981;font-size:0.65rem;">🎁 ${escapeHtml(r.po_number)}${r.received_at ? ' · ' + fmtDate(r.received_at) : ''}</small>` : '';
      return `<span style="color:#10B981;font-weight:600;">🎁 Diterima</span>${info}`;
    },
    REJECTED: '<span style="color:#EF4444;font-weight:600;">❌ Ditolak</span>',
    CANCELLED: '<span style="color:#94A3B8;font-weight:600;">🚫 Batal</span>'
  };
  tbody.innerHTML = list.map(r => {
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no)}</strong></td>
      <td>${fmtDate(r.request_date)}</td>
      <td>${escapeHtml(r.requester_division || '-')}</td>
      <td>${escapeHtml(r.requester_name || '-')}</td>
      <td>${escapeHtml(r.item_name)}<br><small style="color:#94A3B8;">${escapeHtml(r.category || '')}</small></td>
      <td>${r.qty} ${escapeHtml(r.unit || '')}</td>
      <td>${formatRupiah(r.total_estimate)}</td>
      <td>${renderBadge(badges[r.status], r)}</td>
      <td><button class="btn-secondary btn-sm" onclick="openGaPRDetail('${r.request_id}')"><i class="fas fa-eye"></i></button></td>
    </tr>`;
  }).join('');
}

function openGaPRDetail(id) {
  const r = cacheGaPR.find(x => x.request_id === id); if (!r) return;
  const html = `
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:0.85rem;">
        <div><strong style="color:#94A3B8;">No. Request:</strong><br>${escapeHtml(r.request_no)}</div>
        <div><strong style="color:#94A3B8;">Tanggal:</strong><br>${fmtDate(r.request_date)}</div>
        <div><strong style="color:#94A3B8;">Divisi:</strong><br>${escapeHtml(r.requester_division || '-')}</div>
        <div><strong style="color:#94A3B8;">Pemohon:</strong><br>${escapeHtml(r.requester_name || '-')}</div>
        <div><strong style="color:#94A3B8;">Kategori:</strong><br>${escapeHtml(r.category || '-')}</div>
        <div><strong style="color:#94A3B8;">Prioritas:</strong><br>${escapeHtml(r.priority || '-')}</div>
      </div>
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <strong style="color:#94A3B8;">Item:</strong> ${escapeHtml(r.item_name)}<br>
      <strong style="color:#94A3B8;">Spesifikasi:</strong> ${escapeHtml(r.specification || '-')}<br>
      <strong style="color:#94A3B8;">Qty:</strong> ${r.qty} ${escapeHtml(r.unit || '')}<br>
      <strong style="color:#94A3B8;">Estimasi Harga:</strong> ${formatRupiah(r.estimated_price)}<br>
      <strong style="color:#94A3B8;">Total Estimasi:</strong> <span style="color:#6EE7B7; font-weight:bold;">${formatRupiah(r.total_estimate)}</span><br>
      <strong style="color:#94A3B8;">Alasan:</strong> ${escapeHtml(r.reason || '-')}
      ${r.purchase_link ? `<br><strong style="color:#94A3B8;">Link Pembelian:</strong> <a href="${escapeHtml(r.purchase_link)}" target="_blank" style="color:#6EE7B7;">${escapeHtml(r.purchase_link)}</a>` : ''}
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px; margin-bottom:1rem;">
      <strong style="color:#93C5FD; font-size:0.9rem;">📋 Timeline</strong>
      <div style="margin-top:10px; font-size:0.8rem; line-height:1.8;">
        <div>1️⃣ <strong>Request diajukan:</strong> ${fmtDate(r.request_date)}</div>
        ${r.ga_reviewed_at ? `<div>2️⃣ <strong>Review GA:</strong> ${fmtDate(r.ga_reviewed_at)} ${r.ga_reviewed_by ? 'oleh ' + escapeHtml(r.ga_reviewed_by) : ''}</div>` : ''}
        ${r.pimpinan_approved_at ? `<div>3️⃣ <strong>ACC Pimpinan:</strong> ${fmtDate(r.pimpinan_approved_at)} ${r.pimpinan_name ? 'oleh ' + escapeHtml(r.pimpinan_name) : ''}</div>` : ''}
        ${r.sent_to_purchasing_at ? `<div>4️⃣ <strong>Dikirim ke Purchasing:</strong> ${fmtDate(r.sent_to_purchasing_at)} ${r.sent_to_purchasing_by ? 'oleh ' + escapeHtml(r.sent_to_purchasing_by) : ''}</div>` : ''}
        ${r.po_number ? `<div>5️⃣ <strong>PO dibuat:</strong> ${escapeHtml(r.po_number)} ${r.purchased_at ? '· ' + fmtDate(r.purchased_at) : ''}</div>` : ''}
        ${r.received_at ? `<div>6️⃣ <strong>Barang diterima:</strong> ${fmtDate(r.received_at)}</div>` : ''}
        ${r.delivered_at ? `<div>7️⃣ <strong>Diserahkan ke divisi:</strong> ${fmtDate(r.delivered_at)} ${r.delivered_by ? 'oleh ' + escapeHtml(r.delivered_by) : ''}</div>` : ''}
      </div>
    </div>
    <div style="background:rgba(15,23,42,0.7); padding:1rem; border-radius:10px;">
      <strong style="color:#94A3B8;">Status:</strong> ${escapeHtml(r.status)}
      ${r.po_number ? `<br><strong style="color:#94A3B8;">No. PO:</strong> <span style="color:#FCD34D; font-weight:bold;">${escapeHtml(r.po_number)}</span>` : ''}
      ${r.ga_review_notes ? `<br><strong style="color:#94A3B8;">Catatan GA:</strong> ${escapeHtml(r.ga_review_notes)}` : ''}
      ${r.pimpinan_notes ? `<br><strong style="color:#94A3B8;">Catatan Pimpinan:</strong> ${escapeHtml(r.pimpinan_notes)}` : ''}
      ${r.delivery_status && r.delivery_status !== 'PENDING' ? `<hr style="border-color:#334155; margin:8px 0;"><strong style="color:#94A3B8;">Penerimaan:</strong> ${escapeHtml(r.delivery_status)} (${escapeHtml(r.delivery_type || '-')})<br>${r.delivered_by ? `Diserahkan oleh: ${escapeHtml(r.delivered_by)} · ${fmtDateTime(r.delivered_at)}<br>` : ''}${r.delivery_notes ? `Catatan: ${escapeHtml(r.delivery_notes)}<br>` : ''}` : ''}
    </div>`;
  document.getElementById('gaPRDetailContent').innerHTML = html;
  document.getElementById('gaPRDetailModal').style.display = 'flex';
}

function closeGaPRDetailModal() { document.getElementById('gaPRDetailModal').style.display = 'none'; }

function renderGaPRReport() {
  const tbody = document.getElementById('tableBodyGaPRReport'); if (!tbody) return;
  const month = document.getElementById('gaPRReportMonth')?.value;
  if (!month) { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Pilih bulan</td></tr>`; return; }
  const list = cacheGaPR.filter(r => toDateStr(r.request_date).startsWith(month));

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaPRRepTotal',    list.length);
  setTxt('gaPRRepApproved', list.filter(r => ['APPROVED','APPROVED_STOCK','PURCHASED','RECEIVED'].includes(r.status)).length);
  setTxt('gaPRRepRejected', list.filter(r => r.status === 'REJECTED').length);
  setTxt('gaPRRepCost', formatRupiah(list.reduce((s,r)=>s+(parseFloat(r.total_estimate)||0),0)));

  const byDiv = {};
  list.forEach(r => {
    const d = r.requester_division || 'LAINNYA';
    if (!byDiv[d]) byDiv[d] = { total:0, approved:0, rejected:0, cost:0 };
    byDiv[d].total++;
    if (['APPROVED','APPROVED_STOCK','PURCHASED','RECEIVED'].includes(r.status)) byDiv[d].approved++;
    if (r.status === 'REJECTED') byDiv[d].rejected++;
    byDiv[d].cost += parseFloat(r.total_estimate) || 0;
  });
  const rows = Object.keys(byDiv).sort();
  if (!rows.length) { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">Tidak ada data</td></tr>`; return; }
  tbody.innerHTML = rows.map(d => {
    const x = byDiv[d];
    return `<tr>
      <td><strong style="color:#93C5FD;">${escapeHtml(d)}</strong></td>
      <td>${x.total}</td>
      <td style="color:#10B981;">${x.approved}</td>
      <td style="color:#EF4444;">${x.rejected}</td>
      <td style="color:#FCD34D;">${formatRupiah(x.cost)}</td>
    </tr>`;
  }).join('');
}

function exportGaPRReport() {
  const month = document.getElementById('gaPRReportMonth')?.value;
  if (!month) { alert('Pilih bulan'); return; }
  const list = cacheGaPR.filter(r => toDateStr(r.request_date).startsWith(month));
  if (!list.length) { alert('Tidak ada data'); return; }
  const rows = list.map(r => ({
    No_Req: r.request_no, Tanggal: r.request_date, Divisi: r.requester_division,
    Pemohon: r.requester_name, Kategori: r.category, Item: r.item_name,
    Qty: r.qty, Satuan: r.unit, Est_Harga: r.estimated_price, Total_Est: r.total_estimate,
    Link_Pembelian: r.purchase_link || '', PO_Number: r.po_number || '',
    Status: r.status, Prioritas: r.priority,
    Delivery_Status: r.delivery_status || '', Delivery_Type: r.delivery_type || '',
    Delivery_Qty: r.delivery_qty || '', Delivery_Amount: r.delivery_amount || '',
    Delivered_By: r.delivered_by || '', Delivered_At: r.delivered_at || '',
    Received_At: r.received_at || ''
  }));
  downloadCSV(rows, `Laporan_Request_Pembelian_${month}.csv`);
}

// ================================================================
// GA: GUDANG GA
// ================================================================
function switchGaGudangSub(sub) {
  currentGaGudangSub = sub;
  ['katalog','masuk','pemakaian','jasa','laporan'].forEach(s => {
    const btn = document.getElementById('btnGaGud' + s.charAt(0).toUpperCase() + s.slice(1));
    if (btn) btn.classList.remove('active');
  });
  const map = { katalog:'btnGaGudKatalog', masuk:'btnGaGudMasuk', pemakaian:'btnGaGudPemakaian', jasa:'btnGaGudJasa', laporan:'btnGaGudLaporan' };
  const btn = document.getElementById(map[sub]);
  if (btn) btn.classList.add('active');

  const mapPanel = { katalog:'gaGudSubKatalog', masuk:'gaGudSubMasuk', pemakaian:'gaGudSubPemakaian', jasa:'gaGudSubJasa', laporan:'gaGudSubLaporan' };
  Object.keys(mapPanel).forEach(k => {
    const el = document.getElementById(mapPanel[k]);
    if (el) el.style.display = (k === sub) ? 'block' : 'none';
  });

  const today = new Date().toISOString().slice(0,10);
  const dMasuk = document.getElementById('gaGudMasukDate'); if (dMasuk && !dMasuk.value) dMasuk.value = today;
  const dPakai = document.getElementById('gaGudPakaiDate'); if (dPakai && !dPakai.value) dPakai.value = today;
  const repMonth = document.getElementById('gaGudReportMonth');
  if (repMonth && !repMonth.value) {
    const t = new Date();
    repMonth.value = `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`;
  }
  loadGaGudang();
}

async function loadGaGudang() {
  showLoading(true);
  try {
    await Promise.all([fetchGaCatalog(), fetchGaBatches(), fetchGaMovements(), fetchGaPR(), fetchEmployees()]);
    populateGaGudangDropdowns();
    renderGaGudangKatalog();
    renderGaGudangMasukHistory();
    renderGaGudangPemakaianHistory();
    renderGaGudangJasa();
    renderGaGudangReport();
    updateGaGudangBadge();
  } finally { showLoading(false); }
}

function populateGaGudangDropdowns() {
  const opts = '<option value="">-- Pilih Item --</option>' + cacheGaCatalog.map(a =>
    `<option value="${escapeHtml(a.item_code)}">${escapeHtml(a.item_code)} - ${escapeHtml(a.item_name)}</option>`
  ).join('');
  ['gaGudMasukItem', 'gaGudPakaiItem'].forEach(id => {
    const el = document.getElementById(id); if (el) el.innerHTML = opts;
  });
}

function updateGaGudangBadge() {
  const cnt = cacheGaPR.filter(r =>
    String(r.category || '').toUpperCase() === 'JASA' &&
    ['APPROVED','PURCHASED','RECEIVED'].includes(r.status) &&
    (r.delivery_status === 'PENDING' || !r.delivery_status)
  ).length;
  const b1 = document.getElementById('badgeGaGudJasa');
  if (b1) { b1.textContent = cnt; b1.style.display = cnt > 0 ? 'inline-block' : 'none'; }
  const b2 = document.getElementById('badgeSidebarGaGudang');
  if (b2) { b2.textContent = cnt; b2.style.display = cnt > 0 ? 'inline-block' : 'none'; }
}

async function saveGaItem() {
  const code = document.getElementById('gaGudItemCode').value.trim();
  const name = document.getElementById('gaGudItemName').value.trim();
  if (!code || !name) { alert('Kode & nama item wajib!'); return; }
  const editId = document.getElementById('gaGudItemEditId').value;
  const payload = {
    item_code: code, item_name: name,
    category: document.getElementById('gaGudItemCategory').value || null,
    unit: document.getElementById('gaGudItemUnit').value || 'Pcs',
    min_stock: parseFloat(document.getElementById('gaGudItemMinStock').value) || 5,
    notes: document.getElementById('gaGudItemNotes').value || null,
    updated_at: new Date().toISOString()
  };
  showLoading(true);
  try {
    if (editId) {
      const { error } = await _supabase.from('ga_warehouse_catalog').update(payload).eq('item_id', editId);
      if (error) throw error;
      showMessage('✅ Item diupdate.', true);
    } else {
      payload.stock = 0; payload.last_price = 0; payload.avg_price = 0;
      const { error } = await _supabase.from('ga_warehouse_catalog').insert(payload);
      if (error) throw error;
      showMessage('✅ Item ditambahkan.', true);
    }
    resetGaItemForm(); await fetchGaCatalog(); populateGaGudangDropdowns(); renderGaGudangKatalog();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function editGaItem(id) {
  const a = cacheGaCatalog.find(x => x.item_id === id); if (!a) return;
  const set = (i, v) => { const el = document.getElementById(i); if (el) el.value = v; };
  set('gaGudItemEditId', a.item_id); set('gaGudItemCode', a.item_code); set('gaGudItemName', a.item_name);
  set('gaGudItemCategory', a.category); set('gaGudItemUnit', a.unit);
  set('gaGudItemMinStock', a.min_stock); set('gaGudItemNotes', a.notes);
  document.getElementById('gaGudItemFormTitle').textContent = 'Edit Item';
  document.getElementById('gaGudItemSaveText').textContent = 'Update';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function deleteGaItem(id) {
  if (!confirm('Hapus item ini? Semua batch terkait juga akan dihapus.')) return;
  const a = cacheGaCatalog.find(x => x.item_id === id); if (!a) return;
  showLoading(true);
  try {
    await _supabase.from('ga_warehouse_batches').delete().eq('item_code', a.item_code);
    await _supabase.from('ga_warehouse_movements').delete().eq('item_code', a.item_code);
    const { error } = await _supabase.from('ga_warehouse_catalog').delete().eq('item_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchGaCatalog(); await fetchGaBatches(); await fetchGaMovements();
    populateGaGudangDropdowns(); renderGaGudangKatalog();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetGaItemForm() {
  ['gaGudItemEditId','gaGudItemCode','gaGudItemName','gaGudItemUnit','gaGudItemNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('gaGudItemCategory').value = '';
  document.getElementById('gaGudItemMinStock').value = '5';
  document.getElementById('gaGudItemFormTitle').textContent = 'Tambah Item Baru';
  document.getElementById('gaGudItemSaveText').textContent = 'Simpan Item';
}

function renderGaGudangKatalog() {
  const tbody = document.getElementById('tableBodyGaGudangKatalog'); if (!tbody) return;
  const fCat = document.getElementById('gaGudFilterCategory')?.value || '';
  const q = (document.getElementById('gaGudSearchBox')?.value || '').toLowerCase().trim();

  let list = cacheGaCatalog;
  if (fCat) list = list.filter(a => a.category === fCat);
  if (q) list = list.filter(a => String(a.item_code || '').toLowerCase().includes(q) || String(a.item_name || '').toLowerCase().includes(q));

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaGudStatTotal', cacheGaCatalog.length);
  setTxt('gaGudStatReorder', cacheGaCatalog.filter(a => (parseFloat(a.stock)||0) <= (parseFloat(a.min_stock)||5)).length);
  const totalValue = cacheGaCatalog.reduce((s, a) => s + ((parseFloat(a.stock)||0) * (parseFloat(a.avg_price)||0)), 0);
  setTxt('gaGudStatValue', formatRupiah(totalValue));

  if (!list.length) { tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">Belum ada item.</td></tr>`; return; }
  tbody.innerHTML = list.map(a => {
    const stock = parseFloat(a.stock) || 0;
    const minStk = parseFloat(a.min_stock) || 5;
    const avg = parseFloat(a.avg_price) || 0;
    const last = parseFloat(a.last_price) || 0;
    const value = stock * avg;
    const low = stock <= minStk;
    const statusBadge = low ? `<span style="color:#EF4444;font-weight:600;">⚠️ REORDER</span>` : `<span style="color:#10B981;">✅ OK</span>`;
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(a.item_code)}</strong></td>
      <td>${escapeHtml(a.item_name)}</td>
      <td>${escapeHtml(a.category || '-')}</td>
      <td>${escapeHtml(a.unit || '-')}</td>
      <td style="color:${low ? '#FCA5A5' : '#6EE7B7'};font-weight:bold;">${stock}</td>
      <td>${minStk}</td>
      <td>${formatRupiah(last)}</td>
      <td>${formatRupiah(avg)}</td>
      <td style="color:#FCD34D;font-weight:bold;">${formatRupiah(value)}</td>
      <td>${statusBadge}</td>
      <td>
        <button class="btn-secondary btn-sm" style="margin-right:4px;" onclick="editGaItem('${a.item_id}')"><i class="fas fa-edit"></i></button>
        <button class="btn-danger" onclick="deleteGaItem('${a.item_id}')"><i class="fas fa-trash"></i></button>
      </td>
    </tr>`;
  }).join('');
}

function calcGaGudMasukTotal() {
  const qty = parseFloat(document.getElementById('gaGudMasukQty').value) || 0;
  const price = parseFloat(document.getElementById('gaGudMasukPrice').value) || 0;
  const el = document.getElementById('gaGudMasukTotal');
  if (el) el.value = Math.round(qty * price);
}

async function saveGaBarangMasuk() {
  const code = document.getElementById('gaGudMasukItem').value;
  const qty = parseFloat(document.getElementById('gaGudMasukQty').value) || 0;
  const price = parseFloat(document.getElementById('gaGudMasukPrice').value) || 0;
  if (!code) { alert('Pilih item!'); return; }
  if (qty <= 0) { alert('Qty harus > 0!'); return; }
  if (price <= 0) { alert('Harga satuan harus > 0!'); return; }

  const item = cacheGaCatalog.find(x => x.item_code === code);
  if (!item) { alert('Item tidak ditemukan!'); return; }

  const date = document.getElementById('gaGudMasukDate').value || new Date().toISOString().slice(0,10);
  const supplier = document.getElementById('gaGudMasukSupplier').value || null;
  const ref = document.getElementById('gaGudMasukRef').value || null;
  const notes = document.getElementById('gaGudMasukNotes').value || null;

  showLoading(true);
  try {
    const totalValue = qty * price;
    const movementNo = 'IN-GA-' + Date.now().toString().slice(-6);

    const { data: batchIns, error: e1 } = await _supabase.from('ga_warehouse_batches').insert({
      item_code: code, qty_in: qty, qty_remaining: qty,
      unit_price: price, supplier, reference_no: ref,
      received_date: date, notes
    }).select().single();
    if (e1) throw e1;

    const { error: e2 } = await _supabase.from('ga_warehouse_movements').insert({
      movement_no: movementNo, item_code: code, item_name: item.item_name,
      movement_type: 'IN', qty, unit: item.unit,
      unit_price: price, total_value: totalValue,
      supplier, reference_no: ref, movement_date: date, notes,
      created_by: currentSession.full_name || 'GA'
    });
    if (e2) throw e2;

    const newStock = (parseFloat(item.stock) || 0) + qty;
    const allBatches = cacheGaBatches.filter(b => b.item_code === code).concat([{ qty_remaining: qty, unit_price: price }]);
    const totalQtyB = allBatches.reduce((s, b) => s + (parseFloat(b.qty_remaining) || 0), 0);
    const totalValB = allBatches.reduce((s, b) => s + ((parseFloat(b.qty_remaining) || 0) * (parseFloat(b.unit_price) || 0)), 0);
    const newAvg = totalQtyB > 0 ? totalValB / totalQtyB : price;

    const { error: e3 } = await _supabase.from('ga_warehouse_catalog').update({
      stock: newStock, last_price: price, avg_price: newAvg,
      updated_at: new Date().toISOString()
    }).eq('item_id', item.item_id);
    if (e3) throw e3;

    showMessage(`✅ ${qty} ${item.unit} ${item.item_name} masuk ke gudang.`, true);
    resetGaGudMasukForm();
    await fetchGaCatalog(); await fetchGaBatches(); await fetchGaMovements();
    populateGaGudangDropdowns();
    renderGaGudangKatalog(); renderGaGudangMasukHistory();
    updateGaGudangBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetGaGudMasukForm() {
  ['gaGudMasukItem','gaGudMasukSupplier','gaGudMasukRef','gaGudMasukNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('gaGudMasukQty').value = '1';
  document.getElementById('gaGudMasukPrice').value = '0';
  document.getElementById('gaGudMasukTotal').value = '0';
  document.getElementById('gaGudMasukDate').value = new Date().toISOString().slice(0,10);
}

function renderGaGudangMasukHistory() {
  const tbody = document.getElementById('tableBodyGaGudangMasuk'); if (!tbody) return;
  const list = cacheGaMovements.filter(m => m.movement_type === 'IN').slice(0, 100);
  if (!list.length) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada riwayat.</td></tr>`; return; }
  tbody.innerHTML = list.map(m => `
    <tr>
      <td>${fmtDate(m.movement_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(m.item_code)}</strong></td>
      <td>${escapeHtml(m.item_name || '-')}</td>
      <td style="color:#10B981;font-weight:bold;">+${m.qty} ${escapeHtml(m.unit || '')}</td>
      <td>${formatRupiah(m.unit_price)}</td>
      <td style="color:#6EE7B7;font-weight:bold;">${formatRupiah(m.total_value)}</td>
      <td>${escapeHtml(m.supplier || '-')}</td>
      <td>${escapeHtml(m.reference_no || '-')}</td>
      <td><button class="btn-danger btn-sm" onclick="deleteGaMovement('${m.movement_id}', true)"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

function onGaGudPakaiItemChange() {
  const code = document.getElementById('gaGudPakaiItem').value;
  const item = cacheGaCatalog.find(x => x.item_code === code);
  const el = document.getElementById('gaGudPakaiStock');
  if (el) el.value = item ? `${item.stock} ${item.unit || ''}` : '-';
}

async function saveGaPemakaian() {
  const code = document.getElementById('gaGudPakaiItem').value;
  const qty = parseFloat(document.getElementById('gaGudPakaiQty').value) || 0;
  const division = document.getElementById('gaGudPakaiDivision').value;
  const recipient = document.getElementById('gaGudPakaiRecipient').value.trim();
  const date = document.getElementById('gaGudPakaiDate').value || new Date().toISOString().slice(0,10);
  const notes = document.getElementById('gaGudPakaiNotes').value.trim();

  if (!code) { alert('Pilih item!'); return; }
  if (qty <= 0) { alert('Qty harus > 0!'); return; }
  if (!division) { alert('Pilih divisi penerima!'); return; }

  const item = cacheGaCatalog.find(x => x.item_code === code);
  if (!item) { alert('Item tidak ditemukan!'); return; }
  if (qty > (parseFloat(item.stock) || 0)) { alert(`Stok tidak cukup! Tersedia: ${item.stock}`); return; }

  const batches = cacheGaBatches
    .filter(b => b.item_code === code && (parseFloat(b.qty_remaining) || 0) > 0)
    .sort((a, b) => new Date(a.received_date) - new Date(b.received_date));

  let remaining = qty;
  const breakdown = [];
  let totalValue = 0;

  for (const batch of batches) {
    if (remaining <= 0) break;
    const available = parseFloat(batch.qty_remaining) || 0;
    const take = Math.min(remaining, available);
    breakdown.push({ batch_id: batch.batch_id, qty: take, unit_price: parseFloat(batch.unit_price) || 0 });
    totalValue += take * (parseFloat(batch.unit_price) || 0);
    remaining -= take;
  }

  if (remaining > 0) { alert(`Stok FIFO tidak cukup! Sisa belum terpenuhi: ${remaining}`); return; }

  showLoading(true);
  try {
    for (const b of breakdown) {
      const batch = cacheGaBatches.find(x => x.batch_id === b.batch_id);
      const newQty = (parseFloat(batch.qty_remaining) || 0) - b.qty;
      const { error } = await _supabase.from('ga_warehouse_batches').update({ qty_remaining: newQty }).eq('batch_id', b.batch_id);
      if (error) throw error;
    }

    const movementNo = 'OUT-GA-' + Date.now().toString().slice(-6);
    const avgPrice = qty > 0 ? totalValue / qty : 0;
    const { error: e2 } = await _supabase.from('ga_warehouse_movements').insert({
      movement_no: movementNo, item_code: code, item_name: item.item_name,
      movement_type: 'OUT', qty, unit: item.unit,
      unit_price: avgPrice, total_value: totalValue,
      batch_breakdown: breakdown,
      division_recipient: division, recipient_name: recipient || null,
      movement_date: date, notes,
      created_by: currentSession.full_name || 'GA'
    });
    if (e2) throw e2;

    const newStock = (parseFloat(item.stock) || 0) - qty;
    const { error: e3 } = await _supabase.from('ga_warehouse_catalog').update({
      stock: newStock, updated_at: new Date().toISOString()
    }).eq('item_id', item.item_id);
    if (e3) throw e3;

    showMessage(`✅ ${qty} ${item.unit} ${item.item_name} dikeluarkan. Nilai FIFO: ${formatRupiah(totalValue)}`, true);
    resetGaGudPakaiForm();
    await fetchGaCatalog(); await fetchGaBatches(); await fetchGaMovements();
    populateGaGudangDropdowns();
    renderGaGudangKatalog(); renderGaGudangPemakaianHistory();
    updateGaGudangBadge();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function resetGaGudPakaiForm() {
  ['gaGudPakaiItem','gaGudPakaiStock','gaGudPakaiDivision','gaGudPakaiRecipient','gaGudPakaiNotes'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
  document.getElementById('gaGudPakaiQty').value = '1';
  document.getElementById('gaGudPakaiDate').value = new Date().toISOString().slice(0,10);
}

function renderGaGudangPemakaianHistory() {
  const tbody = document.getElementById('tableBodyGaGudangPemakaian'); if (!tbody) return;
  const list = cacheGaMovements.filter(m => m.movement_type === 'OUT').slice(0, 100);
  if (!list.length) { tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">Belum ada riwayat.</td></tr>`; return; }
  tbody.innerHTML = list.map(m => `
    <tr>
      <td>${fmtDate(m.movement_date)}</td>
      <td><strong style="color:#FCD34D;">${escapeHtml(m.item_code)}</strong></td>
      <td>${escapeHtml(m.item_name || '-')}</td>
      <td style="color:#EF4444;font-weight:bold;">-${m.qty} ${escapeHtml(m.unit || '')}</td>
      <td style="color:#FCD34D;font-weight:bold;">${formatRupiah(m.total_value)}</td>
      <td>${escapeHtml(m.division_recipient || '-')}</td>
      <td>${escapeHtml(m.recipient_name || '-')}</td>
      <td style="max-width:180px;white-space:normal;">${escapeHtml(m.notes || '-')}</td>
      <td><button class="btn-danger btn-sm" onclick="deleteGaMovement('${m.movement_id}', false)"><i class="fas fa-trash"></i></button></td>
    </tr>`).join('');
}

async function deleteGaMovement(id, isIn) {
  if (!confirm(`Hapus transaksi ${isIn ? 'masuk' : 'keluar'} ini? Stok akan dikembalikan.`)) return;
  const mov = cacheGaMovements.find(m => m.movement_id === id); if (!mov) return;
  showLoading(true);
  try {
    const item = cacheGaCatalog.find(x => x.item_code === mov.item_code);
    if (item) {
      const delta = isIn ? -mov.qty : mov.qty;
      const newStock = (parseFloat(item.stock) || 0) + delta;
      await _supabase.from('ga_warehouse_catalog').update({ stock: newStock }).eq('item_id', item.item_id);
    }
    if (isIn) {
      const { data: matching } = await _supabase
        .from('ga_warehouse_batches').select('batch_id')
        .eq('item_code', mov.item_code).eq('qty_in', mov.qty)
        .eq('unit_price', mov.unit_price).eq('received_date', mov.movement_date).limit(1);
      if (matching && matching.length > 0) {
        await _supabase.from('ga_warehouse_batches').delete().eq('batch_id', matching[0].batch_id);
      }
    } else if (mov.batch_breakdown && Array.isArray(mov.batch_breakdown)) {
      for (const b of mov.batch_breakdown) {
        const batch = cacheGaBatches.find(x => x.batch_id === b.batch_id);
        if (batch) {
          const newQty = (parseFloat(batch.qty_remaining) || 0) + b.qty;
          await _supabase.from('ga_warehouse_batches').update({ qty_remaining: newQty }).eq('batch_id', b.batch_id);
        }
      }
    }
    await _supabase.from('ga_warehouse_movements').delete().eq('movement_id', id);
    showMessage('Terhapus & stok di-restore.', true);
    await fetchGaCatalog(); await fetchGaBatches(); await fetchGaMovements();
    populateGaGudangDropdowns();
    renderGaGudangKatalog(); renderGaGudangMasukHistory(); renderGaGudangPemakaianHistory();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderGaGudangJasa() {
  const tbody = document.getElementById('tableBodyGaGudangJasa'); if (!tbody) return;
  const list = cacheGaPR.filter(r =>
    String(r.category || '').toUpperCase() === 'JASA' &&
    ['APPROVED','APPROVED_STOCK','PURCHASED','RECEIVED'].includes(r.status)
  );
  const pending = list.filter(r => r.delivery_status === 'PENDING' || !r.delivery_status);
  const done = list.filter(r => r.delivery_status === 'DELIVERED' || r.delivery_status === 'COMPLETED');

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaGudJasaStatAntri', pending.length);
  setTxt('gaGudJasaStatDone', done.length);
  const totalBiaya = done.reduce((s, r) => s + (parseFloat(r.delivery_amount) || parseFloat(r.total_estimate) || 0), 0);
  setTxt('gaGudJasaStatTotal', formatRupiah(totalBiaya));

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">Belum ada jasa. Buat request via Permintaan Pembelian dengan kategori JASA.</td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(r => {
    const isDone = r.delivery_status === 'DELIVERED' || r.delivery_status === 'COMPLETED';
    const prBadge = `<span style="color:#93C5FD;">${escapeHtml(r.status)}</span>`;
    const amountShown = isDone && r.delivery_amount ? formatRupiah(r.delivery_amount) : formatRupiah(r.total_estimate || 0);
    const aksi = isDone
      ? `<button class="btn-secondary btn-sm" onclick="openGaPRDetail('${r.request_id}')"><i class="fas fa-eye"></i></button>`
      : `<button class="btn-success btn-sm" onclick="openGaJasaDelivModal('${r.request_id}')"><i class="fas fa-briefcase"></i> Serahkan</button>`;
    return `<tr>
      <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no)}</strong></td>
      <td>${fmtDate(r.request_date)}</td>
      <td>${escapeHtml(r.requester_division || '-')}</td>
      <td>${escapeHtml(r.requester_name || '-')}</td>
      <td>${escapeHtml(r.item_name)}</td>
      <td style="color:#6EE7B7;font-weight:bold;">${amountShown}</td>
      <td>${prBadge}</td>
      <td>${aksi}</td>
    </tr>`;
  }).join('');
}

function openGaJasaDelivModal(requestId) {
  const r = cacheGaPR.find(x => String(x.request_id) === String(requestId));
  if (!r) { alert('Request tidak ditemukan!'); return; }
  document.getElementById('gaJasaRequestId').value = r.request_id;
  document.getElementById('gaJasaReqNo').textContent = r.request_no;
  document.getElementById('gaJasaRecipient').textContent = `${r.requester_name || '-'} (${r.requester_nik || '-'})`;
  document.getElementById('gaJasaDivision').textContent = r.requester_division || '-';
  document.getElementById('gaJasaName').textContent = r.item_name;
  document.getElementById('gaJasaAmount').value = r.total_estimate || 0;
  document.getElementById('gaJasaVendor').value = r.vendor_suggestion || '';
  document.getElementById('gaJasaNotes').value = '';
  document.getElementById('gaJasaDeliveredBy').value = currentSession.full_name || currentSession.username || 'GA';
  document.getElementById('gaJasaDelivModal').style.display = 'flex';
}

function closeGaJasaDelivModal() { document.getElementById('gaJasaDelivModal').style.display = 'none'; }

async function submitGaJasaDelivery() {
  const requestId = document.getElementById('gaJasaRequestId').value;
  const amount = parseFloat(document.getElementById('gaJasaAmount').value) || 0;
  const vendor = document.getElementById('gaJasaVendor').value.trim();
  const notes = document.getElementById('gaJasaNotes').value.trim();
  const deliveredBy = document.getElementById('gaJasaDeliveredBy').value.trim();
  if (amount <= 0) { alert('Nominal wajib > 0!'); return; }
  if (!deliveredBy) { alert('Nama petugas GA wajib!'); return; }
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_purchase_requests').update({
      delivery_status: 'DELIVERED', delivery_type: 'JASA', delivery_amount: amount,
      delivery_notes: (notes ? notes : '') + (vendor ? ` | Vendor: ${vendor}` : ''),
      delivered_by: deliveredBy, delivered_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq('request_id', requestId);
    if (error) throw error;
    showMessage(`✅ Jasa diserahkan. Nominal: ${formatRupiah(amount)}`, true);
    closeGaJasaDelivModal();
    await fetchGaPR();
    renderGaGudangJasa(); updateGaGudangBadge();
    renderGaPRList(); renderGaPRApprovalQueue(); renderGaPRHistory();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderGaGudangReport() {
  const month = document.getElementById('gaGudReportMonth')?.value;
  if (!month) return;
  const outs = cacheGaMovements.filter(m => m.movement_type === 'OUT' && toDateStr(m.movement_date).startsWith(month));
  const totalQty = outs.reduce((s, m) => s + (parseFloat(m.qty) || 0), 0);
  const totalValue = outs.reduce((s, m) => s + (parseFloat(m.total_value) || 0), 0);

  const jasaDone = cacheGaPR.filter(r =>
    String(r.category || '').toUpperCase() === 'JASA' &&
    (r.delivery_status === 'DELIVERED' || r.delivery_status === 'COMPLETED') &&
    toDateStr(r.delivered_at).startsWith(month)
  );
  const totalJasaValue = jasaDone.reduce((s, r) => s + (parseFloat(r.delivery_amount) || 0), 0);

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaGudRepQty', totalQty);
  setTxt('gaGudRepValue', formatRupiah(totalValue));
  setTxt('gaGudRepJasaCount', jasaDone.length);
  setTxt('gaGudRepJasaValue', formatRupiah(totalJasaValue));

  const byDiv = {};
  outs.forEach(m => {
    const d = m.division_recipient || 'LAINNYA';
    if (!byDiv[d]) byDiv[d] = { items: new Set(), qty: 0, value: 0 };
    byDiv[d].items.add(m.item_code);
    byDiv[d].qty += parseFloat(m.qty) || 0;
    byDiv[d].value += parseFloat(m.total_value) || 0;
  });
  const tbodyB = document.getElementById('tableBodyGaGudangReportBarang');
  const rowsB = Object.keys(byDiv).sort();
  if (tbodyB) {
    tbodyB.innerHTML = rowsB.length ? rowsB.map(d => {
      const x = byDiv[d];
      return `<tr>
        <td><strong style="color:#93C5FD;">${escapeHtml(d)}</strong></td>
        <td>${x.items.size}</td>
        <td style="color:#FCD34D;font-weight:bold;">${x.qty}</td>
        <td style="color:#6EE7B7;font-weight:bold;">${formatRupiah(x.value)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="4" class="text-center text-muted">Tidak ada data</td></tr>`;
  }

  const byDivJ = {};
  jasaDone.forEach(r => {
    const d = r.requester_division || 'LAINNYA';
    if (!byDivJ[d]) byDivJ[d] = { count: 0, value: 0, items: [] };
    byDivJ[d].count++;
    byDivJ[d].value += parseFloat(r.delivery_amount) || 0;
    byDivJ[d].items.push(r.item_name);
  });
  const tbodyJ = document.getElementById('tableBodyGaGudangReportJasa');
  const rowsJ = Object.keys(byDivJ).sort();
  if (tbodyJ) {
    tbodyJ.innerHTML = rowsJ.length ? rowsJ.map(d => {
      const x = byDivJ[d];
      return `<tr>
        <td><strong style="color:#93C5FD;">${escapeHtml(d)}</strong></td>
        <td style="color:#FCD34D;font-weight:bold;">${x.count}</td>
        <td style="color:#6EE7B7;font-weight:bold;">${formatRupiah(x.value)}</td>
        <td style="font-size:0.7rem;max-width:300px;white-space:normal;">${escapeHtml(x.items.slice(0,3).join(', '))}${x.items.length > 3 ? ` +${x.items.length-3} lainnya` : ''}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="4" class="text-center text-muted">Tidak ada data</td></tr>`;
  }
}

function exportGaGudangReport() {
  const month = document.getElementById('gaGudReportMonth')?.value;
  if (!month) { alert('Pilih bulan'); return; }
  const rows = [];
  cacheGaMovements.filter(m => m.movement_type === 'OUT' && toDateStr(m.movement_date).startsWith(month)).forEach(m => {
    rows.push({ Tipe: 'BARANG', Tanggal: m.movement_date, Item: m.item_name, Qty: m.qty, Satuan: m.unit, Nilai: m.total_value, Divisi: m.division_recipient, Penerima: m.recipient_name, Keterangan: m.notes });
  });
  cacheGaPR.filter(r => String(r.category || '').toUpperCase() === 'JASA' && (r.delivery_status === 'DELIVERED' || r.delivery_status === 'COMPLETED') && toDateStr(r.delivered_at).startsWith(month)).forEach(r => {
    rows.push({ Tipe: 'JASA', Tanggal: toDateStr(r.delivered_at), Item: r.item_name, Qty: 1, Satuan: 'Paket', Nilai: r.delivery_amount, Divisi: r.requester_division, Penerima: r.requester_name, Keterangan: r.delivery_notes });
  });
  if (!rows.length) { alert('Tidak ada data'); return; }
  downloadCSV(rows, `Laporan_Gudang_GA_${month}.csv`);
}

function exportGaGudangStock() {
  const rows = cacheGaCatalog.map(a => ({
    Kode: a.item_code, Nama: a.item_name, Kategori: a.category,
    Satuan: a.unit, Stok: a.stock, Min_Stock: a.min_stock,
    Harga_Terakhir: a.last_price, Harga_Rata: a.avg_price,
    Nilai_Stok: (parseFloat(a.stock)||0) * (parseFloat(a.avg_price)||0),
    Status: (parseFloat(a.stock)||0) <= (parseFloat(a.min_stock)||5) ? 'REORDER' : 'OK'
  }));
  if (!rows.length) { alert('Tidak ada data'); return; }
  downloadCSV(rows, 'Katalog_Gudang_GA.csv');
}

// ================================================================
// GA: VISITOR
// ================================================================
async function loadVisitors() { showLoading(true); try { await fetchVisitors(); renderVisitorTable(); } finally { showLoading(false); } }

async function saveVisitor() {
  const name = document.getElementById('gaVisitorName').value.trim();
  const purpose = document.getElementById('gaVisitorPurpose').value.trim();
  if (!name || !purpose) { alert('Nama & tujuan wajib!'); return; }
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_visitors').insert({
      visitor_name: name,
      company: document.getElementById('gaVisitorCompany').value || null,
      ktp_no: document.getElementById('gaVisitorKtp').value || null,
      phone: document.getElementById('gaVisitorPhone').value || null,
      purpose, pic_internal: document.getElementById('gaVisitorPic').value || null,
      check_in: new Date().toISOString()
    });
    if (error) throw error;
    showMessage(`✅ Tamu ${name} check-in.`, true);
    ['gaVisitorName','gaVisitorCompany','gaVisitorKtp','gaVisitorPhone','gaVisitorPurpose','gaVisitorPic'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
    await fetchVisitors(); renderVisitorTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderVisitorTable() {
  const tbody = document.getElementById('tableBodyGaVisitors'); if (!tbody) return;
  const today = new Date().toISOString().slice(0,10);
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaVisitorStatInside', cacheVisitors.filter(v => !v.check_out).length);
  setTxt('gaVisitorStatToday', cacheVisitors.filter(v => toDateStr(v.check_in).startsWith(today)).length);
  if (!cacheVisitors.length) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada tamu.</td></tr>`; return; }
  tbody.innerHTML = cacheVisitors.map(v => {
    let duration = '-';
    if (v.check_in) {
      const end = v.check_out ? new Date(v.check_out) : new Date();
      const mins = Math.floor((end - new Date(v.check_in)) / 60000);
      duration = `${Math.floor(mins/60)}j ${mins%60}m`;
    }
    const badge = v.check_out ? `<span style="color:#94A3B8;">✅ Checked-out</span>` : `<span style="color:#10B981;font-weight:600;">🟢 Inside</span>`;
    const aksi = v.check_out ? `<span style="color:#64748B;font-size:0.7rem;">—</span>` : `<button class="btn-success btn-sm" onclick="checkoutVisitor('${v.visitor_id}')"><i class="fas fa-sign-out-alt"></i> Check-out</button>`;
    return `<tr>
      <td>${escapeHtml(v.visitor_name || '-')}</td>
      <td>${escapeHtml(v.company || '-')}</td>
      <td>${escapeHtml(v.phone || '-')}</td>
      <td style="max-width:200px;white-space:normal;">${escapeHtml(v.purpose || '-')}</td>
      <td>${escapeHtml(v.pic_internal || '-')}</td>
      <td>${fmtDateTime(v.check_in)}</td>
      <td>${v.check_out ? fmtDateTime(v.check_out) : '-'}</td>
      <td>${duration}</td>
      <td>${badge}</td>
      <td>${aksi}</td></tr>`;
  }).join('');
}

async function checkoutVisitor(id) {
  if (!confirm('Check-out tamu ini?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_visitors').update({ check_out: new Date().toISOString() }).eq('visitor_id', id);
    if (error) throw error;
    showMessage('✅ Tamu check-out.', true);
    await fetchVisitors(); renderVisitorTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// GA: UTILITY
// ================================================================
async function loadUtility() { showLoading(true); try { await fetchUtility(); renderUtilityTable(); } finally { showLoading(false); } }

function calcUtilTotal() {
  const start = parseFloat(document.getElementById('gaUtilMeterStart').value) || 0;
  const end = parseFloat(document.getElementById('gaUtilMeterEnd').value) || 0;
  const rate = parseFloat(document.getElementById('gaUtilRate').value) || 0;
  const usage = Math.max(0, end - start);
  document.getElementById('gaUtilUsage').value = usage;
  document.getElementById('gaUtilTotal').value = Math.round(usage * rate);
}

async function saveUtility() {
  const month = document.getElementById('gaUtilMonth').value;
  if (!month) { alert('Pilih bulan!'); return; }
  const payload = {
    bill_month: month, bill_type: document.getElementById('gaUtilType').value,
    meter_start: parseFloat(document.getElementById('gaUtilMeterStart').value) || 0,
    meter_end: parseFloat(document.getElementById('gaUtilMeterEnd').value) || 0,
    usage_amount: parseFloat(document.getElementById('gaUtilUsage').value) || 0,
    rate: parseFloat(document.getElementById('gaUtilRate').value) || 0,
    total_amount: parseFloat(document.getElementById('gaUtilTotal').value) || 0,
    status: document.getElementById('gaUtilStatus').value,
    paid_date: document.getElementById('gaUtilPaidDate').value || null
  };
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_utility_bills').insert(payload);
    if (error) throw error;
    showMessage('✅ Tagihan disimpan.', true);
    ['gaUtilMeterStart','gaUtilMeterEnd','gaUtilUsage','gaUtilRate','gaUtilTotal','gaUtilPaidDate'].forEach(i => { const el = document.getElementById(i); if (el) el.value = ''; });
    document.getElementById('gaUtilMeterStart').value = '0';
    document.getElementById('gaUtilMeterEnd').value = '0';
    document.getElementById('gaUtilRate').value = '0';
    await fetchUtility(); renderUtilityTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

function renderUtilityTable() {
  const tbody = document.getElementById('tableBodyGaUtility'); if (!tbody) return;
  const thisMonth = new Date().toISOString().slice(0,7);
  const monthBills = cacheUtility.filter(u => u.bill_month === thisMonth);
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('gaUtilStatListrik', formatRupiah(monthBills.filter(u => u.bill_type === 'LISTRIK').reduce((s, u) => s + (parseFloat(u.total_amount) || 0), 0)));
  setTxt('gaUtilStatAir', formatRupiah(monthBills.filter(u => u.bill_type === 'AIR').reduce((s, u) => s + (parseFloat(u.total_amount) || 0), 0)));
  setTxt('gaUtilStatInternet', formatRupiah(monthBills.filter(u => u.bill_type === 'INTERNET').reduce((s, u) => s + (parseFloat(u.total_amount) || 0), 0)));
  setTxt('gaUtilStatTotal', formatRupiah(monthBills.reduce((s, u) => s + (parseFloat(u.total_amount) || 0), 0)));
  if (!cacheUtility.length) { tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">Belum ada data tagihan.</td></tr>`; return; }
  tbody.innerHTML = cacheUtility.slice(0, 100).map(u => {
    const badge = u.status === 'PAID' ? `<span style="color:#10B981;font-weight:600;">✅ PAID</span>` : `<span style="color:#F59E0B;font-weight:600;">⏳ UNPAID</span>`;
    return `<tr>
      <td>${escapeHtml(u.bill_month)}</td>
      <td>${escapeHtml(u.bill_type)}</td>
      <td>${u.meter_start || 0}</td><td>${u.meter_end || 0}</td>
      <td style="color:#93C5FD;font-weight:bold;">${u.usage_amount || 0}</td>
      <td>${formatRupiah(u.rate)}</td>
      <td style="color:#FCD34D;font-weight:bold;">${formatRupiah(u.total_amount)}</td>
      <td>${badge}</td>
      <td>${fmtDate(u.paid_date)}</td>
      <td><button class="btn-danger" onclick="deleteUtility('${u.utility_id}')"><i class="fas fa-trash"></i></button></td></tr>`;
  }).join('');
}

async function deleteUtility(id) {
  if (!confirm('Hapus tagihan?')) return;
  showLoading(true);
  try {
    const { error } = await _supabase.from('ga_utility_bills').delete().eq('utility_id', id);
    if (error) throw error;
    showMessage('Terhapus.', true);
    await fetchUtility(); renderUtilityTable();
  } catch (e) { alert('Gagal: ' + e.message); }
  finally { showLoading(false); }
}

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
Object.assign(window, {
  upperCaseInput, loadAllHrData, loadAllGaData, renderBadge,
  // 🔧 FIX v3.0.3
  toDateStr, fetchAttendanceForMonth, getCycleRange, eachDateInRange,
  initReportDatesDefault,
  // HR — Employees
  loadEmployees, saveEmployee, editEmployee, deleteEmployee, resetEmployeeForm,
  renderEmployeeTable, recalcTotalPreviewEmp, exportEmployeesExcel,
  // PTKP & Family
  recalcPTKP, buildPtkpStatus, getPtkpAmount, hitungPph21TER,
  resetFamilyForm, saveFamilyMember, renderFamilyTable, deleteFamilyMember,
  fetchFamilyMembers, calcAge,
  // Config Panel Laporan Bulanan
  loadAttConfig, saveAttConfig, resetAttConfig,
  // HR — Attendance
  loadAttendanceGrid, processAttendanceCsv, downloadAttendanceTemplate, exportAttendanceExcel,
  previewAttendanceXls, processAttendanceXls, resetAttXlsPreview,
  // Laporan Bulanan Absensi
  populateAttReportDeptFilter, renderMonthlyAttendanceReport, exportMonthlyAttendanceReport,
  // HR — Leave
  loadLeaveRequests, saveLeaveRequest, resetLeaveForm, approveLeave, rejectLeave, calcLeaveDays,
  // v3.0.0 — Dinas Luar Kota
  loadBusinessTrips, saveBusinessTrip, resetBusinessTripForm, calcBtDays,
  renderBusinessTripTable, approveBusinessTrip, rejectBusinessTrip, deleteBusinessTrip,
  // v3.0.0 — Ganti Hari Lembur
  loadCompensatory, saveCompensatory, resetCompensatoryForm, renderCompensatoryTable,
  approveCompensatory, useCompensatory, deleteCompensatory, detectDayType, calcCompAmount,
  updateCompBadge, getSickNoDocYTD,
  // HR — Overtime
  loadOvertime, saveOvertime, resetOvertimeForm, approveOvertime, deleteOvertime, calcOvertimeAmount,
  // HR — Payroll
  loadPayroll, generatePayroll, editPayroll, showSlipGaji, closeSlipGajiModal, exportPayrollExcel,
  // HR — Documents
  loadDocuments, saveDocument, resetDocumentForm, deleteDocument,
  // HR — Riwayat Gaji
  loadSalaryHistory, populateSalHistDropdown, renderSalaryHistoryTable,
  openSalaryChangeModal, closeSalaryChangeModal, recalcSalChgTotal, submitSalaryChange,
  exportSalaryHistoryExcel,
  // HR — Email Slip
  sendAllPayslips, sendSinglePayslip, kirimEmailSlip, loadPayslipLog, renderPayslipLogTable,
  updatePayrollEmailStats,
  // GA — Assets
  loadAssets, saveAsset, editAsset, deleteAsset, resetAssetForm,
  // GA — Maintenance
  loadMaintenance, saveMaintenance, updateMaintenance, deleteMaintenance,
  // GA — Purchase Requests
  switchGaPRSub, loadGaPR, populateGaPRRequesterDropdown, calcGaPRTotal, resetGaPRForm, submitGaPR,
  updateGaPRBadge, renderGaPRList, editGaPRLink, renderGaPRApprovalQueue, gaPRReview, pimpinanApproveGaPR, rejectGaPR,
  renderGaPRHistory, openGaPRDetail, closeGaPRDetailModal, renderGaPRReport, exportGaPRReport,
  kirimKePurchasing,
  // GA — Gudang GA
  switchGaGudangSub, loadGaGudang, populateGaGudangDropdowns, updateGaGudangBadge,
  saveGaItem, editGaItem, deleteGaItem, resetGaItemForm, renderGaGudangKatalog,
  calcGaGudMasukTotal, saveGaBarangMasuk, resetGaGudMasukForm, renderGaGudangMasukHistory,
  onGaGudPakaiItemChange, saveGaPemakaian, resetGaGudPakaiForm, renderGaGudangPemakaianHistory,
  deleteGaMovement,
  renderGaGudangJasa, openGaJasaDelivModal, closeGaJasaDelivModal, submitGaJasaDelivery,
  renderGaGudangReport, exportGaGudangReport, exportGaGudangStock,
  // GA — Visitors
  loadVisitors, saveVisitor, checkoutVisitor,
  // GA — Utility
  loadUtility, saveUtility, calcUtilTotal, deleteUtility,
  // Helper
  normalizeIsActive, isEmpActive
});

console.log('[hr_ga.js v3.0.3] loaded — Custom range tanggal AKTIF. Laporan Bulanan baca "Dari Tanggal" & "Sampai Tanggal" dari UI.');
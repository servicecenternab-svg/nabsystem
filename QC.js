// ================================================================
// NAB QC CENTER — QC.js — v6.0
// (Split SN Customer & SN Produksi + Tab Laporan FIR
//  + History Pass/Fail: kolom Sumber & tombol Kirim hasil QC
//  + Dashboard KPI v2: Managerial 5 KPI + Operator 4 KPI + Diagnostik
//  + Cetak Rapor KPI QC: Tim & Operator
//  + Laporan FIR: filter REQUEST FROM + kolom REQUEST FROM
//  + Phase 1+2: Integration with qc-request-tools.js)
//
// Changelog v6.0:
//   [V60-1] FIX: Filter operator di dashboard sekarang scope BOTH
//           requests & firs (sebelumnya hanya firs).
//           - Filter requests: via latest_fir_id ∈ operatorFirIds,
//             ATAU qc_request_id ∈ operatorHandledReqIds,
//             ATAU request_id ∈ operatorScheduledReqIds
//           - Backlog Aging untuk operator: pakai scheduled + in_progress
//             (bukan pending, karena pending belum di-assign ke individu)
//   [V60-2] NEW: renderKpiFilterIndicator() — banner info saat operator dipilih
//
// Changelog v5.9 (tetap dipertahankan):
//   [V59-1] handleConsumableClick() — sync try/catch
//   [V59-2] switchTab() — Promise .catch() defensive
//   [V59-3] Log versi di akhir file
// ================================================================

// ================================================================
// SUPABASE CLIENT
// ================================================================
const SUPABASE_URL = "https://vwhqesnfmbkstivudyne.supabase.co";
const SUPABASE_KEY = "sb_publishable_bt6cOCXJPNB0tzdIM9V9PQ_1S2VospR";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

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
  const qcPerm = perms.find(p => p.menu === 'calibration');
  userAccessLevel = qcPerm ? String(qcPerm.access).toUpperCase() : 'NONE';
  console.log('[Access] User:', currentSession.username, '| QC Access:', userAccessLevel);
}

function getUserAccess(menuKey) {
  if (!currentSession || !currentSession.user_id) return 'NONE';
  const perms = currentSession.permissions || [];
  const p = perms.find(x => x.menu === menuKey);
  return p ? String(p.access).toUpperCase() : 'NONE';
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
// BLOKIR TOTAL
// ================================================================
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
          <strong style="color:#93C5FD;">Quality Control</strong>.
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
    </div>`;
}

// ================================================================
// READ-ONLY MODE
// ================================================================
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
    if (e.target.closest('#tabHeaders') || e.target.closest('.sidebar-menu')) return;
    if (e.target.closest('[data-allow-readonly="true"]')) return;
    const inBody = e.target.closest('.card-elegant');
    if (!inBody) return;
    const interactive = e.target.closest('input, button, select, textarea');
    if (!interactive) return;
    if (interactive.tagName === 'INPUT' && interactive.hasAttribute('readonly')) return;
    if (interactive.tagName === 'BUTTON' && interactive.classList.contains('sidebar-item')) return;
    if (interactive.closest('.sidebar-menu')) return;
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
    if (e.target.closest('.sidebar-menu')) return;
    e.preventDefault();
    showReadOnlyToast();
  }, true);

  document.addEventListener('mousedown', function(e) {
    if (!isReadOnlyMode) return;
    const el = e.target;
    if ((el.tagName || '').toUpperCase() !== 'SELECT') return;
    if (!el.closest('.card-elegant')) return;
    if (el.hasAttribute('data-allow-readonly')) return;
    if (el.closest('.filter-card')) return;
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
        Navigasi <b>tab menu kiri tetap aktif</b>, tetapi tombol aksi di body kanan tidak dapat digunakan.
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
// GUARD
// ================================================================
function requireAccess() {
  if (userAccessLevel === 'NONE') {
    showMessage('🚫 Akses ditolak.', 'error');
    return false;
  }
  if (userAccessLevel === 'READ') {
    showMessage('🚫 Mode Read-Only — Anda tidak bisa mengubah data.', 'warning');
    showReadOnlyToast();
    return false;
  }
  return true;
}

// ================================================================
// GLOBAL STATE
// ================================================================
let globalActiveQCData = [];
let globalRequestQCData = [];
let globalHistoryPassData = [];
let dashboardChartInstance = null;
let currentQcRequestId = null;
let currentScheduleRequestId = null;
let cachedJadwalData = [];
let qcRealtimeChannel = null;
let cachedFirReportData = [];

let productionRequests = [];

// ================================================================
// HELPERS
// ================================================================
function normalizeQcPatientMonitorModel(value) {
  const compact = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const model = compact.replace(/^PATIENTMONITOR/, '').replace(/^PM/, '');
  if (/^P?15$/.test(model)) return 'PM P15';
  if (/^S12$/.test(model)) return 'PM S12';
  return '';
}

function resolveQcProductType(request) {
  const explicitType = String(request?.product_type || '').trim();
  if (explicitType && explicitType !== '-') {
    return normalizeQcPatientMonitorModel(explicitType) || explicitType;
  }

  const reqId = String(request?.req_id || '');
  const productionRequest = productionRequests.find(
    item => String(item.REQ_ID || '') === reqId
  );
  const productionModel = String(productionRequest?.MODEL || '').trim();
  if (productionModel && productionModel !== '-') {
    return normalizeQcPatientMonitorModel(productionModel) || productionModel;
  }

  return normalizeQcPatientMonitorModel(request?.product);
}

function showLoading() {
  const o = document.getElementById("loadingOverlay");
  if (o) o.style.display = "flex";
}
function hideLoading() {
  const o = document.getElementById("loadingOverlay");
  if (o) o.style.display = "none";
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function toUpper(obj) {
  if (!obj) return obj;
  const out = {};
  Object.keys(obj).forEach(k => { out[k.toUpperCase()] = obj[k]; });
  return out;
}

function throwIf(err) { if (err) throw new Error(err.message || JSON.stringify(err)); }
function nowIso() { return new Date().toISOString(); }

function formatTanggal(d) {
  if (!d) return '-';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}
function formatDateTime(d) {
  if (!d) return '-';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function showMessage(text, type = 'success') {
  const container = document.getElementById("toastContainer");
  if (!container) { console.log(text); return; }
  const colors = {
    success: { bg: 'rgba(16,185,129,0.95)', border: '#10B981', icon: 'fa-check-circle' },
    error:   { bg: 'rgba(220,38,38,0.95)',  border: '#DC2626', icon: 'fa-times-circle' },
    warning: { bg: 'rgba(217,119,6,0.95)',  border: '#D97706', icon: 'fa-exclamation-triangle' },
    info:    { bg: 'rgba(59,130,246,0.95)', border: '#3B82F6', icon: 'fa-info-circle' }
  };
  const c = colors[type] || colors.info;
  const t = document.createElement('div');
  t.style.cssText = `background:${c.bg}; border:1px solid ${c.border}; color:white; padding:12px 16px;
    border-radius:12px; box-shadow:0 10px 25px rgba(0,0,0,0.4); min-width:280px; max-width:400px;
    animation:toastIn 0.3s ease; display:flex; align-items:start; gap:10px;`;
  t.innerHTML = `
    <i class="fas ${c.icon}" style="font-size:1.2rem; margin-top:2px;"></i>
    <div style="flex:1; font-size:0.8rem; line-height:1.4;">${escapeHtml(text)}</div>
    <button onclick="this.parentElement.remove()" style="background:transparent;border:none;color:white;cursor:pointer;font-size:1.1rem;">&times;</button>`;
  container.appendChild(t);
  setTimeout(() => { if (t.parentElement) t.remove(); }, 5000);
}

function statusBadge(status) {
  const s = String(status || '').toLowerCase();
  const label = {
    pending: 'PENDING', scheduled: 'SCHEDULED', in_progress: 'IN PROGRESS',
    approval_pending: 'MENUNGGU APPROVAL',
    pass: 'PASS', fail: 'FAIL', rework: 'REWORK', closed: 'CLOSED'
  }[s] || s.toUpperCase();
  return `<span class="badge b-${s}">${label}</span>`;
}

function snCustomerCell(snCustomer) {
  if (!snCustomer || snCustomer === '-') {
    return `<span style="color:#64748B;">-</span>`;
  }
  return `<strong style="color:#FCD34D;">${escapeHtml(snCustomer)}</strong>`;
}

function snProduksiCell(snProduksi) {
  if (!snProduksi || snProduksi === '-') {
    return `<span style="color:#64748B;">-</span>`;
  }
  return `<strong style="color:#6EE7B7;">${escapeHtml(snProduksi)}</strong>`;
}

// ================================================================
// SOURCE CELL + ENRICHER
// ================================================================
function sourceCell(source, noService) {
  if (!source) return '<span style="color:#64748B;">-</span>';
  const s = String(source).toLowerCase();

  if (s === 'service') {
    const tip = noService ? ` title="No Service: ${escapeHtml(noService)}"` : '';
    return `<span style="color:#FCD34D; font-weight:600;"${tip}>
      <i class="fas fa-tools"></i> SERVICE
    </span>`;
  }
  if (s === 'production') {
    return `<span style="color:#93C5FD; font-weight:600;"><i class="fas fa-industry"></i> PRODUCTION</span>`;
  }
  if (s === 'rnd') {
    return `<span style="color:#A78BFA; font-weight:600;"><i class="fas fa-flask"></i> RND</span>`;
  }
  if (s === 'warehouse') {
    return `<span style="color:#F59E0B; font-weight:600;"><i class="fas fa-warehouse"></i> WAREHOUSE</span>`;
  }

  return `<span style="color:#94A3B8;">${escapeHtml(source)}</span>`;
}

async function enrichFirListWithSource(firList) {
  if (!firList || firList.length === 0) return firList || [];

  const qcReqIds = [...new Set(firList.map(f => f.qc_request_id).filter(Boolean))];
  const snIds    = [...new Set(firList.map(f => f.sn_id).filter(Boolean))];

  const mapByQcReqId = {};
  const mapBySnId    = {};

  try {
    if (qcReqIds.length > 0) {
      const { data } = await sb.from('qc_requests')
        .select('id, source, no_service, sn_id, status, latest_fir_id')
        .in('id', qcReqIds);
      (data || []).forEach(r => { mapByQcReqId[r.id] = r; });
    }
    if (snIds.length > 0) {
      const { data } = await sb.from('qc_requests')
        .select('id, source, no_service, sn_id, status, latest_fir_id')
        .in('sn_id', snIds);
      (data || []).forEach(r => {
        if (!mapBySnId[r.sn_id]) mapBySnId[r.sn_id] = [];
        mapBySnId[r.sn_id].push(r);
      });
    }
  } catch (e) {
    console.warn('[QC] enrichFirListWithSource error:', e.message);
  }

  return firList.map(f => {
    const fromQcReq = f.qc_request_id ? mapByQcReqId[f.qc_request_id] : null;
    const fromSn    = f.sn_id ? (mapBySnId[f.sn_id] || [])[0] : null;
    const row       = fromQcReq || fromSn || null;
    const srcRaw    = row ? (row.source || 'production') : 'production';

    return {
      ...f,
      _source: srcRaw,
      _source_upper: String(srcRaw).toUpperCase(),
      _no_service: row?.no_service || null,
      _qc_request_row: row
    };
  });
}

// ================================================================
// KPI HELPERS
// ================================================================
function hoursBetween(a, b) {
  if (!a || !b) return 0;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (isNaN(ta) || isNaN(tb)) return 0;
  return (tb - ta) / 36e5;
}

function scorePersen(pct) {
  if (pct >= 95) return 100;
  if (pct >= 90) return 95;
  if (pct >= 80) return 85;
  if (pct >= 70) return 75;
  if (pct >= 50) return 60;
  return 30;
}

function gradeFromScore(score) {
  if (score >= 90) return { grade: 'A', desc: 'Excellent — sistem QC sehat' };
  if (score >= 80) return { grade: 'B', desc: 'Good — ada 1 area lemah' };
  if (score >= 70) return { grade: 'C', desc: 'Fair — perlu perbaikan' };
  return { grade: 'D', desc: 'Needs Improvement — ada bottleneck serius' };
}

function isFirComplete(fir) {
  return !!(fir.conclusion && fir.prepared_by && fir.submitted_at);
}

function setKpi(idValue, idBadge, value, num, den, targetOk) {
  const el = document.getElementById(idValue);
  const bd = document.getElementById(idBadge);
  if (el) el.innerText = value + '%';
  if (bd) {
    bd.textContent = `${num} / ${den}`;
    bd.className = 'sla-badge ' + (targetOk ? 'sla-ok' : 'sla-over');
  }
}

function setGrade(circleId, scoreId, descId, score) {
  const c = document.getElementById(circleId);
  const s = document.getElementById(scoreId);
  const d = document.getElementById(descId);
  const g = gradeFromScore(score);
  if (c) { c.textContent = g.grade; c.className = 'grade-circle grade-' + g.grade; }
  if (s) s.textContent = score;
  if (d) d.textContent = g.desc;
}

// ================================================================
// TAB SYSTEM
// ================================================================
const tabHeaders = document.querySelectorAll(".sidebar-item");
const panels = {
  tabDashboard: document.getElementById("tabDashboard"),
  tabRequestQC: document.getElementById("tabRequestQC"),
  tabJadwal: document.getElementById("tabJadwal"),
  tabActiveQC: document.getElementById("tabActiveQC"),
  tabHistoryPass: document.getElementById("tabHistoryPass"),
  tabHistoryFail: document.getElementById("tabHistoryFail"),
  tabFirReport: document.getElementById("tabFirReport"),
  tabPembelian: document.getElementById("tabPembelian"),
  tabTools:     document.getElementById("tabTools"),
  tabKalibrasi: document.getElementById("tabKalibrasi")
};

const titleMap = {
  tabDashboard: ["NAB QC Center · Dashboard & KPI", "fa-chart-line"],
  tabRequestQC: ["NAB QC Center · List Request QC", "fa-bell"],
  tabJadwal:    ["NAB QC Center · Jadwal QC", "fa-calendar-check"],
  tabActiveQC:  ["NAB QC Center · QC Aktif", "fa-list"],
  tabHistoryPass: ["NAB QC Center · History Pass", "fa-check-circle"],
  tabHistoryFail: ["NAB QC Center · History Fail", "fa-times-circle"],
  tabFirReport: ["NAB QC Center · Laporan FIR", "fa-file-pdf"],
  tabPembelian: ["NAB QC Center · Request Alat & Consumable", "fa-shopping-cart"],
  tabTools:     ["NAB QC Center · List Alat Ukur & Consumable", "fa-boxes"],
  tabKalibrasi: ["NAB QC Center · Kalibrasi Alat Ukur", "fa-flask"]
};

function renderTabError(tabId, title, message) {
  const el = document.getElementById(tabId);
  if (!el) return;
  el.innerHTML = `
    <div style="padding:3rem;text-align:center;color:#FCA5A5;">
      <i class="fas fa-exclamation-triangle" style="font-size:3rem;margin-bottom:1rem;"></i>
      <h3 style="color:#FCA5A5;">${escapeHtml(title)}</h3>
      <p style="color:#94A3B8;margin-top:1rem;line-height:1.7;max-width:560px;margin-left:auto;margin-right:auto;">
        ${message}
      </p>
      <button class="btn-secondary" style="margin-top:1.5rem;" onclick="location.reload()">
        <i class="fas fa-sync"></i> Reload Halaman
      </button>
    </div>`;
}

function switchTab(activeTabId) {
  Object.values(panels).forEach(p => { if (p) p.classList.remove("active-panel"); });
  tabHeaders.forEach(t => t.classList.remove("active"));

  if (panels[activeTabId]) panels[activeTabId].classList.add("active-panel");
  const hdr = document.querySelector(`.sidebar-item[data-tab="${activeTabId}"]`);
  if (hdr) hdr.classList.add("active");

  const meta = titleMap[activeTabId];
  if (meta) {
    const t = document.getElementById("headerTitle");
    const i = document.getElementById("headerIcon");
    if (t) t.innerText = meta[0];
    if (i) i.className = `fas ${meta[1]}`;
  }

  if (activeTabId === "tabDashboard")   loadDashboardKPI();
  if (activeTabId === "tabRequestQC")   loadRequestQC();
  if (activeTabId === "tabJadwal")      loadJadwal();
  if (activeTabId === "tabActiveQC")    loadActiveQC();
  if (activeTabId === "tabHistoryPass") loadHistoryPass();
  if (activeTabId === "tabHistoryFail") loadHistoryFail();

  if (activeTabId === "tabFirReport") {
    populateFirReportReqSelect();
    loadFirReport();
  }

  if (activeTabId === "tabPembelian") {
    if (window.QCTools && typeof window.QCTools.renderRequestTab === 'function') {
      try {
        const r = window.QCTools.renderRequestTab();
        if (r && typeof r.catch === 'function') {
          r.catch(err => {
            console.error('[QC] renderRequestTab async error:', err);
            renderTabError('tabPembelian', 'Gagal Render Form Request',
              `Async error: <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">${escapeHtml(err.message)}</code>.<br>Buka DevTools Console (F12) untuk detail.`);
          });
        }
      } catch (err) {
        console.error('[QC] renderRequestTab error:', err);
        renderTabError('tabPembelian', 'Gagal Render Form Request',
          `Terjadi error saat merender form: <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">${escapeHtml(err.message)}</code>.<br>Buka DevTools Console (F12) untuk detail.`);
      }
    } else {
      renderTabError('tabPembelian', 'Modul QC Tools Belum Dimuat',
        `File <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">qc-request-tools.js</code> tidak ditemukan atau gagal di-load.<br>Pastikan file tersebut ada di folder yang sama dengan <code>qc.html</code>, lalu reload halaman.`);
    }
  }

  if (activeTabId === "tabTools") {
    if (window.QCTools && typeof window.QCTools.renderToolsTab === 'function') {
      try {
        const r = window.QCTools.renderToolsTab();
        if (r && typeof r.catch === 'function') {
          r.catch(err => {
            console.error('[QC] renderToolsTab async error:', err);
            renderTabError('tabTools', 'Gagal Render List Alat',
              `Async error: <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">${escapeHtml(err.message)}</code>.<br>Buka DevTools Console (F12) untuk detail.`);
          });
        }
      } catch (err) {
        console.error('[QC] renderToolsTab error:', err);
        renderTabError('tabTools', 'Gagal Render List Alat',
          `Terjadi error saat merender list: <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">${escapeHtml(err.message)}</code>.<br>Buka DevTools Console (F12) untuk detail.`);
      }
    } else {
      renderTabError('tabTools', 'Modul QC Tools Belum Dimuat',
        `File <code style="background:#1E293B;padding:2px 6px;border-radius:4px;">qc-request-tools.js</code> tidak ditemukan atau gagal di-load.<br>Pastikan file tersebut ada di folder yang sama dengan <code>qc.html</code>, lalu reload halaman.`);
    }
  }

  if (activeTabId === "tabKalibrasi") {
    const el = document.getElementById('tabKalibrasi');
    if (el) el.innerHTML = `<div class="text-center text-muted" style="padding:3rem;">
      <i class="fas fa-tools" style="font-size:2.5rem;margin-bottom:1rem;opacity:0.4;"></i>
      <div>Tab Kalibrasi akan tersedia di <strong>Phase 3</strong>.</div>
      <div style="font-size:0.8rem;margin-top:6px;">Phase 3 mencakup: reminder kalibrasi, badge sidebar, banner dashboard, KPI Kalibrasi Health.</div>
    </div>`;
  }
}

// ================================================================
// INIT
// ================================================================
document.addEventListener("DOMContentLoaded", async () => {
  loadUserSession();

  if (userAccessLevel === 'NONE') {
    renderUserWidget();
    setupReadOnlyMode();
    console.warn('[Bootstrap] Akses ditolak — data TIDAK dimuat.');
    return;
  }

  renderUserWidget();
  setupReadOnlyMode();

  window.currentUserRef   = currentSession;
  window.getUserAccess    = getUserAccess;
  window.escapeHtml       = escapeHtml;
  window.showMessage      = showMessage;
  window.showLoading      = showLoading;
  window.hideLoading      = hideLoading;
  window.globalActiveQCData = globalActiveQCData;

  tabHeaders.forEach(tab => {
    tab.addEventListener("click", function () {
      switchTab(this.getAttribute("data-tab"));
    });
  });

  const activeQCTypeFilter = document.getElementById("activeQCTypeFilter");
  if (activeQCTypeFilter) activeQCTypeFilter.addEventListener("change", renderFilteredActiveQC);
  const activeQCSnProduksiFilter = document.getElementById("activeQCSnProduksiFilter");
  if (activeQCSnProduksiFilter) activeQCSnProduksiFilter.addEventListener("input", renderFilteredActiveQC);
  ["passFilterSnCustomer", "passFilterSnProduksi", "passFilterProduct", "passFilterModel"]
    .forEach(id => document.getElementById(id)?.addEventListener("change", renderFilteredHistoryPass));

  const yearSel = document.getElementById("filterTahunKPI");
  const currentYear = new Date().getFullYear();
  if (yearSel) {
    for (let y = currentYear; y >= currentYear - 4; y--) {
      const opt = new Option(String(y), String(y));
      if (y === currentYear) opt.selected = true;
      yearSel.appendChild(opt);
    }
  }

  await loadProductionRequestsForFir();
  loadDashboardKPI();
  loadRequestQC();
  loadActiveQC();
  populateOperatorFilter();

  subscribeRequestQCRealtime();
});

// ================================================================
// FIR COMPAT
// ================================================================
async function loadProductionRequestsForFir() {
  try {
    const { data, error } = await sb.from('production_request').select('*');
    if (error) throw error;
    productionRequests = (data || []).map(r => ({
      REQ_ID: r.req_id,
      PROJECT_NAME: r.project_name,
      COMPANY_NAME: r.company_name,
      MANUFACTURER_NAME: r.manufacturer_name,
      PRODUCT_NAME: r.product_name || r.model || r.project_name || 'INFUSION PUMP',
      MODEL: r.model,
      QTY: r.qty,
      DELIVERY_TARGET: r.delivery_target,
      STATUS: r.status
    }));
    console.log('[QC] productionRequests loaded:', productionRequests.length);
  } catch (e) {
    console.warn('[QC] Gagal load productionRequests:', e.message);
  }
}

// ================================================================
// REALTIME
// ================================================================
function subscribeRequestQCRealtime() {
  if (qcRealtimeChannel) {
    try { qcRealtimeChannel.unsubscribe(); } catch(e) {
      console.warn('[QC Realtime] unsubscribe error:', e.message);
    }
    qcRealtimeChannel = null;
  }

  qcRealtimeChannel = sb
    .channel('qc-requests-global')
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'qc_requests'
    }, (payload) => {
      console.log('[QC Realtime Global] qc_requests', payload);

      if (payload.eventType === 'INSERT') {
        showMessage(`📩 Request QC baru masuk: ${payload.new?.request_no || '-'}`, 'info');
      }

      const active = document.querySelector('.sidebar-item.active')?.getAttribute('data-tab');
      if (active === 'tabRequestQC') loadRequestQC();
      if (active === 'tabActiveQC')  loadActiveQC();
      if (active === 'tabJadwal')    loadJadwal();
      if (active === 'tabDashboard') loadDashboardKPI();
    })
    .subscribe((status) => {
      console.log('[QC Realtime Global] subscribe:', status);
    });
}

// ================================================================
// ✅ [V60-2] NEW: Banner indikator filter operator
// ================================================================
function renderKpiFilterIndicator(filterOperator, reqCount, firCount) {
  const filterCard = document.querySelector('#tabDashboard .filter-card');
  if (!filterCard) return;

  let indicator = document.getElementById('kpiFilterIndicator');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.id = 'kpiFilterIndicator';
    indicator.style.cssText = 'display:none;margin-bottom:1rem;padding:12px 18px;background:rgba(59,130,246,0.12);border:1px solid #3B82F6;border-radius:12px;font-size:0.85rem;color:#93C5FD;line-height:1.5;';
    filterCard.parentNode.insertBefore(indicator, filterCard.nextSibling);
  }

  if (filterOperator !== 'ALL') {
    indicator.style.display = 'block';
    indicator.innerHTML = `
      <i class="fas fa-user-check" style="margin-right:8px;color:#6EE7B7;"></i>
      <strong>Menampilkan data khusus operator: <span style="color:#FCD34D;">${escapeHtml(filterOperator)}</span></strong>
      <div style="font-size:0.78rem;color:#94A3B8;margin-top:4px;">
        Semua KPI, Grade, Diagnostik &amp; Insight di bawah ini mencerminkan performa operator tersebut saja.
        · <b style="color:#93C5FD;">${reqCount}</b> request terkait · <b style="color:#93C5FD;">${firCount}</b> FIR dikerjakan
      </div>
    `;
  } else {
    indicator.style.display = 'none';
    indicator.innerHTML = '';
  }
}

// ================================================================
// ✅ [V60-1] DASHBOARD KPI — filter operator scope BOTH requests & firs
// ================================================================
async function loadDashboardKPI() {
  showLoading();
  try {
    const filterBulan    = document.getElementById("filterBulanKPI")?.value    || 'ALL';
    const filterTahun    = document.getElementById("filterTahunKPI")?.value    || String(new Date().getFullYear());
    const filterOperator = document.getElementById("filterOperatorQC")?.value  || 'ALL';

    const [reqRes, firsRes] = await Promise.all([
      sb.from('qc_requests').select('*'),
      sb.from('production_fir').select('fir_id, is_all_pass, status, submitted_at, prepared_by, test_date, conclusion, qc_request_id, sn_id')
    ]);

    throwIf(reqRes.error); throwIf(firsRes.error);

    let requests = reqRes.data || [];
    let firs     = firsRes.data  || [];

    // Filter periode
    if (filterTahun !== 'ALL') {
      requests = requests.filter(r => {
        const d = new Date(r.request_date || r.created_at);
        return d.getFullYear() === Number(filterTahun);
      });
      firs = firs.filter(f => {
        const d = new Date(f.test_date || f.submitted_at);
        return d.getFullYear() === Number(filterTahun);
      });
    }
    if (filterBulan !== 'ALL') {
      requests = requests.filter(r => {
        const d = new Date(r.request_date || r.created_at);
        return d.getMonth() === Number(filterBulan);
      });
      firs = firs.filter(f => {
        const d = new Date(f.test_date || f.submitted_at);
        return d.getMonth() === Number(filterBulan);
      });
    }

    // ✅ [V60-1] FILTER OPERATOR — scope BOTH requests AND firs
    if (filterOperator !== 'ALL') {
      // 1. FIRs → hanya milik operator ini
      firs = firs.filter(f => f.prepared_by === filterOperator);

      // 2. Kumpulkan request IDs yang terkait operator
      const operatorFirIds = new Set(firs.map(f => f.fir_id).filter(Boolean));
      const operatorHandledReqIds = new Set(firs.map(f => f.qc_request_id).filter(Boolean));

      // 3. Request yang di-assign ke operator via qc_schedules
      let operatorScheduledReqIds = new Set();
      try {
        const [schedByRes, schedInspRes] = await Promise.all([
          sb.from('qc_schedules').select('request_id').eq('scheduled_by', filterOperator),
          sb.from('qc_schedules').select('request_id').eq('inspector', filterOperator)
        ]);
        (schedByRes.data || []).forEach(s => operatorScheduledReqIds.add(s.request_id));
        (schedInspRes.data || []).forEach(s => operatorScheduledReqIds.add(s.request_id));
      } catch (schedErr) {
        console.warn('[KPI] Load operator schedules error:', schedErr.message);
      }

      // 4. Requests → hanya yang terkait operator
      requests = requests.filter(r =>
        (r.latest_fir_id && operatorFirIds.has(r.latest_fir_id)) ||
        operatorHandledReqIds.has(r.id) ||
        operatorScheduledReqIds.has(r.id)
      );
    }

    // ✅ [V60-2] Banner indikator
    renderKpiFilterIndicator(filterOperator, requests.length, firs.length);

    const now = new Date();

    // ---------- HITUNG KPI ----------

    // 1. SLA REQUEST
    const withSched  = requests.filter(r => r.request_date && r.scheduled_at);
    const slaReqOk   = withSched.filter(r => hoursBetween(r.request_date, r.scheduled_at) <= 72);
    const slaReqPct  = withSched.length === 0 ? 100 : Math.round(slaReqOk.length / withSched.length * 100);

    // 2. SLA JOBDESK
    const withDur    = requests.filter(r => r.qc_start_at && r.qc_end_at);
    const slaJobOk   = withDur.filter(r => hoursBetween(r.qc_start_at, r.qc_end_at) <= 24);
    const slaJobPct  = withDur.length === 0 ? 100 : Math.round(slaJobOk.length / withDur.length * 100);

    // 3. FIR COMPLETENESS
    const submittedFirs = firs.filter(f => f.status === 'SUBMITTED');
    const completeFirs  = submittedFirs.filter(isFirComplete);
    const firPct        = submittedFirs.length === 0 ? 100 : Math.round(completeFirs.length / submittedFirs.length * 100);

    // 4. CLOSING RATE
    const submittedIds  = submittedFirs.map(f => f.fir_id);
    const closedIds     = new Set(
      requests
        .filter(r => ['pass', 'fail'].includes(r.status) && r.latest_fir_id && submittedIds.includes(r.latest_fir_id))
        .map(r => r.latest_fir_id)
    );
    const closingPct    = submittedFirs.length === 0 ? 100 : Math.round(closedIds.size / submittedFirs.length * 100);

    // 5. BACKLOG AGING
    // - Global (ALL): pending (belum dijadwalkan) = tanggung jawab tim
    // - Operator: scheduled + in_progress = pekerjaan aktif operator tsb
    let pending;
    if (filterOperator !== 'ALL') {
      pending = requests.filter(r => r.status === 'scheduled' || r.status === 'in_progress');
    } else {
      pending = requests.filter(r => r.status === 'pending');
    }
    const healthyPending = pending.filter(r => hoursBetween(r.request_date, now) <= 72);
    const backlogPct     = pending.length === 0 ? 100 : Math.round(healthyPending.length / pending.length * 100);

    // ---------- RENDER KPI MANAGERIAL ----------
    setKpi('kpiM_SlaReq',  'badgeM_SlaReq',  slaReqPct, slaReqOk.length, withSched.length, slaReqPct >= 90);
    setKpi('kpiM_SlaJob',  'badgeM_SlaJob',  slaJobPct, slaJobOk.length, withDur.length,   slaJobPct >= 90);
    setKpi('kpiM_Fir',     'badgeM_Fir',     firPct,    completeFirs.length, submittedFirs.length, firPct >= 100);
    setKpi('kpiM_Closing', 'badgeM_Closing', closingPct, closedIds.size, submittedFirs.length, closingPct >= 100);
    setKpi('kpiM_Backlog', 'badgeM_Backlog', backlogPct, healthyPending.length, pending.length, backlogPct >= 90);

    const scoreM = Math.round(
      scorePersen(slaReqPct)  * 0.20 +
      scorePersen(slaJobPct)  * 0.25 +
      scorePersen(firPct)     * 0.15 +
      scorePersen(closingPct) * 0.25 +
      scorePersen(backlogPct) * 0.15
    );
    setGrade('gradeM_Circle', 'gradeM_Score', 'gradeM_Desc', scoreM);

    // ---------- RENDER KPI OPERATOR ----------
    setKpi('kpiO_SlaJob',  'badgeO_SlaJob',  slaJobPct, slaJobOk.length, withDur.length, slaJobPct >= 90);
    setKpi('kpiO_Fir',     'badgeO_Fir',     firPct,    completeFirs.length, submittedFirs.length, firPct >= 100);
    setKpi('kpiO_Closing', 'badgeO_Closing', closingPct, closedIds.size, submittedFirs.length, closingPct >= 100);
    setKpi('kpiO_Backlog', 'badgeO_Backlog', backlogPct, healthyPending.length, pending.length, backlogPct >= 90);

    const scoreO = Math.round(
      scorePersen(slaJobPct)  * 0.35 +
      scorePersen(firPct)     * 0.25 +
      scorePersen(closingPct) * 0.30 +
      scorePersen(backlogPct) * 0.10
    );
    setGrade('gradeO_Circle', 'gradeO_Score', 'gradeO_Desc', scoreO);

    // ---------- DIAGNOSTIK ----------
    const passCount = submittedFirs.filter(f => f.is_all_pass === true).length;
    const failCount = submittedFirs.filter(f => f.is_all_pass === false).length;
    const activeCount = requests.filter(r => r.status === 'scheduled' || r.status === 'in_progress').length;

    const aging = { u3: 0, d3_7: 0, d7: 0 };
    pending.forEach(r => {
      const d = hoursBetween(r.request_date, now) / 24;
      if (d <= 3) aging.u3++;
      else if (d <= 7) aging.d3_7++;
      else aging.d7++;
    });

    const avgReq   = withSched.length ? (withSched.reduce((s,r) => s + hoursBetween(r.request_date, r.scheduled_at), 0) / withSched.length) : 0;
    const avgSched = withDur.length   ? (withDur.reduce((s,r)   => s + hoursBetween(r.scheduled_at, r.qc_start_at), 0) / withDur.length)   : 0;
    const avgExec  = withDur.length   ? (withDur.reduce((s,r)   => s + hoursBetween(r.qc_start_at, r.qc_end_at), 0) / withDur.length)     : 0;

    const stages = [
      { name: 'Request → Jadwal', jam: avgReq,   target: 24 },
      { name: 'Jadwal → Mulai',   jam: avgSched, target: 8  },
      { name: 'Mulai → Selesai',  jam: avgExec,  target: 24 }
    ];
    const bottleneck = stages.reduce((a,b) => (b.jam / b.target) > (a.jam / a.target) ? b : a, stages[0]);

    renderDiagnostic({
      totalQC: submittedFirs.length,
      passCount, failCount, activeCount, pendingCount: pending.length,
      aging, bottleneck, stages
    });

    // ---------- AI INSIGHT ----------
    renderInsight({
      pendingCount: pending.length,
      activeCount,
      slaReqPct, slaJobPct, firPct, closingPct, backlogPct,
      passCount, failCount,
      totalRequests: requests.length,
      aging
    });

  } catch (e) {
    console.error("loadDashboardKPI error:", e);
    showMessage("Gagal load KPI: " + e.message, "error");
  } finally {
    hideLoading();
  }
}

// ================================================================
// DIAGNOSTIK
// ================================================================
function renderDiagnostic(d) {
  const grid = document.getElementById('diagnosticGrid');
  if (!grid) return;

  const agingHealth = d.pendingCount === 0 ? 'good' : (d.aging.d7 > 0 ? 'bad' : (d.aging.d3_7 > 0 ? 'warn' : 'good'));

  grid.innerHTML = `
    <div class="diag-card diag-good">
      <div class="diag-label">Total QC Selesai</div>
      <div class="diag-value">${d.totalQC}</div>
      <div class="diag-sub">Pass ${d.passCount} · Fail ${d.failCount}</div>
    </div>
    <div class="diag-card ${d.activeCount > 5 ? 'diag-warn' : 'diag-good'}">
      <div class="diag-label">QC Aktif</div>
      <div class="diag-value">${d.activeCount}</div>
      <div class="diag-sub">Scheduled + In Progress</div>
    </div>
    <div class="diag-card ${agingHealth === 'bad' ? 'diag-bad' : agingHealth === 'warn' ? 'diag-warn' : 'diag-good'}">
      <div class="diag-label">Backlog Aging</div>
      <div class="diag-value">${d.pendingCount}</div>
      <div class="diag-sub">
        <span style="color:#6EE7B7;">&lt;3h: ${d.aging.u3}</span> ·
        <span style="color:#FCD34D;">3–7h: ${d.aging.d3_7}</span> ·
        <span style="color:#FCA5A5;">&gt;7h: ${d.aging.d7}</span>
      </div>
    </div>
    <div class="diag-card diag-warn">
      <div class="diag-label">Bottleneck Terdeteksi</div>
      <div class="diag-value" style="font-size:1rem;">${d.bottleneck.name}</div>
      <div class="diag-sub">${d.bottleneck.jam.toFixed(1)} jam (target ${d.bottleneck.target} jam)</div>
    </div>
    <div class="diag-card">
      <div class="diag-label">Rata-rata Waktu per Tahap</div>
      <div style="margin-top:6px; font-size:0.78rem; color:#CBD5E1; line-height:1.7;">
        ${d.stages.map(s =>
          `<div>${s.name}: <strong style="color:${s.jam > s.target ? '#FCA5A5' : '#6EE7B7'};">${s.jam.toFixed(1)}j</strong></div>`
        ).join('')}
      </div>
    </div>
  `;
}

// ================================================================
// AI INSIGHT
// ================================================================
function renderInsight(ctx) {
  const { pendingCount, activeCount, slaReqPct, slaJobPct, firPct, closingPct, backlogPct, totalRequests, aging } = ctx;
  let kendalaHtml = '';
  let saranHtml = '';
  let hasIssue = false;

  if (aging?.d7 > 0) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">🔴 Ada <strong>${aging.d7} request pending &gt; 7 hari</strong> — prioritas hari ini.</div>`;
    saranHtml  += `<div class="insight-item"><strong>Segera jadwalkan</strong> request aging &gt; 7 hari.</div>`;
  }
  if (pendingCount > 5) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">Pending <strong>${pendingCount} request</strong> menumpuk.</div>`;
    saranHtml  += `<div class="insight-item">Buat jadwal untuk request yang menumpuk.</div>`;
  }
  if (activeCount > 5) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item"><strong>${activeCount} QC aktif</strong> — indikasi beban eksekusi tinggi.</div>`;
    saranHtml  += `<div class="insight-item">Evaluasi beban QC aktif; selesaikan satu per satu.</div>`;
  }
  if (slaJobPct < 90 && totalRequests > 0) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">SLA Jobdesk <strong>${slaJobPct}%</strong> (target ≥ 90%).</div>`;
    saranHtml  += `<div class="insight-item">Selesaikan FIR ≤ 1 hari setelah mulai.</div>`;
  }
  if (slaReqPct < 90 && totalRequests > 0) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">SLA Request <strong>${slaReqPct}%</strong> (target ≥ 90%).</div>`;
    saranHtml  += `<div class="insight-item">Percepat penjadwalan request.</div>`;
  }
  if (firPct < 100 && totalRequests > 0) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">FIR Completeness <strong>${firPct}%</strong> — ada FIR tidak lengkap.</div>`;
    saranHtml  += `<div class="insight-item">Lengkapi conclusion, prepared_by, dan timestamp FIR.</div>`;
  }
  if (closingPct < 100 && totalRequests > 0) {
    hasIssue = true;
    kendalaHtml += `<div class="insight-item">Closing Rate <strong>${closingPct}%</strong> — ada FIR belum dipropagasi.</div>`;
    saranHtml  += `<div class="insight-item">Kirim hasil FIR ke Service / Finish Good.</div>`;
  }

  if (!hasIssue) {
    kendalaHtml = `<div class="insight-item" style="border-left-color:#10B981;">✅ Tidak ada kendala kritikal. Sistem QC sehat.</div>`;
    saranHtml   = `<div class="insight-item" style="border-left-color:#10B981;">✅ Pertahankan ritme. Pantau SLA & backlog secara berkala.</div>`;
  }

  document.getElementById("kpiKendalaText").innerHTML = kendalaHtml;
  document.getElementById("kpiSaranText").innerHTML   = saranHtml;
}

async function populateOperatorFilter() {
  try {
    const { data } = await sb.from('production_fir').select('prepared_by');
    const set = new Set((data || []).map(x => (x.prepared_by || '').trim()).filter(Boolean));
    const sel = document.getElementById("filterOperatorQC");
    if (!sel) return;
    const current = sel.value;
    sel.innerHTML = '<option value="ALL">-- Semua --</option>';
    [...set].sort().forEach(op => sel.appendChild(new Option(op, op)));
    if (current) sel.value = current;
  } catch (e) { console.warn('populateOperatorFilter:', e); }
}

// ================================================================
// LIST REQUEST QC
// ================================================================
async function loadRequestQC() {
  showLoading();
  const container = document.getElementById("requestQCContainer");
  try {
    const q = (document.getElementById("reqSearch")?.value || '').trim();
    const srcFilter = (document.getElementById("reqSourceFilter")?.value || '').trim();
    const statusFilter = (document.getElementById("reqStatusFilter")?.value || '').trim();

    let query = sb.from('qc_requests').select('*').order('request_date', { ascending: false });

    if (srcFilter) query = query.eq('source', srcFilter);
    if (statusFilter) query = query.eq('status', statusFilter);

    const { data, error } = await query;
    throwIf(error);

    let rows = data || [];
    rows = rows.filter(r => r.status !== 'pass' && r.status !== 'fail');

    if (q) {
      const qq = q.toLowerCase();
      rows = rows.filter(r =>
        (r.request_no   || '').toLowerCase().includes(qq) ||
        (r.sn_produksi  || '').toLowerCase().includes(qq) ||
        (r.sn_customer  || '').toLowerCase().includes(qq) ||
        (r.product      || '').toLowerCase().includes(qq) ||
        (r.no_service   || '').toLowerCase().includes(qq)
      );
    }

    globalRequestQCData = rows;
    renderRequestQC(rows);
  } catch (e) {
    console.error('[QC] loadRequestQC error:', e);
    let hint = '';
    if (e.message && e.message.includes('does not exist')) {
      hint = `<div style="font-size:0.75rem; margin-top:8px; color:#FCD34D;">Tabel <code>qc_requests</code> belum dibuat. Jalankan DDL SQL terlebih dahulu di Supabase SQL Editor.</div>`;
    }
    container.innerHTML = `<div class="text-center" style="padding:15px; color:#FCA5A5;">Error: ${escapeHtml(e.message)}${hint}</div>`;
  } finally { hideLoading(); }
}

function renderRequestQC(rows) {
  const container = document.getElementById("requestQCContainer");
  if (!rows.length) {
    container.innerHTML = `
      <div class="text-center text-muted" style="padding:2rem;">
        <i class="fas fa-inbox" style="font-size:2rem; margin-bottom:0.8rem; opacity:0.4;"></i>
        <div>Belum ada request QC.</div>
        <div style="font-size:0.75rem; margin-top:6px;">Request akan muncul otomatis setelah dikirim dari halaman Service / Produksi.</div>
      </div>`;
    return;
  }

  let html = `
    <table class="service-table">
      <thead>
        <tr>
          <th>Request No</th><th>Tanggal</th><th>Sumber</th><th>No Service</th>
          <th>Produk / Type</th>
          <th>SN Customer</th><th>SN Produksi</th>
          <th>Priority</th><th>Status</th><th>Aksi</th>
        </tr>
      </thead><tbody>`;

  rows.forEach(r => {
    let actionBtn = '<span style="color:#94A3B8; font-size:0.75rem;">—</span>';

    if (r.status === 'pending') {
      actionBtn = `<button class="btn-success" onclick="openScheduleModal('${r.id}')"><i class="fas fa-check"></i> Konfirmasi &amp; Jadwalkan</button>`;
    } else if (r.status === 'scheduled') {
      actionBtn = `<button class="btn-warning" onclick="openScheduleModal('${r.id}')"><i class="fas fa-edit"></i> Ubah Jadwal</button>`;
    } else if (r.status === 'in_progress') {
      actionBtn = `<button class="btn-warning" onclick="startExecutionQC('${r.id}')"><i class="fas fa-edit"></i> Lanjutkan FIR</button>`;
    } else if (r.status === 'rework') {
      actionBtn = `<button class="btn-warning" onclick="openScheduleModal('${r.id}')"><i class="fas fa-redo"></i> Jadwalkan Ulang</button>`;
    }

    html += `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no || '-')}</strong></td>
        <td style="font-size:0.75rem;">${formatDateTime(r.request_date)}</td>
        <td>${escapeHtml(r.source || '-')}</td>
        <td>${escapeHtml(r.no_service || '-')}</td>
        <td>${escapeHtml(r.product || '-')}<br><small style="color:#94A3B8;">${escapeHtml(r.product_type || '')}</small></td>
        <td>${snCustomerCell(r.sn_customer)}</td>
        <td>${snProduksiCell(r.sn_produksi)}</td>
        <td>${escapeHtml(r.priority || 'normal')}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${actionBtn}</td>
      </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

// ================================================================
// JADWAL QC
// ================================================================
async function openScheduleModal(requestId) {
  if (!requireAccess()) return;

  const r = globalRequestQCData.find(x => x.id === requestId);
  if (!r) {
    const { data, error } = await sb.from('qc_requests').select('*').eq('id', requestId).maybeSingle();
    if (error || !data) { showMessage('Request tidak ditemukan.', 'error'); return; }
    globalRequestQCData.push(data);
    return openScheduleModal(requestId);
  }

  currentScheduleRequestId = requestId;

  document.getElementById("scheduleRequestInfo").innerHTML = `
    <div><strong>Request:</strong> <span style="color:#FCD34D;">${escapeHtml(r.request_no)}</span></div>
    <div><strong>Produk:</strong> ${escapeHtml(r.product || '-')} / ${escapeHtml(r.product_type || '-')}</div>
    <div><strong>SN Customer:</strong> <span style="color:#FCD34D;">${escapeHtml(r.sn_customer || '-')}</span></div>
    <div><strong>SN Produksi:</strong> <span style="color:#6EE7B7;">${escapeHtml(r.sn_produksi || '-')}</span></div>
  `;

  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);
  document.getElementById("schedDate").value = today;
  document.getElementById("schedTime").value = nowTime;
  document.getElementById("schedInspector").value = '';
  document.getElementById("schedNotes").value = '';

  document.getElementById("scheduleModal").classList.add("show");
}

function closeScheduleModal() {
  document.getElementById("scheduleModal").classList.remove("show");
  currentScheduleRequestId = null;
}

async function saveQCSchedule() {
  if (!requireAccess()) return;

  const reqId = currentScheduleRequestId;
  if (!reqId) return;

  const schedDate = document.getElementById("schedDate").value;
  const schedTime = document.getElementById("schedTime").value;
  const inspector = document.getElementById("schedInspector").value.trim();
  const notes = document.getElementById("schedNotes").value.trim();

  if (!schedDate || !schedTime) { showMessage("Tanggal & jam wajib diisi.", "error"); return; }

  showLoading();
  try {
    const reqRow = globalRequestQCData.find(x => x.id === reqId) || {};
    const snCustomer = reqRow.sn_customer || null;

    const { error: e1 } = await sb.from('qc_schedules').insert([{
      request_id: reqId,
      scheduled_date: schedDate,
      scheduled_time: schedTime + (schedTime.length === 5 ? ':00' : ''),
      scheduled_by: inspector || 'QC Team',
      inspector: inspector || null,
      notes: notes || null,
      status: 'active',
      sn_customer: snCustomer
    }]);
    throwIf(e1);

    const scheduledAt = new Date(`${schedDate}T${schedTime}`).toISOString();
    const { error: e2 } = await sb.from('qc_requests').update({
      status: 'scheduled',
      scheduled_at: scheduledAt
    }).eq('id', reqId);
    throwIf(e2);

    showMessage("Jadwal QC tersimpan.", "success");
    closeScheduleModal();
    loadRequestQC();
    loadJadwal();
    loadActiveQC();
    loadDashboardKPI();
  } catch (e) {
    showMessage("Gagal simpan jadwal: " + e.message, "error");
  } finally { hideLoading(); }
}

async function loadJadwal() {
  showLoading();
  const container = document.getElementById("jadwalContainer");
  try {
    const { data, error } = await sb.from('qc_schedules')
      .select('*, qc_requests(request_no, req_id, product, product_type, sn_customer, sn_produksi, source)')
      .order('scheduled_date', { ascending: false })
      .order('scheduled_time', { ascending: false });
    throwIf(error);

    cachedJadwalData = data || [];
    renderJadwalList(cachedJadwalData);
  } catch (e) {
    container.innerHTML = `<div class="text-center" style="padding:15px; color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally { hideLoading(); }
}

function renderJadwalList(rows) {
  const container = document.getElementById("jadwalContainer");
  if (!rows.length) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:15px;">Belum ada jadwal QC.</div>`;
    return;
  }

  let html = `
    <table class="service-table">
      <thead><tr>
        <th>Schedule No</th><th>Tanggal</th><th>Jam</th><th>Request No</th>
        <th>Produk</th><th>Tipe/Model Unit</th>
        <th>SN Customer</th><th>SN Produksi</th>
        <th>Petugas</th><th>Status</th>
      </tr></thead><tbody>`;

  rows.forEach(s => {
    const req = s.qc_requests || {};
    const snCustomer = req.sn_customer || s.sn_customer || null;
    html += `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(s.schedule_no || '-')}</strong></td>
        <td>${formatTanggal(s.scheduled_date)}</td>
        <td>${escapeHtml(s.scheduled_time || '-')}</td>
        <td>${escapeHtml(req.request_no || '-')}</td>
        <td>${escapeHtml(req.product || '-')}</td>
        <td>${escapeHtml(resolveQcProductType(req) || '-')}</td>
        <td>${snCustomerCell(snCustomer)}</td>
        <td>${snProduksiCell(req.sn_produksi)}</td>
        <td>${escapeHtml(s.scheduled_by || '-')}</td>
        <td>${statusBadge(s.status === 'done' ? 'pass' : 'scheduled')}</td>
      </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

// ================================================================
// QC AKTIF
// ================================================================
async function loadActiveQC() {
  showLoading();
  const container = document.getElementById("activeQCContainer");
  try {
    const { data, error } = await sb.from('qc_requests')
      .select('*, qc_schedules(schedule_no, scheduled_date, scheduled_time, inspector)')
      .in('status', ['scheduled', 'in_progress'])
      .order('scheduled_at', { ascending: true });
    throwIf(error);

    globalActiveQCData = (data || []).sort((a, b) => {
      const snA = String(a.sn_produksi || '').trim();
      const snB = String(b.sn_produksi || '').trim();
      if (!snA) return snB ? 1 : 0;
      if (!snB) return -1;
      return snA.localeCompare(snB, 'id', { numeric: true, sensitivity: 'base' });
    });
    window.globalActiveQCData = globalActiveQCData;
    populateActiveQCTypeFilter(globalActiveQCData);
    renderFilteredActiveQC();
  } catch (e) {
    console.error('[QC] loadActiveQC error:', e);
    globalActiveQCData = [];
    window.globalActiveQCData = [];
    container.innerHTML = `<div class="text-center" style="padding:15px; color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally { hideLoading(); }
}

function getActiveQCTypeKey(request) {
  const productType = String(resolveQcProductType(request) || '').trim();
  return productType ? productType.toLowerCase() : '__empty__';
}

function populateActiveQCTypeFilter(rows) {
  const select = document.getElementById("activeQCTypeFilter");
  if (!select) return;

  const selected = select.value;
  const types = new Map();
  rows.forEach(request => {
    const key = getActiveQCTypeKey(request);
    const label = String(resolveQcProductType(request) || '').trim() || 'Belum diisi';
    if (!types.has(key)) types.set(key, label);
  });

  select.innerHTML = '';
  select.add(new Option('Semua Type', ''));
  [...types.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'id'))
    .forEach(([key, label]) => select.add(new Option(label, key)));

  select.value = types.has(selected) ? selected : '';
}

function renderFilteredActiveQC() {
  const selectedType = document.getElementById("activeQCTypeFilter")?.value || '';
  const selectedSnProduksi = (document.getElementById("activeQCSnProduksiFilter")?.value || '').trim().toLowerCase();
  const rows = globalActiveQCData.filter(request => {
    const matchesType = !selectedType || getActiveQCTypeKey(request) === selectedType;
    const snProduksi = String(request.sn_produksi || '').trim().toLowerCase();
    return matchesType && (!selectedSnProduksi || snProduksi.includes(selectedSnProduksi));
  });
  renderActiveQC(rows);
}

function renderActiveQC(rows) {
  const container = document.getElementById("activeQCContainer");
  if (!rows.length) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:15px;">Tidak ada QC aktif.</div>`;
    return;
  }

  let html = `
    <table class="service-table">
      <thead><tr>
        <th>Request No</th><th>Jadwal</th><th>Produk</th><th>Type</th>
        <th>SN Customer</th><th>SN Produksi</th>
        <th>Status</th><th>Aksi</th>
      </tr></thead><tbody>`;

  rows.forEach(r => {
    const s = (r.qc_schedules && r.qc_schedules[0]) || {};
    const jadwal = s.scheduled_date
      ? `${formatTanggal(s.scheduled_date)} ${s.scheduled_time || ''}`
      : (r.scheduled_at ? formatDateTime(r.scheduled_at) : '-');

    const btnLabel = r.status === 'in_progress'
      ? `<i class="fas fa-edit"></i> Lanjutkan FIR`
      : `<i class="fas fa-play"></i> Mulai QC (FIR)`;

    html += `
      <tr>
        <td><strong style="color:#FCD34D;">${escapeHtml(r.request_no || '-')}</strong></td>
        <td style="font-size:0.75rem;">${jadwal}</td>
        <td>${escapeHtml(r.product || '-')}</td>
        <td>${escapeHtml(resolveQcProductType(r) || '-')}</td>
        <td>${snCustomerCell(r.sn_customer)}</td>
        <td>${snProduksiCell(r.sn_produksi)}</td>
        <td>${statusBadge(r.status)}</td>
        <td style="white-space:nowrap;">
          <button class="btn-success" onclick="startExecutionQC('${r.id}')">${btnLabel}</button>
          ${r.status === 'in_progress' ? `<button class="btn-secondary" onclick="editExecutionQC('${r.id}')"><i class="fas fa-edit"></i> Edit Hasil</button>` : ''}
          <button class="btn-warning"
                  onclick="handleConsumableClick('${r.id}')"
                  style="background:rgba(139,92,246,0.25);border-color:#8B5CF6;color:#C4B5FD;">
            <i class="fas fa-pills"></i> Consumable
          </button>
        </td>
      </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

function handleConsumableClick(requestId) {
  if (window.QCTools && typeof window.QCTools.openConsumableUsageModal === 'function') {
    try {
      window.QCTools.openConsumableUsageModal(requestId);
    } catch (err) {
      console.error('[QC] openConsumableUsageModal sync error:', err);
      showMessage('Gagal buka modal Consumable: ' + (err.message || 'unknown error'), 'error');
    }
  } else {
    console.error('[QC] QCTools.openConsumableUsageModal tidak tersedia');
    showMessage(
      '⚠️ Modul QC Tools belum dimuat. Pastikan file "qc-request-tools.js" ada di folder project dan sudah reload halaman.',
      'warning'
    );
  }
}

// ================================================================
// QC EXECUTION — BRIDGE ke fir.js
// ================================================================
async function startExecutionQC(requestId) {
  if (!requireAccess()) return;

  let r = globalActiveQCData.find(x => x.id === requestId);
  if (!r) {
    const { data } = await sb.from('qc_requests').select('*').eq('id', requestId).maybeSingle();
    r = data;
  }
  if (!r) { showMessage("Request tidak ditemukan.", "error"); return; }

  currentQcRequestId = requestId;
  window.currentQcRequestId = requestId;
  window.currentQcSnId = r.sn_id || null;

  if (r.status !== 'in_progress') {
    const { error } = await sb.from('qc_requests').update({
      status: 'in_progress',
      qc_start_at: new Date().toISOString()
    }).eq('id', requestId);
    if (error) console.warn('update in_progress:', error.message);
  }

  await openFirForRequest(requestId);
}

async function openFirForRequest(requestId, allowAllStages = false) {
  if (!requireAccess()) return;

  let r = globalActiveQCData.find(x => x.id === requestId);
  if (!r) {
    const { data } = await sb.from('qc_requests').select('*').eq('id', requestId).maybeSingle();
    r = data;
  }
  if (!r) { showMessage("Request tidak ditemukan.", "error"); return; }

  if (typeof window.openFirModal !== 'function') {
    showMessage("Modul FIR belum siap. Cek fir.js.", "error");
    return;
  }

  const productType = resolveQcProductType(r);
  if (String(r.product || '').toUpperCase().includes('PATIENT MONITOR')
      && !/\b(P15|S12)\b/i.test(productType)) {
    showMessage(
      "Tipe/model Patient Monitor belum tercatat sebagai P15 atau S12. Lengkapi tipe/model QC sebelum membuka FIR.",
      "error"
    );
    return;
  }

  window.currentQcRequestId = requestId;
  window.currentQcSnId = r.sn_id || null;

  try {
    await window.openFirModal({
      snId:         r.sn_id || null,
      product:      r.product,
      product_type: productType || null,
      sn_produksi:  r.sn_produksi,
      sn_customer:  r.sn_customer,
      req_id:       r.req_id,
      qcRequestId:  requestId,
      allowAllStages
    });
  } catch (e) {
    console.error('[QC] openFirForRequest error:', e);
    showMessage("Gagal buka FIR: " + e.message, "error");
  }
}

async function editExecutionQC(requestId) {
  if (!requireAccess()) return;
  await openFirForRequest(requestId, true);
}

// ================================================================
// HOOK — setelah FIR di-submit, update qc_requests
// ================================================================
(function patchSubmitFir() {
  document.addEventListener('DOMContentLoaded', () => {
    const orig = window.submitFir;
    if (typeof orig !== 'function') {
      console.warn('[QC] submitFir tidak ditemukan — hook dilewati.');
      return;
    }

    window.submitFir = async function () {
      if (userAccessLevel === 'NONE' || userAccessLevel === 'READ') {
        showMessage('🚫 Akses ditolak / Read-Only.', 'error');
        return;
      }

      const ctx = {
        qcRequestId: window.currentQcRequestId,
        snId: window.currentQcSnId
              || (typeof currentFirData !== 'undefined' && currentFirData
                    ? currentFirData.SN_ID
                    : null)
      };

      const submitted = await orig.apply(this, arguments);
      if (submitted !== true) return;

      if (!ctx.qcRequestId) return;

      try {
        let fir = null;

        try {
          const byReq = await sb.from('production_fir')
            .select('fir_id, is_all_pass, status, submitted_at, conclusion')
            .eq('qc_request_id', ctx.qcRequestId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          fir = byReq.data;
        } catch (e) {
          console.warn('[QC] lookup qc_request_id dilewati:', e.message);
        }

        if (!fir && ctx.snId) {
          const bySn = await sb.from('production_fir')
            .select('fir_id, is_all_pass, status, submitted_at, conclusion')
            .eq('sn_id', ctx.snId)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          fir = bySn.data;
        }

        if (!fir || fir.status !== 'SUBMITTED') return;

        const { error: requestUpdateError } = await sb.from('qc_requests').update({
          status: 'approval_pending',
          latest_fir_id: fir.fir_id
        }).eq('id', ctx.qcRequestId);
        if (requestUpdateError) throw requestUpdateError;

        window.currentQcRequestId = null;
        window.currentQcSnId = null;
        currentQcRequestId = null;

        showMessage('FIR dikirim ke PJT untuk approval dan tanda tangan digital.', 'success');

        loadActiveQC();
        loadRequestQC();
        loadDashboardKPI();
        populateOperatorFilter();
      } catch (e) {
        console.warn('[QC] post-FIR sync error:', e);
      }
    };
  });
})();

// ================================================================
// HISTORY PASS / FAIL
// ================================================================
async function loadHistoryPass() {
  showLoading();
  const container = document.getElementById("historyPassContainer");
  try {
    const { data, error } = await sb.from('production_fir')
      .select('fir_id, fir_number, sn_id, sn_produksi, sn_customer, product_name, model, test_date, submitted_at, prepared_by, checked_by, conclusion, status, is_all_pass, qc_request_id, req_id, fail_reason')
      .eq('is_all_pass', true)
      .eq('status', 'SUBMITTED')
      .order('submitted_at', { ascending: false });
    throwIf(error);

    globalHistoryPassData = await enrichFirListWithSource(data || []);
    populateHistoryPassFilters(globalHistoryPassData);
    renderFilteredHistoryPass();
  } catch (e) {
    globalHistoryPassData = [];
    populateHistoryPassFilters([]);
    container.innerHTML = `<div class="text-center" style="padding:15px; color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally { hideLoading(); }
}

function getHistoryPassFilterKey(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized ? `value:${normalized}` : '__empty__';
}

function populateHistoryPassFilters(rows) {
  const filters = [
    { id: 'passFilterSnCustomer', field: 'sn_customer', allLabel: 'Semua SN Customer' },
    { id: 'passFilterSnProduksi', field: 'sn_produksi', allLabel: 'Semua SN Produksi' },
    { id: 'passFilterProduct', field: 'product_name', allLabel: 'Semua Produk' },
    { id: 'passFilterModel', field: 'model', allLabel: 'Semua Model' }
  ];

  filters.forEach(({ id, field, allLabel }) => {
    const select = document.getElementById(id);
    if (!select) return;

    const selected = select.value;
    const options = new Map();
    rows.forEach(row => {
      const value = String(row[field] || '').trim();
      const key = getHistoryPassFilterKey(value);
      if (!options.has(key)) options.set(key, value || 'Belum diisi');
    });

    select.innerHTML = '';
    select.add(new Option(allLabel, ''));
    [...options.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'id', { numeric: true, sensitivity: 'base' }))
      .forEach(([key, label]) => select.add(new Option(label, key)));
    select.value = options.has(selected) ? selected : '';
  });
}

function renderFilteredHistoryPass() {
  const filters = [
    { id: 'passFilterSnCustomer', field: 'sn_customer' },
    { id: 'passFilterSnProduksi', field: 'sn_produksi' },
    { id: 'passFilterProduct', field: 'product_name' },
    { id: 'passFilterModel', field: 'model' }
  ];
  const rows = globalHistoryPassData.filter(row =>
    filters.every(({ id, field }) => {
      const selected = document.getElementById(id)?.value || '';
      return !selected || getHistoryPassFilterKey(row[field]) === selected;
    })
  );
  renderHistoryTable(rows, document.getElementById("historyPassContainer"), true);
}

async function loadHistoryFail() {
  showLoading();
  const container = document.getElementById("historyFailContainer");
  try {
    const q = (document.getElementById("failSearch")?.value || '').trim();
    let query = sb.from('production_fir')
      .select('fir_id, fir_number, sn_id, sn_produksi, sn_customer, product_name, model, test_date, submitted_at, prepared_by, checked_by, conclusion, status, is_all_pass, qc_request_id, req_id, fail_reason')
      .eq('is_all_pass', false)
      .eq('status', 'SUBMITTED')
      .order('submitted_at', { ascending: false });

    const { data, error } = await query;
    throwIf(error);

    let rows = data || [];
    if (q) {
      const qq = q.toLowerCase();
      rows = rows.filter(r =>
        (r.fir_number  || '').toLowerCase().includes(qq) ||
        (r.sn_produksi || '').toLowerCase().includes(qq) ||
        (r.product_name|| '').toLowerCase().includes(qq)
      );
    }

    rows = await enrichFirListWithSource(rows);
    rows = await enrichFailedServiceStatuses(rows);
    renderHistoryTable(rows, container, false);
  } catch (e) {
    container.innerHTML = `<div class="text-center" style="padding:15px; color:#FCA5A5;">Error: ${escapeHtml(e.message)}</div>`;
  } finally { hideLoading(); }
}

async function enrichFailedServiceStatuses(rows) {
  if (!rows.length) return rows;

  const requestByFirId = {};
  const firMarkers = rows.map(r => `NAB QC Center|FIR:${r.fir_id}`);
  const batchSize = 100;

  for (let i = 0; i < firMarkers.length; i += batchSize) {
    const { data, error } = await sb.from('request')
      .select('request_id, nama_pemohon, status')
      .in('nama_pemohon', firMarkers.slice(i, i + batchSize));
    throwIf(error);
    (data || []).forEach(request => {
      const match = String(request.nama_pemohon || '').match(/\|FIR:(.+)$/);
      if (match) requestByFirId[match[1]] = request;
    });
  }

  const legacySerials = [...new Set(rows.flatMap(row =>
    [row.sn_customer, row.sn_produksi].filter(Boolean)
  ))];
  const legacyRequests = [];
  for (let i = 0; i < legacySerials.length; i += batchSize) {
    const { data, error } = await sb.from('request')
      .select('request_id, nama_pemohon, status, serial_number, instansi, nama_alat, tipe')
      .eq('nama_pemohon', 'NAB QC Center')
      .in('serial_number', legacySerials.slice(i, i + batchSize));
    throwIf(error);
    legacyRequests.push(...(data || []));
  }

  const usedLegacyRequestIds = new Set();
  rows.forEach(row => {
    if (requestByFirId[row.fir_id]) return;
    const expectedSerial = row.sn_customer || row.sn_produksi;
    const candidates = legacyRequests.filter(request =>
      !usedLegacyRequestIds.has(request.request_id)
      && request.serial_number === expectedSerial
      && (!row.sn_produksi || request.instansi === row.sn_produksi)
    );
    const productMatch = candidates.find(request =>
      (!row.product_name || request.nama_alat === row.product_name)
      && (!row.model || request.tipe === row.model)
    );
    const legacyRequest = productMatch || candidates[0];
    if (legacyRequest) {
      requestByFirId[row.fir_id] = legacyRequest;
      usedLegacyRequestIds.add(legacyRequest.request_id);
    }
  });

  const requestIds = [...new Set(Object.values(requestByFirId).map(r => r.request_id).filter(Boolean))];
  const serviceByRequestId = {};
  for (let i = 0; i < requestIds.length; i += batchSize) {
    const { data, error } = await sb.from('service')
      .select('request_id, no_service, status')
      .in('request_id', requestIds.slice(i, i + batchSize));
    throwIf(error);
    (data || []).forEach(service => { serviceByRequestId[service.request_id] = service; });
  }

  const legacyNoServices = [...new Set(rows
    .filter(r => !requestByFirId[r.fir_id] && r._no_service)
    .map(r => r._no_service))];
  const legacyServiceByNo = {};
  for (let i = 0; i < legacyNoServices.length; i += batchSize) {
    const { data, error } = await sb.from('service')
      .select('no_service, status')
      .in('no_service', legacyNoServices.slice(i, i + batchSize));
    throwIf(error);
    (data || []).forEach(service => { legacyServiceByNo[service.no_service] = service; });
  }

  return rows.map(row => {
    const request = requestByFirId[row.fir_id];
    const service = request
      ? serviceByRequestId[request.request_id]
      : legacyServiceByNo[row._no_service];
    return {
      ...row,
      _service_status: service?.status || (request ? 'Menunggu Service' : 'Belum dikirim ke Service')
    };
  });
}

function renderHistoryTable(rows, container, isPass) {
  if (!rows.length) {
    container.innerHTML = `<div class="text-center text-muted" style="padding:15px;">Belum ada history ${isPass ? 'PASS' : 'FAIL'}.</div>`;
    return;
  }

  const showFailReason = !isPass;

  let html = `
    <table class="service-table">
      <thead><tr>
        <th>FIR Number</th><th>Tanggal</th>
        <th>SN Customer</th><th>SN Produksi</th>
        <th>Produk</th><th>Model</th><th>Inspector</th>
        <th>Sumber</th>
        <th>Kesimpulan</th>
        ${showFailReason ? '<th>Alasan Failed</th><th>Status Service</th>' : ''}
        <th>Aksi</th>
      </tr></thead><tbody>`;

  rows.forEach(r => {
    const kesimpulan = r.is_all_pass
      ? `<span style="color:#10B981; font-weight:600;">✅ LAIK PAKAI</span>`
      : `<span style="color:#EF4444; font-weight:600;">❌ TIDAK LAIK</span>`;

    const sourceHtml = sourceCell(r._source, r._no_service);

    const failReasonHtml = showFailReason
      ? `<td style="max-width:260px; color:#FCA5A5; font-size:0.75rem; word-break:break-word;">${escapeHtml(r.fail_reason || '-')}</td>`
      : '';
    const serviceStatusHtml = showFailReason
      ? `<td>${escapeHtml(r._service_status || 'Belum dikirim ke Service')}</td>`
      : '';

    html += `
      <tr>
        <td><strong style="color:#FCD34D; font-family:monospace;">${escapeHtml(r.fir_number || '-')}</strong></td>
        <td style="font-size:0.75rem;">${formatTanggal(r.submitted_at || r.test_date)}</td>
        <td>${snCustomerCell(r.sn_customer)}</td>
        <td><strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi || '-')}</strong></td>
        <td>${escapeHtml(r.product_name || '-')}</td>
        <td>${escapeHtml(r.model || '-')}</td>
        <td>${escapeHtml(r.prepared_by || '-')}</td>
        <td>${sourceHtml}</td>
        <td>${kesimpulan}</td>
        ${failReasonHtml}
        ${serviceStatusHtml}
        <td style="white-space:nowrap;">
          <button class="btn-secondary" onclick="printFirFromQC('${r.fir_id}')" title="Print A4">
            <i class="fas fa-print"></i>
          </button>
          <button class="btn-secondary" onclick="emailFirFromQC('${r.fir_id}')" title="Email">
            <i class="fas fa-envelope"></i>
          </button>
          <button class="btn-success" onclick="${showFailReason ? `sendFailedFirToService('${r.fir_id}')` : `sendFirToDestination('${r.fir_id}', '${r._source || 'production'}')`}" title="${showFailReason ? 'Kirim ke List Request Service' : 'Kirim Hasil QC'}">
            <i class="fas fa-paper-plane"></i> ${showFailReason ? 'Kirim ke Service' : 'Kirim'}
          </button>
        </td>
      </tr>`;
  });
  html += `</tbody></table>`;
  container.innerHTML = html;
}

async function sendFailedFirToService(firId) {
  if (!requireAccess() || !firId) return;
  if (!confirm('Kirim unit QC FAILED ini ke LIST REQUEST SERVICE untuk ditindaklanjuti?')) return;

  showLoading();
  try {
    const { data: fir, error: firError } = await sb.from('production_fir')
      .select('*')
      .eq('fir_id', firId)
      .maybeSingle();
    if (firError) throw firError;
    if (!fir) {
      showMessage('FIR tidak ditemukan.', 'error');
      return;
    }

    let qcRequest = null;
    if (fir.qc_request_id) {
      const { data, error } = await sb.from('qc_requests')
        .select('*')
        .eq('id', fir.qc_request_id)
        .maybeSingle();
      if (error) throw error;
      qcRequest = data;
    }
    if (!qcRequest && fir.sn_id) {
      const { data, error } = await sb.from('qc_requests')
        .select('*')
        .eq('sn_id', fir.sn_id)
        .order('request_date', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      qcRequest = data;
    }

    const now = new Date();
    const requestId = await generateServiceRequestId(
      qcRequest?.source,
      qcRequest?.requester_divisi,
      now
    );
    const { data: existing, error: existingError } = await sb.from('request')
      .select('request_id')
      .eq('nama_pemohon', `NAB QC Center|FIR:${fir.fir_id}`)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      showMessage(`Request Service untuk FIR ${fir.fir_number || fir.fir_id} sudah pernah dikirim.`, 'warning');
      return;
    }

    const { error: insertError } = await sb.from('request').insert([{
      request_id: requestId,
      tanggal_request: now.toISOString().slice(0, 10),
      jam_request: now.toTimeString().slice(0, 8),
      nama_alat: fir.product_name || 'Unit QC Failed',
      tipe: fir.model || '',
      serial_number: fir.sn_customer || fir.sn_produksi || '',
      kerusakan: `QC FAILED${fir.fail_reason ? `: ${fir.fail_reason}` : fir.conclusion ? `: ${fir.conclusion}` : ''}`,
      instansi: fir.sn_produksi || '',
      divisi: qcRequest?.requester_divisi || (qcRequest?.source === 'production' ? 'Produksi' : 'Customer / Subdis'),
      nama_pemohon: `NAB QC Center|FIR:${fir.fir_id}`,
      prioritas: 'NORMAL',
      status: 'REQUEST'
    }]);
    if (insertError) throw insertError;

    showMessage(`✅ FIR ${fir.fir_number || fir.fir_id} dikirim ke LIST REQUEST SERVICE dengan ID ${requestId}.`, 'success');
    await loadHistoryFail();
  } catch (e) {
    console.error('[QC] sendFailedFirToService:', e);
    showMessage('Gagal mengirim ke Request Service: ' + e.message, 'error');
  } finally {
    hideLoading();
  }
}

async function generateServiceRequestId(source, division, date = new Date()) {
  const sourceValue = String(source || '').toLowerCase();
  const divisionValue = String(division || '').toLowerCase();
  const isProduction = sourceValue === 'production'
    || divisionValue.includes('produksi')
    || divisionValue.includes('production');
  const code = isProduction ? 'PRD' : 'CST';
  const prefix = `SRV ${date.getFullYear()}/${code}/`;
  const { data, error } = await sb.from('request')
    .select('request_id')
    .like('request_id', `${prefix}%`)
    .order('request_id', { ascending: false })
    .limit(1)
    .maybeSingle();
  throwIf(error);

  const match = String(data?.request_id || '').match(/\/(\d+)$/);
  const lastNumber = match ? Number(match[1]) : 0;
  return `${prefix}${String(lastNumber + 1).padStart(5, '0')}`;
}

// ================================================================
// KIRIM HASIL QC
// ================================================================
async function sendFirToDestination(firId, source) {
  if (!requireAccess()) return;
  if (!firId) return;

  const src = String(source || '').toLowerCase();
  const destinationLabel = src === 'service'
    ? 'Service (kolom "Hasil Akhir")'
    : 'List Finish Good (siap inventory)';

  if (!confirm(`Kirim hasil FIR ini ke ${destinationLabel}?`)) return;

  showLoading();
  try {
    const { data: fir, error } = await sb.from('production_fir')
      .select('*').eq('fir_id', firId).maybeSingle();
    if (error || !fir) {
      showMessage('FIR tidak ditemukan.', 'error');
      return;
    }

    if (src === 'service') {
      await pushFirToServiceQC(fir);
    } else if (src === 'production') {
      await pushFirToFinishGood(fir);
    } else {
      if (fir.qc_request_id) await pushFirToServiceQC(fir);
      else                   await pushFirToFinishGood(fir);
    }
  } catch (e) {
    console.error('[QC] sendFirToDestination:', e);
    showMessage('Gagal kirim: ' + e.message, 'error');
  } finally { hideLoading(); }
}

async function pushFirToServiceQC(fir) {
  try {
    let targetReq = null;

    if (fir.qc_request_id) {
      const { data } = await sb.from('qc_requests')
        .select('*').eq('id', fir.qc_request_id).maybeSingle();
      targetReq = data;
    }

    if (!targetReq && fir.sn_id) {
      const { data } = await sb.from('qc_requests')
        .select('*').eq('sn_id', fir.sn_id)
        .order('request_date', { ascending: false })
        .limit(1).maybeSingle();
      targetReq = data;
    }

    if (!targetReq) {
      showMessage('⚠️ QC Request untuk FIR ini tidak ditemukan (cek qc_request_id / sn_id).', 'error');
      return;
    }

    const { error: updErr } = await sb.from('qc_requests').update({
      status: fir.is_all_pass ? 'pass' : 'fail',
      qc_end_at: fir.submitted_at || new Date().toISOString(),
      latest_fir_id: fir.fir_id
    }).eq('id', targetReq.id);

    if (updErr) throw updErr;

    const label = targetReq.no_service || targetReq.request_no || targetReq.id;
    console.log('[ServiceQC] hasil FIR terkirim ke qc_requests:', targetReq.id);
    showMessage(
      `✅ Hasil FIR terkirim ke Service · No Service ${label} → kolom "Hasil Akhir"`,
      'success'
    );
  } catch (e) {
    console.error('[QC] pushFirToServiceQC:', e);
    showMessage('Gagal kirim ke Service: ' + e.message, 'error');
  }
}

async function pushFirToFinishGood(fir) {
  try {
    const sentBy = currentSession.username || 'QC Team';
    const unitLabel = fir.sn_produksi || fir.sn_customer || fir.fir_number || fir.fir_id;

    const payload = {
      fir_id:        fir.fir_id,
      fir_number:    fir.fir_number,
      sn_id:         fir.sn_id || null,
      sn_produksi:   fir.sn_produksi || null,
      sn_customer:   fir.sn_customer || null,
      product_name:  fir.product_name,
      model:         fir.model,
      qc_date:       fir.submitted_at || fir.test_date,
      conclusion:    fir.conclusion,
      is_all_pass:   fir.is_all_pass,
      status:        fir.is_all_pass ? 'READY_FOR_INVENTORY' : 'REJECTED',
      sent_at:       new Date().toISOString(),
      sent_by:       sentBy
    };

    const { data: existing, error: findErr } = await sb.from('finish_goods')
      .select('id').eq('fir_id', fir.fir_id).maybeSingle();
    if (findErr) throw findErr;

    if (existing) {
      const { error } = await sb.from('finish_goods').update(payload).eq('id', existing.id);
      if (error) throw error;
      console.log('[FinishGood] updated existing row id=', existing.id);
    } else {
      const { error } = await sb.from('finish_goods').insert([payload]);
      if (error) throw error;
      console.log('[FinishGood] inserted new row for FIR', fir.fir_number);
    }

    if (fir.sn_id) {
      const { error: snErr } = await sb.from('production_serial_number').update({
        current_stage: fir.is_all_pass
          ? 'Finish Good / Ready for Inventory'
          : 'REJECTED_TO_SERVICE',
        calibration_status: fir.is_all_pass ? 'PASSED' : 'REJECTED',
        updated_date: new Date().toISOString()
      }).eq('sn_id', fir.sn_id);

      if (snErr) {
        console.warn('[FinishGood] update serial gagal (non-fatal):', snErr.message);
      } else {
        console.log('[FinishGood] serial updated:', fir.sn_id);
      }
    } else {
      console.info('[FinishGood] sn_id kosong — serial update dilewati.');
    }

    showMessage(
      fir.is_all_pass
        ? `✅ Unit ${unitLabel} dikirim ke List Finish Good (siap inventory).`
        : `⚠️ Unit ${unitLabel} ditandai REJECTED (tidak masuk inventory).`,
      fir.is_all_pass ? 'success' : 'warning'
    );
  } catch (e) {
    console.error('[QC] pushFirToFinishGood:', e);
    showMessage('Gagal kirim ke Finish Good: ' + e.message, 'error');
  }
}

// ================================================================
// PRINT / EMAIL FIR
// ================================================================
async function printFirFromQC(firId) {
  if (typeof window.printFirById !== 'function') {
    showMessage("Modul FIR belum siap.", "error"); return;
  }
  try {
    await window.printFirById(firId);
  } catch (e) {
    showMessage("Gagal print: " + e.message, "error");
  }
}

async function emailFirFromQC(firId) {
  try {
    const { data: fir } = await sb.from('production_fir')
      .select('fir_number, sn_produksi, product_name, model, conclusion')
      .eq('fir_id', firId).maybeSingle();

    if (!fir) { showMessage("FIR tidak ditemukan.", "error"); return; }

    const subject = `FIR ${fir.fir_number} - ${fir.product_name} (${fir.conclusion || ''})`;
    const body = `Berikut hasil QC:
FIR No       : ${fir.fir_number}
SN Produksi  : ${fir.sn_produksi}
Product      : ${fir.product_name}
Model        : ${fir.model}
Kesimpulan   : ${fir.conclusion}

Silakan lampirkan PDF FIR (hasil Print) ke email ini.`;

    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    showMessage("Membuka aplikasi email — lampirkan PDF hasil Print FIR secara manual. (Auto-attach: Phase 2)", "info");
  } catch (e) {
    showMessage("Gagal email: " + e.message, "error");
  }
}

// ================================================================
// LAPORAN FIR
// ================================================================
function populateFirReportReqSelect() {
  const sel = document.getElementById('firReportReqSelect');
  if (!sel) return;
  const prev = sel.value;

  const reqIds = new Set();
  (productionRequests || []).forEach(r => { if (r.REQ_ID) reqIds.add(r.REQ_ID); });

  sel.innerHTML = '<option value="">-- Pilih Request --</option>';
  [...reqIds].sort().forEach(reqId => {
    const info = (productionRequests || []).find(r => String(r.REQ_ID) === String(reqId));
    const label = info ? `${reqId} - ${info.PROJECT_NAME || ''}` : reqId;
    sel.appendChild(new Option(label, reqId));
  });
  if (prev) sel.value = prev;
}

async function loadFirReport() {
  const reqId = (document.getElementById('firReportReqSelect') || {}).value;
  const sourceFilter = ((document.getElementById('firReportSourceFilter') || {}).value || 'ALL').toUpperCase();
  const tbody = document.getElementById('tableBodyFirReport');
  const summaryBox = document.getElementById('firReportSummaryBox');
  const emptyMsg = document.getElementById('firReportEmptyMsg');

  if (!tbody) return;

  showLoading();
  try {
    let query = sb.from('production_fir')
      .select('fir_id, fir_number, sn_id, sn_produksi, sn_customer, product_name, model, test_date, status, conclusion, is_active, is_all_pass, submitted_at, created_at, prepared_by, req_id, qc_request_id, approval_status, pjt_approved_by, pjt_approved_at')
      .order('created_at', { ascending: false });

    if (reqId) {
      query = query.eq('req_id', reqId);
    }

    const { data, error } = await query;
    throwIf(error);

    let rows = data || [];
    rows = await enrichFirListWithSource(rows);

    if (sourceFilter !== 'ALL') {
      rows = rows.filter(r => String(r._source_upper || '').toUpperCase() === sourceFilter);
    }

    cachedFirReportData = rows;
    renderFirReportTable();

  } catch (e) {
    console.error('loadFirReport error:', e);
    tbody.innerHTML = `<tr><td colspan="10" class="text-center" style="color:#FCA5A5;">Error: ${escapeHtml(e.message)}</td></tr>`;
  } finally {
    hideLoading();
  }
}

function renderFirReportTable() {
  const tbody = document.getElementById('tableBodyFirReport');
  const summaryBox = document.getElementById('firReportSummaryBox');
  const emptyMsg = document.getElementById('firReportEmptyMsg');
  if (!tbody) return;

  const filterStatus = ((document.getElementById('firReportStatusFilter') || {}).value || 'ALL').toUpperCase();
  const modelSearch = ((document.getElementById('firReportModelFilter') || {}).value || '').trim().toUpperCase();
  const search = ((document.getElementById('firReportSearch') || {}).value || '').trim().toUpperCase();

  let rows = cachedFirReportData || [];

  if (filterStatus !== 'ALL') {
    rows = rows.filter(r => String(r.status || '').toUpperCase() === filterStatus);
  }

  if (modelSearch) {
    rows = rows.filter(r => String(r.model || '').toUpperCase().includes(modelSearch));
  }

  if (search) {
    rows = rows.filter(r =>
      String(r.fir_number  || '').toUpperCase().includes(search) ||
      String(r.sn_produksi || '').toUpperCase().includes(search) ||
      String(r.sn_customer || '').toUpperCase().includes(search)
    );
  }

  const allData = cachedFirReportData || [];
  const cntLaik  = allData.filter(r => r.conclusion === 'UNIT DINYATAKAN LAIK PAKAI').length;
  const cntTidak = allData.filter(r => r.conclusion === 'UNIT DINYATAKAN TIDAK LAIK PAKAI').length;
  const cntDraft = allData.filter(r => String(r.status).toUpperCase() === 'DRAFT').length;

  const elLaik  = document.getElementById('firReportStatLaik');
  const elTidak = document.getElementById('firReportStatTidakLaik');
  const elDraft = document.getElementById('firReportStatDraft');
  const elTotal = document.getElementById('firReportStatTotal');
  const elInfo  = document.getElementById('firReportFilterInfo');
  if (elLaik)  elLaik.textContent  = cntLaik;
  if (elTidak) elTidak.textContent = cntTidak;
  if (elDraft) elDraft.textContent = cntDraft;
  if (elTotal) elTotal.textContent = allData.length;
  if (elInfo)  elInfo.textContent  = `Menampilkan: ${rows.length} / ${allData.length} FIR`;

  if (summaryBox) summaryBox.style.display = allData.length > 0 ? 'block' : 'none';

  if (rows.length === 0) {
    const msg = allData.length === 0
      ? 'Belum ada FIR. Pilih Request atau ubah filter Request From.'
      : 'Tidak ada FIR sesuai filter';
    tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">${msg}</td></tr>`;
    if (emptyMsg) emptyMsg.style.display = 'none';
    return;
  }

  tbody.innerHTML = '';
  rows.forEach((r, i) => {
    const isLaik  = r.conclusion === 'UNIT DINYATAKAN LAIK PAKAI';
    const isTidak = r.conclusion === 'UNIT DINYATAKAN TIDAK LAIK PAKAI';

    let kesimpulanBadge = `<span style="color:#64748B;">-</span>`;
    if (isLaik)  kesimpulanBadge = `<span style="color:#10B981; font-weight:600;">✅ LAIK PAKAI</span>`;
    if (isTidak) kesimpulanBadge = `<span style="color:#EF4444; font-weight:600;">❌ TIDAK LAIK</span>`;

    const isDraft = String(r.status).toUpperCase() === 'DRAFT';
    const statusBadgeHtml = isDraft
      ? `<span style="color:#FCD34D; font-weight:600;">📝 DRAFT</span>`
      : `<span style="color:#10B981; font-weight:600;">✅ SUBMITTED</span>`;

    const isActive = r.is_active === true;
    const activeMark = isActive ? '' : ` <span style="color:#64748B; font-size:0.7rem;">(arsip)</span>`;
    const hasPjtApproval = r.pjt_approved_by || r.pjt_approved_at ||
      String(r.approval_status || '').toUpperCase() === 'APPROVED';
    const pjtApprovalAction = hasPjtApproval
      ? `<button class="btn-secondary" onclick="qcApprovalViewSignature('${r.fir_id}','pjt')" title="Lihat tanda tangan PJT">
          <i class="fas fa-file-signature"></i> TTD PJT
        </button>`
      : '';
    const editFirAction = isActive
      ? `<button class="btn-warning" onclick="editFirFromReport('${r.fir_id}')" title="Edit FIR">
          <i class="fas fa-edit"></i>
        </button>`
      : '';

    const requestFromHtml = sourceCell(r._source, r._no_service);

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="text-align:center;">${i + 1}</td>
      <td><strong style="color:#FCD34D; font-family:monospace;">${escapeHtml(r.fir_number) || '-'}</strong>${activeMark}</td>
      <td>${requestFromHtml}</td>
      <td><strong style="color:#6EE7B7;">${escapeHtml(r.sn_produksi) || '-'}</strong></td>
      <td>${escapeHtml(r.product_name) || '-'}</td>
      <td>${escapeHtml(r.model) || '-'}</td>
      <td style="font-size:0.75rem;">${r.test_date || '-'}</td>
      <td>${statusBadgeHtml}</td>
      <td>${kesimpulanBadge}</td>
      <td style="white-space:nowrap;">
        <button class="btn-secondary" onclick="printFirFromQC('${r.fir_id}')" title="Print A4">
          <i class="fas fa-print"></i>
        </button>
        <button class="btn-secondary" onclick="emailFirFromQC('${r.fir_id}')" title="Email">
          <i class="fas fa-envelope"></i>
        </button>
        ${pjtApprovalAction}
        ${editFirAction}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function editFirFromReport(firId) {
  if (!requireAccess()) return;
  const fir = (cachedFirReportData || []).find(row => String(row.fir_id) === String(firId));
  if (!fir) {
    showMessage('FIR tidak ditemukan pada laporan. Refresh daftar FIR.', 'error');
    return;
  }
  if (!fir.is_active) {
    showMessage('FIR arsip tidak dapat diedit.', 'error');
    return;
  }
  if (String(fir.status || '').toUpperCase() === 'SUBMITTED' &&
      !window.confirm('Mengedit FIR yang sudah diajukan akan mengembalikannya ke DRAFT dan menghapus approval Manager QC/PJT. FIR harus diajukan dan disetujui ulang. Lanjutkan?')) {
    return;
  }
  if (typeof window.openFirModal !== 'function') {
    showMessage('Modul edit FIR belum siap. Muat ulang halaman QC.', 'error');
    return;
  }

  await window.openFirModal({
    firId: fir.fir_id,
    snId: fir.sn_id,
    product: fir.product_name,
    productType: fir.model,
    snProduksi: fir.sn_produksi,
    snCustomer: fir.sn_customer,
    reqId: fir.req_id,
    qcRequestId: fir.qc_request_id,
    allowAllStages: true
  });
}

// ================================================================
// REPORT PERIODE
// ================================================================
function getCurrentQCPeriod() {
  const bulan = document.getElementById('filterBulanKPI')?.value || 'ALL';
  const tahun = document.getElementById('filterTahunKPI')?.value || String(new Date().getFullYear());

  let start, end;

  if (bulan !== 'ALL' && tahun !== 'ALL') {
    const y = parseInt(tahun);
    const m = parseInt(bulan);
    start = new Date(y, m, 1);
    end   = new Date(y, m + 1, 0);
  } else if (tahun !== 'ALL') {
    start = new Date(parseInt(tahun), 0, 1);
    end   = new Date(parseInt(tahun), 11, 31);
  } else {
    end   = new Date();
    start = new Date(end.getFullYear(), end.getMonth() - 2, 1);
  }

  const fmt = d => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };
  return { start: fmt(start), end: fmt(end) };
}

function printQCTeamReport() {
  const { start, end } = getCurrentQCPeriod();
  const url = `kpireport-qc.html?mode=team&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  window.open(url, '_blank');
}

function printQCOperatorReport(operatorName) {
  let op = operatorName;

  if (!op) {
    const sel = document.getElementById('filterOperatorQC');
    const val = sel ? sel.value : 'ALL';
    if (!val || val === 'ALL') {
      if (sel && sel.options.length > 1) {
        op = sel.options[1].value;
      } else {
        alert('Pilih operator QC terlebih dahulu di filter, atau pastikan ada data operator.');
        return;
      }
    } else {
      op = val;
    }
  }

  const { start, end } = getCurrentQCPeriod();
  const url = `kpireport-qc.html?mode=single&operator=${encodeURIComponent(op)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  window.open(url, '_blank');
}

// ================================================================
// EXPOSE TO WINDOW
// ================================================================
window.switchTab = switchTab;
window.loadDashboardKPI = loadDashboardKPI;
window.loadRequestQC = loadRequestQC;
window.loadActiveQC = loadActiveQC;
window.loadJadwal = loadJadwal;
window.loadHistoryPass = loadHistoryPass;
window.loadHistoryFail = loadHistoryFail;
window.openScheduleModal = openScheduleModal;
window.closeScheduleModal = closeScheduleModal;
window.saveQCSchedule = saveQCSchedule;
window.startExecutionQC = startExecutionQC;
window.editExecutionQC = editExecutionQC;
window.openFirForRequest = openFirForRequest;
window.printFirFromQC = printFirFromQC;
window.emailFirFromQC = emailFirFromQC;
window.editFirFromReport = editFirFromReport;
window.populateFirReportReqSelect = populateFirReportReqSelect;
window.loadFirReport = loadFirReport;
window.renderFirReportTable = renderFirReportTable;
window.sendFirToDestination = sendFirToDestination;
window.pushFirToServiceQC    = pushFirToServiceQC;
window.pushFirToFinishGood   = pushFirToFinishGood;
window.printQCTeamReport     = printQCTeamReport;
window.printQCOperatorReport = printQCOperatorReport;
window.loadUserSession       = loadUserSession;
window.renderUserWidget      = renderUserWidget;
window.setupReadOnlyMode     = setupReadOnlyMode;
window.blockEntirePage       = blockEntirePage;
window.requireAccess         = requireAccess;
window.handleConsumableClick = handleConsumableClick;
window.renderKpiFilterIndicator = renderKpiFilterIndicator;

window.getUserAccess     = getUserAccess;
window.escapeHtml        = escapeHtml;
window.showMessage       = showMessage;
window.showLoading       = showLoading;
window.hideLoading       = hideLoading;
window.currentUserRef    = currentSession;
window.globalActiveQCData = globalActiveQCData;

console.log('[QC] QC.js v6.0 loaded — ready (operator filter scoped)');